// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';
const storage = vi.hoisted(() => {
  let n = 0;
  return {
    supportsSnapshots: false,
    save: vi.fn(async () => ({ updatedAt: `2026-12-06T00:${String(Math.floor(++n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}Z` })),
    updateMetadata: vi.fn(async (_id: string, patch: Record<string, unknown>) => ({ updatedAt: '2026-12-06T01:00:00Z', metadata: patch })),
    delete: vi.fn(async () => undefined),
    getRecord: vi.fn(async () => null),
  };
});
vi.mock('../storage/StorageManager', () => ({ StorageManager: { instance: storage } }));
vi.mock('../../services/storage/StorageManager', () => ({ StorageManager: { instance: storage } }));
import { TTVault } from '../../models/TTVault';
import {
  PARENT_PROJECT_ID_KEY, isHarnessProject, parseProject, readProjectSectionText, readProjectSettingsText, readProjectStatus,
} from '../../utils/thinkFormat';
import {
  closeIntake, findOpenIntakeChat, readIntakeMark, readProjectDraft, runIntakeTurn, type ProjectDraft,
} from './harnessIntake';
import { checkProjectDraft, createProjectFromDraft, firstRequestOf } from './harnessIntakeCreate';
import { ensureHarnessChat, findHarnessChat } from './harnessChat';
import { findRootProject } from './harnessRoot';
import { readReceiptChoices } from './harnessReceipt';
import type { HarnessAiResponse } from './harnessRun';

let vault: TTVault;
beforeEach(() => { vi.clearAllMocks(); vault = new TTVault('vault'); });

const DRAFT: ProjectDraft = {
  title: '防災訓練のお知らせ', outlook: 'アクション', purpose: '回覧板のお知らせを作る', doneCriteria: '400〜600字で必要事項がそろう',
  approach: '要項メモを使う', conditions: ['個人の電話番号は書かない'], targets: [], schedule: '毎日 08:00', firstRequest: 'お知らせを書いて',
};

function reply(json: Record<string, unknown>, text = '承知しました。') {
  return vi.fn(async (): Promise<HarnessAiResponse> => ({
    reply: text, modelLabel: 'claude-opus', rawText: JSON.stringify({ reply: text, ...json }),
  }));
}

it('相談: 読むだけの依頼で AI に聞き、聞きたいことと選択肢を chat に残す', async () => {
  const existing = await vault.CreateProject('既存の仕事');
  const requestReply = reply({ intake: { question: '雨の日はどうしますか', choices: ['中止', '延期'] } });
  const result = await runIntakeTurn({ vault, userMessage: '回覧板のお知らせを作りたい', requestReply, cliName: 'claude' });

  const payload = (requestReply.mock.calls[0] as unknown as [Record<string, unknown>])[0];
  expect(payload.harness).toEqual({ writableIds: [], allowCreate: false });
  expect(payload.cliName).toBe('claude');
  const message = String(payload.userMessage);
  expect(message).toContain('回覧板のお知らせを作りたい');
  expect(message).toContain(`[project:${existing.ID}] 既存の仕事`);
  expect(message).toContain('"projectDraft"');

  expect(result.draft).toBeNull();
  expect(result.choices).toEqual(['中止', '延期']);
  expect(findOpenIntakeChat(vault)?.ID).toBe(result.chat.ID);
  expect(result.chat.Content).toContain('## 回覧板のお知らせを作りたい');
  expect(readReceiptChoices(result.chat.Content)).toEqual(['中止', '延期']);
});

