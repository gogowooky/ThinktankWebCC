/**
 * harnessReceipt.ts
 * AIハーネスの1回の実行の結果を、利用者が受け取る決まった形（結論・成果物・判断してほしいこと・次の行動）に整える。
 * 利用者はエージェントの動きではなく、この4項目だけを読めばよいようにする。
 * 判断してほしいことに選択肢があれば番号付きで並べ、AIChat はそれをボタンにする。
 */

/** 受け取りの形の見出し（chat の本文にこの順で書く） */
export const RECEIPT_HEADINGS = {
  conclusion: '【結論】',
  deliverables: '【成果物】',
  decision: '【判断してほしいこと】',
  next: '【次の行動】',
} as const;

/** 詳細（AI の返答そのまま）の前に置く区切り */
export const RECEIPT_DETAIL_SEPARATOR = '――― 詳細 ―――';

/** 完了の確認で、アプリが必ず出す選択肢。押すと AI を呼ばずに状態を「完了」にする */
export const RECEIPT_COMPLETE_CHOICE = '完了にする';

export const MAX_RECEIPT_CHOICES = 5;

export type ReceiptState = 'continue' | 'waiting' | 'done' | 'delegate';

export interface HarnessReceipt {
  /** harness.state。読めなかったときは null */
  state: ReceiptState | null;
  conclusion?: string;
  /** 成果物の参照タグとタイトル（# 対象 に載せたもの） */
  deliverables: Array<{ tag: string; title?: string }>;
  question?: string;
  choices?: string[];
  next?: string;
  /** AI の返答（詳細） */
  reply: string;
}

const NEXT_BY_STATE: Record<ReceiptState | 'unknown', string> = {
  continue: 'AI がこのまま次の作業へ進みます。',
  waiting: '上のことに返事をもらえたら、AI が続けます。',
  done: '完了としてよければ「完了にする」を押してください。直してほしいところがあれば、その内容を返してください。',
  delegate: '担当が作業し、まとめ役が報告を確かめてから続けます。',
  unknown: 'AI の次の進め方が読めませんでした。続けるときは返事をしてください。',
};

function firstParagraph(text: string, max = 200): string {
  const para = text.trim().split(/\n\s*\n/)[0]?.replace(/\s*\n\s*/g, ' ').trim() ?? '';
  return para.length > max ? `${para.slice(0, max)}…` : para;
}

/** 選択肢を整える（空・重複を除き、上限まで）。完了の確認では「完了にする」を先頭に足す */
export function receiptChoices(state: ReceiptState | null, choices: string[] | undefined): string[] {
  const base = (choices ?? []).map(c => c.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const list = state === 'done' ? [RECEIPT_COMPLETE_CHOICE, ...base] : base;
  return [...new Set(list)].slice(0, MAX_RECEIPT_CHOICES);
}

/** 受け取りの形の本文。見出しは常に4つとも書く（無いものは「なし」） */
export function formatHarnessReceipt(r: HarnessReceipt): string {
  const reply = r.reply.trim();
  const conclusion = r.conclusion?.trim() || firstParagraph(reply) || '（AI が結論を書きませんでした）';
  const deliverables = r.deliverables.length
    ? [RECEIPT_HEADINGS.deliverables, ...r.deliverables.map(d => `- ${d.tag}${d.title ? ` ${d.title}` : ''}`)]
    : [`${RECEIPT_HEADINGS.deliverables}なし`];
  const choices = r.question || r.state === 'done' ? receiptChoices(r.state, r.choices) : [];
  const decision = [
    `${RECEIPT_HEADINGS.decision}${r.question?.trim() || (choices.length ? '' : 'なし')}`,
    ...choices.map((c, i) => `${i + 1}. ${c}`),
  ];
  const next = r.next?.trim() || NEXT_BY_STATE[r.state ?? 'unknown'];
  return [
    `${RECEIPT_HEADINGS.conclusion}${conclusion}`,
    ...deliverables,
    ...decision,
    `${RECEIPT_HEADINGS.next}${next}`,
    '',
    RECEIPT_DETAIL_SEPARATOR,
    reply || '（応答なし）',
  ].join('\n');
}

/** 受け取りの形の本文から、判断してほしいことの選択肢を読む（無ければ空） */
export function readReceiptChoices(text: string): string[] {
  const lines = text.split(/\r?\n/);
  const start = lines.findIndex(l => l.startsWith(RECEIPT_HEADINGS.decision));
  if (start === -1) return [];
  const choices: string[] = [];
  for (const line of lines.slice(start + 1)) {
    const m = /^(\d+)\.\s+(.+)$/.exec(line.trim());
    if (!m) break;
    choices.push(m[2].trim());
  }
  return choices;
}
