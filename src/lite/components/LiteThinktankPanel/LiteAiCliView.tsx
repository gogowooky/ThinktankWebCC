/**
 * LiteAiCliView.tsx
 * Thinktank>AI CLI。ローカルの各 AI CLI の在/不在とログイン状態を出し、動作確認（裏での実行）ができる。
 * 在/不在はすぐ出し、ログイン状態は CLI ごとに確認コマンドを裏で走らせ、できた順に反映する（遅い CLI を待たない）。
 * 表示名・URL は aiCliDefs.ts、ホストとの約束は hostTypes.ts（LiteHost）。
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type { CliStatus, LiteHost } from '../../host/hostTypes';
import { AI_CLI_DEFS } from './aiCliDefs';
import { LiteAiCliCard, type LoginView } from './LiteAiCliCard';
import { useAiCliRun, type AiCliRunApi } from './useAiCliRun';
import '../../../components/ThinktankPanel/ThinktankSettingsView.css';
import './LiteAiCliView.css';

export type AiCliApi = AiCliRunApi & Pick<LiteHost, 'cliStatus' | 'cliLoginCheck' | 'openExternal'>;

type Load =
  | { state: 'loading' }
  | { state: 'error'; message: string }
  | { state: 'ready'; byId: Record<string, CliStatus> };

const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err));

export function LiteAiCliView({ api }: { api: AiCliApi }) {
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [logins, setLogins] = useState<Record<string, LoginView>>({});
  const { runs, start, cancel } = useAiCliRun(api);
  const stopRef = useRef<() => void>(() => {});

  const reload = useCallback((force: boolean) => {
    stopRef.current();
    let cancelled = false;
    stopRef.current = () => { cancelled = true; };
    setLoad({ state: 'loading' });
    setLogins({});
    void (async () => {
      try {
        const list = await api.cliStatus();
        if (cancelled) return;
        const byId: Record<string, CliStatus> = {};
        for (const s of list) byId[s.id] = s;
        setLoad({ state: 'ready', byId });
        const installed = list.filter((s) => s.installed);
        setLogins(Object.fromEntries(installed.map((s) => [s.id, 'checking' as const])));
        // 確認コマンドは数秒かかることがある。CLI ごとに並べて走らせ、できた順に反映する
        for (const s of installed) {
          api.cliLoginCheck(s.id, force).then(
            (r) => { if (!cancelled) setLogins((prev) => ({ ...prev, [s.id]: r.login })); },
            () => { if (!cancelled) setLogins((prev) => ({ ...prev, [s.id]: 'unknown' })); },
          );
        }
      } catch (err) {
        if (!cancelled) setLoad({ state: 'error', message: errorText(err) });
      }
    })();
  }, [api]);

  useEffect(() => {
    reload(false);
    return () => stopRef.current();
  }, [reload]);

  return (
    <div className="tt-settings-view lite-aicli">
      <div className="lite-aicli__toolbar">
        <span className="tt-settings-section__desc">ローカルの AI CLI</span>
        <button className="tt-settings-icon-btn" onClick={() => reload(true)} data-tip="状態を調べ直す" aria-label="状態を調べ直す">
          <RefreshCw size={14} className={load.state === 'loading' ? 'spin' : undefined} />
        </button>
      </div>

      {load.state === 'loading' && <p className="tt-settings-section__desc">確認中…</p>}
      {load.state === 'error' && (
        <p className="tt-settings-section__desc lite-aicli__error">状態を取得できませんでした: {load.message}</p>
      )}

      {load.state === 'ready' && AI_CLI_DEFS.map((def) => (
        <LiteAiCliCard
          key={def.id}
          def={def}
          status={load.byId[def.id]}
          login={logins[def.id]}
          run={runs[def.id]}
          onOpenExternal={(target) => { void api.openExternal(target); }}
          onRun={() => { void start(def.id, def.smokePrompt); }}
          onCancel={() => cancel(def.id)}
        />
      ))}
    </div>
  );
}
