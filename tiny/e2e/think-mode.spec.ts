import { test, expect, type Page } from './fixture';

const sample = [
  { id: '2026-12-01-100000', content: '新製品の企画\n# 状態\n進行中\n# 対象\n[memo:2026-12-02-100000]\n# 参照\n[table:2026-12-03-100000]', category: 'project' },
  { id: '2026-12-02-100000', content: '議事録\n# 今週の予定\n資料を準備する。' },
  { id: '2026-12-03-100000', content: '販売記録\n>商品,個数\nみかん,5\nりんご,3', category: 'table' },
  { id: '2026-12-04-100000', content: '進捗レポート\n# [2026-12-04] 進捗\n確認済み', category: 'aiview' },
];
const left = (page: Page, text: string) => page.locator('.thinktank-panel .thoughts-list__row', { hasText: text });
const lines = (page: Page) => page.locator('.lite-text-editor .view-lines');

test.beforeEach(async ({ page }) => {
  await page.addInitScript(data => { window.__ttLiteMockSeed = data; }, sample);
  await page.goto('index.html');
  await page.getByLabel('ThinkファイルFolder のパス').fill('C:\\mock');
  await page.getByRole('button', { name: '開く', exact: true }).click();
  await expect(page.locator('.thoughts-list__row')).toHaveCount(4);
});

test('Thinkモードで対象・参照を表示し、チェックした資料から新規プロジェクトを作る', async ({ page }) => {
  await expect(page.locator('.seeds-panel')).toHaveCount(0);
  await page.getByLabel('Thinkモードに切り替え').click();
  await page.getByLabel('SeedsThinkList').click();
  await page.getByLabel('Seedsのプロジェクト').selectOption(sample[0].id);
  const seeds = page.locator('.seeds-panel');
  await expect(seeds.locator('.thoughts-list__title')).toHaveText(['議事録', '販売記録']);
  await seeds.getByLabel('Seedsの絞り込み').fill('議事');
  await expect(seeds.locator('.thoughts-list__title')).toHaveCount(1);
  await seeds.locator('.thoughts-list__row').first().click();
  await expect(lines(page)).toContainText('資料を準備する');
  await left(page, '販売記録').getByRole('checkbox').check();
  await page.getByLabel('プロジェクトを作成').click();
  await page.getByLabel('プロジェクト名').fill('次の企画');
  await seeds.getByRole('button', { name: '作成', exact: true }).click();
  await expect(page.locator('.working-menu-ribbon__title')).toHaveText('次の企画');
  await expect(lines(page)).toContainText('# 参照');
  await expect(seeds.locator('.thoughts-list__title')).toHaveText(['販売記録']);
  await page.getByLabel('Editモードに切り替え').click();
  await expect(seeds).toBeHidden();
});

test('小さな窓で補助パネルを切り替えても一覧に戻れる', async ({ page }) => {
  await page.setViewportSize({ width: 750, height: 480 });
  await page.getByLabel('Thinkモードに切り替え').click();
  await page.getByLabel('SeedsThinkList').click();
  await expect(page.getByLabel('Seedsのプロジェクト')).toBeVisible();
  await expect(page.locator('.panel-area--thinktank')).toHaveClass(/panel-area--closed/);
  await page.getByLabel('HarvestAIView').click();
  await expect(page.getByLabel('Seedsのプロジェクト')).toBeHidden();
  await expect(page.getByLabel('記録の種類')).toBeVisible();
  await page.getByLabel('ThinktankList').click();
  await expect(page.getByLabel('記録の種類')).toBeHidden();
  await left(page, '議事録').click();
  await expect(lines(page)).toContainText('資料を準備する');
});

test('ライブ表示と固定、表の並べ替え、編集先の交換でエディタを増やさない', async ({ page }) => {
  await left(page, '議事録').click();
  await lines(page).click();
  await page.keyboard.press('Control+End');
  await page.keyboard.insertText('新しい予定');
  await page.getByLabel('左右に分割').click();
  const pane = page.locator('.lite-reference');
  await expect(pane).toContainText('新しい予定');
  await lines(page).click();
  await page.keyboard.press('Control+End');
  await page.keyboard.insertText('更新中');
  await expect(pane).toContainText('更新中');
  await page.getByLabel('参照形式').selectOption('outline');
  await pane.getByRole('button', { name: '今週の予定' }).click();
  await expect(page.locator('.lite-stats')).toContainText('2 行');
  await page.getByLabel('この文書を固定').click();
  await left(page, '販売記録').click();
  await expect(lines(page)).toContainText('みかん');
  await page.getByLabel('参照形式').selectOption('diff');
  await expect(pane).toContainText('- 議事録');
  await expect(pane).toContainText('+ 販売記録');
  await page.getByLabel('このペインで編集').click();
  await expect(lines(page)).toContainText('更新中');
  await page.getByLabel('参照形式').selectOption('table');
  await pane.getByRole('columnheader', { name: '個数' }).click();
  await expect(pane.getByRole('cell').first()).toHaveText('りんご');
  await page.getByLabel('上下に分割').click();
  await expect(page.getByLabel('ペインの境界')).toHaveAttribute('aria-orientation', 'horizontal');
  await expect(page.locator('.monaco-editor')).toHaveCount(1);
  await page.getByLabel('分割を解除').click();
  await expect(pane).toHaveCount(0);
});

test('Harvestの閲覧とCLIへの送信・回答保存・中止。自動で本文を送らない', async ({ page }) => {
  await left(page, '議事録').click();
  await page.getByLabel('Thinkモードに切り替え').click();
  await page.getByLabel('HarvestAIView').click();
  await expect(page.locator('.harvest-area .markdown-media')).toContainText('確認済み');
  await page.getByLabel('HarvestAIChat').click();
  await page.getByLabel('AI CLIを選択').selectOption('claude');
  const question = page.getByLabel('AIへの質問');
  await question.fill('要点を整理して');
  expect(await page.evaluate(() => window.__ttLiteMock!.cliRuns)).toEqual([]);
  await question.press('Control+Enter');
  await expect(page.getByRole('log')).toContainText('モック応答');
  expect(await page.evaluate(() => window.__ttLiteMock!.cliRuns)).toEqual([{ id: 'claude', prompt: '要点を整理して' }]);
  await page.getByText('回答をAIViewに保存').click();
  await expect(page.locator('.working-menu-ribbon__title')).toContainText('AIView｜要点を整理して');
  await question.fill('SLEEP');
  await page.getByRole('button', { name: '送信', exact: true }).click();
  await page.getByRole('button', { name: '中止' }).click();
  await expect(page.getByRole('log').getByRole('alert')).toContainText('中止しました');
  await page.getByLabel('Editモードに切り替え').click();
  await page.getByLabel('Thinkモードに切り替え').click();
  await expect(question).toHaveValue('SLEEP');
});
