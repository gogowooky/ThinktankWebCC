import { describe, expect, it } from 'vitest';
import { classifyCursorText, formatDroppedPath } from './liteCursorTarget';
import { DEFAULT_LITE_SETTINGS, parseLiteSettings, serializeLiteSettings, withRecentRoot } from './liteSettings';
import { filterThinks } from '../components/LiteThinktankPanel/LiteThinktankPanel';
import { addHighlighterGroup, highlighterWordOfSelection } from './liteHighlighter';
import { colorStoreOfMemo } from './liteColorBinding';
import { getDefaultColorStyle } from '../../utils/defaultColor';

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
    expect(classifyCursorText('[mail:件名]').kind).toBe('unsupported');
    expect(classifyCursorText('').kind).toBe('unsupported');
  });

  it('検索タグ・ルート・アンカー・語のタグは、本体と同じ種類に振り分ける', () => {
    expect(classifyCursorText('[Google:東京 天気]')).toEqual({ kind: 'webSearch', text: '[Google:東京 天気]' });
    expect(classifyCursorText('[GoogleRoute:東京駅,大阪駅]')).toEqual({ kind: 'route', service: 'GoogleRoute', arg: '東京駅,大阪駅' });
    expect(classifyCursorText('[YahooTransfer:from 東京,to 大阪]')).toMatchObject({ kind: 'route', service: 'YahooTransfer' });
    expect(classifyCursorText('[:>手順]')).toEqual({ kind: 'anchorJump', name: '手順' });
    expect(classifyCursorText('[:手順]')).toEqual({ kind: 'anchorHighlight', name: '手順' });
    expect(classifyCursorText('[会議]')).toEqual({ kind: 'titleFilter', value: '会議', allTypes: false });
    expect(classifyCursorText('[memo:会議]')).toEqual({ kind: 'titleFilter', value: '会議', allTypes: true });
    expect(classifyCursorText('[memo:>議事録 東京]')).toEqual({ kind: 'contentSearch', value: '議事録 東京' });
    expect(classifyCursorText('[skill:2026-12-01-090000]')).toMatchObject({ kind: 'think', id: '2026-12-01-090000' });
    expect(classifyCursorText('[table:2026-12-01-090000]')).toMatchObject({ kind: 'think', id: '2026-12-01-090000' });
  });

  it('空白を含むパスは引用符で囲んで挿入する', () => {
    expect(formatDroppedPath('C:\\a b\\c.txt')).toBe('"C:\\a b\\c.txt"');
    expect(formatDroppedPath('C:\\ab\\c.txt')).toBe('C:\\ab\\c.txt');
  });
});

describe('liteSettings', () => {
  it('Thinkモードとパネル幅・分割比を復元し、極端な値は表示できる範囲に収める', () => {
    const settings = { ...DEFAULT_LITE_SETTINGS, thinkMode: true, seedsWidth: 222, harvestWidth: 432, splitRatio: 65 };
    expect(parseLiteSettings(serializeLiteSettings(settings))).toEqual(settings);
    expect(parseLiteSettings('{"thinkMode":"false","seedsWidth":0,"harvestWidth":9000,"splitRatio":101}'))
      .toMatchObject({ thinkMode: false, seedsWidth: 200, harvestWidth: 600, splitRatio: 80 });
  });

  it('以前の設定を読めて、文書タブ・列順・表示項目・絞り込みの設定を復元する', () => {
    const old = parseLiteSettings('{"listWidth":280}');
    expect(old.showTabs).toBe(true);
    expect(old.listOptions).toEqual(DEFAULT_LITE_SETTINGS.listOptions);
    const options = {
      ...old.listOptions,
      columns: [...old.listOptions.columns].reverse(),
      filters: { ...old.listOptions.filters, updatedDate: false },
    };
    const settings = { ...old, listOptions: options, showTabs: false, fontSize: 17, singleClickOpen: false };
    expect(parseLiteSettings(serializeLiteSettings(settings))).toEqual(settings);
    const broken = parseLiteSettings('{"fontSize":400,"listOptions":{"columns":[null,{"field":"ID"},{"field":"ID"}],"sort":{"field":"unknown","dir":"asc"}}}');
    expect(broken.fontSize).toBe(28);
    expect(broken.listOptions.sort).toEqual(old.listOptions.sort);
    expect(broken.listOptions.columns).toHaveLength(old.listOptions.columns.length);
  });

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

describe('Highlighter と色のメモ', () => {
  it('Highlighter の語は、同じものを重ねずにグループの末尾へ足す', () => {
    expect(addHighlighterGroup('', '東京')).toBe('東京');
    expect(addHighlighterGroup('東京, 大阪', '大阪')).toBe('東京, 大阪');
    expect(addHighlighterGroup('東京', ' 大阪 ')).toBe('東京,大阪');
    expect(highlighterWordOfSelection(' 一行目 \n二行目')).toBe('一行目');
  });

  it('Highlighter の設定は残り、壊れた値は既定に戻す', () => {
    const s = { ...DEFAULT_LITE_SETTINGS, highlighter: { text: 'a,b', matchCase: true, isRegex: false, matchWidth: true } };
    expect(parseLiteSettings(serializeLiteSettings(s)).highlighter).toEqual(s.highlighter);
    expect(parseLiteSettings('{"highlighter": "x"}').highlighter).toEqual(DEFAULT_LITE_SETTINGS.highlighter);
  });

  it('ThinktankColorBinding メモの行で既定の色を上書きし、メモに無い項目は既定のまま', () => {
    expect(colorStoreOfMemo(null)).toBeUndefined();
    const store = colorStoreOfMemo('ThinktankColorBinding\nTextEditor.Text, #111111, #eeeeee, -')!;
    expect(store['TextEditor.Text']).toMatchObject({ Color: '#111111', BgColor: '#eeeeee' });
    expect(store['TextEditor.Heading.Style1']).toEqual(getDefaultColorStyle('TextEditor.Heading.Style1'));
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
