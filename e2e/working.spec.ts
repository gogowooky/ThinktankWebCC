/**
 * e2e/working.spec.ts
 * Think 一覧と WorkingPanel の基本操作（開く・D&D で Pane を追加・Pane の入れ替え・編集の保存）。
 * 分割などで内部を組み替えても、利用者から見た動きが変わっていないことを確かめる。
 */
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { launchApp, showMemosInThinktankList, type LaunchedApp } from './helpers/app';

const FIRST = { thinkid: '2026-11-28-120000', content: '最初のメモ\n本文の1行目\n## 見出しE2E\n- 箇条書きE2E' };
const SECOND = { thinkid: '2026-11-28-120100', content: '二つ目のメモ\n本文' };

let t: LaunchedApp;

test.beforeEach(async () => {
  t = await launchApp([FIRST, SECOND]);
  await showMemosInThinktankList(t.win);
});

test.afterEach(async () => {
  await t.close();
});

const listRow = (title: string) => t.win.locator('.thinktank-panel .thoughts-list__row', { hasText: title });
const paneTitles = () => t.win.locator('.working-menu-ribbon__title');

test('一覧に Think が出て、ダブルクリックで Working に開く', async () => {
  await expect(t.win.locator('.thinktank-panel .thoughts-list__title')).toHaveText(['二つ目のメモ', '最初のメモ']);
  await listRow('最初のメモ').dblclick();
  await expect(paneTitles()).toHaveText(['最初のメモ']);
  await expect(t.win.locator('.working-area .monaco-editor .view-lines')).toContainText('本文の1行目');
});

test('一覧の Think を Working の右端へ D&D すると、追加位置のゴーストを出してから右に Pane を足す', async () => {
  await listRow('最初のメモ').dblclick();
  await expect(paneTitles()).toHaveText(['最初のメモ']);

  const body = (await t.win.locator('.ContentsArea').boundingBox())!;
  const src = (await listRow('二つ目のメモ').boundingBox())!;
  const target = { x: body.x + body.width - 8, y: body.y + body.height / 2 };
  await t.win.mouse.move(src.x + src.width / 2, src.y + src.height / 2);
  await t.win.mouse.down();
  await t.win.mouse.move(target.x - 60, target.y, { steps: 8 });
  await t.win.mouse.move(target.x, target.y, { steps: 8 });
  await expect(t.win.locator('.working-panel__drop-overlay--added')).toBeVisible();
  await t.win.mouse.up();

  await expect(paneTitles()).toHaveText(['最初のメモ', '二つ目のメモ']);
  await expect(t.win.locator('.working-panel__drop-overlay')).toHaveCount(0);
});

test('Pane のタイトルをもう一方の Pane のタイトルへドラッグすると、2つの Pane が入れ替わる', async () => {
  await listRow('最初のメモ').dblclick();
  await expect(paneTitles()).toHaveText(['最初のメモ']);
  // 2つ目は設定エリアの「右に追加」と同じく、D&D で右端へ足す
  const body = (await t.win.locator('.ContentsArea').boundingBox())!;
  const src = (await listRow('二つ目のメモ').boundingBox())!;
  await t.win.mouse.move(src.x + src.width / 2, src.y + src.height / 2);
  await t.win.mouse.down();
  await t.win.mouse.move(body.x + body.width - 8, body.y + body.height / 2, { steps: 10 });
  await t.win.mouse.up();
  await expect(paneTitles()).toHaveText(['最初のメモ', '二つ目のメモ']);

  const handle = (await t.win.locator('.working-menu-ribbon__drag').nth(0).boundingBox())!;
  const otherTitle = (await paneTitles().nth(1).boundingBox())!;
  await t.win.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await t.win.mouse.down();
  await t.win.mouse.move(otherTitle.x + otherTitle.width / 2, otherTitle.y + otherTitle.height / 2, { steps: 10 });
  await expect(t.win.locator('.working-panel__drop-overlay--divided')).toBeVisible();
  await expect(t.win.locator('.working-drag-ghost')).toContainText('最初のメモ');
  await t.win.mouse.up();

  await expect(paneTitles()).toHaveText(['二つ目のメモ', '最初のメモ']);
  await expect(t.win.locator('.working-panel__drop-overlay, .working-drag-ghost')).toHaveCount(0);
});

test('エディタで書き足した内容が、ThinkファイルFolder の .md に保存される', async () => {
  await listRow('最初のメモ').dblclick();
  const lines = t.win.locator('.working-area .monaco-editor .view-lines');
  await expect(lines).toContainText('本文の1行目');
  // 2行目の末尾に書き足す
  await t.win.locator('.working-area .monaco-editor .view-line', { hasText: '本文の1行目' }).click();
  await t.win.keyboard.press('End');
  await t.win.keyboard.type(' 追記E2E');
  await expect(lines).toContainText('本文の1行目 追記E2E');

  // 保存待ちの内容を書き出す（アプリを閉じるときの「保存して終了」と同じ処理）
  await t.win.evaluate(() => window.__ttFlushAllSaves?.());
  await expect.poll(() => readFileSync(join(t.thinksDir, `${FIRST.thinkid}.md`), 'utf8')).toContain('本文の1行目 追記E2E');
});

test('Markdown 表示に切り替えると、Markdown を描画する（表示部品は切り替えたときに読み込む）', async () => {
  await listRow('最初のメモ').dblclick();
  await expect(t.win.locator('.working-area .monaco-editor .view-lines')).toContainText('本文の1行目');
  await t.win.locator('.working-menu-ribbon__media-btn[data-tip="Markdown"]').click();
  await expect(t.win.locator('.working-area h2', { hasText: '見出しE2E' })).toBeVisible();
  await expect(t.win.locator('.working-area li', { hasText: '箇条書きE2E' })).toBeVisible();
});
