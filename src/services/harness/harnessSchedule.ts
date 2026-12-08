/**
 * harnessSchedule.ts
 * projectファイルの「# setting」に書かれた定刻（例: 定刻: 毎日 08:00）を読み取り、
 * 指定時刻を過ぎて当日まだ未実行のハーネス project を自動で起動する。
 *
 * - 対象: isHarnessProject が true で、# 状態 が「未着手」または「待機」の project
 * - 停止方法: # 状態 を「保留」「完了」「中止」にすれば定刻起動しない
 * - 起動遅れ対応: 定刻を過ぎてから PC / アプリを開いた場合も、当日未実行分があれば開いたタイミングで実行する
 * - 二重起動防止: project の metadata.harnessScheduleLastRun とメモリ上の試行記録の両方で同じスロットの再実行を防ぐ
 * - AI CLI を動かせる PC版だけで使う（App.tsx から startHarnessScheduler で起動）
 */

import type { TTVault } from '../../models/TTVault';
import type { TTThink } from '../../models/TTThink';
import {
  isHarnessProject, readProjectSettingsText, readProjectStatus, type ProjectState,
} from '../../utils/thinkFormat';
import { loadAllProjects, startVaultPeriodicCheck } from '../schedule/periodicCheck';
import { findDueScheduleSlot, parseScheduleConditions, type ParsedSchedule } from '../schedule/scheduleSpec';
import { HarnessLoop, lockedByOther, type StartHarnessLoopOptions } from './harnessLoop';

/** project の metadata に残す、最後に定刻起動したスロット情報 */
export const HARNESS_SCHEDULE_LAST_RUN_KEY = 'harnessScheduleLastRun';
export { SCHEDULE_CHECK_INTERVAL_MS } from '../schedule/periodicCheck';

/** 定刻起動の対象にする # 状態（保留・完了・中止・ツール・進行中・不明は自動起動しない） */
export const SCHEDULE_ELIGIBLE_STATES: ReadonlySet<ProjectState> = new Set<ProjectState>(['未着手', '待機']);

export interface HarnessScheduleLastRun {
  /** YYYY-MM-DD HH:mm 形式の実行済みスロット */
  slot: string;
  /** 実際に起動した時刻（ISO文字列） */
  at: string;
}

export type { ParsedSchedule, ScheduleParseResult } from '../schedule/scheduleSpec';
export { findDueScheduleSlot, formatScheduleSlot, parseScheduleConditions } from '../schedule/scheduleSpec';

/** project の metadata から前回実行済みスロットを読む */
export function readLastScheduleSlot(project: TTThink): string | null {
  const info = project.Metadata?.[HARNESS_SCHEDULE_LAST_RUN_KEY] as Partial<HarnessScheduleLastRun> | undefined;
  return typeof info?.slot === 'string' && info.slot.trim() ? info.slot.trim() : null;
}

// 同一セッション内で metadata 保存失敗や非同期競合による再試行ループを防ぐための記録
const attemptedSlots = new Map<string, string>();

/** テスト用 */
export function resetScheduleAttempts(): void {
  attemptedSlots.clear();
}

export interface MaybeRunScheduledOptions {
  now?: Date;
  /** テスト用。省略時は HarnessLoop.start */
  start?: (projectId: string, slot: string, schedule: ParsedSchedule) => void | Promise<unknown>;
  /** 起動時の CLI・パネル設定を解決する */
  resolveStartOptions?: (projectId: string) => Partial<StartHarnessLoopOptions>;
}

/**
 * 全ハーネス project の「# setting」を確認し、定刻を過ぎて当日未実行のものがあれば起動する。
 * 起動した project の ID 一覧を返す。
 */
export async function maybeRunScheduledProjects(
  vault: TTVault,
  options: MaybeRunScheduledOptions = {},
): Promise<string[]> {
  const now = options.now ?? new Date();
  await loadAllProjects(vault);

  const startedIds: string[] = [];
  for (const project of vault.GetProjects()) {
    if (project.IsMetaOnly || project.IsDirty) continue;
    if (!isHarnessProject(project.Content)) continue;

    const state = readProjectStatus(project.Content).state;
    if (!SCHEDULE_ELIGIBLE_STATES.has(state)) continue;
    if (HarnessLoop.isRunning(project.ID) || lockedByOther(project, now.getTime())) continue;

    const conditions = readProjectSettingsText(project.Content);
    if (!conditions) continue;
    const { schedules } = parseScheduleConditions(conditions);
    if (schedules.length === 0) continue;

    const persistedLast = readLastScheduleSlot(project);
    const memoryLast = attemptedSlots.get(project.ID) ?? null;
    const effectiveLast = persistedLast && memoryLast
      ? (persistedLast > memoryLast ? persistedLast : memoryLast)
      : (persistedLast ?? memoryLast);

    const due = findDueScheduleSlot(schedules, now, effectiveLast);
    if (!due) continue;

    attemptedSlots.set(project.ID, due.slot);
    const previousMeta = project.Metadata;
    project.Metadata = {
      ...project.Metadata,
      [HARNESS_SCHEDULE_LAST_RUN_KEY]: { slot: due.slot, at: now.toISOString() } satisfies HarnessScheduleLastRun,
    };
    try {
      await project.SaveContent();
    } catch (error) {
      project.Metadata = previousMeta;
      console.warn('[harnessSchedule] 定刻実行の記録を保存できませんでした', error);
      continue;
    }

    startedIds.push(project.ID);
    const start = options.start ?? ((projectId, slot) => {
      const extra = options.resolveStartOptions?.(projectId);
      const timeLabel = slot.slice(11);
      return HarnessLoop.start(vault, projectId, {
        trigger: 'schedule',
        userMessage: `（定刻 ${timeLabel}）予定時刻になったため、本日の処理を開始してください。`,
        ...extra,
      });
    });
    void start(project.ID, due.slot, due.schedule);
  }
  return startedIds;
}

export interface HarnessSchedulerOptions {
  /** テスト用。省略時は HarnessLoop.start */
  start?: (projectId: string, slot: string, schedule: ParsedSchedule) => void | Promise<unknown>;
  resolveStartOptions?: (projectId: string) => Partial<StartHarnessLoopOptions>;
  intervalMs?: number;
  debounceMs?: number;
  now?: () => Date;
}

/**
 * 定刻起動スケジューラを開始する（PC版専用）。
 * - 起動直後および Vault 更新後（読込完了・project 編集保存後）に当日未実行分をチェック
 * - 1分ごとに現在時刻をチェック
 * - スリープ復帰（タブ再表示）時にも即座にチェック
 */
export function startHarnessScheduler(vault: TTVault, options: HarnessSchedulerOptions = {}): () => void {
  return startVaultPeriodicCheck(vault, now => maybeRunScheduledProjects(vault, {
    now,
    start: options.start,
    resolveStartOptions: options.resolveStartOptions,
  }), { intervalMs: options.intervalMs, debounceMs: options.debounceMs, now: options.now, label: 'harnessSchedule' });
}
