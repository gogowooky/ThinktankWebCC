import { expect, it } from 'vitest';
import {
  removeProjectTargets, setProjectConditions, setProjectRuleField, setProjectSchedule, setProjectTitle,
} from './projectEditFormat';
import {
  PROJECT_CONDITIONS_PLACEHOLDER, PROJECT_SETTINGS_PLACEHOLDER, PROJECT_TARGET_PLACEHOLDER,
  parseProject, readProjectSectionText, readProjectSettingsText,
} from './thinkFormat';

const BASE = [
  '計画',
  '==============================',
  '# 見通し', 'アクション',
  '# 状態', '進行中',
  '# 対象', '[memo:2026-12-06-100000]: 要項', 'https://example.com/', '[memo:2026-12-06-100001]: 下書き',
  '# 規約', '目的: お知らせを作る', '完了条件: 400字', '敬語で書く',
  '# 条件', '- 電話番号は書かない',
  '# setting', 'AI: claude', '定刻: 毎日 08:00',
  '# log', '[aiwork:2026-12-06-100002]',
].join('\n');

it('タイトルを書き換える（改行は空白にする）', () => {
  expect(setProjectTitle(BASE, '防災\n訓練').split('\n')[0]).toBe('防災 訓練');
});

it('# 規約 の「目的:」などの行を書き換え、無ければ末尾に加える（ほかの行は残す）', () => {
  const next = setProjectRuleField(setProjectRuleField(BASE, '完了条件', '600字以内'), '進め方', '要項メモを使う');
  expect(readProjectSectionText(next, '規約')).toBe('目的: お知らせを作る\n完了条件: 600字以内\n敬語で書く\n進め方: 要項メモを使う');
  const noRules = setProjectRuleField('計画\n=\n# 条件\nx', '目的', 'y');
  expect(readProjectSectionText(noRules, '規約')).toBe('目的: y');
});

it('# 条件 を箇条書きで置き換え、空なら入力ガイドに戻す', () => {
  expect(readProjectSectionText(setProjectConditions(BASE, ['a', '- b']), '条件')).toBe('- a\n- - b');
  expect(readProjectSectionText(setProjectConditions(BASE, []), '条件')).toBe(PROJECT_CONDITIONS_PLACEHOLDER);
  expect(readProjectSectionText(setProjectConditions('計画\n=\n# setting\nAI: claude', ['a']), '条件')).toBe('- a');
});

it('# 対象 から Think の参照だけを外す（URL は残し、空になれば入力ガイドに戻す）', () => {
  const next = removeProjectTargets(BASE, ['2026-12-06-100000']);
  expect(readProjectSectionText(next, '対象')).toBe('https://example.com/\n[memo:2026-12-06-100001]: 下書き');
  expect(parseProject(next).ids).not.toContain('2026-12-06-100000');
  const empty = removeProjectTargets('計画\n=\n# 対象\n[memo:2026-12-06-100000]: 要項', ['2026-12-06-100000']);
  expect(readProjectSectionText(empty, '対象')).toBe(PROJECT_TARGET_PLACEHOLDER);
});

it('# setting の定刻を書き換え・消す（AI の行は残す）', () => {
  expect(readProjectSettingsText(setProjectSchedule(BASE, '平日 09:00'))).toBe('AI: claude\n定刻: 平日 09:00');
  expect(readProjectSettingsText(setProjectSchedule(BASE, ''))).toBe('AI: claude');
  const placeholder = `計画\n=\n# setting\n${PROJECT_SETTINGS_PLACEHOLDER}\n# log\n[aiwork:2026-12-06-100002]`;
  expect(readProjectSettingsText(setProjectSchedule(placeholder, '毎日 07:00'))).toBe('定刻: 毎日 07:00');
  expect(readProjectSettingsText(setProjectSchedule(placeholder, ''))).toBe('');
});
