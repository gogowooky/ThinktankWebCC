/**
 * e2e/intake.spec.ts
 * project を開いていない Seeds の AIChat で相談し、AI の案から project を作って作業を始めるまで。
 * AI CLI は使わず、メインプロセスの ai:conversation を差し替えて決まった応答を返す。
 */
import { expect, test } from '@playwright/test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { launchApp, type LaunchedApp } from './helpers/app';

const MEMO = { thinkid: '2026-12-06-090000', content: '防災訓練の要項メモ\n- 日時: 来月第2日曜 9:00〜11:00\n- 集合場所: 集会所前の広場' };

let t: LaunchedApp;

interface MockState { intakeCalls: number; harnessMessages: string[] }

test.beforeEach(async () => {
  t = await launchApp([MEMO]);
  await t.app.evaluate(({ ipcMain }, memoId) => {
    const g = globalThis as unknown as MockState;
    g.intakeCalls = 0;
    g.harnessMessages = [];
    ipcMain.removeHandler('ai:conversation');
    ipcMain.handle('ai:conversation', async (_event, params: { userMessage?: string; harness?: { allowCreate?: boolean } }) => {
      if (params?.harness?.allowCreate === false) {
        g.intakeCalls += 1;
        const body = g.intakeCalls === 1
          ? { reply: '要項メモを見つけました。読み手はどなたですか。', intake: { question: '読み手はどなたですか。', choices: ['町内の高齢の方', '子ども連れの家族'] } }
          : {
            reply: '案を作りました。',
            projectDraft: {
              title: '防災訓練のお知らせ', purpose: '回覧板に挟むお知らせ文を作る。', doneCriteria: '日時と集合場所が書かれ、600字以内に収まる。',
              conditions: ['漢字を控えめにする'], targets: [memoId], firstRequest: 'お知らせ文を作ってください。',
            },
          };
        return { reply: body.reply, modelLabel: 'mock', rawText: JSON.stringify(body) };
      }
      g.harnessMessages.push(String(params?.userMessage ?? '').slice(0, 200));
      const harness = { state: 'waiting', conclusion: '要項メモを読みました。', question: '雨の日はどうしますか。', choices: ['延期する', '中止する'] };
      const reply = '【結論】\n要項メモを読みました。\n【成果物】\nなし\n【判断してほしいこと】\n雨の日はどうしますか。\n1. 延期する\n2. 中止する\n【次の行動】\n答えをもらったら作ります。';
      return { reply, modelLabel: 'mock', rawText: JSON.stringify({ reply, harness }) };
    });
  }, MEMO.thinkid);
});

test.afterEach(async () => {
  await t.close();
});

function findProjectFile(): string | undefined {
  for (const name of readdirSync(t.thinksDir)) {
    if (!name.endsWith('.md')) continue;
    const text = readFileSync(join(t.thinksDir, name), 'utf8');
    if (text.includes('防災訓練のお知らせ') && text.includes('目的: 回覧板に挟むお知らせ文を作る。')) return text;
  }
  return undefined;
}

test('project の無い AIChat で相談し、案のカードから project を作って作業を始める', async () => {
  const seeds = t.win.locator('.seeds-panel');
  await t.win.locator('#SeedsAIChat').click();
  const panel = seeds.locator('.ai-chat.intake');
  await expect(panel.locator('.ai-chat__title')).toHaveText('新しい相談');

  const input = panel.getByLabel('AI への相談');
  await input.fill('防災訓練のお知らせを回覧板用に作りたい。要項はメモにある');
  await input.press('Enter');

  await expect(panel.locator('.ai-chat__choice')).toHaveText(['町内の高齢の方', '子ども連れの家族']);
  await panel.locator('.ai-chat__choice', { hasText: '町内の高齢の方' }).click();

  const card = panel.locator('.intake__card');
  await expect(card).toContainText('防災訓練のお知らせ');
  await expect(card).toContainText('600字以内');
  await expect(card).toContainText('防災訓練の要項メモ');
  await card.locator('.intake__start').click();

  // 作った project に切り替わり（project の AIChat は Harvest 側に出る）、ハーネスが1回動いて利用者の返事を待つ
  await expect(seeds.locator('.ai-chat.intake')).toHaveCount(0, { timeout: 30_000 });
  const harnessChat = t.win.locator('.ai-chat:visible', { has: t.win.locator('.ai-chat__title', { hasText: '防災訓練のお知らせ' }) });
  await expect(harnessChat.locator('.ai-chat__choice')).toHaveText(['延期する', '中止する'], { timeout: 30_000 });
  await expect(harnessChat.getByText('AI があなたの返事を待っています。')).toBeVisible();
  await expect(harnessChat).toContainText('お知らせ文を作ってください。');

  // 聞き取りは2回。作業の最初の依頼は作った project のもの（記録の書き足しの依頼が続くことがある）。
  // 使い始めたばかりなので、週次の見直しは始まらない
  const mock = await t.app.evaluate(() => {
    const g = globalThis as unknown as MockState;
    return { intakeCalls: g.intakeCalls, harnessMessages: g.harnessMessages };
  });
  expect(mock.intakeCalls).toBe(2);
  expect(mock.harnessMessages[0]).toContain('projectファイル「防災訓練のお知らせ」');
  expect(mock.harnessMessages.filter(m => m.includes('projectファイル「週次の改善」'))).toEqual([]);

  await expect.poll(() => findProjectFile(), { timeout: 10_000 }).toBeTruthy();
  const project = findProjectFile()!;
  expect(project).toContain('完了条件: 日時と集合場所が書かれ、600字以内に収まる。');
  expect(project).toContain('漢字を控えめにする');
  expect(project).toContain(`[memo:${MEMO.thinkid}]`);
  expect(project).toMatch(/# AIView[\s\S]*\[chat:/);
});
