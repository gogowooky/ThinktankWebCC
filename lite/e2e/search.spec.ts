/**
 * lite/e2e/search.spec.ts
 * Think一覧の全文検索（コンテンツで絞り込み：Enter で確定）と種別ボタンを、本体と同じ欄で確かめる。
 */
import { expect, test, type Page } from '@playwright/test';

const SEED = [
  { id: '2026-12-01-090000', content: '会議メモ\n東京で打ち合わせ。りんごの件。', category: 'memo' },
  { id: '2026-12-02-090000', content: '売上表\n| 品目 | 数 |\n| りんご | 3 |', category: 'table' },
  { id: '2026-12-03-090000', content: '旅行の計画\n京都へ行く', category: 'memo' },
  { id: '2026-12-04-090000', content: '相談の記録\nみかんの話', category: 'chat' },
];

// 見本のホストは全件を同じ日時で作るので、並びは ID の順（本体と同じく更新の新しい順に並べたうえでの同順位）
const titles = (page: Page) => page.locator('.thoughts-list__title');
const contentInput = (page: Page) => page.getByPlaceholder('コンテンツで絞り込み');
const listRow = (page: Page, title: string) => page.locator('.thoughts-list__row', { hasText: title });
const editorLines = (page: Page) => page.locator('.lite-working-area .monaco-editor .view-lines');

let consoleErrors: string[] = [];

test.beforeEach(async ({ page }) => {
  consoleErrors = [];
  page.on('pageerror', (err) => consoleErrors.push(err.message));
  await page.addInitScript((seed) => {
    (window as unknown as { __ttLiteMockSeed: unknown }).__ttLiteMockSeed = seed;
  }, SEED);
  await page.goto('index.html');
  await page.getByLabel('ThinkファイルFolder のパス').fill('C:\\Thinktank\\mock');
  await page.getByRole('button', { name: '開く', exact: true }).click();
  await expect(titles(page)).toHaveCount(4);
});

test.afterEach(() => {
  expect(consoleErrors).toEqual([]);
});

test('本文の語で検索すると Enter で確定し、入力を変えると元の一覧に戻る', async ({ page }) => {
  await contentInput(page).fill('りんご');
  // 確定するまでは絞り込まない（本体と同じ）
  await expect(titles(page)).toHaveCount(4);
  await contentInput(page).press('Enter');
  await expect(titles(page)).toHaveText(['会議メモ', '売上表']);
  await expect(page.getByLabel('検索結果')).toContainText('2件');

  // 複数の語はすべてを含むもの（タイトルにある語でもよい）
  await contentInput(page).fill('りんご 会議');
  await expect(titles(page)).toHaveCount(4);
  await contentInput(page).press('Enter');
  await expect(titles(page)).toHaveText(['会議メモ']);

  await page.locator('.tt-search-bar .unified-filter-btn--clear').click();
  await expect(titles(page)).toHaveCount(4);
  await expect(page.getByLabel('検索結果')).toHaveCount(0);
});

test('本体と同じ書き方（type: / title:）で絞り込める', async ({ page }) => {
  await contentInput(page).fill('type:table');
  await contentInput(page).press('Enter');
  await expect(titles(page)).toHaveText(['売上表']);
  await contentInput(page).fill('title:旅行');
  await contentInput(page).press('Enter');
  await expect(titles(page)).toHaveText(['旅行の計画']);
});

test('書きかけの本文も検索の前に保存されて当たる', async ({ page }) => {
  await listRow(page, '旅行の計画').click();
  await expect(editorLines(page)).toContainText('京都へ行く');
  await editorLines(page).click();
  await page.keyboard.press('Control+End');
  await page.keyboard.type(' ぶどう狩り');
  await contentInput(page).fill('ぶどう');
  await contentInput(page).press('Enter');
  await expect(titles(page)).toHaveText(['旅行の計画']);
});

test('種別ボタンで一覧を絞り込み、検索結果にも効き、設定に残る', async ({ page }) => {
  const types = page.locator('.tt-search-bar__types');
  await types.getByRole('button', { name: 'テーブル' }).click();
  await expect(titles(page)).toHaveText(['会議メモ', '旅行の計画', '相談の記録']);
  await types.getByRole('button', { name: 'チャット' }).click();
  await expect(titles(page)).toHaveText(['会議メモ', '旅行の計画']);
  await expect(page.getByLabel('件数')).toHaveText('2/4');

  await contentInput(page).fill('りんご');
  await contentInput(page).press('Enter');
  await expect(titles(page)).toHaveText(['会議メモ']);

  // 全選択に戻す（右端のボタン）
  await types.getByRole('button', { name: '全種別を選択' }).click();
  await expect(titles(page)).toHaveText(['会議メモ', '売上表']);
  await types.getByRole('button', { name: '全種別をクリア' }).click();
  await expect(titles(page)).toHaveCount(0);

  await types.getByRole('button', { name: 'メモ' }).click();
  await expect.poll(() => page.evaluate(() => {
    const text = (window as unknown as { __ttLiteMock: { settingsText: string | null } }).__ttLiteMock.settingsText;
    return text ? (JSON.parse(text) as { visibleTypes: string[] }).visibleTypes : null;
  })).toEqual(['memo']);
});
