/**
 * tiny/e2e/aicli.spec.ts
 * Thinktank>AI CLI。在/不在はすぐ出て、ログイン状態は遅れて反映され（確認を待って固まらない）、
 * 動作確認の実行は出力を少しずつ受けて出し、中止もできることを、見本のホストで確かめる。
 */
import { expect, test, type Page } from './fixture';

const card = (page: Page, id: string) => page.locator(`section[data-cli="${id}"]`);
const badge = (page: Page, id: string) => card(page, id).locator('.lite-aicli__badge');

let consoleErrors: string[] = [];

test.beforeEach(async ({ page }) => {
  consoleErrors = [];
  page.on('pageerror', (err) => consoleErrors.push(err.message));
});

test.afterEach(() => {
  expect(consoleErrors).toEqual([]);
});

async function openAiCli(page: Page) {
  await page.goto('index.html');
  await page.getByLabel('ThinktankAiCli').click();
  await expect(page.locator('.panel-title-row')).toHaveText('Thinktank>AI CLI');
}

test('4つの CLI を並べ、在/不在はすぐ、ログイン状態は遅れて反映する', async ({ page }) => {
  // マシンの負荷によらず、確認中の表示を検証してから応答を返す。
  await page.addInitScript(() => {
    window.__ttLiteMockLoginWait = new Promise<void>(resolve => {
      window.addEventListener('mock-login-ready', () => resolve(), { once: true });
    });
  });
  await openAiCli(page);
  // 在/不在はすぐ出る。確認が終わるまでの間、インストール済みの CLI は「確認中」
  await expect(badge(page, 'antigravity')).toHaveText('未インストール');
  await expect(badge(page, 'claude')).toHaveText('確認中…');
  await page.evaluate(() => window.dispatchEvent(new Event('mock-login-ready')));
  // 確認ができたものから反映される
  await expect(badge(page, 'claude')).toHaveText('ログイン済み');
  // バッジで分かるので、ログイン済み・確認中の本文は出さない
  await expect(card(page, 'claude')).not.toContainText('ログイン済みです');
  await expect(badge(page, 'codex')).toHaveText('未ログイン');
  await expect(badge(page, 'geminiNotebook')).toHaveText('ログイン状態 不明');
  await expect(card(page, 'geminiNotebook').getByRole('button', { name: '動作確認' })).toHaveCount(0);   // 実行できない CLI
});

test('ダウンロード／ログインのリンクは外部で開く', async ({ page }) => {
  await openAiCli(page);
  await card(page, 'antigravity').getByRole('button', { name: /ダウンロード/ }).click();
  await expect(card(page, 'codex')).toContainText('codex login');
  await expect(badge(page, 'codex')).toHaveText('未ログイン');
  await card(page, 'codex').getByRole('button', { name: /ログイン/ }).click();
  const opened = await page.evaluate(() => (window as unknown as { __ttLiteMock: { opened: string[] } }).__ttLiteMock.opened);
  expect(opened).toEqual(['https://antigravity.google/', 'https://chatgpt.com/auth/login']);
});

test('動作確認は裏で実行して出力を少しずつ出し、完了を表示する', async ({ page }) => {
  await openAiCli(page);
  await expect(badge(page, 'claude')).toHaveText('ログイン済み');
  await card(page, 'claude').getByRole('button', { name: '動作確認' }).click();
  await expect(card(page, 'claude').getByLabel('Claude Code の実行状態')).toHaveText('完了');
  const output = card(page, 'claude').getByLabel('Claude Code の出力');
  await expect(output).toContainText('モック応答');
  await expect(output).toContainText('おわり');
  const runs = await page.evaluate(() => (window as unknown as { __ttLiteMock: { cliRuns: { id: string; prompt: string }[] } }).__ttLiteMock.cliRuns);
  expect(runs).toEqual([{ id: 'claude', prompt: '「OK」とだけ返してください。' }]);
  // ログが出ている間は「動作確認」の代わりに「ログ消去」。消すと元に戻り、また実行できる
  await expect(card(page, 'claude').getByRole('button', { name: '動作確認' })).toHaveCount(0);
  await card(page, 'claude').getByRole('button', { name: 'ログ消去' }).click();
  await expect(output).toHaveCount(0);
  await expect(card(page, 'claude').getByLabel('Claude Code の実行状態')).toHaveCount(0);
  await expect(card(page, 'claude').getByRole('button', { name: 'ログ消去' })).toHaveCount(0);
  await expect(card(page, 'claude').getByRole('button', { name: '動作確認' })).toBeEnabled();
});

