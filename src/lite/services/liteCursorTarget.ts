/**
 * liteCursorTarget.ts
 * カーソル位置の文字（URL・パス・タグ）を、簡易版で何をするかに振り分ける。
 * 判定の規則は本体の TextEditor.CurrentEditor.DoOnCursorPos（src/views/actions/cursorTagKind.ts の
 * classifyTagSubTag と、cursorOpenActions.ts・cursorTagOpenActions.ts の :Open）に合わせる。
 * 外部連携（AI・Gmail・Chat 検索）のタグは扱わない。
 */
import type { EditorJump } from '../../utils/editorJump';
import { isLocalPathTarget, parseLinkTag } from '../../utils/linkFormat';
// [memo:ID,行番号] / [memo:ID,検索語] を許す。本体の判別と同じものを使う
import { THINK_ID_RE, classifyTagSubTag } from '../../views/actions/cursorTagKind';

export type CursorTarget =
  | { kind: 'think'; id: string; jump?: EditorJump }
  /** [link:ID] [file:ID] などの linkファイル参照。linkファイルの # Link を外部で開く */
  | { kind: 'linkThink'; id: string }
  | { kind: 'external'; target: string }
  /** [Google:語] などの検索タグ（URL は searchTagUrls.ts の buildWebSearchTagUrl で作る） */
  | { kind: 'webSearch'; text: string }
  /** [GoogleRoute:…] [YahooTransfer:…]（URL は buildGoogleRouteUrl / buildYahooTransferUrl） */
  | { kind: 'route'; service: 'GoogleRoute' | 'YahooTransfer'; arg: string }
  /** [TAG] [memo:語] … タイトルで一覧を絞り込む。allTypes は種別ボタンを全選択に戻す（本体と同じ） */
  | { kind: 'titleFilter'; value: string; allTypes: boolean }
  /** [memo:>語] … コンテンツで検索する */
  | { kind: 'contentSearch'; value: string }
  /** [:>名前] は [:名前] で始まる行へ、[:名前] は Highlighter に入れる */
  | { kind: 'anchorJump'; name: string }
  | { kind: 'anchorHighlight'; name: string }
  | { kind: 'unsupported'; message: string };

// 本体の 'Think' 扱いに加えて、Project の # 対象 に並ぶ種別名（vaultFormat.projectTargetTag）も ID なら開く
const PROJECT_TARGET_KEYS = new Set(['project', 'bundle', 'table', 'html']);

function jumpOf(suffix: string | undefined): EditorJump | undefined {
  if (suffix === undefined) return undefined;
  return /^\d+$/.test(suffix) ? { kind: 'line', line: Number(suffix) } : { kind: 'search', word: suffix };
}

function classifyTag(t: string): CursorTarget {
  const link = parseLinkTag(t);
  if (link) return { kind: 'linkThink', id: link.thinkId };
  const inner = t.slice(1, -1);
  const colon = inner.indexOf(':');
  const key = colon > 0 ? inner.slice(0, colon).trim().toLowerCase() : '';
  const value = colon >= 0 ? inner.slice(colon + 1).trim() : '';
  const id = value.match(THINK_ID_RE);
  if (id && PROJECT_TARGET_KEYS.has(key)) return { kind: 'think', id: id[1], jump: jumpOf(id[2]) };

  switch (classifyTagSubTag(t)) {
    case 'Anchor':
      if (inner.startsWith(':>')) return { kind: 'anchorJump', name: inner.slice(2) };
      return { kind: 'anchorHighlight', name: inner.slice(1) };
    case 'Think':
      if (colon < 0) return { kind: 'titleFilter', value: inner, allTypes: false };
      if (id) return { kind: 'think', id: id[1], jump: jumpOf(id[2]) };
      if (value.startsWith('>')) return { kind: 'contentSearch', value: value.slice(1).trim() };
      return { kind: 'titleFilter', value, allTypes: true };
    case 'GoogleRoute':
      return { kind: 'route', service: 'GoogleRoute', arg: inner.slice(colon + 1) };
    case 'YahooTransfer':
      return { kind: 'route', service: 'YahooTransfer', arg: inner.slice(colon + 1) };
    case 'WebSearch':
      return { kind: 'webSearch', text: t };
    default:
      return { kind: 'unsupported', message: `簡易版では開けないタグです: ${t}` };
  }
}

export function classifyCursorText(text: string): CursorTarget {
  const t = text.trim();
  if (!t) return { kind: 'unsupported', message: 'カーソルの位置に URL・パス・タグがありません' };
  if (t.startsWith('[') && t.endsWith(']')) return classifyTag(t);
  if (/^(?:https?|mailto):/i.test(t) || /^file:\/\//i.test(t)) return { kind: 'external', target: t };
  if (isLocalPathTarget(t)) return { kind: 'external', target: t };
  return { kind: 'unsupported', message: `開けません: ${t}` };
}

/** Explorer から落としたパスを本文に入れる形にする。空白を含むパスは本体の書式と同じく引用符で囲む */
export function formatDroppedPath(path: string): string {
  return /\s/.test(path) ? `"${path}"` : path;
}
