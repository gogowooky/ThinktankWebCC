/**
 * e2e/playwright.config.ts
 * Electron 版を実際に起動して画面を操作する自動テストの設定（npm run test:e2e）。
 * 先に npm run build で画面（dist/）を作っておく。Linux では画面なしで動かすため xvfb-run から起動する。
 */
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.ts',
  // 1件ずつ Electron を起動し直すので、並列にせず順に動かす
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: { trace: 'off' },
  outputDir: '../tmp/e2e-results',
});
