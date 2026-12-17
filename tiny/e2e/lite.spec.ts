/**
 * tiny/e2e/lite.spec.ts
 * 簡易版の基本操作（一覧から開く・編集して保存・リンクタグ・折り畳み・D&D・Markdown表示・新規と削除）を、
 * 利用者と同じ操作で確かめる。ホストはメモリ上の見本（src/lite/host/mockHost.ts）なので、
 * 保存の結果は window.__ttLiteMock から読む。
 */
import { expect, test, type Page } from './fixture';

const FIRST = '2026-12-01-090000';
const SECOND = '2026-12-02-100000';

interface MockSnapshot { files: Record<string, { md: string; support: string | null }>; trash: string[]; opened: string[] }

async function mockState(page: Page): Promise<MockSnapshot> {
  return page.evaluate(() => {
    const m = (window as unknown as { __ttLiteMock: {
      files: Map<string, { md: string; support: string | null }>; trash: Map<string, string>; opened: string[];
    } }).__ttLiteMock;
    return { files: Object.fromEntries(m.files), trash: [...m.trash.keys()], opened: [...m.opened] };
  });
}

const listRow = (page: Page, title: string) => page.locator('.thoughts-list__row', { hasText: title });
const paneTitle = (page: Page) => page.locator('.working-menu-ribbon__title');
const editorLines = (page: Page) => page.locator('.lite-working-area .monaco-editor .view-lines');

/** エディタの先頭から数えた行（0 始まり）の末尾に、カーソルを送る */
async function caretToLineEnd(page: Page, line: number) {
  await editorLines(page).click();
  await page.keyboard.press('Control+Home');
  for (let i = 0; i < line; i++) await page.keyboard.press('ArrowDown');
  await page.keyboard.press('End');
}

let consoleErrors: string[] = [];

test.beforeEach(async ({ page }) => {
  consoleErrors = [];
  page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
  page.on('pageerror', (err) => consoleErrors.push(err.message));
  await page.goto('index.html');
  // 初回は ThinkファイルFolder を選ぶ画面から始まる
  await page.getByLabel('ThinkファイルFolder のパス').fill('C:\\Thinktank\\mock');
  await page.getByRole('button', { name: '開く', exact: true }).click();
  await expect(page.locator('.thoughts-list__title')).toHaveText(['Thinktank Lite の使い方', '別のメモ']);
});

test.afterEach(() => {
  // CSP で Monaco の worker や style が止められていないこと（配布用ビルドで確かめる意味）
  expect(consoleErrors).toEqual([]);
});

test('一覧から開いて編集し、Ctrl+S で保存すると md に書かれ、一覧のタイトルも変わる', async ({ page }) => {
  await listRow(page, '別のメモ').click();
  await expect(paneTitle(page)).toHaveText('別のメモ');
  await expect(editorLines(page)).toContainText('本文です。');
  await expect(listRow(page, '別のメモ')).toHaveClass(/thoughts-list__row--working/);

  await editorLines(page).click();
  await page.keyboard.press('Control+Home');
  await page.keyboard.press('End');
  await page.keyboard.type('（改）');
  await expect(page.locator('.working-menu-ribbon__dirty')).toBeVisible();
  await page.keyboard.press('Control+s');
  await expect(page.locator('.working-menu-ribbon__dirty')).toHaveCount(0);

  const md = (await mockState(page)).files[SECOND].md;
  expect(md).toContain('title: 別のメモ（改）');
  expect(md).toContain('本文です。');
  await expect(listRow(page, '別のメモ（改）')).toHaveCount(1);
});

test('保存に失敗したら書きかけを残し、再保存できてから別のメモへ移る', async ({ page }) => {
  await listRow(page, '別のメモ').click();
  await caretToLineEnd(page, 1);
  await page.keyboard.insertText('書きかけ');
  // 開いた後でホストへの書き込みが失敗する状態を作る。
  await page.evaluate(() => { window.__ttLiteMock!.kind = 'backup'; });
  await listRow(page, 'Thinktank Lite の使い方').click();
  await expect(page.getByText(/保存できませんでした/)).toBeVisible();
  await expect(editorLines(page)).toContainText('書きかけ');
  await page.getByRole('button', { name: '閉じる', exact: true }).first().click();
  await expect(editorLines(page)).toContainText('書きかけ');
  await page.evaluate(() => { window.__ttLiteMock!.kind = 'local'; });
  await listRow(page, 'Thinktank Lite の使い方').click();
  await expect(paneTitle(page)).toHaveText('Thinktank Lite の使い方');
  expect((await mockState(page)).files[SECOND].md).toContain('書きかけ');
});

test('競合時は下書きを保持し、明示的に読み直したときだけ外部の版に戻る', async ({ page }) => {
  await listRow(page, '別のメモ').click();
  await caretToLineEnd(page, 1);
  await page.keyboard.insertText('下書き');
  await page.evaluate((id) => {
    const file = window.__ttLiteMock!.files.get(id)!;
    file.md = file.md.replace(/^updated_at:.*$/m, 'updated_at: 2099-01-01T00:00:00.000Z') + '\n外部で追記';
  }, SECOND);
  page.once('dialog', (d) => { void d.dismiss(); });
  await page.keyboard.press('Control+s');
  const reload = page.getByRole('button', { name: '保存せず読み直す' });
  await expect(reload).toBeVisible();
  await expect(editorLines(page)).toContainText('下書き');
  // エディタからフォーカスを外した際の自動保存も、外部の版を上書きしない。
  page.on('dialog', (d) => { void (d.message().includes('破棄して') ? d.accept() : d.dismiss()); });
  await reload.click();
  await expect(editorLines(page)).toContainText('外部で追記');
  await expect(editorLines(page)).not.toContainText('下書き');
  expect((await mockState(page)).files[SECOND].md).not.toContain('下書き');
});

