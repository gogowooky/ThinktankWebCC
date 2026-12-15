/**
 * liteColorBinding.ts
 * Vault の「ThinktankColorBinding」メモから色を読む。本体の TextEditor.ColorBinding.Load と同じく、
 * 既定（docs/DefaultColor.md）に戻してからメモの行を重ねる（メモに無い項目は既定のまま）。
 */
import { createColorStatusDefaults, parseDefaultColor, type ColorStyle } from '../../utils/defaultColor';

export const COLOR_BINDING_MEMO_TITLE = 'ThinktankColorBinding';

/** 色のストア（StatusID → 色）。メモが無ければ undefined（各所が既定の色を使う） */
export function colorStoreOfMemo(memo: string | null | undefined): Record<string, ColorStyle> | undefined {
  if (memo == null) return undefined;
  const store = createColorStatusDefaults();
  for (const entry of parseDefaultColor(memo)) store[entry.statusId] = { ...entry.style };
  return store;
}
