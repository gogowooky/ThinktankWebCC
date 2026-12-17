/**
 * tiny/e2e/playwright.config.ts
 * 簡易版（Thinktank Tiny）の画面を Chromium で操作する自動テストの設定（npm run tiny:test:e2e）。
 * WebView2 の代わりにメモリ上の見本ホストで動かす。CSP の付いた配布用ビルドを確かめたいので、
 * tmp/ にビルドしたものを WebView2 と同じ仮想ホスト名で開く。
 */
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.ts',
  globalSetup: './build.ts',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  outputDir: '../../tmp/lite-e2e-results',
  use: {
    baseURL: 'https://thinktank-lite.example/',
    channel: process.platform === 'win32' && !process.env.TT_LITE_CHROMIUM ? 'msedge' : undefined,
    trace: 'off',
    // コンテナなど Playwright 同梱のブラウザが無い環境向け（無ければ同梱のものを使う）
    launchOptions: process.env.TT_LITE_CHROMIUM ? { executablePath: process.env.TT_LITE_CHROMIUM } : {},
  },
});
