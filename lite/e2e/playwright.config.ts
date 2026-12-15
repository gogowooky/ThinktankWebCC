/**
 * lite/e2e/playwright.config.ts
 * 簡易版（Thinktank Lite）の画面を Chromium で操作する自動テストの設定（npm run lite:test:e2e）。
 * WebView2 の代わりにメモリ上の見本ホストで動かす。CSP の付いた配布用ビルドを確かめたいので、
 * 開発サーバーではなく tmp/ にビルドしたものを vite preview で開く。本体の e2e（Electron）とは別に動かす。
 */
import { defineConfig } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const outDir = fileURLToPath(new URL('../../tmp/lite-e2e-web', import.meta.url));
const PORT = 5175;

export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.ts',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  outputDir: '../../tmp/lite-e2e-results',
  use: {
    baseURL: `http://127.0.0.1:${PORT}/`,
    trace: 'off',
    // コンテナなど Playwright 同梱のブラウザが無い環境向け（無ければ同梱のものを使う）
    launchOptions: process.env.TT_LITE_CHROMIUM ? { executablePath: process.env.TT_LITE_CHROMIUM } : {},
  },
  webServer: {
    command: `node node_modules/vite/bin/vite.js build -c vite.lite.config.ts --logLevel warn && node node_modules/vite/bin/vite.js preview -c vite.lite.config.ts --host 127.0.0.1 --port ${PORT} --strictPort`,
    cwd: repoRoot,
    env: { TT_LITE_OUT_DIR: outDir },
    url: `http://127.0.0.1:${PORT}/index.html`,
    timeout: 180_000,
    reuseExistingServer: false,
  },
});
