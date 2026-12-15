/**
 * 簡易版の全文検索が、本体の searchVaultRecords と同じ Think を同じ順で返すことを確かめる。
 */
import { describe, expect, it } from 'vitest';
import { CONTENT_TYPES } from '../../types';
import { searchVaultRecords } from '../../../shared/searchIndex';
import { parseMdRecord, serializeMdRecord, toVaultThinkMeta } from '../../../shared/vaultFormat';
import { matchBodyTerms, searchBodiesIn } from '../host/bodySearch';
import { DEFAULT_LITE_SETTINGS, parseLiteSettings } from '../services/liteSettings';
import { parseHeads } from './LiteVault';
import { filterByTypes, liteContentType, searchLiteThinks } from './liteSearch';

interface Seed { id: string; category: string; title: string; keywords?: string; body: string; updatedAt: string }

const SEEDS: Seed[] = [
  { id: '2026-01-01-000000', category: 'memo', title: '会議メモ', keywords: 'tokyo,営業', body: '東京で打ち合わせ\nAlpha 案を検討', updatedAt: '2026-01-01T00:00:00.000Z' },
  { id: '2026-01-02-000000', category: 'table', title: '売上表', body: '| 月 | Alpha |\n| 1 | 10 |', updatedAt: '2026-01-03T00:00:00.000Z' },
  { id: '2026-01-03-000000', category: 'chat', title: 'Alpha について', body: '雑談', updatedAt: '2026-01-02T00:00:00.000Z' },
  { id: '2026-01-04-000000', category: 'bundle', title: '旧プロジェクト', body: '対象: 東京', updatedAt: '2026-01-04T00:00:00.000Z' },
  { id: '2026-01-05-000000', category: 'memo', title: 'frontmatter だけに語', keywords: '', body: '本文', updatedAt: '2026-01-05T00:00:00.000Z' },
];

const mdOf = (s: Seed) => serializeMdRecord({
  thinkid: s.id, category: s.category, title: s.title, keywords: s.keywords ?? null, createdAt: s.updatedAt, updatedAt: s.updatedAt, body: s.body,
});
const files = SEEDS.map((s): [string, string] => [s.id, mdOf(s)]);
const metas = parseHeads(files.map(([id, md]) => ({ id, head: md, mtimeMs: 0, size: md.length, hasSupport: false })));
const host = { searchBodies: async (terms: readonly string[]) => searchBodiesIn(files, terms) };

function mainResult(query: string): string[] {
  const records = files.map(([id, md]) => {
    const record = parseMdRecord(md, id);
    return { meta: toVaultThinkMeta(record), body: record.body };
  });
  return searchVaultRecords(records, query).map((m) => m.thinkid);
}

describe('liteSearch', () => {
  it.each([
    'alpha', '東京', 'ALPHA 東京', 'tag:tokyo', 'kw:営業 alpha', 'title:会議', 'type:table', 'category:bundle',
    'id:01-03', '"alpha について"', 'memo', 'thinkid', 'title:', 'ない語',
  ])('本体と同じ結果を返す: %s', async (query) => {
    const lite = await searchLiteThinks(host, metas, query);
    expect(lite.map((m) => m.id)).toEqual(mainResult(query));
  });

  it('本文・タイトル・タグのどこにあっても当たり、更新の新しい順に並ぶ', async () => {
    const ids = (await searchLiteThinks(host, metas, 'alpha')).map((m) => m.id);
    expect(ids).toEqual(['2026-01-02-000000', '2026-01-03-000000', '2026-01-01-000000']);
    expect((await searchLiteThinks(host, metas, 'tokyo')).map((m) => m.id)).toEqual(['2026-01-01-000000']);
  });

  it('本文の照合は frontmatter を含めない', () => {
    const [, md] = files[4];
    expect(matchBodyTerms(md, ['category', '本文', 'FRONTMATTER'])).toEqual([1]);
  });

  it('空の検索は何も返さない（全件を出すのは呼び出し側）', async () => {
    expect(await searchLiteThinks(host, metas, '   ')).toEqual([]);
  });

  it('保存されている分類名を本体と同じ種別に読み替える', () => {
    expect(liteContentType('bundle')).toBe('project');
    expect(liteContentType('abstract')).toBe('memo');
    expect(liteContentType('')).toBe('memo');
    expect(liteContentType('future-type')).toBe('memo');
    expect(liteContentType('html')).toBe('html');
  });

  it('種別で絞り込む（旧 bundle は project として扱う）', () => {
    expect(filterByTypes(metas, new Set(['project'])).map((m) => m.id)).toEqual(['2026-01-04-000000']);
    expect(filterByTypes(metas, new Set(['memo', 'table'])).map((m) => m.category)).toEqual(['memo', 'table', 'memo']);
    expect(filterByTypes(metas, new Set())).toEqual([]);
  });

  it('表示する種別を設定に残し、知らない名前は捨てる', () => {
    expect(DEFAULT_LITE_SETTINGS.visibleTypes).toEqual(CONTENT_TYPES);
    expect(parseLiteSettings('{"visibleTypes":["table","memo","nope"]}').visibleTypes).toEqual(['memo', 'table']);
    expect(parseLiteSettings('{"visibleTypes":[]}').visibleTypes).toEqual([]);
    expect(parseLiteSettings('{}').visibleTypes).toEqual(CONTENT_TYPES);
  });
});
