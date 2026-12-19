/**
 * tiny/e2e/listcache.spec.ts
 * 一覧のキャッシュを作り直す操作と、作っている間の進行度表示を、見本のホストで確かめる。
 * 見本は再キャッシュのときだけ実ホストと同じ順（準備 → 読み込み n/4 → 保存）で進み具合を流し、
 * window.__ttLiteMockListHold が true の間は 2/4 で止まる。
 */
import { expect, test, type Page } from './fixture';

let consoleErrors: string[] = [];

test.beforeEach(async ({ page }) => {
  consoleErrors = [];
  page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
  page.on('pageerror', (err) => consoleErrors.push(err.message));
  await page.goto('index.html');
  await page.getByLabel('ThinkファイルFolder のパス').fill('C:\\Thinktank\\mock');
  await page.getByRole('button', { name: '開く', exact: true }).click();
  await expect(page.locator('.thoughts-list__title')).toHaveText(['Thinktank Lite の使い方', '別のメモ']);
});

test.afterEach(() => {
  expect(consoleErrors).toEqual([]);
});

const progress = (page: Page) => page.getByRole('status', { name: 'キャッシュ作成の進行度' });
const rebuildButton = (page: Page) => page.getByRole('button', { name: 'キャッシュを作り直す' });

const listCalls = (page: Page) => page.evaluate(
  () => (window as unknown as { __ttLiteMock: { listCalls: { rebuild: boolean }[] } }).__ttLiteMock.listCalls,
);
const hold = (page: Page, on: boolean) => page.evaluate((v) => {
  (window as unknown as { __ttLiteMockListHold: boolean }).__ttLiteMockListHold = v;
}, on);

test('普通に開いたときは進行度を出さず、再キャッシュを押すと件数つきで出る', async ({ page }) => {
  await expect(progress(page)).toHaveCount(0);
  expect((await listCalls(page)).every((c) => !c.rebuild)).toBe(true);

  await hold(page, true);
  await rebuildButton(page).click();
  await expect(progress(page)).toContainText('キャッシュを作成中… 2 / 4 件（50%）');
  const bar = progress(page).getByRole('progressbar');
  await expect(bar).toHaveAttribute('aria-valuenow', '50');
  // 作っている間も画面は固まらない（一覧は見えたまま、二重に押せない）
  await expect(page.locator('.thoughts-list__title')).toHaveCount(2);
  await expect(rebuildButton(page)).toBeDisabled();

  await hold(page, false);
  await expect(progress(page)).toHaveCount(0);
  await expect(rebuildButton(page)).toBeEnabled();
  await expect(page.locator('.thoughts-list__title')).toHaveText(['Thinktank Lite の使い方', '別のメモ']);
  await expect(page.getByText('キャッシュを作り直しました（2 件）')).toBeVisible();
  expect((await listCalls(page)).filter((c) => c.rebuild)).toHaveLength(1);
});

test('「一覧を読み直す」はキャッシュを捨てない', async ({ page }) => {
  const before = (await listCalls(page)).length;
  await page.getByRole('button', { name: '一覧を読み直す' }).click();
  await expect.poll(async () => (await listCalls(page)).length).toBe(before + 1);
  const calls = await listCalls(page);
  expect(calls[calls.length - 1]).toEqual({ rebuild: false });
  await expect(progress(page)).toHaveCount(0);
});
