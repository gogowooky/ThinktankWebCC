/**
 * skillSchedule.ts
 * projectファイルの # setting に書いた「定刻: 毎日 08:00 [skill:ID]」を読み、時刻を迎えて今日まだ実行していない Skill を実行する。
 * ハーネスを通らない（NoHarness 開発方針 §10）。定刻の書き方は schedule/scheduleSpec.ts と同じ。
 *
 * - 対象: # 状態 が「保留」「完了」「中止」以外の project（ハーネスの project かどうかは問わない）
 * - 起動遅れ: 定刻を過ぎてから PC・アプリを開いたときも、今日の未実行分があれば開いたときに1回だけ実行する
 * - 二重実行の防止: project の metadata.skillScheduleLastRun（Skill ごとの実行済みスロット）と、メモリ上の記録
 * - AI CLI を動かせる PC版だけで使う（App.tsx から startSkillScheduler で起動）
 */

import type { TTVault } from '../../models/TTVault';
import type { TTThink } from '../../models/TTThink';
import { readProjectSettingsText, readProjectStatus, type ProjectState } from '../../utils/thinkFormat';
import { loadAllProjects, startVaultPeriodicCheck } from '../schedule/periodicCheck';
import {
  SCHEDULE_LINE_RE, findDueScheduleSlot, parseScheduleSpec, type ParsedSchedule,
} from '../schedule/scheduleSpec';
import { isSkillRunning, runSkill, type RunSkillOptions } from './skillRun';

export const SKILL_SCHEDULE_LAST_RUN_KEY = 'skillScheduleLastRun';
const SKILL_TAG_RE = /\[skill:([\w-]+)\]/g;

/** 定刻の実行をしない # 状態 */
export const SKILL_SCHEDULE_STOPPED_STATES: ReadonlySet<ProjectState> = new Set<ProjectState>(['保留', '完了', '中止']);

export interface SkillScheduleEntry {
  skillId: string;
  schedule: ParsedSchedule;
}

export interface SkillScheduleParseResult {
  entries: SkillScheduleEntry[];
  /** [skill:ID] があるが、定刻を読めなかった行 */
  invalidLines: string[];
}

/** # setting の本文から、Skill を指定した定刻の行をすべて読む */
export function parseSkillSchedules(settingsText: string): SkillScheduleParseResult {
  const entries: SkillScheduleEntry[] = [];
  const invalidLines: string[] = [];
  for (const line of settingsText.split(/\r?\n/)) {
    const m = SCHEDULE_LINE_RE.exec(line);
    if (!m) continue;
    const skillIds = [...m[1].matchAll(SKILL_TAG_RE)].map(t => t[1]);
    if (skillIds.length === 0) continue;
    const schedule = parseScheduleSpec(m[1].replace(SKILL_TAG_RE, ' '));
    if (!schedule) { invalidLines.push(line.trim()); continue; }
    for (const skillId of new Set(skillIds)) entries.push({ skillId, schedule });
  }
  return { entries, invalidLines };
}

type LastRunMap = Record<string, { slot: string; at: string }>;

function readLastRuns(project: TTThink): LastRunMap {
  const value = project.Metadata?.[SKILL_SCHEDULE_LAST_RUN_KEY];
  return value && typeof value === 'object' && !Array.isArray(value) ? value as LastRunMap : {};
}

function laterSlot(a: string | null, b: string | null): string | null {
  if (!a) return b;
  if (!b) return a;
  return a > b ? a : b;
}

// metadata の保存の失敗や競合で同じスロットを繰り返さないための、このセッション内の記録（projectId:skillId → slot）
const attemptedSlots = new Map<string, string>();
const running = new Set<string>();

/** テスト用 */
export function resetSkillScheduleState(): void {
  attemptedSlots.clear();
  running.clear();
}

