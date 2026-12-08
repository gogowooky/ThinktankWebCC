/**
 * periodicCheck.ts
 * 定刻の確認を、起動直後・Vault の更新後（読込完了・保存後）・1分ごと・画面の再表示（スリープ復帰）のときに行う。
 * 確認が重なったときは、走っている確認が終わってからもう一度だけ行う。
 * ハーネスの定刻起動と Skill の定刻実行が共通で使う（PC版専用）。
 */

import type { TTVault } from '../../models/TTVault';

/** 定期チェックの間隔（1分） */
export const SCHEDULE_CHECK_INTERVAL_MS = 60_000;
const DEBOUNCE_MS = 300;
const LOAD_CONCURRENCY = 6;

/** 本文を読んでいない project を、同時に読む数を抑えて読み込む（定刻は project の # setting に書くため） */
export async function loadAllProjects(vault: TTVault): Promise<void> {
  const pending = vault.GetProjects().filter(p => p.IsMetaOnly);
  let next = 0;
  const worker = async () => { while (next < pending.length) await pending[next++].LoadContent(); };
  await Promise.all(Array.from({ length: Math.min(LOAD_CONCURRENCY, pending.length) }, worker));
}

export interface PeriodicCheckOptions {
  intervalMs?: number;
  debounceMs?: number;
  now?: () => Date;
  /** 失敗をログに出すときの名前 */
  label: string;
}

/** 確認を始め、止める関数を返す */
export function startVaultPeriodicCheck(
  vault: TTVault,
  check: (now: Date) => Promise<unknown>,
  options: PeriodicCheckOptions,
): () => void {
  let checking = false;
  let queued = false;
  const runCheck = () => {
    if (checking) { queued = true; return; }
    checking = true;
    void check((options.now ?? (() => new Date()))()).catch(error => {
      console.warn(`[${options.label}] 定刻チェックに失敗しました`, error);
    }).finally(() => {
      checking = false;
      if (queued) { queued = false; runCheck(); }
    });
  };

  runCheck();

  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  const vaultKey = `${options.label}-${Math.random().toString(36).slice(2)}`;
  vault.AddOnUpdate(vaultKey, () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => { debounceTimer = null; runCheck(); }, options.debounceMs ?? DEBOUNCE_MS);
  });

  const intervalMs = options.intervalMs ?? SCHEDULE_CHECK_INTERVAL_MS;
  const intervalTimer = intervalMs > 0 ? setInterval(runCheck, intervalMs) : null;

  const onVisible = () => {
    if (typeof document === 'undefined' || document.visibilityState === 'visible') runCheck();
  };
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisible);

  return () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    if (intervalTimer) clearInterval(intervalTimer);
    vault.RemoveOnUpdate(vaultKey);
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisible);
  };
}
