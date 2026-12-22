/**
 * Pure TextEditor cursor navigation, basic edit operations, and per-pane Undo/Redo stack.
 * Keeps keyboard-driven editor actions deterministic and testable in Node without a DOM.
 */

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

function getLineBounds(text: string, pos: number): { start: number; end: number } {
  const p = clampPos(text, pos);
  const prevNl = text.lastIndexOf('\n', p - 1);
  const start = prevNl < 0 ? 0 : prevNl + 1;
  const nextNl = text.indexOf('\n', p);
  const end = nextNl < 0 ? text.length : nextNl;
  return { start, end };
}

function isWordChar(ch: string): boolean {
  return /[\p{L}\p{N}_]/u.test(ch);
}

/** Move cursor by char, word, or line in direction next/prev. */
export function moveCursor(
  text: string,
  pos: number,
  unit: 'char' | 'word' | 'line',
  dir: 'next' | 'prev',
): number {
  const p = clampPos(text, pos);
  if (unit === 'char') {
    return clampPos(text, dir === 'next' ? p + 1 : p - 1);
  }

  if (unit === 'word') {
    if (dir === 'next') {
      let i = p;
      while (i < text.length && !isWordChar(text[i])) i++;
      while (i < text.length && isWordChar(text[i])) i++;
      return i;
    }
    let i = p;
    while (i > 0 && !isWordChar(text[i - 1])) i--;
    while (i > 0 && isWordChar(text[i - 1])) i--;
    return i;
  }

  // unit === 'line'
  const { start, end } = getLineBounds(text, p);
  const col = p - start;
  if (dir === 'prev') {
    if (start === 0) return 0;
    const prevEnd = start - 1;
    const prevBounds = getLineBounds(text, prevEnd);
    return Math.min(prevBounds.end, prevBounds.start + col);
  }
  if (end >= text.length) return text.length;
  const nextStart = end + 1;
  const nextBounds = getLineBounds(text, nextStart);
  return Math.min(nextBounds.end, nextBounds.start + col);
}

/** Jump cursor to lineStart or lineEnd. */
export function moveCursorTo(
  text: string,
  pos: number,
  target: 'lineStart' | 'lineEnd',
): number {
  const { start, end } = getLineBounds(text, pos);
  return target === 'lineStart' ? start : end;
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
