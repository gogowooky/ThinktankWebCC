/**
 * Pure TextEditor cursor navigation, heading/folding/style/highlighter/link operations,
 * and per-pane Undo/Redo stack.
 * Keeps keyboard-driven editor actions deterministic and testable in Node without a DOM,
 * while sharing identical rules with the live Monaco Editor view.
 */

import { parseLinkTag, unquoteLinkValue } from './linkFormat.ts';
import { collectHeadings, findFrontmatterRange } from './markdownRenderer.ts';

export interface EditorHistoryEntry {
  readonly body: string;
  readonly caretPos: number;
}

export interface EditorUndoState {
  readonly undoStack: readonly EditorHistoryEntry[];
  readonly redoStack: readonly EditorHistoryEntry[];
}

const MAX_UNDO_DEPTH = 100;

export function createEmptyUndoState(): EditorUndoState {
  return { undoStack: [], redoStack: [] };
}

export function pushUndoEntry(
  state: EditorUndoState,
  entry: EditorHistoryEntry,
): EditorUndoState {
  const nextUndo = [...state.undoStack, entry];
  if (nextUndo.length > MAX_UNDO_DEPTH) {
    nextUndo.splice(0, nextUndo.length - MAX_UNDO_DEPTH);
  }
  return { undoStack: nextUndo, redoStack: [] };
}

export function clampPos(text: string, pos: number): number {
  if (!Number.isFinite(pos)) return 0;
  return Math.max(0, Math.min(text.length, Math.floor(pos)));
}

export function getLineBounds(text: string, pos: number): { start: number; end: number } {
  const p = clampPos(text, pos);
  const prevNl = text.lastIndexOf('\n', p - 1);
  const start = prevNl < 0 ? 0 : prevNl + 1;
  const nextNl = text.indexOf('\n', p);
  const end = nextNl < 0 ? text.length : nextNl;
  return { start, end };
}

/** Convert 0-based character offset to 1-based `{ line, column }`. */
export function offsetToLineColumn(text: string, offset: number): { line: number; column: number } {
  const p = clampPos(text, offset);
  let line = 1;
  let lineStart = 0;
  for (let i = 0; i < p; i++) {
    if (text[i] === '\n') {
      line += 1;
      lineStart = i + 1;
    }
  }
  return { line, column: p - lineStart + 1 };
}

/** Convert 1-based `{ line, column }` to 0-based character offset. */
export function lineColumnToOffset(text: string, lineNumber: number, column = 1): number {
  const lines = text.split('\n');
  const clampedLine = Math.max(1, Math.min(lines.length, Math.floor(lineNumber)));
  let offset = 0;
  for (let i = 0; i < clampedLine - 1; i++) {
    offset += lines[i].length + 1;
  }
  const maxCol = lines[clampedLine - 1].length + 1;
  const clampedCol = Math.max(1, Math.min(maxCol, Math.floor(column)));
  return offset + (clampedCol - 1);
}

// ── Word Boundary Rules (ported from canonical textEditorCursorMoveActions.ts) ──
const FULLWIDTH_SENTENCE_PUNCT = '。、，．！？；：・…‥';

function isWordSpace(ch: string): boolean {
  return /\s/.test(ch);
}

function isFullWidthChar(ch: string): boolean {
  const c = ch.codePointAt(0);
  if (c === undefined) return false;
  return (
    (c >= 0x1100 && c <= 0x115f) || // Hangul Jamo
    (c >= 0x2e80 && c <= 0x303e) || // CJK radicals / symbols
    (c >= 0x3041 && c <= 0x33ff) || // Kana / CJK compatibility
    (c >= 0x3400 && c <= 0x4dbf) || // CJK Ext A
    (c >= 0x4e00 && c <= 0x9fff) || // CJK Unified Ideographs
    (c >= 0xa000 && c <= 0xa4cf) || // Yi
    (c >= 0xac00 && c <= 0xd7a3) || // Hangul syllables
    (c >= 0xf900 && c <= 0xfaff) || // CJK compatibility ideographs
    (c >= 0xfe30 && c <= 0xfe4f) || // CJK compatibility forms
    (c >= 0xff00 && c <= 0xff60) || // Fullwidth ASCII/symbols (excluding halfwidth kana U+FF61+)
    (c >= 0xffe0 && c <= 0xffe6) // Fullwidth symbols
  );
}

function isFullWidthPunct(ch: string): boolean {
  return FULLWIDTH_SENTENCE_PUNCT.includes(ch);
}

function isWordBoundaryAt(lineText: string, i: number): boolean {
  const prev = lineText[i - 1];
  const cur = lineText[i];
  const prevSpace = isWordSpace(prev);
  const curSpace = isWordSpace(cur);
  if (prevSpace && !curSpace) return true;
  if (isFullWidthPunct(prev)) return true;
  if (!prevSpace && !curSpace && isFullWidthChar(prev) !== isFullWidthChar(cur)) return true;
  return false;
}

function computeHiddenLines(text: string, foldedLines?: ReadonlySet<number>): Set<number> {
  const hidden = new Set<number>();
  if (!foldedLines || foldedLines.size === 0) return hidden;
  const outline = buildHeadingOutline(text, foldedLines);
  for (const h of outline) {
    if (foldedLines.has(h.line) && h.scopeEndLine > h.line) {
      for (let ln = h.line + 1; ln <= h.scopeEndLine; ln++) hidden.add(ln);
    }
  }
  return hidden;
}