export interface MaybeRunScheduledSkillsOptions {
  now?: Date;
  /** テスト用。省略時は runSkill */
  run?: (projectId: string, skillId: string, slot: string) => Promise<unknown>;
  /** 実行に使う AI CLI・パネルの設定 */
  resolveRunOptions?: (projectId: string) => Partial<Pick<RunSkillOptions, 'cliName' | 'model' | 'panelRole'>>;
}

/** すべての project の定刻を確かめ、時刻を迎えた Skill を実行する。始めた「projectId:skillId」を返す */
export async function maybeRunScheduledSkills(vault: TTVault, options: MaybeRunScheduledSkillsOptions = {}): Promise<string[]> {
  const now = options.now ?? new Date();
  await loadAllProjects(vault);
  const started: string[] = [];
  for (const project of vault.GetProjects()) {
    if (project.IsMetaOnly || project.IsDirty) continue;
    if (SKILL_SCHEDULE_STOPPED_STATES.has(readProjectStatus(project.Content).state)) continue;
    const settings = readProjectSettingsText(project.Content);
    if (!settings) continue;
    const { entries } = parseSkillSchedules(settings);
    if (entries.length === 0) continue;

    const bySkill = new Map<string, ParsedSchedule[]>();
    for (const e of entries) bySkill.set(e.skillId, [...(bySkill.get(e.skillId) ?? []), e.schedule]);
    const lastRuns = readLastRuns(project);
    const due: { skillId: string; slot: string }[] = [];
    for (const [skillId, schedules] of bySkill) {
      const key = `${project.ID}:${skillId}`;
      if (running.has(key) || isSkillRunning(project.ID, skillId)) continue;
      const last = laterSlot(lastRuns[skillId]?.slot ?? null, attemptedSlots.get(key) ?? null);
      const slot = findDueScheduleSlot(schedules, now, last)?.slot;
      if (slot) due.push({ skillId, slot });
    }
    if (due.length === 0) continue;

    // 実行する前に実行済みとして記録する（記録できなければ実行しない。開くたびに繰り返さないため）
    for (const d of due) attemptedSlots.set(`${project.ID}:${d.skillId}`, d.slot);
    const previousMeta = project.Metadata;
    const nextRuns: LastRunMap = { ...lastRuns };
    for (const d of due) nextRuns[d.skillId] = { slot: d.slot, at: now.toISOString() };
    project.Metadata = { ...project.Metadata, [SKILL_SCHEDULE_LAST_RUN_KEY]: nextRuns };
    try {
      await project.SaveContent();
    } catch (error) {
      project.Metadata = previousMeta;
      console.warn('[skillSchedule] 定刻実行の記録を保存できませんでした', error);
      continue;
    }

    for (const d of due) {
      const key = `${project.ID}:${d.skillId}`;
      started.push(key);
      running.add(key);
      const run = options.run ?? ((projectId: string, skillId: string, slot: string) => runSkill({
        vault, projectId, skillId, trigger: `定刻 ${slot.slice(11)}`, ...options.resolveRunOptions?.(projectId),
      }));
      void Promise.resolve()
        .then(() => run(project.ID, d.skillId, d.slot))
        .catch(error => console.warn('[skillSchedule] Skill の定刻実行に失敗しました', error))
        .finally(() => running.delete(key));
    }
  }
  return started;
}

export interface SkillSchedulerOptions extends Omit<MaybeRunScheduledSkillsOptions, 'now'> {
  intervalMs?: number;
  debounceMs?: number;
  now?: () => Date;
}

/** Skill の定刻実行を始める（PC版専用）。止める関数を返す */
export function startSkillScheduler(vault: TTVault, options: SkillSchedulerOptions = {}): () => void {
  return startVaultPeriodicCheck(vault, now => maybeRunScheduledSkills(vault, {
    now, run: options.run, resolveRunOptions: options.resolveRunOptions,
  }), { intervalMs: options.intervalMs, debounceMs: options.debounceMs, now: options.now, label: 'skillSchedule' });
}
