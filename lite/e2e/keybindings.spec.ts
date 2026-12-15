/**
 * lite/e2e/keybindings.spec.ts
 * 簡易版のエディタで、本体と同じキー割り当て（docs/DefaultShortcut.md の TextEditor の行）が効くことを確かめる。
 */
import { expect, test, type Page } from '@playwright/test';

const FIRST = '2026-12-01-090000';

const listRow = (page: Page, title: string) => page.locator('.thoughts-list__row', { hasText: title });
const editorLines = (page: Page) => page.locator('.lite-working-area .monaco-editor .view-lines');
/** エディタの index 行目（0 始まり）。Monaco は表示用の行を DOM の並び順どおりに置かないので、中身から読む */
const lineText = (page: Page, index: number) => page.evaluate((i) => {
  const monaco = (window as unknown as { monaco: { editor: { getModels(): { getLineContent(n: number): string; isDisposed(): boolean }[] } } }).monaco;
  const model = monaco.editor.getModels().filter((m) => !m.isDisposed()).pop();
  return model ? model.getLineContent(i + 1) : '';
}, index);
const statusBar = (page: Page) => page.locator('.lite-status-bar');

async function mockMd(page: Page, id: string): Promise<string> {
  return page.evaluate((thinkId) => {
    const m = (window as unknown as { __ttLiteMock: { files: Map<string, { md: string }> } }).__ttLiteMock;
    return m.files.get(thinkId)?.md ?? '';
  }, id);
}

async function caretToTop(page: Page) {
  await editorLines(page).click();
  await page.keyboard.press('Control+Home');
}

let consoleErrors: string[] = [];

test.beforeEach(async ({ page }) => {
  consoleErrors = [];
  page.on('pageerror', (err) => consoleErrors.push(err.message));
  await page.goto('index.html');
  await page.getByLabel('ThinkファイルFolder のパス').fill('C:\\Thinktank\\mock');
  await page.getByRole('button', { name: '開く', exact: true }).click();
  await listRow(page, 'Thinktank Lite の使い方').click();
  await expect(editorLines(page)).toContainText('左の一覧のタイトル');
});

test.afterEach(() => {
  expect(consoleErrors).toEqual([]);
});

test('Ctrl+N で1行下、Ctrl+E で行末へ動き、Ctrl+Z で打った文字を戻す', async ({ page }) => {
  await caretToTop(page);
  await page.keyboard.press('Control+n');
  await page.keyboard.press('Control+e');
  await page.keyboard.type('★');
  await expect.poll(() => lineText(page, 1)).toBe('# 開く★');
  await page.keyboard.press('Control+z');
  await expect.poll(() => lineText(page, 1)).toBe('# 開く');
});

test('Alt+← で見出しを畳み、Alt+→ で開く', async ({ page }) => {
  await caretToTop(page);
  await page.keyboard.press('Control+n');
  await page.keyboard.press('Alt+ArrowLeft');
  await expect(editorLines(page)).not.toContainText('左の一覧のタイトル');
  await page.keyboard.press('Alt+ArrowRight');
  await expect(editorLines(page)).toContainText('左の一覧のタイトル');
});

test('Ctrl+/ で行頭に箇条書きの記号を付ける', async ({ page }) => {
  await caretToTop(page);
  await page.keyboard.press('Control+n');
  await page.keyboard.press('Control+n');
  await page.keyboard.press('Control+/');
  await expect.poll(() => lineText(page, 2)).toMatch(/^・\s*左の一覧のタイトル/);
});

test('Alt+T で日付を入れて ExDate に入り、Alt を押したまま Y で年を進め、離すと抜ける', async ({ page }) => {
  await caretToTop(page);
  await page.keyboard.press('Control+n');
  await page.keyboard.press('Control+e');
  await page.keyboard.press('Enter');
  await page.keyboard.down('Alt');
  await page.keyboard.press('t');
  await expect(statusBar(page)).toContainText('[ExDate]');
  const year = new Date().getFullYear();
  await expect.poll(() => lineText(page, 2)).toContain(`${year}年`);
  await page.keyboard.press('y');
  await page.keyboard.up('Alt');
  await expect(statusBar(page)).not.toContainText('[ExDate]');
  await expect.poll(() => lineText(page, 2)).toContain(`${year + 1}年`);
});

test('Alt+O の ExOpt で L を押すと行番号を出し、その設定を残す', async ({ page }) => {
  await caretToTop(page);
  await expect(page.locator('.lite-working-area .line-numbers')).toHaveCount(0);
  await page.keyboard.down('Alt');
  await page.keyboard.press('o');
  await expect(statusBar(page)).toContainText('[ExOpt]');
  await page.keyboard.press('l');
  await page.keyboard.up('Alt');
  await expect(page.locator('.lite-working-area .line-numbers').first()).toBeVisible();
  await expect.poll(() => page.evaluate(() => {
    const text = (window as unknown as { __ttLiteMock: { settingsText: string | null } }).__ttLiteMock.settingsText;
    return text ? (JSON.parse(text) as { editorOptions?: { lineNumbers?: boolean } }).editorOptions?.lineNumbers : undefined;
  })).toBe(true);
});

test('Ctrl+F は本体と同じく1ワード後へ動き、検索は Shift+Ctrl+F で出す', async ({ page }) => {
  await caretToTop(page);
  await page.keyboard.press('Control+f');
  await expect(page.locator('.lite-working-area .find-widget.visible')).toHaveCount(0);
  await page.keyboard.press('Control+Shift+F');
  await expect(page.locator('.lite-working-area .find-widget.visible')).toHaveCount(1);
});

test('Alt+Backspace で前に開いていた Think に戻る（本体のファイル履歴）', async ({ page }) => {
  await listRow(page, '別のメモ').click();
  await expect(editorLines(page)).toContainText('本文です。');
  await editorLines(page).click();
  await page.keyboard.press('Alt+Backspace');
  await expect(page.locator('.working-menu-ribbon__title')).toHaveText('Thinktank Lite の使い方');
  // キーで動いても本文は書き換わらない
  expect(await mockMd(page, FIRST)).toContain('# 開く');
});
