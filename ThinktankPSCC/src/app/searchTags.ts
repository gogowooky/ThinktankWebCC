/**
 * Default SearchTag definitions and parser/serializer ported from TTWebCC (`docs/DefaultSearchTag.md`).
 * Used by ToolBar Search mode (external browser search) and `TextEditor.Config.{Load,Reset,Save} target=searchTag`.
 */

export interface SearchTagEntry {
  readonly id: string;
  readonly description: string;
  readonly url: string;
}

export const DEFAULT_SEARCH_TAGS: readonly SearchTagEntry[] = [
  { id: 'Google', description: 'Google日', url: 'https://www.google.com/search?q={0}' },
  { id: 'GoogleE', description: 'Google英', url: 'https://www.google.co.jp/search?lr=lang_en&q={0}' },
  { id: 'Bing', description: 'Bing', url: 'https://www.bing.com/search?q={0}' },
  { id: 'Yahoo', description: 'Yahoo!', url: 'https://search.yahoo.co.jp/search?p={0}' },
  { id: 'Wikipedia', description: 'Wikipedia日', url: 'https://ja.wikipedia.org/wiki/{0}' },
  { id: 'WikipediaE', description: 'Wikipedia英', url: 'https://en.wikipedia.org/wiki/{0}' },
  { id: 'GoogleJE', description: 'Google日英翻訳', url: 'https://translate.google.com/?hl=ja&op=translate&sl=ja&tl=en&text={0}' },
  { id: 'GoogleEJ', description: 'Google英日翻訳', url: 'https://translate.google.com/?hl=ja&op=translate&sl=en&tl=ja&text={0}' },
  { id: 'GoogleMap', description: 'Googleマップ', url: 'https://google.com/maps/search/{0}' },
  { id: 'Youtube', description: 'Youtube', url: 'https://www.youtube.com/results?search_query={0}' },
  { id: 'Spotify', description: 'Spotify', url: 'https://open.spotify.com/search/{0}' },
  { id: 'GScholar', description: 'Googleスカラー', url: 'https://scholar.google.co.jp/scholar?q={0}' },
  { id: 'Pubmed', description: 'Pubmed', url: 'https://pubmed.ncbi.nlm.nih.gov/?term={0}' },
  { id: 'NIPH', description: '国立保健医療科学院', url: 'https://rctportal.niph.go.jp/s/result?t=chiken&q={0}' },
  { id: 'CTG', description: 'ClinicalTrials.gov', url: 'https://clinicaltrials.gov/search?term={0}' },
  { id: 'PMDA', description: '医薬品医療機器総合機構', url: 'https://www.pmda.go.jp/search.html?q={0}' },
  { id: 'KAKEN', description: '日本学術振興会科研費', url: 'https://kaken.nii.ac.jp/ja/search/?kw={0}' },
  { id: 'JST', description: '科学技術振興機構', url: 'https://www.jstage.jst.go.jp/result/global/-char/ja?globalSearchKey={0}' },
  { id: 'PMC', description: 'PubMed Central', url: 'https://www.ncbi.nlm.nih.gov/pmc/?term={0}' },
  { id: 'MHLW', description: '厚生労働省', url: 'https://www.mhlw.go.jp/search.html?q={0}' },
  { id: 'GoogleRoute', description: 'Googleルート', url: 'NoURL' },
  { id: 'YahooTransfer', description: 'Yahoo乗換案内', url: 'NoURL' },
  { id: 'Jump', description: '文書内ジャンプ', url: 'NoURL' },
  { id: 'Reference', description: '文書内参照先', url: 'NoURL' },
  { id: 'ThinkID', description: 'ThinkファイルID', url: 'NoURL' },
];

function isCommentLine(trimmed: string): boolean {
  return (
    trimmed.startsWith('#') ||
    trimmed.startsWith(';') ||
    trimmed.startsWith('>') ||
    trimmed.startsWith('|')
  );
}

/** Parse `ID, "Description", URL` lines (matching TTWebCC `parseSearchTagContent`). */
export function parseSearchTagContent(content: string): SearchTagEntry[] {
  const rows: SearchTagEntry[] = [];
  for (const rawLine of content.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || isCommentLine(trimmed)) continue;
    const firstComma = trimmed.indexOf(',');
    const lastComma = trimmed.lastIndexOf(',');
    if (firstComma === -1 || firstComma === lastComma) continue;
    const id = trimmed.slice(0, firstComma).trim();
    const description = trimmed.slice(firstComma + 1, lastComma).trim().replace(/^"|"$/g, '');
    const url = trimmed.slice(lastComma + 1).trim();
    if (id && description) {
      rows.push({ id, description, url: url || 'NoURL' });
    }
  }
  return rows;
}

/** Serialize SearchTag entries back to `ThinktankSearchTag` memo format (`# ID, "Description", URL`). */
export function serializeSearchTagContent(entries: readonly SearchTagEntry[]): string {
  const lines = [
    '# ID, "Description", URL',
    '; ThinktankPSCC タグ・外部検索サイト定義（NoURL は WebSearch 以外のアクションタグ）',
    '',
    ...entries.map((e) => `${e.id}, "${e.description.replace(/"/g, '')}", ${e.url || 'NoURL'}`),
    '',
  ];
  return lines.join('\n');
}

/** Return only entries with an external search URL template. */
export function getWebSearchSites(entries: readonly SearchTagEntry[]): SearchTagEntry[] {
  return entries.filter((e) => e.url && e.url !== 'NoURL' && /^https?:\/\//i.test(e.url));
}

/** Build an external search URL by substituting `{0}` with URL-encoded keyword. */
export function buildKeywordSearchUrl(
  entries: readonly SearchTagEntry[],
  searchId: string,
  keyword: string,
): { ok: true; url: string; site: SearchTagEntry } | { ok: false; error: string } {
  const trimmedWord = keyword.trim();
  if (!trimmedWord) {
    return { ok: false, error: '検索キーワードが空です。' };
  }
  const webSites = getWebSearchSites(entries);
  const needle = searchId.trim().toLowerCase();
  const site =
    webSites.find((s) => s.id.toLowerCase() === needle) ??
    webSites.find((s) => s.id.toLowerCase() === 'google') ??
    webSites[0];
  if (!site) {
    return { ok: false, error: `検索サイト「${searchId}」が見つかりません。` };
  }
  const encoded = encodeURIComponent(trimmedWord);
  const url = site.url.includes('{0}') ? site.url.replace(/\{0\}/g, encoded) : `${site.url}${encoded}`;
  return { ok: true, url, site };
}