/** Move cursor by char, word, or line in direction next/prev (matching canonical textEditorCursorMoveActions). */
export function moveCursor(
  text: string,
  pos: number,
  unit: 'char' | 'word' | 'line',
  dir: 'next' | 'prev',
  foldedLines?: ReadonlySet<number>,
): number {
  const p = clampPos(text, pos);
  if (unit === 'char') {
    return clampPos(text, dir === 'next' ? p + 1 : p - 1);
  }

  const lines = text.split('\n');
  const lc = offsetToLineColumn(text, p);

  if (unit === 'word') {
    const lineText = lines[lc.line - 1] ?? '';
    const b = lc.column - 1;
    if (dir === 'prev') {
      let target = -1;
      for (let i = b - 1; i >= 1; i--) {
        if (isWordBoundaryAt(lineText, i)) {
          target = i;
          break;
        }
      }
      if (target === -1 && b > 0) target = 0;
      if (target === -1) {
        if (lc.line > 1) {
          const prevLine = lc.line - 1;
          return lineColumnToOffset(text, prevLine, (lines[prevLine - 1]?.length ?? 0) + 1);
        }
        return 0;
      }
      return lineColumnToOffset(text, lc.line, target + 1);
    }

    const len = lineText.length;
    let target = -1;
    for (let i = b + 1; i <= len - 1; i++) {
      if (isWordBoundaryAt(lineText, i)) {
        target = i;
        break;
      }
    }
    if (target === -1 && b < len) target = len;
    if (target === -1) {
      if (lc.line < lines.length) {
        return lineColumnToOffset(text, lc.line + 1, 1);
      }
      return text.length;
    }
    return lineColumnToOffset(text, lc.line, target + 1);
  }

  // unit === 'line'
  const hidden = computeHiddenLines(text, foldedLines);
  if (dir === 'prev') {
    if (lc.line <= 1) return 0;
    let targetLine = lc.line - 1;
    while (targetLine > 1 && hidden.has(targetLine)) targetLine--;
    return lineColumnToOffset(text, targetLine, lc.column);
  }
  if (lc.line >= lines.length) return text.length;
  let targetLine = lc.line + 1;
  while (targetLine <= lines.length && hidden.has(targetLine)) targetLine++;
  if (targetLine > lines.length) return text.length;
  return lineColumnToOffset(text, targetLine, lc.column);
}

/**
 * 3-stage `LineStart+` (`Ctrl+A`) and `LineEnd+` (`Ctrl+E`) matching canonical `textEditorCursorMoveActions.ts`:
 * - `lineStart`: line start -> document start (`L1:C1`) -> select all (caret at 0, anchor at doc end).
 * - `lineEnd`: line end -> document end (unfolding hiding regions) -> select all (anchor at 0, caret at doc end).
 */
export function moveCursorToRange(
  text: string,
  pos: number,
  target: 'lineStart' | 'lineEnd',
): { caretPos: number; selectionEnd: number; unfoldLastLine?: boolean } {
  const p = clampPos(text, pos);
  const { start, end } = getLineBounds(text, p);
  if (target === 'lineStart') {
    if (p > start) return { caretPos: start, selectionEnd: start };
    if (start > 0) return { caretPos: 0, selectionEnd: 0 };
    return { caretPos: 0, selectionEnd: text.length };
  }
  if (p < end) return { caretPos: end, selectionEnd: end };
  if (p < text.length) return { caretPos: text.length, selectionEnd: text.length, unfoldLastLine: true };
  return { caretPos: text.length, selectionEnd: 0 };
}

/** Single-offset helper (returns `caretPos` of `moveCursorToRange`). */
export function moveCursorTo(
  text: string,
  pos: number,
  target: 'lineStart' | 'lineEnd',
): number {
  return moveCursorToRange(text, pos, target).caretPos;
}

/** Delete selection or 1 character before caret (`Ctrl+H` / EraseBackward). */
export function eraseBackwardText(
  text: string,
  selStart: number,
  selEnd: number,
): { text: string; caret: number; changed: boolean } {
  const a = clampPos(text, Math.min(selStart, selEnd));
  const b = clampPos(text, Math.max(selStart, selEnd));
  if (a !== b) {
    return { text: text.slice(0, a) + text.slice(b), caret: a, changed: true };
  }
  if (a === 0) {
    return { text, caret: 0, changed: false };
  }
  return { text: text.slice(0, a - 1) + text.slice(a), caret: a - 1, changed: true };
}

/** Delete selection or 1 character after caret (`Delete`). */
export function deleteForwardText(
  text: string,
  selStart: number,
  selEnd: number,
): { text: string; caret: number; changed: boolean } {
  const a = clampPos(text, Math.min(selStart, selEnd));
  const b = clampPos(text, Math.max(selStart, selEnd));
  if (a !== b) {
    return { text: text.slice(0, a) + text.slice(b), caret: a, changed: true };
  }
  if (a >= text.length) {
    return { text, caret: a, changed: false };
  }
  return { text: text.slice(0, a) + text.slice(a + 1), caret: a, changed: true };
}

/** Insert text at selection range (replacing selection if non-empty). */
export function insertTextAtRange(
  text: string,
  selStart: number,
  selEnd: number,
  insertion: string,
): { text: string; caret: number } {
  const a = clampPos(text, Math.min(selStart, selEnd));
  const b = clampPos(text, Math.max(selStart, selEnd));
  const next = text.slice(0, a) + insertion + text.slice(b);
  return { text: next, caret: a + insertion.length };
}

// ── Heading Level Step (`TextEditor.Heading.Level.Step`) ────────────────────

