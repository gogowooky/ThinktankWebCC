/**
 * liteCursorTarget.ts
 * カーソル位置の文字（URL・パス・タグ）を、簡易版で何をするかに振り分ける。
 * 判定の規則は本体の TextEditor.CurrentEditor.DoOnCursorPos（src/views/actions/cursorContentHelpers.ts の
 * classifyTagSubTag）に合わせ、外部連携（AI・Gmail・Web 検索など）のタグは扱わない。
 */
import type { EditorJump } from '../../utils/editorJump';
import { isLocalPathTarget, parseLinkTag } from '../../utils/linkFormat';

export type CursorTarget =
  | { kind: 'think'; id: string; jump?: EditorJump }
  /** [link:ID] [file:ID] などの linkファイル参照。linkファイルの # Link を外部で開く */
  | { kind: 'linkThink'; id: string }
  | { kind: 'external'; target: string }
  | { kind: 'unsupported'; message: string };

// 本体の cursorContentHelpers.ts の THINK_ID_RE と同じ（[memo:ID,行番号] / [memo:ID,検索語] を許す）
const THINK_ID_WITH_SUFFIX_RE = /^(\d{4}-\d{2}-\d{2}-\d{6})(?:\s*,\s*(\S(?:.*\S)?))?\s*$/;

// Think を開くタグ。本体の 'Think' 扱いに、Project の # 対象 に並ぶ種別名（vaultFormat.projectTargetTag）を加える
const THINK_TAG_KEYS = new Set(['think', 'thinktank', 'memo', 'aiview', 'aiwork', 'chat', 'project', 'bundle', 'table', 'html']);

function jumpOf(suffix: string | undefined): EditorJump | undefined {
  if (suffix === undefined) return undefined;
  return /^\d+$/.test(suffix) ? { kind: 'line', line: Number(suffix) } : { kind: 'search', word: suffix };
}

export function classifyCursorText(text: string): CursorTarget {
  const t = text.trim();
  if (!t) return { kind: 'unsupported', message: 'カーソルの位置に URL・パス・タグがありません' };

  if (t.startsWith('[') && t.endsWith(']')) {
    const link = parseLinkTag(t);
    if (link) return { kind: 'linkThink', id: link.thinkId };
    const inner = t.slice(1, -1);
    const colon = inner.indexOf(':');
    if (colon > 0) {
      const key = inner.slice(0, colon).trim().toLowerCase();
      const m = inner.slice(colon + 1).trim().match(THINK_ID_WITH_SUFFIX_RE);
      if (m && THINK_TAG_KEYS.has(key)) return { kind: 'think', id: m[1], jump: jumpOf(m[2]) };
    }
    return { kind: 'unsupported', message: `簡易版では開けないタグです: ${t}` };
  }

  if (/^(?:https?|mailto):/i.test(t) || /^file:\/\//i.test(t)) return { kind: 'external', target: t };
  if (isLocalPathTarget(t)) return { kind: 'external', target: t };
  return { kind: 'unsupported', message: `開けません: ${t}` };
}

/** Explorer から落としたパスを本文に入れる形にする。空白を含むパスは本体の書式と同じく引用符で囲む */
export function formatDroppedPath(path: string): string {
  return /\s/.test(path) ? `"${path}"` : path;
}
