// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';
const storage = vi.hoisted(() => {
  let n = 0;
  return {
    supportsSnapshots: false,
    save: vi.fn(async () => ({ updatedAt: `2026-12-06T02:${String(Math.floor(++n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}Z` })),
    updateMetadata: vi.fn(async (_id: string, patch: Record<string, unknown>) => ({ updatedAt: '2026-12-06T03:00:00Z', metadata: patch })),
    delete: vi.fn(async () => undefined),
    getRecord: vi.fn(async () => null),
  };
});
vi.mock('../storage/StorageManager', () => ({ StorageManager: { instance: storage } }));
vi.mock('../../services/storage/StorageManager', () => ({ StorageManager: { instance: storage } }));
import { TTVault } from '../../models/TTVault';
import type { TTThink } from '../../models/TTThink';
import { firstHarnessId, parseProject, readProjectSectionText, readProjectSettingsText } from '../../utils/thinkFormat';
import {
  describeProjectEdit, pendingProjectEdits, readProjectEditCandidates, readProjectEdits,
} from './harnessProjectEdits';
import { decideProjectEdit } from './harnessProjectEditApply';
import { runHarnessTurn, type HarnessAiResponse } from './harnessRun';
import { findHarnessChat } from './harnessChat';

let vault: TTVault;
beforeEach(() => { vi.clearAllMocks(); vault = new TTVault('vault'); });

const NOW = () => new Date(2026, 11, 6, 10, 0, 0);
const runIdOf = (payload: Record<string, unknown>) => /```\n# \[[^\]]+\] 実行 ([0-9a-f]{8})/.exec(String(payload.userMessage))![1];

async function setupProject() {
  const memo = await vault.CreateBlankThink('memo', '要項メモ');
  memo.Content = '要項メモ\n日時は10月'; await memo.SaveContent();
  const project = await vault.CreateProjectFromIds([memo.ID]);
  project.Content = project.Content
    .replace(/^[^\n]*/, '防災訓練のお知らせ')
    .replace('# 規約\n（目的と完了条件を書いてください）', '# 規約\n目的: お知らせを作る\n完了条件: 400字');
  await project.SaveContent();
  return { project, memo };
}

/** AI が log・status を書き、応答の JSON に projectEdits を入れる */
function aiProposes(project: TTThink, projectEdits: unknown[]) {
  return vi.fn(async (payload: Record<string, unknown>): Promise<HarnessAiResponse> => {
    const runId = runIdOf(payload);
    const log = vault.GetThink(firstHarnessId(project.Content, 'log')!)!;
    const status = vault.GetThink(firstHarnessId(project.Content, 'status')!)!;
    log.setContentSilent(`${log.TitleLine}\n# [2026-12-06 10:00] 実行 ${runId}\n(claude)\n変更を提案した\n\n${log.Body}`.trimEnd());
    status.setContentSilent(`${status.TitleLine}\n- 次の行動: 承認を待つ`);
    return {
      reply: '変更を提案します。', modelLabel: 'claude-opus',
      rawText: JSON.stringify({ reply: '変更を提案します。', harness: { state: 'waiting' }, projectEdits }),
      harnessRecord: { createdThinkIds: [], updatedThinkIds: [log.ID, status.ID] },
    };
  });
}

it('提案の読み取り: 本人の発言に含まれる引用があるものだけ採り、自動で続けた回は採らない', () => {
  const raw = JSON.stringify({ projectEdits: [
    { kind: 'doneCriteria', value: '600字以内', userQuote: '600字までにして', reason: '紙に収める' },
    { kind: 'purpose', value: '別のこと', userQuote: '言っていないこと' },
    { kind: 'schedule', value: 'なし', userQuote: '毎朝はやめて' },
    { kind: 'conditions', value: '- 敬語\n- 短く', userQuote: '600字までにして' },
    { kind: 'targetsAdd', value: [], userQuote: '600字までにして' },
    { kind: 'unknown', value: 'x', userQuote: '600字までにして' },
  ] });
  const said = '600字までにして。毎朝はやめて';
  expect(readProjectEditCandidates(raw, said)).toEqual([
    { kind: 'doneCriteria', value: '600字以内', userQuote: '600字までにして', reason: '紙に収める' },
    { kind: 'schedule', value: '', userQuote: '毎朝はやめて', reason: '' },
    { kind: 'conditions', value: ['敬語', '短く'], userQuote: '600字までにして', reason: '' },
  ]);
  expect(readProjectEditCandidates(raw, undefined)).toEqual([]);
});

