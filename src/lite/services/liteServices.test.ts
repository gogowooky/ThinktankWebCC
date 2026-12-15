import { describe, expect, it } from 'vitest';
import { classifyCursorText, formatDroppedPath } from './liteCursorTarget';
import { DEFAULT_LITE_SETTINGS, parseLiteSettings, serializeLiteSettings, withRecentRoot } from './liteSettings';
import { filterThinks } from '../components/LiteThinktankPanel/LiteThinktankPanel';

describe('classifyCursorText', () => {
  it('[memo:ID] は Think を開き、行番号・検索語の指定も読む', () => {
    expect(classifyCursorText('[memo:2026-12-01-090000]')).toEqual({ kind: 'think', id: '2026-12-01-090000', jump: undefined });
    expect(classifyCursorText('[THINK:2026-12-01-090000, 12]')).toEqual({ kind: 'think', id: '2026-12-01-090000', jump: { kind: 'line', line: 12 } });
    expect(classifyCursorText('[chat:2026-12-01-090000,見出し]')).toEqual({ kind: 'think', id: '2026-12-01-090000', jump: { kind: 'search', word: '見出し' } });
  });

  it('[link:ID] [file:ID] などは linkファイルとして扱う', () => {
    expect(classifyCursorText('[file:2026-12-01-090000]')).toEqual({ kind: 'linkThink', id: '2026-12-01-090000' });
    expect(classifyCursorText('[gdrive:2026-12-01-090000]')).toEqual({ kind: 'linkThink', id: '2026-12-01-090000' });
  });

  it('URL とローカルのパスは外部で開き、AI などのタグは扱わない', () => {
    expect(classifyCursorText('https://example.com/a')).toEqual({ kind: 'external', target: 'https://example.com/a' });
    expect(classifyCursorText('C:\\work\\a.txt')).toEqual({ kind: 'external', target: 'C:\\work\\a.txt' });
    expect(classifyCursorText('[gemini:相談]').kind).toBe('unsupported');
    expect(classifyCursorText('').kind).toBe('unsupported');
  });

  it('空白を含むパスは引用符で囲んで挿入する', () => {
    expect(formatDroppedPath('C:\\a b\\c.txt')).toBe('"C:\\a b\\c.txt"');
    expect(formatDroppedPath('C:\\ab\\c.txt')).toBe('C:\\ab\\c.txt');
  });
});

describe('liteSettings', () => {
  it('壊れた設定や未知の値は既定に戻す', () => {
    expect(parseLiteSettings(null)).toEqual(DEFAULT_LITE_SETTINGS);
    expect(parseLiteSettings('{')).toEqual(DEFAULT_LITE_SETTINGS);
    expect(parseLiteSettings('{"listWidth": 5000, "viewMode": "x"}')).toMatchObject({ listWidth: 800, viewMode: 'editor' });
  });

  it('最近開いたフォルダは重ねず新しい順に並べる', () => {
    const s = withRecentRoot(withRecentRoot(DEFAULT_LITE_SETTINGS, 'C:\\a'), 'C:\\b');
    expect(withRecentRoot(s, 'c:\\A').recentRoots).toEqual(['c:\\A', 'C:\\b']);
    expect(parseLiteSettings(serializeLiteSettings(s))).toEqual(s);
  });
});

describe('filterThinks', () => {
  const items = [
    { id: '2026-01-01-000000', title: '会議メモ 東京', category: 'memo', keywords: '', createdAt: '', updatedAt: '', sizeBytes: 0 },
    { id: '2026-01-02-000000', title: '買い物', category: 'memo', keywords: '', createdAt: '', updatedAt: '', sizeBytes: 0 },
  ];
  it('空白で区切ったすべての語をタイトルか ID に含むものを残す', () => {
    expect(filterThinks(items, '会議　東京').map((m) => m.title)).toEqual(['会議メモ 東京']);
    expect(filterThinks(items, '01-02').map((m) => m.title)).toEqual(['買い物']);
    expect(filterThinks(items, '')).toHaveLength(2);
  });
});