it('相談: 案が返れば chat の metadata に残し、次の相談では同じ chat と前回の案を使う', async () => {
  const first = await runIntakeTurn({ vault, userMessage: '始めたい', requestReply: reply({ projectDraft: DRAFT }) });
  expect(first.draft).toMatchObject({ title: '防災訓練のお知らせ', conditions: ['個人の電話番号は書かない'] });
  expect(readIntakeMark(first.chat)).toMatchObject({ state: 'open', draft: { title: '防災訓練のお知らせ' } });
  expect(first.chat.Content).toContain('「この内容で始める」');

  const second = reply({});
  const next = await runIntakeTurn({ vault, userMessage: '期限を足して', requestReply: second });
  expect(next.chat.ID).toBe(first.chat.ID);
  expect(String((second.mock.calls[0] as unknown as [Record<string, unknown>])[0].userMessage)).toContain('# 前回出した案');

  await closeIntake(vault, next.chat);
  expect(findOpenIntakeChat(vault)).toBeNull();
});

it('案の読み取り: 題名・目的・完了条件が無ければ案にしない。守ることは文字列でも読む', () => {
  expect(readProjectDraft(JSON.stringify({ projectDraft: { title: 'x', purpose: 'y' } }))).toBeNull();
  expect(readProjectDraft(JSON.stringify({ projectDraft: { title: 'x', purpose: 'y', doneCriteria: 'z', conditions: '- a\n- b' } })))
    .toEqual({ title: 'x', purpose: 'y', doneCriteria: 'z', conditions: ['a', 'b'], targets: [] });
  expect(readProjectDraft('（JSON なし）')).toBeNull();
});

it('案の確認: 無い材料・材料にできない種別・読めない定刻・候補に無い見通しは外して知らせる', async () => {
  const memo = await vault.CreateBlankThink('memo', '要項メモ');
  const other = await vault.CreateProject('別の仕事');
  const checked = checkProjectDraft(vault, {
    ...DRAFT, outlook: '大きめ', schedule: 'そのうち', targets: [memo.ID, other.ID, '2026-01-01-000000'],
  });
  expect(checked.draft.targets).toEqual([memo.ID]);
  expect(checked.draft.outlook).toBeUndefined();
  expect(checked.draft.schedule).toBeUndefined();
  expect(checked.notices).toHaveLength(4);
});

it('作成: root の下に project を作って見出しへ書き分け、相談の chat をその project の chat として引き継ぐ', async () => {
  const memo = await vault.CreateBlankThink('memo', '要項メモ');
  const { chat } = await runIntakeTurn({ vault, userMessage: '始めたい', requestReply: reply({ projectDraft: DRAFT }) });
  const project = await createProjectFromDraft(vault, chat, { ...DRAFT, targets: [memo.ID] });

  const content = project.Content;
  expect(parseProject(content).title).toBe('防災訓練のお知らせ');
  expect(readProjectStatus(content)).toMatchObject({ outlook: 'アクション', state: '未着手' });
  expect(readProjectSectionText(content, '規約')).toBe('目的: 回覧板のお知らせを作る\n完了条件: 400〜600字で必要事項がそろう\n進め方: 要項メモを使う');
  expect(readProjectSectionText(content, '条件')).toBe('- 個人の電話番号は書かない');
  expect(readProjectSettingsText(content)).toBe('定刻: 毎日 08:00');
  expect(parseProject(content).ids).toContain(memo.ID);
  expect(isHarnessProject(content)).toBe(true);

  const root = findRootProject(vault)!;
  expect(parseProject(root.Content).ids).toContain(project.ID);
  expect(project.Metadata[PARENT_PROJECT_ID_KEY]).toBe(root.ID);

  expect(chat.Name).toBe('防災訓練のお知らせ｜chat');
  expect(readIntakeMark(chat)).toMatchObject({ state: 'created', projectId: project.ID });
  expect(findOpenIntakeChat(vault)).toBeNull();
  expect(findHarnessChat(vault, project)?.ID).toBe(chat.ID);
  expect((await ensureHarnessChat(vault, project)).ID).toBe(chat.ID);
  expect(firstRequestOf(DRAFT)).toBe('お知らせを書いて');
  expect(firstRequestOf({ ...DRAFT, firstRequest: undefined })).toBe('「防災訓練のお知らせ」を始めてください。');
});
