/**
 * liteSearch.ts
 * 簡易版の全文検索と種別の絞り込み。検索語の書き方と照合の規則は本体と同じ（shared/searchIndex.ts の
 * parseSearchQuery・searchVaultRecords）：title: / tag:(kw:) / category:(type:) / id: と、本文・タイトル・タグのどれかに
 * あればよい自由語をすべて満たすものを、更新の新しい順に最大200件返す。
 * 本文の照合だけはホスト（LiteBodySearch.cs）に任せ、全文を画面へ送らない。
 */
import { parseSearchQuery, type ParsedSearchQuery } from '../../../shared/searchIndex';
import { CONTENT_TYPES, type ContentType } from '../../types';
import type { BodySearchHits, LiteHost } from '../host/hostTypes';
import type { LiteThinkMeta } from './LiteVault';

/** 本体の Think一覧の検索（searchVaultRecords）と同じ上限 */
export const LITE_SEARCH_LIMIT = 200;

const KNOWN_TYPES: ReadonlySet<string> = new Set(CONTENT_TYPES);

/**
 * 保存されている分類名を画面の種別に読み替える（本体の TTThink.contentTypeOf と同じ）。
 * 手で置いた .md など分類の無いもの・知らない分類は、本体が開くときと同じくメモとして扱う。
 */
export function liteContentType(category: string): ContentType {
  if (category === 'bundle') return 'project';
  if (category === 'abstract') return 'memo';
  return KNOWN_TYPES.has(category) ? (category as ContentType) : 'memo';
}

export function filterByTypes(items: readonly LiteThinkMeta[], visibleTypes: ReadonlySet<ContentType>): LiteThinkMeta[] {
  if (visibleTypes.size === CONTENT_TYPES.length) return [...items];
  return items.filter((m) => visibleTypes.has(liteContentType(m.category)));
}

function hasTerms(q: ParsedSearchQuery): boolean {
  return q.titleTerms.length + q.tagTerms.length + q.categoryTerms.length + q.idTerms.length + q.freeTerms.length > 0;
}

/** 本体の searchVaultRecords の照合を、本文の代わりに「本文にあった語の添字」で行う */
export function matchLiteSearch(
  metas: readonly LiteThinkMeta[],
  query: ParsedSearchQuery,
  bodyHits: BodySearchHits,
  limit = LITE_SEARCH_LIMIT,
): LiteThinkMeta[] {
  if (!hasTerms(query)) return [];
  const matched = metas.filter((m) => {
    const title = m.title.toLowerCase();
    const tags = m.keywords.toLowerCase();
    const category = m.category.toLowerCase();
    const id = m.id.toLowerCase();
    if (query.titleTerms.some((t) => !title.includes(t))) return false;
    if (query.tagTerms.some((t) => !tags.includes(t))) return false;
    if (query.categoryTerms.some((t) => category !== t)) return false;
    if (query.idTerms.some((t) => !id.includes(t))) return false;
    const inBody = bodyHits[m.id] ?? [];
    return query.freeTerms.every((t, i) => inBody.includes(i) || title.includes(t) || tags.includes(t));
  });
  matched.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return matched.slice(0, limit);
}

export async function searchLiteThinks(
  host: Pick<LiteHost, 'searchBodies'>,
  metas: readonly LiteThinkMeta[],
  rawQuery: string,
  limit = LITE_SEARCH_LIMIT,
): Promise<LiteThinkMeta[]> {
  const query = parseSearchQuery(rawQuery);
  if (!hasTerms(query)) return [];
  const bodyHits = query.freeTerms.length > 0 ? await host.searchBodies(query.freeTerms) : {};
  return matchLiteSearch(metas, query, bodyHits, limit);
}
