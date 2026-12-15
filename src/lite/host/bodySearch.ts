/**
 * bodySearch.ts
 * ホストの searchBodies（lite/host/LiteBodySearch.cs）と同じ照合を JS で行う。
 * 見本のホスト（mockHost）とテスト用のホスト（fsLiteHost）が使い、実際のホストと同じ結果を返すようにする。
 */
import { parseMdRecord } from '../../../shared/vaultFormat';
import type { BodySearchHits } from './hostTypes';

/** 本体の parseMdRecord と同じく frontmatter を除いた本文で、大文字小文字を区別せずに探す */
export function matchBodyTerms(md: string, terms: readonly string[]): number[] {
  const body = parseMdRecord(md).body.toLowerCase();
  const hits: number[] = [];
  terms.forEach((t, i) => {
    const term = t.toLowerCase();
    if (term && body.includes(term)) hits.push(i);
  });
  return hits;
}

export function searchBodiesIn(files: Iterable<[string, string]>, terms: readonly string[]): BodySearchHits {
  const result: BodySearchHits = {};
  if (terms.length === 0) return result;
  for (const [id, md] of files) {
    const hits = matchBodyTerms(md, terms);
    if (hits.length > 0) result[id] = hits;
  }
  return result;
}
