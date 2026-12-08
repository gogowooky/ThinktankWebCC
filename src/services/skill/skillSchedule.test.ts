// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

const storage = vi.hoisted(() => {
  let n = 0;
  return {
    supportsSnapshots: false,
    save: vi.fn(async () => ({ updatedAt: `2026-12-08T00:${String(Math.floor(++n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}Z` })),
    updateMetadata: vi.fn(async (_id: string, patch: Record<string, unknown>) => ({ updatedAt: '2026-12-08T01:00:00Z', metadata: patch })),
    delete: vi.fn(async () => undefined),
    getRecord: vi.fn(async () => null),
  };
});
vi.mock('../storage/StorageManager', () => ({ StorageManager: { instance: storage } }));

import { TTVault } from '../../models/TTVault';
import { parseScheduleConditions } from '../schedule/scheduleSpec';
import {
  SKILL_SCHEDULE_LAST_RUN_KEY, maybeRunScheduledSkills, parseSkillSchedules, resetSkillScheduleState,
} from './skillSchedule';

let vault: TTVault;
beforeEach(() => {
  vi.clearAllMocks();
  vault = new TTVault('vault');
  resetSkillScheduleState();
});

async function projectWith(settings: string, state = '進行中') {
  const project = await vault.CreateProjectFromIds([]);
  project.Content = ['朝の準備', '=', '# 状態', state, '# 対象', '# setting', settings].join('\n');
  await project.SaveContent();
  return project;
}

// 2026-12-08 は火曜
const at = (h: number, m = 0, day = 8) => new Date(2026, 11, day, h, m);

describe('parseSkillSchedules', () => {
  it('[skill:ID] のある定刻の行を読み、Skill ごとに分ける', () => {
    const res = parseSkillSchedules([
      '定刻: 毎日 08:00 [skill:2026-12-08-000001]',
      '定刻: 平日 [skill:2026-12-08-000002] 17:30',
      '定刻: 毎日 09:00',
      '定刻: 毎時 [skill:2026-12-08-000003]',
    ].join('\n'));
    expect(res.entries).toEqual([
      { skillId: '2026-12-08-000001', schedule: { raw: '毎日 08:00', hour: 8, minute: 0 } },
      { skillId: '2026-12-08-000002', schedule: { raw: '平日 17:30', hour: 17, minute: 30, daysOfWeek: [1, 2, 3, 4, 5] } },
    ]);
    expect(res.invalidLines).toEqual(['定刻: 毎時 [skill:2026-12-08-000003]']);
  });

  it('ハーネスの定刻の解釈は Skill の行を読まない', () => {
    const res = parseScheduleConditions('定刻: 毎日 08:00 [skill:2026-12-08-000001]\n定刻: 毎日 09:00');
    expect(res.schedules.map(s => s.raw)).toEqual(['毎日 09:00']);
    expect(res.invalidLines).toEqual([]);
  });
});

describe('maybeRunScheduledSkills', () => {
  it('時刻を迎えた Skill を1回だけ実行し、実行済みのスロットを metadata に残す', async () => {
    const project = await projectWith('定刻: 毎日 08:00 [skill:S1]\n定刻: 毎日 12:00 [skill:S2]');
    const run = vi.fn(async () => undefined);

    expect(await maybeRunScheduledSkills(vault, { now: at(7, 59), run })).toEqual([]);
    expect(await maybeRunScheduledSkills(vault, { now: at(9), run })).toEqual([`${project.ID}:S1`]);
    expect(run).toHaveBeenCalledWith(project.ID, 'S1', '2026-12-08 08:00');
    expect((project.Metadata[SKILL_SCHEDULE_LAST_RUN_KEY] as Record<string, { slot: string }>).S1.slot).toBe('2026-12-08 08:00');

    await vi.waitFor(() => expect(run).toHaveBeenCalledTimes(1));
    expect(await maybeRunScheduledSkills(vault, { now: at(10), run })).toEqual([]);
    // 開き直しても metadata の記録で繰り返さない
    resetSkillScheduleState();
    expect(await maybeRunScheduledSkills(vault, { now: at(11), run })).toEqual([]);
    // 別の Skill は別に数える。翌日はまた実行する
    expect(await maybeRunScheduledSkills(vault, { now: at(12, 30), run })).toEqual([`${project.ID}:S2`]);
    expect(await maybeRunScheduledSkills(vault, { now: at(8, 5, 9), run })).toEqual([`${project.ID}:S1`]);
  });

  it('保留・完了・中止の project と、編集中の project は実行しない', async () => {
    for (const state of ['保留', '完了', '中止']) await projectWith('定刻: 毎日 08:00 [skill:S1]', state);
    const editing = await projectWith('定刻: 毎日 08:00 [skill:S1]');
    editing.Content = `${editing.Content}\n書きかけ`;
    const run = vi.fn(async () => undefined);
    expect(await maybeRunScheduledSkills(vault, { now: at(9), run })).toEqual([]);
    expect(run).not.toHaveBeenCalled();
  });

  it('実行の記録を保存できなければ実行しない', async () => {
    const project = await projectWith('定刻: 毎日 08:00 [skill:S1]');
    storage.save.mockRejectedValueOnce(new Error('offline'));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const run = vi.fn(async () => undefined);
    expect(await maybeRunScheduledSkills(vault, { now: at(9), run })).toEqual([]);
    expect(run).not.toHaveBeenCalled();
    expect(project.Metadata[SKILL_SCHEDULE_LAST_RUN_KEY]).toBeUndefined();
    warn.mockRestore();
  });
});
