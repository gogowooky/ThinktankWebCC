import { expect, it } from 'vitest';
import { RECEIPT_COMPLETE_CHOICE, formatHarnessReceipt, readReceiptChoices, receiptChoices } from './harnessReceipt';

it('見出しは4つとも書き、無いものは「なし」、次の行動は状態から補う', () => {
  const text = formatHarnessReceipt({ state: 'continue', deliverables: [], reply: '一覧を作りました。\n\n詳しくは下に。' });
  expect(text).toBe([
    '【結論】一覧を作りました。', '【成果物】なし', '【判断してほしいこと】なし',
    '【次の行動】AI がこのまま次の作業へ進みます。', '', '――― 詳細 ―――', '一覧を作りました。\n\n詳しくは下に。',
  ].join('\n'));
  expect(readReceiptChoices(text)).toEqual([]);
});

it('完了の確認では「完了にする」を先頭に足し、選択肢を番号付きで並べて読み戻せる', () => {
  const text = formatHarnessReceipt({
    state: 'done', conclusion: '報告を出しました。', deliverables: [{ tag: '[memo:2026-01-02-030405]', title: '朝の報告' }],
    question: '完了としてよいですか', choices: ['直してほしい', RECEIPT_COMPLETE_CHOICE], reply: '詳細',
  });
  expect(text).toContain('【成果物】\n- [memo:2026-01-02-030405] 朝の報告\n【判断してほしいこと】完了としてよいですか\n1. 完了にする\n2. 直してほしい\n【次の行動】');
  expect(readReceiptChoices(text)).toEqual([RECEIPT_COMPLETE_CHOICE, '直してほしい']);
});

it('選択肢は空・重複を除き、5つまでにする', () => {
  expect(receiptChoices('waiting', ['A', ' A ', '', 'B', 'C', 'D', 'E', 'F'])).toEqual(['A', 'B', 'C', 'D', 'E']);
  expect(receiptChoices('waiting', undefined)).toEqual([]);
});
