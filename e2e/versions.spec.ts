/**
 * e2e/versions.spec.ts
 * Working で開いた memo のスナップショットを保存し、書き換えたあと版の比較で差分を見て、前の版へ戻す。
 * ローカル運用モードで版が複数残ること（snapshots/<thinkid>/ に版ごとのファイル）も確かめる。
 */
import { expect, test } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { launchApp, showMemosInThinktankList, type LaunchedApp } from './helpers/app';

const MEMO = { thinkid: '2026-12-07-120000', content: '版のメモ\n最初の本文' };

let t: LaunchedApp;

test.beforeEach(async () => {
  t = await launchApp([MEMO]);
  await showMemosInThinktankList(t.win);
});

test.afterEach(async () => {
  await t.close();
});

test('memo のスナップショットを保存し、版の比較で差分を見て前の版へ戻す', async () => {
  const win = t.win;
  await win.locator('.thinktank-panel .thoughts-list__row', { hasText: '版のメモ' }).dblclick();
  const lines = win.locator('.working-area .monaco-editor .view-lines');
  await expect(lines).toContainText('最初の本文');

  win.on('dialog', dialog => { void dialog.accept(); });
  await win.locator('.working-area button[aria-label="スナップショットを保存"]').click();

  await win.locator('.working-area .monaco-editor .view-line', { hasText: '最初の本文' }).click();
  await win.keyboard.press('End');
  await win.keyboard.type(' 書き足し');
  await win.evaluate(() => window.__ttFlushAllSaves?.());
  await expect.poll(() => readFileSync(join(t.thinksDir, `${MEMO.thinkid}.md`), 'utf8')).toContain('最初の本文 書き足し');

  await win.locator('.working-area button[aria-label="スナップショットを保存"]').click();
  const snapshotsDir = join(dirname(t.thinksDir), 'snapshots', MEMO.thinkid);
  await expect.poll(() => readdirSync(snapshotsDir).filter(f => f.endsWith('.json')).length).toBe(2);

  await win.locator('.working-area button[aria-label="版の比較"]').click();
  const dialog = win.locator('[role="dialog"][aria-label="版の比較"]');
  await expect(dialog).toBeVisible();
  // 比較元を最初の版にすると、書き足しが差分に出る
  await dialog.locator('select').first().selectOption({ index: 0 });
  await expect(dialog.locator('.aiwork-versions__diff')).toContainText('+ 最初の本文 書き足し');

  await dialog.getByRole('button', { name: '比較元の版に戻す' }).click();
  await expect.poll(() => readFileSync(join(t.thinksDir, `${MEMO.thinkid}.md`), 'utf8')).not.toContain('書き足し');
  await expect(lines).not.toContainText('書き足し');
});
