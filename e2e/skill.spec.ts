/**
 * e2e/skill.spec.ts
 * Working の TextEditor 設定の「Skill」から skillファイルを作り、ローカル運用モードの .md に種別 skill で保存されることを確かめる。
 * Thinktank の一覧で種別「Skill」に絞ると出ること、Skill の Pane に「この Skill を実行」が出ることも確かめる。
 */
import { expect, test } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { launchApp, type LaunchedApp } from './helpers/app';

let t: LaunchedApp;

test.beforeEach(async () => {
  t = await launchApp([]);
});

test.afterEach(async () => {
  await t.close();
});

function skillFiles(): string[] {
  return readdirSync(t.thinksDir).filter(f => f.endsWith('.md'))
    .filter(f => /^category:\s*skill\s*$/m.test(readFileSync(join(t.thinksDir, f), 'utf8')));
}

test('TextEditor 設定の「Skill」から新しい Skill を作ると、種別 skill の .md として保存される', async () => {
  const win = t.win;
  await win.locator('.working-tab-bar__btn[aria-label="TextEditor"]').click();
  await win.locator('button[aria-label="新規Skillファイルを作成"]').click();

  const lines = win.locator('.working-area .monaco-editor .view-lines');
  await expect(lines).toContainText('description:');
  await expect.poll(() => skillFiles().length).toBe(1);
  const saved = readFileSync(join(t.thinksDir, skillFiles()[0]), 'utf8');
  expect(saved).toContain('新しいSkill');
  expect(saved).toContain('name: new-skill');

  // Skill の Pane に「この Skill を実行」が出る。project をロードしていなければ project に属さずに実行する
  const runButton = win.locator('.working-area button[aria-label="この Skill を実行"]');
  await expect(runButton).toBeEnabled();
  await expect(runButton).toHaveAttribute('data-tip', /project に属さない/);

  await win.locator('.thinktank-panel .tt-search-bar__type-btn[aria-label="Skill"]').click();
  await expect(win.locator('.thinktank-panel .thoughts-list__row', { hasText: '新しいSkill' })).toBeVisible();
});