test('Alt+Enter で [memo:ID] の Think を開き、戻るで元の Think に戻る', async ({ page }) => {
  await listRow(page, 'Thinktank Lite の使い方').click();
  await caretToLineEnd(page, 4);
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Alt+Enter');
  await expect(paneTitle(page)).toHaveText('別のメモ');
  // エディタにフォーカスがあるまま移っても、前の本文で開いた先を上書きしない
  await page.waitForTimeout(500);
  const state = await mockState(page);
  expect(state.files[SECOND].md).toContain('本文です。');
  expect(state.files[SECOND].md).not.toContain('# リンク');
  await page.getByRole('button', { name: '戻る' }).click();
  await expect(paneTitle(page)).toHaveText('Thinktank Lite の使い方');
});

test('URL の上で右クリックすると外部で開く', async ({ page }) => {
  await listRow(page, 'Thinktank Lite の使い方').click();
  const urlLine = editorLines(page).locator('.view-line', { hasText: 'https://example.com' });
  await urlLine.locator('span > span').last().click({ button: 'right' });
  await expect.poll(async () => (await mockState(page)).opened).toEqual(['https://example.com']);
});

test('見出しを畳んだ状態を support.json に残し、開き直すと畳んだまま表示する', async ({ page }) => {
  await listRow(page, 'Thinktank Lite の使い方').click();
  await expect(editorLines(page)).toContainText('左の一覧のタイトル');
  await caretToLineEnd(page, 1);
  await page.keyboard.press('Control+Shift+BracketLeft');
  await expect(editorLines(page)).not.toContainText('左の一覧のタイトル');
  await page.keyboard.press('Control+s');
  await expect.poll(async () => {
    const support = (await mockState(page)).files[FIRST].support;
    return support ? (JSON.parse(support) as { metadata?: { editor?: { closedHeadings?: string } } }).metadata?.editor?.closedHeadings : undefined;
  }).toBe('2');

  await listRow(page, '別のメモ').click();
  await expect(paneTitle(page)).toHaveText('別のメモ');
  await listRow(page, 'Thinktank Lite の使い方').click();
  await expect(editorLines(page)).toContainText('# リンク');
  await expect(editorLines(page)).not.toContainText('左の一覧のタイトル');
});

test('一覧の行をエディタへ D&D すると開き、Alt を押しながらだと参照タグを挿入する', async ({ page }) => {
  await listRow(page, 'Thinktank Lite の使い方').click();
  await listRow(page, '別のメモ').dragTo(editorLines(page));
  await expect(paneTitle(page)).toHaveText('別のメモ');

  await listRow(page, 'Thinktank Lite の使い方').click();
  await expect(paneTitle(page)).toHaveText('Thinktank Lite の使い方');
  await page.keyboard.down('Alt');
  // 2行目（「# 開く」の行）の右端あたりへ落とす
  await listRow(page, '別のメモ').dragTo(editorLines(page), { targetPosition: { x: 400, y: 30 } });
  await page.keyboard.up('Alt');
  await expect(paneTitle(page)).toHaveText(/Thinktank Lite の使い方$/);
  await expect(editorLines(page).locator('.view-line').nth(1)).toHaveText(`# 開く[memo:${SECOND}]`);
  await page.keyboard.press('Control+s');
  expect((await mockState(page)).files[FIRST].md).toContain(`# 開く[memo:${SECOND}]`);
  // 開いた先の Think は書き換わっていない（前のエディタの保存が別の Think に向かないこと）
  expect((await mockState(page)).files[SECOND].md).toContain('本文です。');
});

test('Markdown表示に切り替えると見出し・強調を整形して表示し、エディタに戻せる', async ({ page }) => {
  await listRow(page, '別のメモ').click();
  await page.getByRole('button', { name: 'Markdownで表示' }).click();
  const view = page.locator('.lite-markdown-view');
  await expect(view.locator('strong')).toHaveText('太字');
  await expect(view.locator('del, s')).toHaveText('取り消し');
  await page.getByRole('button', { name: 'テキストエディタで表示' }).click();
  await expect(editorLines(page)).toContainText('本文です。');
});

test('絞り込み・新しいメモ・削除（trash へ移す）', async ({ page }) => {
  await page.getByLabel('タイトル・ID で絞り込み').fill('別の');
  await expect(page.locator('.thoughts-list__title')).toHaveText(['別のメモ']);
  await page.getByLabel('絞り込みを消す').click();
  await expect(page.locator('.thoughts-list__title')).toHaveCount(2);

  await page.getByRole('button', { name: '新しいメモ' }).click();
  await expect(page.locator('.thoughts-list__row')).toHaveCount(3);
  await page.keyboard.type('三つ目のメモ\n本文');
  await page.keyboard.press('Control+s');
  await expect(listRow(page, '三つ目のメモ')).toHaveCount(1);

  page.once('dialog', (d) => { void d.accept(); });
  await page.getByRole('button', { name: '開いている Think を削除' }).click();
  await expect(listRow(page, '三つ目のメモ')).toHaveCount(0);
  const state = await mockState(page);
  expect(Object.keys(state.files)).toHaveLength(2);
  expect(state.trash.some((name) => /\.deleted-/.test(name))).toBe(true);
});
