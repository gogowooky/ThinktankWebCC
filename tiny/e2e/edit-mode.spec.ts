import { test, expect } from './fixture';

test.beforeEach(async ({ page }) => {
  await page.goto('index.html');
  await page.getByLabel('ThinkファイルFolder のパス').fill('C:\\Thinktank\\mock');
  await page.getByRole('button', { name: '開く', exact: true }).click();
  await expect(page.locator('.thoughts-list__row')).toHaveCount(2);
});

test('文書タブは切替前に保存し、エディタを1つだけ保つ', async ({ page }) => {
  const rows = page.locator('.thoughts-list__row');
  await rows.last().click();
  await page.locator('.monaco-editor .view-lines').click();
  await page.keyboard.press('Control+End');
  await page.keyboard.insertText('タブ切替の前');
  await page.locator('.thoughts-list__row', { hasText: '使い方' }).click();
  await expect(page.getByRole('tab')).toHaveCount(2);
  await page.getByRole('tab', { name: '別のメモ' }).click();
  await expect(page.locator('.monaco-editor .view-lines')).toContainText('タブ切替の前');
  await expect(page.locator('.lite-text-editor')).toHaveCount(1);
  await expect(page.locator('.lite-stats')).toContainText('文字');
  await page.keyboard.press('Control+Tab');
  await expect(page.locator('.working-menu-ribbon__title')).toContainText('使い方');
  await page.keyboard.press('Control+w');
  await expect(page.getByRole('tablist')).toHaveCount(0);
  await expect(page.locator('.working-menu-ribbon__title')).toHaveText('別のメモ');
});

test('列設定、日付、チェック絞り込みは追加の一覧読込なしで動く', async ({ page }) => {
  const titles = page.locator('.thoughts-list__title');
  await page.getByLabel('表示項目とソート').click();
  await page.getByLabel('作成日(ID)の降順').check();
  await page.getByLabel('種別を表示').check();
  await page.keyboard.press('Escape');
  await expect(titles.first()).toHaveText('別のメモ');
  await expect(page.locator('.thoughts-list__cell').first()).toHaveText('memo');
  await page.getByLabel('作成日(ID)', { exact: true }).fill('2026-12-01');
  await expect(titles).toHaveCount(1);
  await page.locator('.thoughts-list__check').check();
  await page.getByLabel('作成日(ID)', { exact: true }).fill('');
  await page.getByLabel('チェック済みのみ表示').click();
  await expect(titles).toHaveCount(1);
  await page.getByLabel('全チェックをクリア').click();
  await expect(titles).toHaveCount(2);
  await page.getByLabel('フィルター選択').click();
  await page.locator('.col-sort-dialog').getByLabel('更新日').uncheck();
  await page.keyboard.press('Escape');
  await expect(page.getByLabel('更新日', { exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => window.__ttLiteMock!.listCalls.length)).toBe(1);
  await expect.poll(() => page.evaluate(() => JSON.parse(window.__ttLiteMock!.settingsText ?? '{}').listOptions?.sort.field)).toBe('ID');
});

test('右クリック、キーボードでの選択とフォーカス、設定パネル', async ({ page }) => {
  await page.locator('.thoughts-list__row').first().click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'チェックする' }).click();
  await expect(page.locator('.thoughts-list__check:checked')).toHaveCount(1);
  await page.locator('.thoughts-list').focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Space');
  await expect(page.locator('.thoughts-list__check:checked')).toHaveCount(2);
  await page.keyboard.press('Enter');
  await expect(page.locator('.working-menu-ribbon__title')).toHaveText('別のメモ');
  await page.getByRole('button', { name: 'TextEditor設定' }).click();
  await page.getByLabel('行番号').check();
  await expect(page.locator('.monaco-editor .line-numbers').first()).toBeVisible();
  await page.getByRole('button', { name: 'TextEditor設定' }).click();
  await page.locator('.monaco-editor .view-lines').click();
  await expect(page.locator('body')).toHaveAttribute('data-focus-column', 'Working');
  await page.getByRole('button', { name: '一覧を検索' }).click();
  await expect(page.getByLabel('タイトル・ID で絞り込み')).toBeFocused();
  await expect(page.locator('body')).toHaveAttribute('data-focus-column', 'Thinktank');
});