test('実行中は中止でき、中止したと表示する', async ({ page }) => {
  await page.addInitScript(() => { (window as unknown as { __ttLiteMockCliSlow: boolean }).__ttLiteMockCliSlow = true; });
  await openAiCli(page);
  await expect(badge(page, 'claude')).toHaveText('ログイン済み');
  await card(page, 'claude').getByRole('button', { name: '動作確認' }).click();
  await expect(card(page, 'claude').getByLabel('Claude Code の実行状態')).toHaveText('実行中…');
  await card(page, 'claude').getByRole('button', { name: '中止' }).click();
  await expect(card(page, 'claude').getByLabel('Claude Code の実行状態')).toHaveText('中止しました');
  await card(page, 'claude').getByRole('button', { name: 'ログ消去' }).click();
  await expect(card(page, 'claude').getByRole('button', { name: '動作確認' })).toBeEnabled();
});

test('「ローカルの AI CLI」の見出しで折りたため、開き直すと元の表示に戻る', async ({ page }) => {
  await openAiCli(page);
  const head = page.getByRole('button', { name: 'ローカルの AI CLI', exact: true });
  await expect(head).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('section[data-cli]')).toHaveCount(4);
  await head.click();
  await expect(head).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('section[data-cli]')).toHaveCount(0);
  // 状態を調べ直すは見出しの中にあっても、開閉は起こさない
  await page.getByRole('button', { name: '状態を調べ直す' }).click();
  await expect(head).toHaveAttribute('aria-expanded', 'false');
  await head.click();
  await expect(page.locator('section[data-cli]')).toHaveCount(4);
  await expect(badge(page, 'claude')).toHaveText('ログイン済み');
});

test('未ログインの CLI には動作確認を出さない', async ({ page }) => {
  await openAiCli(page);
  await expect(badge(page, 'codex')).toHaveText('未ログイン');
  await expect(card(page, 'codex').getByRole('button', { name: '動作確認' })).toHaveCount(0);
});

test('リンクの色: アクションは地の文字色、URL を開くものは URL 色（どちらも下線）', async ({ page }) => {
  await openAiCli(page);
  await expect(badge(page, 'claude')).toHaveText('ログイン済み');
  const style = (loc: ReturnType<typeof card>) => loc.evaluate((el) => {
    const cs = getComputedStyle(el);
    return { color: cs.color, underline: cs.textDecorationLine };
  });
  const action = await style(card(page, 'claude').getByRole('button', { name: '動作確認' }));
  const url = await style(card(page, 'antigravity').getByRole('button', { name: /ダウンロード/ }));
  expect(action.underline).toBe('underline');
  expect(url.underline).toBe('underline');
  expect(url.color).toBe('rgb(0, 0, 255)');
  expect(action.color).not.toBe(url.color);
});

test('右端・上端のアイコンのツールチップは、パネルの内側に収まる位置で出す', async ({ page }) => {
  await openAiCli(page);
  const refresh = page.getByRole('button', { name: '状態を調べ直す' });
  await refresh.hover();
  // 右端のアイコンなので中央寄せにせず右揃え、スクロール枠の上端なので下に出す
  await expect(refresh).toHaveAttribute('data-tip-h', 'end');
  await expect(refresh).toHaveAttribute('data-tip-v', 'below');
  const tip = await refresh.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const w = parseFloat(getComputedStyle(el, '::after').width) + 14;
    const area = el.closest('.panel-area')?.getBoundingClientRect();
    return { left: r.right - w, areaLeft: area?.left ?? 0 };
  });
  expect(tip.left).toBeGreaterThanOrEqual(tip.areaLeft);
});
