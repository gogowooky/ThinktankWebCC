/**
 * liteSettings.ts
 * 簡易版の画面の設定。ホストが %LOCALAPPDATA%\ThinktankLite\settings.json に文字列のまま保存する。
 */

import { CONTENT_TYPES, type ContentType } from '../../types';

export type LiteViewMode = 'editor' | 'preview';

/** エディタの表示オプション（[ExOpt] のキーで切り替える）。書いていないものは既定（docs/DefaultColor.md）のまま */
export type LiteEditorOptions = Partial<Record<
  'lineNumbers' | 'wordWrap' | 'minimap' | 'showFullWidthSpace' | 'unicodeHighlight' | 'bracketPairColorization', boolean>>;

const EDITOR_OPTION_KEYS = ['lineNumbers', 'wordWrap', 'minimap', 'showFullWidthSpace', 'unicodeHighlight', 'bracketPairColorization'] as const;

/** Highlighter（本体の ToolBar.HighlighterMode.*）。語はカンマで区切ったグループごとに色が変わる */
export interface LiteHighlighter {
  text: string;
  matchCase: boolean;
  isRegex: boolean;
  matchWidth: boolean;
}

export const DEFAULT_LITE_HIGHLIGHTER: LiteHighlighter = { text: '', matchCase: false, isRegex: false, matchWidth: false };

export interface LiteSettings {
  vaultRoot: string;
  /** 最近開いたフォルダ（新しい順） */
  recentRoots: string[];
  listWidth: number;
  isListOpen: boolean;
  lastOpenId: string;
  viewMode: LiteViewMode;
  editorOptions: LiteEditorOptions;
  /** Think一覧に出す種別（本体の Thinktank パネルと共通） */
  visibleTypes: ContentType[];
  highlighter: LiteHighlighter;
}

export const DEFAULT_LITE_SETTINGS: LiteSettings = {
  vaultRoot: '',
  recentRoots: [],
  listWidth: 300,
  isListOpen: true,
  lastOpenId: '',
  viewMode: 'editor',
  editorOptions: {},
  // 簡易版はこれまで全種別を出していたので、既定でも何も隠さない
  visibleTypes: [...CONTENT_TYPES],
  highlighter: { ...DEFAULT_LITE_HIGHLIGHTER },
};

const MAX_RECENT = 8;

export function parseLiteSettings(text: string | null): LiteSettings {
  if (!text) return { ...DEFAULT_LITE_SETTINGS };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ...DEFAULT_LITE_SETTINGS };
  }
  if (typeof raw !== 'object' || raw === null) return { ...DEFAULT_LITE_SETTINGS };
  const o = raw as Record<string, unknown>;
  const str = (v: unknown, d: string) => (typeof v === 'string' ? v : d);
  return {
    vaultRoot: str(o.vaultRoot, ''),
    recentRoots: Array.isArray(o.recentRoots) ? o.recentRoots.filter((r): r is string => typeof r === 'string').slice(0, MAX_RECENT) : [],
    listWidth: typeof o.listWidth === 'number' && Number.isFinite(o.listWidth) ? Math.min(800, Math.max(180, o.listWidth)) : DEFAULT_LITE_SETTINGS.listWidth,
    isListOpen: typeof o.isListOpen === 'boolean' ? o.isListOpen : true,
    lastOpenId: str(o.lastOpenId, ''),
    viewMode: o.viewMode === 'preview' ? 'preview' : 'editor',
    editorOptions: parseEditorOptions(o.editorOptions),
    visibleTypes: parseVisibleTypes(o.visibleTypes),
    highlighter: parseHighlighter(o.highlighter),
  };
}

function parseHighlighter(raw: unknown): LiteHighlighter {
  if (typeof raw !== 'object' || raw === null) return { ...DEFAULT_LITE_HIGHLIGHTER };
  const o = raw as Record<string, unknown>;
  const flag = (v: unknown) => v === true;
  return {
    text: typeof o.text === 'string' ? o.text : '',
    matchCase: flag(o.matchCase),
    isRegex: flag(o.isRegex),
    matchWidth: flag(o.matchWidth),
  };
}

function parseVisibleTypes(raw: unknown): ContentType[] {
  if (!Array.isArray(raw)) return [...CONTENT_TYPES];
  // 並びは本体の種別ボタンの順に揃え、知らない名前（将来の種別など）は捨てる
  return CONTENT_TYPES.filter((t) => raw.includes(t));
}

function parseEditorOptions(raw: unknown): LiteEditorOptions {
  if (typeof raw !== 'object' || raw === null) return {};
  const o = raw as Record<string, unknown>;
  const options: LiteEditorOptions = {};
  for (const key of EDITOR_OPTION_KEYS) {
    const v = o[key];
    if (typeof v === 'boolean') options[key] = v;
  }
  return options;
}

export function serializeLiteSettings(settings: LiteSettings): string {
  return JSON.stringify(settings, null, 2);
}

export function withRecentRoot(settings: LiteSettings, root: string): LiteSettings {
  const recent = [root, ...settings.recentRoots.filter((r) => r.toLowerCase() !== root.toLowerCase())].slice(0, MAX_RECENT);
  return { ...settings, vaultRoot: root, recentRoots: recent };
}