it('実行: 提案を chat の metadata に置いて chat に一覧を残し、依頼文で書き方を示す', async () => {
  const { project } = await setupProject();
  const requestReply = aiProposes(project, [{ kind: 'doneCriteria', value: '600字以内', userQuote: '600字まで' }]);
  const result = await runHarnessTurn({ vault, projectId: project.ID, userMessage: '600字までにして', requestReply, now: NOW, aiWriteWaitMs: 0 });

  expect(String((requestReply.mock.calls[0] as unknown as [Record<string, unknown>])[0].userMessage)).toContain('"projectEdits"');
  const chat = vault.GetThink(result.chatId)!;
  expect(result.projectEditIds).toHaveLength(1);
  expect(pendingProjectEdits(chat)).toMatchObject([{ kind: 'doneCriteria', value: '600字以内', status: 'pending', projectId: project.ID }]);
  expect(chat.Content).toContain('### project の変更の提案');
  expect(chat.Content).toContain('できあがりの目安を「600字以内」にする（本人の発言:「600字まで」）');
  expect(readProjectSectionText(project.Content, '規約')).toContain('完了条件: 400字');
});

it('承認: projectファイルへ書き、decision と chat に残す。見送りは書かない', async () => {
  const { project, memo } = await setupProject();
  const extra = await vault.CreateBlankThink('memo', '去年のお知らせ');
  const requestReply = aiProposes(project, [
    { kind: 'doneCriteria', value: '600字以内', userQuote: '600字まで' },
    { kind: 'targetsAdd', value: [extra.ID], userQuote: '去年の' },
    { kind: 'targetsRemove', value: [memo.ID], userQuote: '要項は' },
    { kind: 'schedule', value: '平日 09:00', userQuote: '平日の朝' },
    { kind: 'title', value: '別の名前', userQuote: '600字まで' },
  ]);
  const { chatId } = await runHarnessTurn({
    vault, projectId: project.ID, userMessage: '600字までにして。去年のも使って。要項はもう要らない。平日の朝に動かして', requestReply, now: NOW, aiWriteWaitMs: 0,
  });
  const chat = vault.GetThink(chatId)!;
  const [done, add, remove, schedule, title] = readProjectEdits(chat);

  for (const e of [done, add, remove, schedule]) await decideProjectEdit(vault, project, chat, e.id, 'approve', NOW());
  await decideProjectEdit(vault, project, chat, title.id, 'reject', NOW());

  expect(readProjectSectionText(project.Content, '規約')).toBe('目的: お知らせを作る\n完了条件: 600字以内');
  expect(parseProject(project.Content).ids).toContain(extra.ID);
  expect(parseProject(project.Content).ids).not.toContain(memo.ID);
  expect(readProjectSettingsText(project.Content)).toBe('定刻: 平日 09:00');
  expect(parseProject(project.Content).title).toBe('防災訓練のお知らせ');
  expect(pendingProjectEdits(chat)).toEqual([]);
  expect(readProjectEdits(chat).map(e => e.status)).toEqual(['approved', 'approved', 'approved', 'approved', 'rejected']);

  const decision = vault.GetThink(firstHarnessId(project.Content, 'decision')!)!;
  expect(decision.Content).toContain('［project の変更］できあがりの目安を「600字以内」にする（2026-12-06、根拠:「600字まで」）');
  expect(decision.Content).not.toContain('別の名前');
  expect(chat.Content).toContain('project を変更しました: 材料に「去年のお知らせ」を足す');
  expect(chat.Content).toContain('project の変更の提案を見送りました: 名前を「別の名前」にする');
  expect(findHarnessChat(vault, project)?.ID).toBe(chat.ID);
});

it('承認できないとき: 編集中の project・読めない定刻・無い材料はエラーにし、提案は未決のまま残す', async () => {
  const { project } = await setupProject();
  const requestReply = aiProposes(project, [
    { kind: 'schedule', value: 'そのうち', userQuote: 'そのうち' },
    { kind: 'targetsAdd', value: ['2026-01-01-000000'], userQuote: 'そのうち' },
    { kind: 'purpose', value: '別の目的', userQuote: 'そのうち' },
  ]);
  const { chatId } = await runHarnessTurn({ vault, projectId: project.ID, userMessage: 'そのうち動かして', requestReply, now: NOW, aiWriteWaitMs: 0 });
  const chat = vault.GetThink(chatId)!;
  const [schedule, add, purpose] = readProjectEdits(chat);
  await expect(decideProjectEdit(vault, project, chat, schedule.id, 'approve')).rejects.toThrow('読み取れません');
  await expect(decideProjectEdit(vault, project, chat, add.id, 'approve')).rejects.toThrow('見つかりません');
  project.Content = `${project.Content}\n編集中`;
  await expect(decideProjectEdit(vault, project, chat, purpose.id, 'approve')).rejects.toThrow('保存してから');
  expect(pendingProjectEdits(chat)).toHaveLength(3);
  expect(describeProjectEdit(vault, { kind: 'schedule', value: '', userQuote: '', reason: '' })).toBe('定期実行をやめる');
});
