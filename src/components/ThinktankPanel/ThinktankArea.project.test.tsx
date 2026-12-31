// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
vi.mock('@tanstack/react-virtual', () => ({ useVirtualizer: ({ count }: { count: number }) => ({
  getTotalSize: () => count * 30,
  getVirtualItems: () => Array.from({ length: count }, (_, index) => ({ key: index, index, start: index * 30, size: 30 })),
  measure: () => {},
  measureElement: () => {},
  scrollToIndex: () => {},
}) }));
vi.mock('../Abstract/AbstractView', () => ({ AbstractView: () => null }));
vi.mock('../AiPanels/AiPanels', () => ({ AiViewPanel: () => null, AiChatPanel: () => null }));
import { ThinktankArea } from './ThinktankArea';
import { TTApplication } from '../../views/TTApplication';
import { TTThink } from '../../models/TTThink';
import type { ContentType } from '../../types';

let host: HTMLDivElement, root: ReturnType<typeof createRoot>;
const PROJECT = '2026-10-31-000001';
const CHILD = '2026-10-31-000002';
const MEMO_IN = '2026-10-31-000003';
const OTHER = '2026-10-31-000004';

function add(id: string, contentType: ContentType, content: string, metadata?: Record<string, unknown>) {
  const t = new TTThink(); t.ID = id; t.ContentType = contentType; t.Content = content;
  if (metadata) { t.Metadata = metadata; t.markMetadataSaved(); }
  t.markSaved();
  TTApplication.Instance.Models.Vault.AddItem(t);
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  host = document.createElement('div'); document.body.appendChild(host); root = createRoot(host);
  const vault = TTApplication.Instance.Models.Vault;
  vault.IsLoaded = true;
  vault.LoadError = null;
  add(PROJECT, 'project', `親P\n=\n# 対象\n[project:${CHILD}]\n[memo:${MEMO_IN}]`);
  add(CHILD, 'project', '子P\n=', { parentProjectid: PROJECT });
  add(MEMO_IN, 'memo', '配下メモ');
  add(OTHER, 'project', '無関係P\n=');
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); TTApplication.resetInstance(); vi.unstubAllGlobals(); });

const rowTexts = () => [...host.querySelectorAll('.thoughts-list__row')].map(r => r.textContent ?? '').join('|');

it('Think一覧でprojectを開くとプロジェクトにロードし、一覧はその配下だけになる', async () => {
  const app = TTApplication.Instance;
  await act(async () => root.render(<ThinktankArea app={app} layoutMode="sipoc" onLayoutModeChange={() => {}} onRefresh={() => {}} />));
  expect(rowTexts()).toContain('親P');
  expect(rowTexts()).toContain('無関係P');

  const row = [...host.querySelectorAll<HTMLElement>('.thoughts-list__row')].find(r => r.textContent?.includes('親P'))!;
  await act(async () => { row.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })); });
  expect(app.ThinktankPanel.ProjectID).toBe(PROJECT);
  expect(app.ThinktankPanel.ProjectView.ThinkID).toBe(PROJECT);

  // 種別は既定の project だけなので、配下の project（子P）だけが残る
  await vi.waitFor(() => expect(rowTexts()).toContain('子P'));
  expect(rowTexts()).not.toContain('無関係P');
  expect(rowTexts()).not.toContain('親P');

  // 種別に memo を足すと、配下のメモも出る
  await act(async () => host.querySelector<HTMLButtonElement>('.tt-search-bar__type-btn[aria-label="メモ"]')!.click());
  expect(rowTexts()).toContain('配下メモ');

  // ロードを外すと全体に戻る
  await act(async () => app.ThinktankPanel.ClearProject());
  await vi.waitFor(() => expect(rowTexts()).toContain('無関係P'));
});

it('parentProjectid を持つ子 project はツリー配下にのみ表示され、ルートには重複表示されない', async () => {
  const app = TTApplication.Instance;
  await act(async () => root.render(<ThinktankArea app={app} layoutMode="sipoc" onLayoutModeChange={() => {}} onRefresh={() => {}} />));
  // childProjectMap の非同期構築完了後、子P は親P の配下に1回だけ表示される
  await vi.waitFor(() => {
    const childRows = [...host.querySelectorAll('.thoughts-list__row')].filter(r => r.textContent?.includes('子P'));
    expect(childRows).toHaveLength(1);
    expect(childRows[0].getAttribute('style')).toContain('padding-left: 24px');
  });
  const parentRows = [...host.querySelectorAll('.thoughts-list__row')].filter(r => r.textContent?.includes('親P'));
  expect(parentRows).toHaveLength(1);
  expect(parentRows[0].getAttribute('style')).toContain('padding-left: 8px');
});

it('Think一覧のリボンにアイテム除外とアイテム削除の両方があり、project設定時に除外できる', async () => {
  const app = TTApplication.Instance;
  const projectThink = app.Models.Vault.GetThink(PROJECT)!;
  vi.spyOn(projectThink, 'SaveContent').mockResolvedValue(undefined);

  await act(async () => root.render(<ThinktankArea app={app} layoutMode="sipoc" onLayoutModeChange={() => {}} onRefresh={() => {}} />));

  const excludeBtn = () => host.querySelector<HTMLButtonElement>('button[aria-label="チェック中のアイテムをprojectから除外"]')!;
  const deleteBtn = () => host.querySelector<HTMLButtonElement>('button[aria-label="チェック中のアイテムを削除"]')!;
  expect(excludeBtn()).not.toBeNull();
  expect(deleteBtn()).not.toBeNull();

  // project無設定時はチェックしていても除外ボタンは無効、削除ボタンは有効
  await act(async () => app.ThinktankPanel.ToggleCheck(CHILD, true));
  expect(excludeBtn().disabled).toBe(true);
  expect(deleteBtn().disabled).toBe(false);

  // project設定時は除外ボタンが有効になり、クリックでprojectから除外される
  await act(async () => app.ThinktankPanel.OpenProject(PROJECT));
  await vi.waitFor(() => expect(rowTexts()).toContain('子P'));
  expect(excludeBtn().disabled).toBe(false);

  await act(async () => { excludeBtn().click(); });
  await vi.waitFor(() => expect(projectThink.Content).not.toContain(CHILD));
  expect(app.ThinktankPanel.CheckedThoughtIDs).toEqual([]);
});
