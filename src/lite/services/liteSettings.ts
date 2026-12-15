/**
 * liteSettings.ts
 * 簡易版の画面の設定。ホストが %LOCALAPPDATA%\ThinktankLite\settings.json に文字列のまま保存する。
 */

export type LiteViewMode = 'editor' | 'preview';

export interface LiteSettings {
  vaultRoot: string;
  /** 最近開いたフォルダ（新しい順） */
  recentRoots: string[];
  listWidth: number;
  isListOpen: boolean;
  lastOpenId: string;
  viewMode: LiteViewMode;
}

export const DEFAULT_LITE_SETTINGS: LiteSettings = {
  vaultRoot: '',
  recentRoots: [],
  listWidth: 300,
  isListOpen: true,
  lastOpenId: '',
  viewMode: 'editor',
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
  };
}

export function serializeLiteSettings(settings: LiteSettings): string {
  return JSON.stringify(settings, null, 2);
}

export function withRecentRoot(settings: LiteSettings, root: string): LiteSettings {
  const recent = [root, ...settings.recentRoots.filter((r) => r.toLowerCase() !== root.toLowerCase())].slice(0, MAX_RECENT);
  return { ...settings, vaultRoot: root, recentRoots: recent };
}