export function getHeadingLevel(lineContent: string): number {
  const m = lineContent.match(/^(\s{0,3})(#{1,6})\s/);
  return m ? m[2].length : 0;
}

/**
 * Step heading level for `TextEditor.Heading.Level.Step` (`Ctrl+I` inc / `Shift+Ctrl+I` dec):
 * - `dir='inc'` with empty selection:
 *   - At column 1 of an existing heading (`level > 0`): inserts a new `# ` heading line directly above.
 *   - After column 1 on an existing heading (`level > 0`): increments level (`# ` -> `## `, up to 6).
 *   - On a non-heading line (`level === 0`): turns that line into a heading (if already prefixed with `#{1,6}`
 *     without a trailing space, inserts the missing space; otherwise prepends `# `).
 *   - Caret placement: when caret was on the leading `#*` prefix (`column <= indent + hashes + 1`),
 *     ensures a space immediately after the last `#` and moves caret right after that space;
 *     otherwise preserves the exact `(line, column)` position.
 * - `dir='inc'` with non-empty selection: increments all existing heading lines (`1..5`) in selection.
 * - `dir='dec'` (`Shift+Ctrl+I`): decrements heading level (`## ` -> `# `, `# ` -> plain) for all heading lines
 *   in cursor/selection range while keeping caret safely on the same line (never drifting to previous line).
 */
export function stepHeadingLevelInText(
  text: string,
  selStart: number,
  selEnd: number,
  dir: 'inc' | 'dec',
): { text: string; caret: number; changed: boolean } {
  const a = clampPos(text, Math.min(selStart, selEnd));
  const b = clampPos(text, Math.max(selStart, selEnd));
  const isSelectionEmpty = a === b;
  const startLC = offsetToLineColumn(text, a);
  const endLC = offsetToLineColumn(text, b);
  const lines = text.split('\n');

  if (dir === 'inc' && isSelectionEmpty) {
    const lineIdx = startLC.line - 1;
    const line = lines[lineIdx];
    const level = getHeadingLevel(line);
    const leadingMatch = line.match(/^(\s{0,3})(#*)/);
    const leadingPrefixLen = leadingMatch ? leadingMatch[1].length + leadingMatch[2].length : 0;
    const isOnLeadingHashes = startLC.column <= leadingPrefixLen + 1;

    const finalizeIncLine = (targetLine: string, textChanged: boolean) => {
      let finalLine = targetLine;
      let nextCol = startLC.column;
      let changed = textChanged;
      if (isOnLeadingHashes) {
        const hm = finalLine.match(/^(\s{0,3})(#+)(\s?)(.*)$/);
        if (hm) {
          if (!hm[3]) {
            finalLine = `${hm[1]}${hm[2]} ${hm[4]}`;
            changed = true;
          }
          nextCol = hm[1].length + hm[2].length + 2;
        }
      }
      lines[lineIdx] = finalLine;
      const nextText = changed ? lines.join('\n') : text;
      return {
        text: nextText,
        caret: lineColumnToOffset(nextText, startLC.line, nextCol),
        changed,
      };
    };

    if (level > 0) {
      if (startLC.column === 1) {
        // Heading line at column 1 -> insert a new `# ` heading line above, place caret right after `# ` (col 3)
        lines.splice(lineIdx, 0, '# ');
        return finalizeIncLine('# ', true);
      }
      if (level >= 6) {
        return finalizeIncLine(line, false);
      }
      const m = line.match(/^(\s*)(#+)(\s*)(.*)$/);
      if (!m) return { text, caret: a, changed: false };
      return finalizeIncLine(`${m[1]}${m[2]}#${m[3]}${m[4]}`, true);
    }

    // Non-heading line already prefixed with `#{1,6}` without space (e.g. `##title`) -> insert space after `#`
    const noSpaceHeading = line.match(/^(\s{0,3})(#{1,6})(.*)$/);
    if (noSpaceHeading) {
      return finalizeIncLine(`${noSpaceHeading[1]}${noSpaceHeading[2]} ${noSpaceHeading[3]}`, true);
    }

    // Plain non-heading line (any column, including column 1 and empty line) -> prepend `# `
    const m = line.match(/^(\s*)(.*)$/);
    const indent = m ? m[1] : '';
    const rest = m ? m[2] : line;
    return finalizeIncLine(`${indent}# ${rest}`, true);
  }

  let changed = false;
  let nextStartCol = startLC.column;

  for (let lineIdx = startLC.line - 1; lineIdx <= endLC.line - 1; lineIdx++) {
    const line = lines[lineIdx];
    const level = getHeadingLevel(line);
    if (dir === 'inc') {
      // Non-empty selection: increment existing heading lines (matches canonical textEditorFoldingActions.ts)
      if (level > 0 && level < 6) {
        const m = line.match(/^(\s*)(#+)(\s*)(.*)$/);
        if (m) {
          const insertCol = m[1].length + m[2].length + 1;
          lines[lineIdx] = `${m[1]}${m[2]}#${m[3]}${m[4]}`;
          changed = true;
          if (lineIdx === startLC.line - 1 && startLC.column >= insertCol) {
            nextStartCol = startLC.column + 1;
          }
        }
      }
    } else if (level > 0) {
      const m = line.match(/^(\s*)(#+)(\s*)(.*)$/);
      if (m) {
        if (level === 1) {
          const dropCount = 1 + (m[3].length > 0 ? 1 : 0);
          const delStartCol = m[1].length + 1;
          const dropSpace = m[3].length > 0 ? m[3].slice(1) : '';
          lines[lineIdx] = `${m[1]}${dropSpace}${m[4]}`;
          if (lineIdx === startLC.line - 1) {
            if (startLC.column <= delStartCol) nextStartCol = startLC.column;
            else if (startLC.column >= delStartCol + dropCount) nextStartCol = startLC.column - dropCount;
            else nextStartCol = delStartCol;
          }
        } else {
          const delStartCol = m[1].length + m[2].length;
          lines[lineIdx] = `${m[1]}${m[2].slice(0, -1)}${m[3]}${m[4]}`;
          if (lineIdx === startLC.line - 1) {
            if (startLC.column <= delStartCol) nextStartCol = startLC.column;
            else nextStartCol = startLC.column - 1;
          }
        }
        changed = true;
      }
    }
  }

  if (!changed) return { text, caret: a, changed: false };
  const nextText = lines.join('\n');
  return {
    text: nextText,
    caret: lineColumnToOffset(nextText, startLC.line, nextStartCol),
    changed: true,
  };
}

// ── Bullet / Comment Style Cycling (`TextEditor.Style.Cycle`) ───────────────

export function parseMarksCsv(csv: string): string[] {
  return csv
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

export function cycleLinePrefixStyle(
  text: string,
  selStart: number,
  selEnd: number,
  marks: readonly string[],
  dir: 'next' | 'prev',
  alignToPreviousLine: boolean,
): { text: string; caret: number; changed: boolean } {
  const styles = marks.filter(Boolean).map((m) => (m.endsWith(' ') ? m : `${m} `));
  styles.push('');
  if (styles.length <= 1) return { text, caret: clampPos(text, selStart), changed: false };

  const sortedNonEmpty = styles.filter((s) => s !== '').sort((x, y) => y.length - x.length);
  const a = clampPos(text, Math.min(selStart, selEnd));
  const b = clampPos(text, Math.max(selStart, selEnd));
  const startLC = offsetToLineColumn(text, a);
  const endLC = offsetToLineColumn(text, b);
  const lines = text.split('\n');
  let changed = false;

  for (let lineIdx = startLC.line - 1; lineIdx <= endLC.line - 1; lineIdx++) {
    const lineContent = lines[lineIdx];
    const currentIndent = alignToPreviousLine ? (lineContent.match(/^\s*/)?.[0] ?? '') : '';
    const content = alignToPreviousLine ? lineContent.slice(currentIndent.length) : lineContent;
    let indent = currentIndent;
    if (alignToPreviousLine && lineIdx > 0) {
      const prevLine = lines[lineIdx - 1];
      const firstNonSpace = prevLine.search(/\S/);
      if (firstNonSpace >= 0) indent = prevLine.slice(0, firstNonSpace);
    }

    const matched = sortedNonEmpty.find((s) => content.startsWith(s)) ?? null;
    let nextLine: string;
    if (matched !== null) {
      const idx = Math.max(0, styles.indexOf(matched));
      const nextIdx = dir === 'next' ? (idx + 1) % styles.length : (idx - 1 + styles.length) % styles.length;
      nextLine = `${indent}${styles[nextIdx]}${content.slice(matched.length)}`;
    } else {
      const blankIdx = styles.indexOf('');
      const idx = blankIdx >= 0 ? blankIdx : styles.length - 1;
      const nextIdx = dir === 'next' ? (idx + 1) % styles.length : (idx - 1 + styles.length) % styles.length;
      nextLine = `${indent}${styles[nextIdx]}${content}`;
    }

    if (nextLine !== lineContent) {
      lines[lineIdx] = nextLine;
      changed = true;
    }
  }

  if (!changed) return { text, caret: a, changed: false };
  const nextText = lines.join('\n');
  const nextCaret = lineColumnToOffset(nextText, startLC.line, lines[startLC.line - 1].length + 1);
  return { text: nextText, caret: nextCaret, changed: true };
}

// ── Heading Outline & Folding Logic ─────────────────────────────────────────

export interface HeadingOutlineEntry {
  readonly line: number; // 1-based
  readonly level: number;
  readonly offset: number; // 0-based
  readonly headingNumber: string;
  readonly isHidden: boolean;
  readonly isFrontmatter?: boolean;
  readonly scopeEndLine: number;
}

export function buildHeadingOutline(
  text: string,
  foldedLines: ReadonlySet<number> = new Set(),
): HeadingOutlineEntry[] {
  const lines = text.split('\n');
  const lineCount = lines.length;
  const rawEntries: Array<{
    line: number;
    level: number;
    offset: number;
    headingNumber: string;
    isFrontmatter?: boolean;
  }> = [];

  const fm = findFrontmatterRange(text);
  if (fm) {
    rawEntries.push({
      line: fm.start,
      level: 1,
      offset: 0,
      headingNumber: '0',
      isFrontmatter: true,
    });
  }

  const counters = [0, 0, 0, 0, 0, 0];
  for (const h of collectHeadings(text)) {
    while (counters.length < h.level) counters.push(0);
    counters[h.level - 1] += 1;
    for (let k = h.level; k < counters.length; k++) counters[k] = 0;
    rawEntries.push({
      line: h.line,
      level: h.level,
      offset: lineColumnToOffset(text, h.line, 1),
      headingNumber: counters.slice(0, h.level).join('.'),
    });
  }

  const result: HeadingOutlineEntry[] = [];
  let foldedParentLevel = -1;

  for (let i = 0; i < rawEntries.length; i++) {
    const entry = rawEntries[i];
    let isHidden = false;
    if (foldedParentLevel !== -1 && entry.level > foldedParentLevel) {
      isHidden = true;
    } else {
      foldedParentLevel = -1;
    }
    if (foldedLines.has(entry.line) && !entry.isFrontmatter && foldedParentLevel === -1) {
      foldedParentLevel = entry.level;
    }

    let scopeEndLine = lineCount;
    if (entry.isFrontmatter) {
      scopeEndLine = fm?.end ?? entry.line;
    } else {
      for (let j = i + 1; j < rawEntries.length; j++) {
        if (rawEntries[j].level <= entry.level) {
          scopeEndLine = rawEntries[j].line - 1;
          break;
        }
      }
    }

    result.push({
      ...entry,
      isHidden,
      scopeEndLine,
    });
  }

  return result;
}

export function findCurrentHeadingEntry(
  outline: readonly HeadingOutlineEntry[],
  offset: number,
): HeadingOutlineEntry | null {
  let current: HeadingOutlineEntry | null = null;
  for (const entry of outline) {
    if (entry.offset <= offset) current = entry;
    else break;
  }
  return current;
}

export type HeadingMoveTarget =
  | 'parent'
  | 'siblingNext'
  | 'siblingPrev'
  | 'siblingFirst'
  | 'siblingLast'
  | 'visibleNext'
  | 'visiblePrev';

export function resolveHeadingMove(
  text: string,
  caretOffset: number,
  foldedLines: ReadonlySet<number>,
  target: HeadingMoveTarget,
): HeadingOutlineEntry | null {
  const outline = buildHeadingOutline(text, foldedLines);
  if (outline.length === 0) return null;

  if (target === 'visibleNext') {
    return outline.find((h) => h.offset > caretOffset && !h.isHidden) ?? null;
  }
  if (target === 'visiblePrev') {
    return [...outline].reverse().find((h) => h.offset < caretOffset && !h.isHidden) ?? null;
  }

  const cur = findCurrentHeadingEntry(outline, caretOffset);
  if (!cur) return null;

  const parentPrefix = (num: string) => num.split('.').slice(0, -1).join('.');

  if (target === 'parent') {
    if (cur.level <= 1 || cur.isFrontmatter) return null;
    const pNum = parentPrefix(cur.headingNumber);
    return pNum ? (outline.find((h) => !h.isFrontmatter && h.headingNumber === pNum) ?? null) : null;
  }

  const pNum = parentPrefix(cur.headingNumber);

  if (target === 'siblingFirst') {
    const visibleSiblings = outline.filter(
      (h) => !h.isFrontmatter && !h.isHidden && h.level === cur.level && parentPrefix(h.headingNumber) === pNum,
    );
    if (visibleSiblings.length === 0) return null;
    if (cur.line === visibleSiblings[0].line) {
      return pNum ? (outline.find((h) => !h.isFrontmatter && h.headingNumber === pNum) ?? null) : null;
    }
    return visibleSiblings[0];
  }

  if (target === 'siblingLast') {
    const visibleSiblings = outline.filter(
      (h) => !h.isFrontmatter && !h.isHidden && h.level === cur.level && parentPrefix(h.headingNumber) === pNum,
    );
    if (visibleSiblings.length === 0) return null;
    const lastSibling = visibleSiblings[visibleSiblings.length - 1];
    if (cur.line === lastSibling.line) {
      const parentHeading = pNum
        ? outline.find((h) => !h.isFrontmatter && h.headingNumber === pNum)
        : undefined;
      if (!parentHeading) return null;
      const gpNum = parentPrefix(parentHeading.headingNumber);
      const parentSiblings = outline.filter(
        (h) =>
          !h.isFrontmatter &&
          !h.isHidden &&
          h.level === parentHeading.level &&
          parentPrefix(h.headingNumber) === gpNum,
      );
      const parentIdx = parentSiblings.findIndex((h) => h.line === parentHeading.line);
      return parentIdx >= 0 && parentIdx < parentSiblings.length - 1 ? parentSiblings[parentIdx + 1] : null;
    }
    return lastSibling;
  }

  if (target === 'siblingNext') {
    return (
      outline.find(
        (h) =>
          !h.isFrontmatter &&
          h.offset > cur.offset &&
          h.level === cur.level &&
          parentPrefix(h.headingNumber) === pNum,
      ) ?? null
    );
  }
  if (target === 'siblingPrev') {
    return (
      [...outline]
        .reverse()
        .find(
          (h) =>
            !h.isFrontmatter &&
            h.offset < cur.offset &&
            h.level === cur.level &&
            parentPrefix(h.headingNumber) === pNum,
        ) ?? null
    );
  }
  return null;
}

/** Compute next set of folded heading lines for `TextEditor.Heading.Step` (open | close). */
export function stepHeadingFoldState(
  text: string,
  caretOffset: number,
  currentFolded: ReadonlySet<number>,
  dir: 'open' | 'close',
): { folded: Set<number>; changedLines: number[]; nextCaretOffset?: number } {
  const outline = buildHeadingOutline(text, currentFolded);
  const cur = findCurrentHeadingEntry(outline, caretOffset);
  const next = new Set(currentFolded);
  if (!cur) return { folded: next, changedLines: [] };

  const descendantsOf = (parent: HeadingOutlineEntry) =>
    outline.filter(
      (d) => !d.isFrontmatter && d.line > parent.line && d.line <= parent.scopeEndLine && d.level > parent.level,
    );

  const parentPrefix = (num: string) => num.split('.').slice(0, -1).join('.');
  const siblings = outline.filter(
    (d) =>
      !d.isFrontmatter &&
      d.line !== cur.line &&
      d.level === cur.level &&
      parentPrefix(d.headingNumber) === parentPrefix(cur.headingNumber),
  );

  if (dir === 'open') {
    if (next.has(cur.line)) {
      next.delete(cur.line);
      return { folded: next, changedLines: [cur.line] };
    }
    const closedDesc = descendantsOf(cur).filter((d) => next.has(d.line));
    if (closedDesc.length > 0) {
      const shallowest = Math.min(...closedDesc.map((d) => d.level));
      const targets = closedDesc.filter((d) => d.level === shallowest);
      for (const t of targets) next.delete(t.line);
      return { folded: next, changedLines: targets.map((t) => t.line) };
    }
    const closedSibs = siblings.filter((s) => next.has(s.line));
    if (closedSibs.length > 0) {
      for (const s of closedSibs) next.delete(s.line);
      return { folded: next, changedLines: closedSibs.map((s) => s.line) };
    }
    const closedSibDesc = siblings.flatMap(descendantsOf).filter((d) => next.has(d.line));
    if (closedSibDesc.length > 0) {
      const shallowest = Math.min(...closedSibDesc.map((d) => d.level));
      const targets = closedSibDesc.filter((d) => d.level === shallowest);
      for (const t of targets) next.delete(t.line);
      return { folded: next, changedLines: targets.map((t) => t.line) };
    }
    return { folded: next, changedLines: [] };
  }

  // dir === 'close':
  // 1. Deepest open descendants of current heading
  // 2. Current heading itself (moving caret safely to cur.offset)
  // 3. After current heading is closed: deepest open descendants of all open sibling headings
  // 4. All remaining open sibling headings themselves
  // 5. Parent heading if all siblings and their descendants are already closed
  const caretLine = offsetToLineColumn(text, caretOffset).line;
  const safeCaretOnCur = caretLine !== cur.line ? cur.offset : undefined;

  const openDesc = descendantsOf(cur).filter((d) => d.scopeEndLine > d.line && !next.has(d.line));
  if (openDesc.length > 0) {
    const deepest = Math.max(...openDesc.map((d) => d.level));
    const targets = openDesc.filter((d) => d.level === deepest);
    for (const t of targets) next.add(t.line);
    return { folded: next, changedLines: targets.map((t) => t.line), nextCaretOffset: safeCaretOnCur };
  }
  if (cur.scopeEndLine > cur.line && !next.has(cur.line)) {
    next.add(cur.line);
    return { folded: next, changedLines: [cur.line], nextCaretOffset: cur.offset };
  }

  // Current heading is already closed -> close all sibling headings' descendants from deepest level first
  const openSiblings = siblings.filter((s) => !next.has(s.line));
  const openSibDesc = openSiblings
    .flatMap(descendantsOf)
    .filter((d) => d.scopeEndLine > d.line && !next.has(d.line));
  if (openSibDesc.length > 0) {
    const deepest = Math.max(...openSibDesc.map((d) => d.level));
    const targets = openSibDesc.filter((d) => d.level === deepest);
    for (const t of targets) next.add(t.line);
    return { folded: next, changedLines: targets.map((t) => t.line), nextCaretOffset: safeCaretOnCur };
  }

  // All sibling descendants closed -> close all remaining open sibling headings themselves
  const foldableSibs = openSiblings.filter((s) => s.scopeEndLine > s.line);
  if (foldableSibs.length > 0) {
    for (const s of foldableSibs) next.add(s.line);
    return { folded: next, changedLines: foldableSibs.map((s) => s.line), nextCaretOffset: safeCaretOnCur };
  }

  // All siblings and their descendants are closed -> close parent heading if any
  if (cur.level > 1 && !cur.isFrontmatter) {
    const pNum = parentPrefix(cur.headingNumber);
    const parent = outline.find((h) => !h.isFrontmatter && h.headingNumber === pNum);
    if (parent && parent.scopeEndLine > parent.line && !next.has(parent.line)) {
      next.add(parent.line);
      return { folded: next, changedLines: [parent.line], nextCaretOffset: parent.offset };
    }
  }
  return { folded: next, changedLines: [] };
}

/** Compute next set of folded heading lines for `TextEditor.Folding.SetLevel` (`1` | `2` | `all` | `none`). */
export function computeFoldingLevelState(
  text: string,
  caretOffset: number,
  level: '1' | '2' | 'all' | 'none',
): { folded: Set<number>; nextCaretOffset?: number } {
  const outline = buildHeadingOutline(text);
  const next = new Set<number>();

  if (level === 'all') {
    return { folded: next };
  }

  if (level === 'none') {
    for (const h of outline) {
      if (h.scopeEndLine > h.line) next.add(h.line);
    }
    // Canonical CloseAll: retreat to nearest ancestor heading with level <= 1 at or before caret (stay put if before first heading)
    const top = [...outline]
      .reverse()
      .find((h) => !h.isFrontmatter && h.offset <= caretOffset && h.level <= 1);
    return { folded: next, nextCaretOffset: top?.offset };
  }

  const closeFromLevel = level === '1' ? 2 : 3;
  for (let i = 0; i < outline.length; i++) {
    const h = outline[i];
    if (h.scopeEndLine <= h.line) continue;
    const hasChildHeading = !h.isFrontmatter && i + 1 < outline.length && outline[i + 1].level > h.level;
    if (h.level >= closeFromLevel || !hasChildHeading) {
      next.add(h.line);
    }
  }

  // Canonical moveOutOfClosingScopeTo(ctx, closeFromLevel):
  // When governing heading has level >= closeFromLevel, retreat caret to nearest ancestor with level <= closeFromLevel
  // (e.g. Lv2 heading line for OpenLv1, Lv3 heading line for OpenLv2, since the closed heading row itself remains visible).
  const cur = findCurrentHeadingEntry(outline, caretOffset);
  let nextCaretOffset: number | undefined;
  if (cur && !cur.isFrontmatter && cur.level >= closeFromLevel) {
    const ancestor = [...outline]
      .reverse()
      .find((h) => !h.isFrontmatter && h.offset <= caretOffset && h.level <= closeFromLevel);
    if (ancestor) nextCaretOffset = ancestor.offset;
  }
  return { folded: next, nextCaretOffset };
}

// ── Highlighter Pattern & Navigation ────────────────────────────────────────

export interface HighlighterOptions {
  readonly isCaseSensitive?: boolean;
  readonly isRegex?: boolean;
  readonly isWidthSensitive?: boolean;
}

export function splitHighlighterGroups(highlightText: string): string[] {
  return highlightText.split(',').slice(0, 6);
}

export function splitHighlighterWords(groupStr: string): string[] {
  return groupStr
    .split(/[ \u3000]+/)
    .map((w) => w.trim())
    .filter((w) => w.length > 0);
}

export function expandZenHanAlphanumeric(text: string, matchCase = false): string {
  let result = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const code = ch.charCodeAt(0);
    if (code >= 0x30 && code <= 0x39) {
      const zen = String.fromCharCode(code - 0x30 + 0xff10);
      result += `[${ch}${zen}]`;
    } else if (code >= 0xff10 && code <= 0xff19) {
      const han = String.fromCharCode(code - 0xff10 + 0x30);
      result += `[${han}${ch}]`;
    } else if (code >= 0x41 && code <= 0x5a) {
      const zenU = String.fromCharCode(code - 0x41 + 0xff21);
      if (matchCase) result += `[${ch}${zenU}]`;
      else result += `[${ch}${ch.toLowerCase()}${zenU}${String.fromCharCode(code - 0x41 + 0xff41)}]`;
    } else if (code >= 0x61 && code <= 0x7a) {
      const zenL = String.fromCharCode(code - 0x61 + 0xff41);
      if (matchCase) result += `[${ch}${zenL}]`;
      else result += `[${ch}${ch.toUpperCase()}${zenL}${String.fromCharCode(code - 0x61 + 0xff21)}]`;
    } else if (code >= 0xff21 && code <= 0xff3a) {
      const hanU = String.fromCharCode(code - 0xff21 + 0x41);
      if (matchCase) result += `[${hanU}${ch}]`;
      else result += `[${hanU}${hanU.toLowerCase()}${ch}${String.fromCharCode(code - 0xff21 + 0xff41)}]`;
    } else if (code >= 0xff41 && code <= 0xff5a) {
      const hanL = String.fromCharCode(code - 0xff41 + 0x61);
      if (matchCase) result += `[${hanL}${ch}]`;
      else result += `[${hanL}${hanL.toUpperCase()}${ch}${String.fromCharCode(code - 0xff41 + 0xff21)}]`;
    } else {
      result += ch;
    }
  }
  return result;
}

export function buildHighlighterGroupRegex(
  words: readonly string[],
  options: HighlighterOptions = {},
): RegExp | null {
  if (words.length === 0) return null;
  const patterns = words.map((w) => {
    if (options.isRegex) return w;
    const escaped = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return options.isWidthSensitive ? escaped : expandZenHanAlphanumeric(escaped, options.isCaseSensitive ?? false);
  });
  try {
    return new RegExp(patterns.join('|'), options.isCaseSensitive ? 'g' : 'gi');
  } catch {
    return null;
  }
}

export interface TextMatchRange {
  readonly start: number;
  readonly end: number;
  readonly groupIndex: number;
}

export function findHighlighterMatchesInText(
  text: string,
  highlightText: string,
  options: HighlighterOptions = {},
): TextMatchRange[] {
  const groups = splitHighlighterGroups(highlightText);
  const matches: TextMatchRange[] = [];

  groups.forEach((group, groupIndex) => {
    const words = splitHighlighterWords(group);
    const regex = buildHighlighterGroupRegex(words, options);
    if (!regex) return;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(text)) !== null) {
      if (m[0].length === 0) {
        regex.lastIndex += 1;
        continue;
      }
      matches.push({ start: m.index, end: m.index + m[0].length, groupIndex });
    }
  });

  matches.sort((a, b) => a.start - b.start || a.groupIndex - b.groupIndex);
  return matches;
}

export interface HighlightedTextSegment {
  readonly text: string;
  /** 0-based highlighter group index when matched; undefined for plain text. */
  readonly groupIndex?: number;
}

/**
 * Split a string into plain and highlighted segments (earlier group takes precedence on overlap).
 * Shared by ThinkListPanel rows and unit tests.
 */
export function splitTextByHighlighterMatches(
  text: string,
  highlightText: string,
  options: HighlighterOptions = {},
): HighlightedTextSegment[] {
  if (!text || !highlightText.trim()) {
    return text ? [{ text }] : [];
  }
  const matches = findHighlighterMatchesInText(text, highlightText, options);
  if (matches.length === 0) return [{ text }];

  const segments: HighlightedTextSegment[] = [];
  let cursor = 0;
  for (const m of matches) {
    if (m.start < cursor) continue;
    if (m.start > cursor) {
      segments.push({ text: text.slice(cursor, m.start) });
    }
    segments.push({ text: text.slice(m.start, m.end), groupIndex: m.groupIndex });
    cursor = m.end;
  }
  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor) });
  }
  return segments;
}

export function pickHighlighterMatchOffset(
  matches: readonly TextMatchRange[],
  caretOffset: number,
  mode: 'next' | 'prev' | 'first' | 'last',
): number | null {
  if (matches.length === 0) return null;
  if (mode === 'first') return matches[0].start;
  if (mode === 'last') return matches[matches.length - 1].start;
  if (mode === 'next') {
    const found = matches.find((m) => m.start > caretOffset);
    return found ? found.start : null;
  }
  const before = matches.filter((m) => m.start < caretOffset);
  return before.length > 0 ? before[before.length - 1].start : null;
}

// ── Caret Link / Tag Detection (`TextEditor.CurrentEditor.ActOnCaret`) ──────

export type CaretTarget =
  | { readonly kind: 'url'; readonly target: string }
  | { readonly kind: 'think'; readonly thinkid: string; readonly keyword?: string }
  | { readonly kind: 'none' };

export function detectTargetAtCaret(text: string, caretOffset: number): CaretTarget {
  const { start, end } = getLineBounds(text, caretOffset);
  const line = text.slice(start, end);
  const col = clampPos(text, caretOffset) - start;

  // Check Think tag `[memo:2026-...]` or `[2026-...]` or `[THINK:2026-...,word]`
  const tagRe = /\[(?:[a-zA-Z0-9_-]+:)?(\d{4}-\d{2}-\d{2}-\d{6}(?:-\d+)?)(?:,([^\]]*))?\]/g;
  let m: RegExpExecArray | null;
  while ((m = tagRe.exec(line)) !== null) {
    if (col >= m.index && col <= m.index + m[0].length) {
      return { kind: 'think', thinkid: m[1], keyword: m[2]?.trim() || undefined };
    }
  }

  // Check URL (`https://...` or `http://...`)
  const urlRe = /https?:\/\/[^\s"'<>)\]]+/g;
  while ((m = urlRe.exec(line)) !== null) {
    if (col >= m.index && col <= m.index + m[0].length) {
      return { kind: 'url', target: m[0] };
    }
  }

  return { kind: 'none' };
}

// ── Markdown Paste Heading Reparenting (`TextEditor.EditText.Paste format=markdown`) ──

export interface AtxHeadingEntry {
  readonly line: number; // 1-based
  readonly level: number; // 1..6
}

/** Collect ATX headings (`# `..`###### `) skipping fenced code blocks (``` / ~~~). */
export function collectAtxHeadings(text: string): AtxHeadingEntry[] {
  const lines = text.split(/\r?\n/);
  const result: AtxHeadingEntry[] = [];
  let inFence = false;
  let fenceChar = '';
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fenceMatch = /^(`{3,}|~{3,})/.exec(line.trimStart());
    if (fenceMatch) {
      if (!inFence) {
        inFence = true;
        fenceChar = fenceMatch[1][0];
      } else if (fenceMatch[1][0] === fenceChar) {
        inFence = false;
        fenceChar = '';
      }
      continue;
    }
    if (inFence) continue;
    const h = /^(#{1,6})(?=\s)/.exec(line);
    if (h) {
      result.push({ line: i + 1, level: h[1].length });
    }
  }
  return result;
}

/** Find the ATX heading level enclosing `caretOffset` (0 if before any heading). */
export function parentHeadingLevelAtOffset(docBody: string, caretOffset: number): number {
  const { line: cursorLine } = offsetToLineColumn(docBody, caretOffset);
  let level = 0;
  for (const h of collectAtxHeadings(docBody)) {
    if (h.line <= cursorLine) level = h.level;
    else break;
  }
  return level;
}

/**
 * Shift all ATX headings in `pasteText` so the shallowest heading becomes `parentLevel + 1`
 * (clamped to 1..6). Leaves fenced code blocks and heading-less text untouched.
 */
export function reparentPastedHeadings(pasteText: string, parentLevel: number): string {
  const headings = collectAtxHeadings(pasteText);
  if (headings.length === 0) return pasteText;

  const minLevel = Math.min(...headings.map((h) => h.level));
  const shift = parentLevel + 1 - minLevel;
  if (shift === 0) return pasteText;

  const headingLines = new Set(headings.map((h) => h.line));
  const eol = pasteText.includes('\r\n') ? '\r\n' : '\n';
  const lines = pasteText.split(/\r?\n/);
  return lines
    .map((line, idx) => {
      if (!headingLines.has(idx + 1)) return line;
      const m = /^(#+)(?=\s)/.exec(line);
      if (!m) return line;
      const nextLevel = Math.min(6, Math.max(1, m[1].length + shift));
      return '#'.repeat(nextLevel) + line.slice(m[1].length);
    })
    .join(eol);
}

// ── Rich Caret Element Detection (`TextEditor.Cursor.Act`) ──────────────────

export type CursorElementKind =
  | 'url'
  | 'file'
  | 'think'
  | 'link'
  | 'websearch'
  | 'googleroute'
  | 'yahootransfer'
  | 'chat'
  | 'ai'
  | 'anchor'
  | 'tag'
  | 'none';

export interface RichCaretElement {
  readonly kind: CursorElementKind;
  readonly raw: string;
  readonly startOffset: number;
  readonly endOffset: number;
  readonly tagName?: string;
  readonly value: string;
  readonly thinkid?: string;
  readonly keyword?: string;
}

function classifyBracketTag(rawBracket: string, tagName: string, value: string): CursorElementKind {
  // Canonical rule: [gmail|gdrive|gphoto|gnb|file|dir|link:<ThinkID>] is a Link tag referencing a links Think file.
  if (parseLinkTag(rawBracket)) return 'link';
  const lower = tagName.toLowerCase();
  if (tagName === '') return 'anchor';
  if (lower === 'googleroute') return 'googleroute';
  if (lower === 'yahootransfer') return 'yahootransfer';
  const possibleId = value.split(',')[0].trim();
  const isThinkIdVal = /^\d{4}-\d{2}-\d{2}-\d{6}(?:-\d+)?$/.test(possibleId);
  // [chat:ID] opens that chat Think directly; [chat:keyword] / [ChatTitle:...] / [ChatContents:...] searches chats
  if (lower === 'chat') return isThinkIdVal ? 'think' : 'chat';
  if (lower === 'chattitle' || lower === 'chatcontents') return 'chat';
  if (
    lower === 'ai' ||
    lower === 'gemini' ||
    lower === 'chatgpt' ||
    lower === 'claude' ||
    lower === 'gpt' ||
    lower === 'gnb'
  ) {
    return 'ai';
  }
  if (
    lower === 'think' ||
    lower === 'thinktank' ||
    lower === 'thinkid' ||
    lower === 'thinktitle' ||
    lower === 'thinkcontents' ||
    lower === 'memo' ||
    lower === 'project' ||
    lower === 'skill' ||
    lower === 'table' ||
    lower === 'page' ||
    lower === 'html' ||
    lower === 'aiview' ||
    lower === 'aiwork' ||
    isThinkIdVal
  ) {
    return 'think';
  }
  return 'websearch';
}

/** Detect URL, bracket tag (`[Tag:Value]`, `[:anchor]`, `[[thinkid]]`), or Windows/Unix/quoted file path at caret. */
export function detectRichCaretElement(text: string, caretOffset: number): RichCaretElement {
  const { start, end } = getLineBounds(text, caretOffset);
  const line = text.slice(start, end);
  const col = clampPos(text, caretOffset) - start;

  // 1. Wiki link `[[2026-12-25-100000]]`
  const wikiRe = /\[\[(\d{4}-\d{2}-\d{2}-\d{6}(?:-\d+)?)\]\]/g;
  let m: RegExpExecArray | null;
  while ((m = wikiRe.exec(line)) !== null) {
    if (col >= m.index && col <= m.index + m[0].length) {
      return {
        kind: 'think',
        raw: m[0],
        startOffset: start + m.index,
        endOffset: start + m.index + m[0].length,
        tagName: 'Think',
        value: m[1],
        thinkid: m[1],
      };
    }
  }

  // 2. Bracket tag `[Tag:Value]` or `[:>anchor]` or `[:anchor]` or `[2026-12-25-100000]`
  const bracketRe = /\[([^[\]]+)\]/g;
  while ((m = bracketRe.exec(line)) !== null) {
    if (col >= m.index && col <= m.index + m[0].length) {
      const linkTag = parseLinkTag(m[0]);
      if (linkTag) {
        return {
          kind: 'link',
          raw: m[0],
          startOffset: start + m.index,
          endOffset: start + m.index + m[0].length,
          tagName: linkTag.tag,
          value: linkTag.thinkId,
          thinkid: linkTag.thinkId,
        };
      }
      const inner = m[1];
      const colonIdx = inner.indexOf(':');
      if (colonIdx >= 0) {
        const tagName = inner.slice(0, colonIdx).trim();
        const value = inner.slice(colonIdx + 1).trim();
        const kind = classifyBracketTag(m[0], tagName, value);
        const idParts = value.split(',');
        const possibleId = idParts[0].trim();
        const thinkid = /^\d{4}-\d{2}-\d{2}-\d{6}(?:-\d+)?$/.test(possibleId) ? possibleId : undefined;
        return {
          kind,
          raw: m[0],
          startOffset: start + m.index,
          endOffset: start + m.index + m[0].length,
          tagName,
          value,
          thinkid,
          keyword: idParts.slice(1).join(',').trim() || undefined,
        };
      }
      const idParts = inner.split(',');
      const possibleId = idParts[0].trim();
      if (/^\d{4}-\d{2}-\d{2}-\d{6}(?:-\d+)?$/.test(possibleId)) {
        return {
          kind: 'think',
          raw: m[0],
          startOffset: start + m.index,
          endOffset: start + m.index + m[0].length,
          value: inner.trim(),
          thinkid: possibleId,
          keyword: idParts.slice(1).join(',').trim() || undefined,
        };
      }
    }
  }

  // 3. URL (`https://...` or `http://...`)
  const urlRe = /https?:\/\/[^\s"'<>)\]]+/g;
  while ((m = urlRe.exec(line)) !== null) {
    if (col >= m.index && col <= m.index + m[0].length) {
      return {
        kind: 'url',
        raw: m[0],
        startOffset: start + m.index,
        endOffset: start + m.index + m[0].length,
        value: m[0],
      };
    }
  }

  // 4. Quoted local file path (`"C:\Users\me\My Doc.pdf"`, `"\\server\share\dir"`, `"/path/with space"`)
  const quotedFileRe = /"((?:[A-Za-z]:[\\/]|\\\\|\/|file:\/\/)[^"]+)"/gi;
  while ((m = quotedFileRe.exec(line)) !== null) {
    if (col >= m.index && col <= m.index + m[0].length) {
      return {
        kind: 'file',
        raw: m[0],
        startOffset: start + m.index,
        endOffset: start + m.index + m[0].length,
        value: unquoteLinkValue(m[0]),
      };
    }
  }

  // 5. Unquoted local file path (Windows `C:\...` / UNC `\\...` / `file://...` / Unix `/.../...`)
  const fileRe =
    /(?:file:\/\/[^\s"'<>)\]]+|[A-Za-z]:[\\/][^\s"'<>|*?]+|\\\\[^\s"'<>|*?]+|(?:^|(?<=\s))\/[^\s"'<>()[\]]+\/[^\s"'<>()[\]]+)/gi;
  while ((m = fileRe.exec(line)) !== null) {
    if (col >= m.index && col <= m.index + m[0].length) {
      return {
        kind: 'file',
        raw: m[0],
        startOffset: start + m.index,
        endOffset: start + m.index + m[0].length,
        value: m[0],
      };
    }
  }

  return {
    kind: 'none',
    raw: '',
    startOffset: clampPos(text, caretOffset),
    endOffset: clampPos(text, caretOffset),
    value: '',
  };
}

