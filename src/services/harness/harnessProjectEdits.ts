/**
 * harnessProjectEdits.ts
 * 走り出した project の変更を、会話から行う（相談から project を作る流れの Phase 2）。
 * 利用者が「期限を延ばして」「この資料も使って」と言うと、AI は応答の JSON の "projectEdits" で変更を提案するだけで、
 * 利用者が AIChat で承認したものだけをアプリが projectファイルへ書く。利用者は見出しの書き分けを知らなくてよい。
 * 訂正の提案（harnessCorrections.ts）と同じく、本人の発言の引用を必須にし、今回の発言に含まれるかを確かめる。
 * 未決の提案は会話の原本である chat の metadata に置く。承認・却下と projectファイルへの書き込みは harnessProjectEditApply.ts。
 * docs/261206/相談からproject作成_計画.md
 */

import type { TTVault } from '../../models/TTVault';
import type { TTThink } from '../../models/TTThink';
import { extractJsonFromCliOutput } from '../../../shared/responseValidator';

export const PROJECT_EDIT_KINDS = [
  'title', 'purpose', 'doneCriteria', 'approach', 'conditions', 'targetsAdd', 'targetsRemove', 'schedule',
] as const;
export type ProjectEditKind = typeof PROJECT_EDIT_KINDS[number];

/** 利用者に見せる名前（見出し名ではなく中身の言葉） */
export const PROJECT_EDIT_LABELS: Record<ProjectEditKind, string> = {
  title: '名前',
  purpose: 'やりたいこと',
  doneCriteria: 'できあがりの目安',
  approach: '進め方',
  conditions: '守ること',
  targetsAdd: '材料を足す',
  targetsRemove: '材料を外す',
  schedule: '定期実行',
};

const LIST_KINDS = new Set<ProjectEditKind>(['conditions', 'targetsAdd', 'targetsRemove']);
const STOP_SCHEDULE = new Set(['', 'なし', 'やめる', '停止']);
const MAX_CANDIDATES = 5;

export const PROJECT_EDITS_KEY = 'harnessProjectEdits';

export interface ProjectEditCandidate {
  kind: ProjectEditKind;
  /** 文字列の項目は新しい値。守ることは新しい一覧全体、材料は Think の ID。定期実行の空文字はやめる */
  value: string | string[];
  userQuote: string;
  reason: string;
}

export interface HarnessProjectEdit extends ProjectEditCandidate {
  id: string;
  projectId: string;
  runId: string;
  createdAt: string;
  status: 'pending' | 'approved' | 'rejected';
  decidedAt?: string;
}

function squash(s: string): string {
  return s.replace(/\s+/g, '');
}

function shortText(value: unknown, max: number): string | null {
  return typeof value === 'string' && value.trim() && value.trim().length <= max ? value.trim() : null;
}

function textList(value: unknown): string[] {
  const list = Array.isArray(value) ? value : typeof value === 'string' ? value.split(/\r?\n/) : [];
  return list.flatMap(v => (typeof v === 'string' ? [v.replace(/^[-・*]\s*/, '').trim()] : [])).filter(Boolean);
}

/**
 * 応答の JSON の "projectEdits" を読む。種類・値・本人の発言の引用がそろい、引用が今回の発言に含まれるものだけを採る。
 * 利用者の発言が無い回（自動で続けた回）は採らない（AI の判断だけで project を変えないため）
 */
export function readProjectEditCandidates(rawText: string | undefined, userMessage: string | undefined): ProjectEditCandidate[] {
  if (!rawText || !userMessage?.trim()) return [];
  const list = extractJsonFromCliOutput(rawText)?.projectEdits;
  if (!Array.isArray(list)) return [];
  const said = squash(userMessage);
  const out: ProjectEditCandidate[] = [];
  for (const item of list) {
    if (!item || typeof item !== 'object' || out.length >= MAX_CANDIDATES) continue;
    const rec = item as Record<string, unknown>;
    const kind = PROJECT_EDIT_KINDS.find(k => k === rec.kind);
    const userQuote = shortText(rec.userQuote, 500);
    if (!kind || !userQuote || !said.includes(squash(userQuote))) continue;
    let value: string | string[];
    if (LIST_KINDS.has(kind)) {
      value = [...new Set(textList(rec.value))];
      if (kind !== 'conditions' && value.length === 0) continue;
    } else if (kind === 'schedule') {
      const raw = typeof rec.value === 'string' ? rec.value.trim() : '';
      value = STOP_SCHEDULE.has(raw) ? '' : raw;
    } else {
      const text = shortText(rec.value, 2_000);
      if (!text) continue;
      value = text;
    }
    out.push({ kind, value, userQuote, reason: shortText(rec.reason, 1_000) ?? '' });
  }
  return out;
}

