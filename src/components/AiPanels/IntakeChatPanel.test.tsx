// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
const start = vi.hoisted(() => vi.fn(async () => true));
vi.mock('../../services/harness/harnessLoop', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../services/harness/harnessLoop')>();
  original.HarnessLoop.start = start as unknown as typeof original.HarnessLoop.start;
  return original;
});
import { AiChatPanel } from './AiChatPanel';
import { resetIntakeState } from './IntakeChatPanel';
import { TTVault } from '../../models/TTVault';
import { TTApplication } from '../../views/TTApplication';
import { TTUIStateManager } from '../../views/TTUIStateManager';
import { StorageManager } from '../../services/storage/StorageManager';
import { findOpenIntakeChat } from '../../services/harness/harnessIntake';
import { parseProject, readProjectSectionText } from '../../utils/thinkFormat';

let host: HTMLDivElement, root: ReturnType<typeof createRoot>, vault: TTVault;
const conversation = vi.fn();

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  let n = 0;
  vi.spyOn(StorageManager.instance, 'save').mockImplementation(async () => ({ updatedAt: `2026-12-06T00:00:${String(++n % 60).padStart(2, '0')}Z` }) as never);
  vi.spyOn(StorageManager.instance, 'updateMetadata').mockImplementation(async (_id, patch) => ({ metadata: patch }) as never);
  window.electronAPI = { ai: { conversation } } as unknown as typeof window.electronAPI;
  conversation.mockReset(); start.mockClear(); resetIntakeState();
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
  const app = TTApplication.Instance;
  TTUIStateManager.instance.init(app);
  vault = app.Models.Vault;
});
afterEach(async () => {
  await act(async () => root.unmount()); host.remove();
  delete (window as { electronAPI?: unknown }).electronAPI;
  TTApplication.resetInstance(); vi.restoreAllMocks(); vi.unstubAllGlobals();
});

async function say(text: string) {
  const textarea = host.querySelector('textarea')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(textarea, text);
    textarea.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () => {
    textarea.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Enter' }));
  });
}

const aiReply = (json: Record<string, unknown>, reply: string) =>
  ({ reply, modelLabel: 'claude-opus', rawText: JSON.stringify({ reply, ...json }) });

it('project が無ければ相談になり、聞き取りの選択肢・案のカードを経て、project を作ってハーネスを始める', async () => {
  await act(async () => root.render(<AiChatPanel panelKey="seeds" />));
  expect(host.textContent).toContain('新しい相談');
  expect(host.textContent).toContain('AI に任せたいことを、ふだんの言葉で書いてください。');

  conversation.mockResolvedValueOnce(aiReply({ intake: { question: '雨の日はどうしますか', choices: ['中止', '延期'] } }, '確認させてください。'));
  await say('回覧板のお知らせを作りたい');
  await vi.waitFor(() => expect(host.querySelectorAll('.ai-chat__choice')).toHaveLength(2));
  expect((conversation.mock.calls[0] as unknown as [Record<string, unknown>])[0].harness).toEqual({ writableIds: [], allowCreate: false });
  expect(host.textContent).not.toContain('この内容で始める');

  conversation.mockResolvedValueOnce(aiReply({ projectDraft: {
    title: '防災訓練のお知らせ', purpose: '回覧板のお知らせを作る', doneCriteria: '必要事項がそろう',
    conditions: ['電話番号は書かない'], firstRequest: 'お知らせを書いて',
  } }, '案を作りました。'));
  await act(async () => { host.querySelectorAll<HTMLButtonElement>('.ai-chat__choice')[0].click(); });
  await vi.waitFor(() => expect(host.textContent).toContain('この内容で始める'));
  expect(String((conversation.mock.calls[1] as unknown as [Record<string, unknown>])[0].userMessage)).toContain('# 今回の利用者の発言\n中止');
  const card = host.querySelector('.intake__card')!;
  expect(card.textContent).toContain('やりたいこと回覧板のお知らせを作る');
  expect(card.textContent).toContain('守ること電話番号は書かない');
  expect(card.textContent).toContain('最初に頼むことお知らせを書いて');

  const chat = findOpenIntakeChat(vault)!;
  await act(async () => { host.querySelector<HTMLButtonElement>('.intake__start')!.click(); });
  await vi.waitFor(() => expect(start).toHaveBeenCalled());
  const projectId = TTApplication.Instance.SeedsPanel.ProjectID;
  const project = vault.GetThink(projectId)!;
  expect(parseProject(project.Content).title).toBe('防災訓練のお知らせ');
  expect(readProjectSectionText(project.Content, '規約')).toContain('目的: 回覧板のお知らせを作る');
  expect(parseProject(project.Content).aiDiscussionIds).toEqual([chat.ID]);
  expect(start).toHaveBeenCalledWith(vault, projectId, expect.objectContaining({ userMessage: 'お知らせを書いて', trigger: 'chat', panelRole: 'Seeds' }));
  expect(findOpenIntakeChat(vault)).toBeNull();
});

it('AI に相談できなかったときは、エラーを出して書いた文を入力欄に戻す', async () => {
  await act(async () => root.render(<AiChatPanel panelKey="seeds" />));
  conversation.mockRejectedValueOnce(new Error('AI CLI が見つかりません'));
  await say('お知らせを作りたい');
  await vi.waitFor(() => expect(host.textContent).toContain('AI に相談できませんでした'));
  expect(host.querySelector('textarea')!.value).toBe('お知らせを作りたい');
});
