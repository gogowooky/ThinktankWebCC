/**
 * lite/e2e/cursor.spec.ts
 * 本体から取り入れたカーソル位置の操作（タグのメニュー・検索タグ・linkタグのドロップ）、
 * Highlighter と色設定メモが、簡易版の画面で本体と同じ割り当てで動くことを確かめる。
 */
import { expect, test, type Page } from './fixture';

const FIRST = '2026-12-01-090000';

const listRow = (page: Page, title: string) => page.locator('.thoughts-list__row', { hasText: title });
const editorLines = (page: Page) => page.locator('.lite-working-area .monaco-editor .view-lines');
const highlighterInput = (page: Page) => page.getByRole('textbox', { name: 'Highlighter', exact: true });

/** Monaco は表示用の行を DOM の並び順どおりに置かないので、中身はモデルから読む */
const lineText = (page: Page, index: number) => page.evaluate((i) => {
  const monaco = (window as unknown as { monaco: { editor: { getModels(): { getLineContent(n: number): string; isDisposed(): boolean }[] } } }).monaco;
  const model = monaco.editor.getModels().filter((m) => !m.isDisposed()).pop();
  return model ? model.getLineContent(i + 1) : '';
}, index);

interface MockView { opened: string[]; files: { id: string; md: string; support: string | null }[] }
const mockView = (page: Page) => page.evaluate((): MockView => {
  const m = (window as unknown as { __ttLiteMock: { opened: string[]; files: Map<string, { md: string; support: string | null }> } }).__ttLiteMock;
  return { opened: [...m.opened], files: [...m.files].map(([id, f]) => ({ id, md: f.md, support: f.support })) };
});

/** index 行目（0 始まり）の行末から left 文字戻った位置へカーソルを置く */
async function caretAt(page: Page, index: number, left = 0) {
  await editorLines(page).click();
  await page.keyboard.press('Control+Home');
  for (let i = 0; i < index; i++) await page.keyboard.press('Control+n');
  await page.keyboard.press('Control+e');
  for (let i = 0; i < left; i++) await page.keyboard.press('ArrowLeft');
}

async function openFolder(page: Page) {
  await page.getByLabel('ThinkファイルFolder のパス').fill('C:\\Thinktank\\mock');
  await page.getByRole('button', { name: '開く', exact: true }).click();
  await listRow(page, 'Thinktank Lite の使い方').click();
  await expect(editorLines(page)).toContainText('左の一覧のタイトル');
}

let consoleErrors: string[] = [];

test.beforeEach(async ({ page }) => {
  consoleErrors = [];
  page.on('pageerror', (err) => consoleErrors.push(err.message));
  await page.goto('index.html');
  await openFolder(page);
});

test.afterEach(() => {
  expect(consoleErrors).toEqual([]);
});

test('Highlighter 欄に入れた語がエディタで強調され、Alt+H で選択した語を足せる', async ({ page }) => {
  await highlighterInput(page).fill('タイトル');
  await expect(page.locator('.lite-working-area .custom-highlight-g1').first()).toBeVisible();

  await caretAt(page, 3);
  await page.keyboard.press('Shift+Home');
  await page.keyboard.press('Alt+h');
  await expect(highlighterInput(page)).toHaveValue('タイトル,# リンク');
  await expect(page.locator('.lite-working-area .custom-highlight-g2').first()).toBeVisible();

  await page.keyboard.press('Alt+x');
  await expect(highlighterInput(page)).toBeFocused();
});

test('右クリックで検索タグを既定のブラウザで開く', async ({ page }) => {
  await caretAt(page, 5);
  await page.keyboard.press('Enter');
  await page.keyboard.type('[Google:ThinktankLite');
  await expect.poll(() => lineText(page, 6)).toMatch(/^\[Google:ThinktankLite\]?$/);
  if (!(await lineText(page, 6)).endsWith(']')) await page.keyboard.type(']');

  await page.locator('.lite-working-area .view-line span', { hasText: 'ThinktankLite' }).last().click({ button: 'right' });
  await expect.poll(async () => (await mockView(page)).opened.join('\n')).toContain('google.com/search?q=ThinktankLite');
});

test('Shift+Alt+Enter のメニューで、カーソル位置のタグを外す', async ({ page }) => {
  await caretAt(page, 4, 2);
  await page.keyboard.press('Shift+Alt+Enter');
  await expect(page.locator('.tt-menu-panel')).toBeVisible();
  await page.locator('.tt-menu-row', { hasText: 'タグを除く' }).click();
  await expect(page.locator('.tt-menu-panel')).toHaveCount(0);
  await expect.poll(() => lineText(page, 4)).not.toContain('[memo:');
  expect(await lineText(page, 4)).toContain('2026-12-02-100000');
});

test('Alt を押しながらファイルをドロップすると、link ファイルを作って、それを指すタグを入れる', async ({ page }) => {
  await page.evaluate(() => {
    (window as unknown as { __ttLiteMock: { nextDroppedPaths: string[] } }).__ttLiteMock.nextDroppedPaths = ['C:\\Docs\\報告書.pdf'];
  });
  const box = await editorLines(page).boundingBox();
  if (!box) throw new Error('editor not visible');
  await editorLines(page).evaluate((el, at) => {
    const dt = new DataTransfer();
    dt.items.add(new File(['x'], '報告書.pdf'));
    for (const type of ['dragenter', 'dragover', 'drop']) {
      el.dispatchEvent(new DragEvent(type, { dataTransfer: dt, bubbles: true, cancelable: true, clientX: at.x, clientY: at.y, altKey: true }));
    }
  }, { x: box.x + 5, y: box.y + box.height - 5 });

  await expect.poll(async () => (await mockView(page)).files.filter((f) => f.id !== FIRST && f.support?.includes('linkTarget')).length).toBe(1);
  const view = await mockView(page);
  const link = view.files.find((f) => f.support?.includes('linkTarget'));
  expect(link?.support).toContain('報告書.pdf');
  await expect(editorLines(page)).toContainText(`[file:${link?.id}] 報告書.pdf`);
});

test('ThinktankColorBinding メモの色がパネルに効く', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __ttLiteMockSeed: { id: string; content: string }[] }).__ttLiteMockSeed = [
      { id: '2026-12-01-090000', content: 'Thinktank Lite の使い方\n# 開く\n左の一覧のタイトルをクリックすると、右のエディタで開きます。' },
      { id: '2026-12-03-080000', content: 'ThinktankColorBinding\nWorking.Theme, #123456, #abcdef, undefined' },
    ];
  });
  await page.reload();
  await openFolder(page);
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--working-base').trim()))
    .toBe('#123456');
});
