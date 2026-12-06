// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { AiChatPanel } from './AiChatPanel';
import { TTVault } from '../../models/TTVault';
import { TTThink } from '../../models/TTThink';
import { TTApplication } from '../../views/TTApplication';
import { TTUIStateManager } from '../../views/TTUIStateManager';
import { StorageManager } from '../../services/storage/StorageManager';
import { PROJECT_EDITS_KEY, readProjectEdits } from '../../services/harness/harnessProjectEdits';
import { readProjectSectionText } from '../../utils/thinkFormat';

let host: HTMLDivElement, root: ReturnType<typeof createRoot>, vault: TTVault;
const PROJECT = '2026-12-06-000001';
const CHAT = '2026-12-06-000002';

function add(id: string, contentType: TTThink['ContentType'], content: string, metadata: Record<string, unknown> = {}) {
  const t = new TTThink(); t.ID = id; t.ContentType = contentType; t.Content = content; t.Metadata = metadata;
  t.markSaved(); t.markMetadataSaved(); vault.AddItem(t);
  return t;
}

const edit = (id: string, kind: string, value: string) => ({
  id, kind, value, userQuote: '600字まで', reason: '', projectId: PROJECT, runId: 'r1', createdAt: '2026-12-06T00:00:00Z', status: 'pending',
});

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  let n = 0;
  vi.spyOn(StorageManager.instance, 'save').mockImplementation(async () => ({ updatedAt: `2026-12-06T00:00:${String(++n % 60).padStart(2, '0')}Z` }) as never);
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
  const app = TTApplication.Instance;
  TTUIStateManager.instance.init(app);
  vault = app.Models.Vault;
});
afterEach(async () => {
  await act(async () => root.unmount()); host.remove();
  TTApplication.resetInstance(); vi.restoreAllMocks(); vi.unstubAllGlobals();
});

it('project の変更の提案を出し、承認すると projectファイルに反映して一覧から消す。見送りは反映しない', async () => {
  const project = add(PROJECT, 'project', `お知らせ\n=\n# 状態\n待機\n# 規約\n目的: お知らせを作る\n完了条件: 400字\n# AIView\n[chat:${CHAT}]`);
  const chat = add(CHAT, 'chat', 'お知らせ｜chat\n## 始めて\n---\nAI\nはい', {
    harnessChat: { projectId: PROJECT },
    [PROJECT_EDITS_KEY]: [edit('r1-e1', 'doneCriteria', '600字以内'), edit('r1-e2', 'title', '別の名前')],
  });
  TTApplication.Instance.SeedsPanel.OpenProject(PROJECT);
  await act(async () => root.render(<AiChatPanel panelKey="seeds" />));

  const box = host.querySelector('.ai-chat__project-edits')!;
  expect(box.textContent).toContain('project の変更の提案');
  expect(box.textContent).toContain('できあがりの目安を「600字以内」にする');
  expect(box.textContent).toContain('本人の発言:「600字まで」');

  const buttons = () => [...host.querySelectorAll<HTMLButtonElement>('.ai-chat__project-edits button')];
  await act(async () => { buttons().find(b => b.textContent === '承認')!.click(); });
  await vi.waitFor(() => expect(readProjectSectionText(project.Content, '規約')).toContain('完了条件: 600字以内'));
  await vi.waitFor(() => expect(host.textContent).not.toContain('できあがりの目安を「600字以内」にする（'));

  await act(async () => { buttons().find(b => b.textContent === '見送る')!.click(); });
  await vi.waitFor(() => expect(host.querySelector('.ai-chat__project-edits')).toBeNull());
  expect(project.Content.split('\n')[0]).toBe('お知らせ');
  expect(readProjectEdits(chat).map(e => e.status)).toEqual(['approved', 'rejected']);
});
