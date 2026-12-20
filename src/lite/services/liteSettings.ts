/**
 * liteSettings.ts
 * 簡易版の画面の設定。ホストが %LOCALAPPDATA%\ThinktankLite\settings.json に文字列のまま保存する。
 */

import { CONTENT_TYPES, type ContentType } from '../../types';
import { DEFAULT_COLUMNS, DEFAULT_SORT, type ColumnConfig, type SortConfig } from '../../components/ThinktankPanel/ColumnSortDialog';
import { DEFAULT_FILTER_VISIBILITY, type FilterVisibility } from '../../components/ThinktankPanel/FilterSelectDialog';

const columns = DEFAULT_COLUMNS.filter(c => !['Bundle', 'RelatedIDs'].includes(c.field));

export interface LiteListOptions {
  columns: ColumnConfig[];
  sort: SortConfig;
  filters: FilterVisibility;
}

export const DEFAULT_LIST_OPTIONS: LiteListOptions = { columns, sort: DEFAULT_SORT, filters: DEFAULT_FILTER_VISIBILITY };

function parseListOptions(raw: unknown): LiteListOptions {
  if (!raw || typeof raw !== 'object') return DEFAULT_LIST_OPTIONS;
  const value = raw as Partial<LiteListOptions>;
  const ordered: ColumnConfig[] = [];
  const remaining = new Map(columns.map(c => [c.field, c]));
  if (Array.isArray(value.columns)) for (const entry of value.columns) {
    const col = remaining.get(entry?.field);
    if (!col) continue;
    ordered.push({ ...col, visible: typeof entry.visible === 'boolean' ? entry.visible : col.visible });
    remaining.delete(col.field);
  }
  ordered.push(...remaining.values());
  const filters = { ...DEFAULT_FILTER_VISIBILITY };
  for (const key of Object.keys(filters) as (keyof FilterVisibility)[]) {
    const flag = value.filters?.[key];
    if (typeof flag === 'boolean') filters[key] = flag;
  }
  const s = value.sort;
  const sort = s && ((s.field === null && s.dir === null) ||
    (columns.some(c => c.field === s.field) && (s.dir === 'asc' || s.dir === 'desc'))) ? s : DEFAULT_SORT;
  return { columns: ordered.some(c => c.visible) ? ordered : columns, filters, sort };
}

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
  thinkMode: boolean;
  seedsWidth: number;
  harvestWidth: number;
  splitRatio: number;
  vaultRoot: string;
  /** 最近開いたフォルダ（新しい順） */
  recentRoots: string[];
  listWidth: number;
  listOptions: LiteListOptions;
  singleClickOpen: boolean;
  showTabs: boolean;
  fontSize: number;
  isListOpen: boolean;
  lastOpenId: string;
  viewMode: LiteViewMode;
  editorOptions: LiteEditorOptions;
  /** Think一覧に出す種別（本体の Thinktank パネルと共通） */
  visibleTypes: ContentType[];
  highlighter: LiteHighlighter;
}

export const DEFAULT_LITE_SETTINGS: LiteSettings = {
  thinkMode: false,
  seedsWidth: 280,
  harvestWidth: 320,
  splitRatio: 50,
  vaultRoot: '',
  recentRoots: [],
  listWidth: 300,
  listOptions: DEFAULT_LIST_OPTIONS,
  singleClickOpen: true,
  showTabs: true,
  fontSize: 14,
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
  const bounded = (v: unknown, fallback: number, min: number, max: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fallback;
  return {
    thinkMode: o.thinkMode === true,
    seedsWidth: bounded(o.seedsWidth, 280, 200, 600),
    harvestWidth: bounded(o.harvestWidth, 320, 240, 600),
    splitRatio: bounded(o.splitRatio, 50, 20, 80),
    vaultRoot: str(o.vaultRoot, ''),
    listOptions: parseListOptions(o.listOptions),
    singleClickOpen: o.singleClickOpen !== false,
    showTabs: o.showTabs !== false,
    fontSize: typeof o.fontSize === 'number' ? Math.max(10, Math.min(28, Math.round(o.fontSize))) : 14,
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
