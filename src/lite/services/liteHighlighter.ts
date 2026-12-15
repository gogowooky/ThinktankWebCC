/**
 * liteHighlighter.ts
 * Highlighter の語の足し方。本体の ToolBar.HighlighterMode.Text:AddSelected と
 * utils/highlighterKeyword.ts（絞り込みの語を足す）と同じく、カンマで区切ったグループの末尾に足し、同じ語は足さない。
 */

/** text（"a,b"）に語を足した値。語が空か、もうあれば text をそのまま返す */
export function addHighlighterGroup(text: string, word: string): string {
  const trimmed = word.trim();
  if (!trimmed) return text;
  const groups = text.split(',').map((g) => g.trim()).filter((g) => g.length > 0);
  if (groups.includes(trimmed)) return text;
  return [...groups, trimmed].join(',');
}

/** 選択文字から足す語（改行を含む選択は1行目だけ。本体の AddSelected と同じ） */
export function highlighterWordOfSelection(selected: string): string {
  return selected.split('\n')[0].trim();
}