export function readProjectEdits(chat: TTThink | null): HarnessProjectEdit[] {
  const list = chat?.Metadata?.[PROJECT_EDITS_KEY];
  return Array.isArray(list) ? list.filter((e): e is HarnessProjectEdit =>
    !!e && typeof e === 'object' && typeof (e as HarnessProjectEdit).id === 'string'
    && PROJECT_EDIT_KINDS.includes((e as HarnessProjectEdit).kind)) : [];
}

export function pendingProjectEdits(chat: TTThink | null): HarnessProjectEdit[] {
  return readProjectEdits(chat).filter(e => e.status === 'pending');
}

/** 提案を chat の metadata に加える（保存は呼び出し側の chat の保存で行う） */
export function stageProjectEdits(chat: TTThink, projectId: string, runId: string, candidates: ProjectEditCandidate[], now: Date): HarnessProjectEdit[] {
  const added = candidates.map((c, i) => ({
    ...c, id: `${runId}-e${i + 1}`, projectId, runId, createdAt: now.toISOString(), status: 'pending' as const,
  }));
  if (added.length) chat.Metadata = { ...chat.Metadata, [PROJECT_EDITS_KEY]: [...readProjectEdits(chat), ...added] };
  return added;
}

function thinkName(vault: TTVault, id: string): string {
  return vault.GetThink(id)?.Name ?? id;
}

/** 変更の中身を、利用者が読む言葉で書く */
export function describeProjectEdit(vault: TTVault, e: ProjectEditCandidate): string {
  const label = PROJECT_EDIT_LABELS[e.kind];
  const list = Array.isArray(e.value) ? e.value : [e.value];
  switch (e.kind) {
    case 'conditions': return list.length ? `守ることを「${list.join('／')}」にする` : '守ることを空にする';
    case 'targetsAdd': return `材料に${list.map(id => `「${thinkName(vault, id)}」`).join('')}を足す`;
    case 'targetsRemove': return `材料から${list.map(id => `「${thinkName(vault, id)}」`).join('')}を外す`;
    case 'schedule': return list[0] ? `定期実行を「${list[0]}」にする` : '定期実行をやめる';
    default: return `${label}を「${list[0]}」にする`;
  }
}

/** chat に残す、提案の一覧（承認は AIChat のボタンで行う） */
export function formatProjectEditsForChat(vault: TTVault, list: HarnessProjectEdit[]): string {
  if (!list.length) return '';
  return [
    '### project の変更の提案（未承認。AIChat で承認すると project に反映されます）',
    ...list.map(e => `- ${describeProjectEdit(vault, e)}（本人の発言:「${e.userQuote}」）`),
  ].join('\n');
}

/** ハーネスの依頼文に足す、変更の提案の書き方 */
export function projectEditPromptLines(): string[] {
  return [
    '# project の変更の提案（利用者が、やりたいこと・できあがりの目安・進め方・守ること・材料・定期実行・名前を変えたいと言ったとき）',
    'projectファイルは書き換えず、応答の JSON の "projectEdits" で提案する。利用者が承認したものだけをアプリが書き込む。'
      + '「今後は」の働き方のルールは訂正の提案（rules）、この project そのものの中身の変更はこちら。',
    '```json',
    '{ "projectEdits": [ { "kind": "title | purpose | doneCriteria | approach | conditions | targetsAdd | targetsRemove | schedule", "value": "新しい値", "userQuote": "利用者の発言の写し", "reason": "理由" } ] }',
    '```',
    '- conditions の value は、守ることの新しい一覧全体（文字列の配列）。targetsAdd・targetsRemove の value は材料の thinkid の配列。',
    '- schedule の value は「毎日 08:00」「平日 09:00」「毎週 月 08:00」などの書き方。やめるときは空文字。',
    '- userQuote には今回の利用者の発言から、根拠になる部分をそのまま写す（言い換えない）。最大5件。',
    '',
  ];
}
