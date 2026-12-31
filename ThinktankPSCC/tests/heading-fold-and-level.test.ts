import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  lineColumnToOffset,
  offsetToLineColumn,
  stepHeadingFoldState,
  stepHeadingLevelInText,
} from '../src/app/editorTextOps.ts';
import { createMemoryPsccHost } from '../src/app/hostAdapter.ts';
import { PsccController } from '../src/app/psccController.ts';
import { serializeMdRecord } from '../src/vault/mdFormat.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const psccRoot = resolve(__dirname, '..');
const defaultBindingsText = readFileSync(resolve(psccRoot, 'docs/DefaultKeyBindings.md'), 'utf8');

describe('Heading folding CloseStepwise (sibling descendants after self close)', () => {
  it('closes own descendants -> self -> all siblings descendants (deepest first) -> all siblings -> parent', () => {
    const doc = [
      '# 親', // L1
      '## 兄弟A', // L2
      '### 子A1', // L3
      '#### 孫A1a', // L4
      '本文A', // L5
      '## 兄弟B', // L6
      '### 子B1', // L7
      '#### 孫B1a', // L8
      '本文B', // L9
      '## 兄弟C', // L10
      '### 子C1', // L11
      '本文C', // L12
    ].join('\n');

    const caretOnA = lineColumnToOffset(doc, 2, 1); // L2 `## 兄弟A`
    let folded: ReadonlySet<number> = new Set();

    // 1. Deepest descendant of 兄弟A -> L4 (#### 孫A1a)
    let step = stepHeadingFoldState(doc, caretOnA, folded, 'close');
    expect(step.changedLines).toEqual([4]);
    folded = step.folded;

    // 2. Next descendant of 兄弟A -> L3 (### 子A1)
    step = stepHeadingFoldState(doc, caretOnA, folded, 'close');
    expect(step.changedLines).toEqual([3]);
    folded = step.folded;

    // 3. Self heading -> L2 (## 兄弟A)
    step = stepHeadingFoldState(doc, caretOnA, folded, 'close');
    expect(step.changedLines).toEqual([2]);
    expect(step.nextCaretOffset).toBe(caretOnA);
    folded = step.folded;

    // 4. After self is closed -> deepest open descendants of ALL siblings -> L8 (#### 孫B1a, Lv4)
    step = stepHeadingFoldState(doc, caretOnA, folded, 'close');
    expect(step.changedLines).toEqual([8]);
    folded = step.folded;

    // 5. Next deepest open descendants of ALL siblings -> L7 (### 子B1) and L11 (### 子C1), both Lv3
    step = stepHeadingFoldState(doc, caretOnA, folded, 'close');
    expect(step.changedLines).toEqual([7, 11]);
    folded = step.folded;

    // 6. All sibling descendants closed -> close ALL open sibling headings themselves -> L6 and L10
    step = stepHeadingFoldState(doc, caretOnA, folded, 'close');
    expect(step.changedLines).toEqual([6, 10]);
    folded = step.folded;

    // 7. Self + all siblings closed -> close parent L1 (# 親) and move caret to L1
    step = stepHeadingFoldState(doc, caretOnA, folded, 'close');
    expect(step.changedLines).toEqual([1]);
    expect(step.nextCaretOffset).toBe(0);
  });
});

describe('Ctrl+I and Shift+Ctrl+I heading level / insert behavior and caret accuracy', () => {
  it('inserts a new heading line above when Ctrl+I is pressed at column 1 of an existing heading and places caret right after `# `', () => {
    const doc = '# 先頭見出し\n本文1\n## 対象見出し\n本文2';
    const col1OnTarget = lineColumnToOffset(doc, 3, 1);

    const res = stepHeadingLevelInText(doc, col1OnTarget, col1OnTarget, 'inc');
    expect(res.changed).toBe(true);
    expect(res.text).toBe('# 先頭見出し\n本文1\n# \n## 対象見出し\n本文2');
    // Column 1 is on leading #* -> caret moves right after the space following the last `#` (line 3, col 3)
    expect(offsetToLineColumn(res.text, res.caret)).toEqual({ line: 3, column: 3 });
  });

  it('increments heading level when Ctrl+I is pressed after column 1: keeps col after space, moves right after space when on leading #*', () => {
    const doc = '# 先頭見出し\n本文1\n## 対象見出し\n本文2';
    // After `# ` space (col 5) -> preserves exact (line 3, col 5)
    const midOff = lineColumnToOffset(doc, 3, 5);
    const res = stepHeadingLevelInText(doc, midOff, midOff, 'inc');
    expect(res.changed).toBe(true);
    expect(res.text).toBe('# 先頭見出し\n本文1\n### 対象見出し\n本文2');
    expect(offsetToLineColumn(res.text, res.caret)).toEqual({ line: 3, column: 5 });

    // On leading #* (col 2, between the two `#`s) -> increments to `### ` and moves right after the space (col 5)
    const col2 = lineColumnToOffset(doc, 3, 2);
    const res2 = stepHeadingLevelInText(doc, col2, col2, 'inc');
    expect(res2.text).toBe('# 先頭見出し\n本文1\n### 対象見出し\n本文2');
    expect(offsetToLineColumn(res2.text, res2.caret)).toEqual({ line: 3, column: 5 });

    // On leading #* right after last `#` (col 3, before space) -> increments to `### ` and moves right after the space (col 5)
    const col3 = lineColumnToOffset(doc, 3, 3);
    const res3 = stepHeadingLevelInText(doc, col3, col3, 'inc');
    expect(res3.text).toBe('# 先頭見出し\n本文1\n### 対象見出し\n本文2');
    expect(offsetToLineColumn(res3.text, res3.caret)).toEqual({ line: 3, column: 5 });
  });

  it('turns a non-heading line into a heading, inserting space when missing and placing caret right after space when on leading #*', () => {
    const doc = '# 見出し\n普通の行\n';
    // Column 1 (on leading #* with 0 hashes) -> `# 普通の行`, caret moves to col 3 (`# |普通の行`)
    const col1Plain = lineColumnToOffset(doc, 2, 1);
    const r1 = stepHeadingLevelInText(doc, col1Plain, col1Plain, 'inc');
    expect(r1.text).toBe('# 見出し\n# 普通の行\n');
    expect(offsetToLineColumn(r1.text, r1.caret)).toEqual({ line: 2, column: 3 });

    // Column 3 on non-heading line (past leading #*) -> `# 普通の行`, caret stays (2, 3)
    const col3Plain = lineColumnToOffset(doc, 2, 3);
    const r2 = stepHeadingLevelInText(doc, col3Plain, col3Plain, 'inc');
    expect(r2.text).toBe('# 見出し\n# 普通の行\n');
    expect(offsetToLineColumn(r2.text, r2.caret)).toEqual({ line: 2, column: 3 });

    // Empty line 3 at col 1 -> `# `, caret moves to col 3 (`# |`)
    const emptyLine = lineColumnToOffset(doc, 3, 1);
    const r3 = stepHeadingLevelInText(doc, emptyLine, emptyLine, 'inc');
    expect(r3.text).toBe('# 見出し\n普通の行\n# ');
    expect(offsetToLineColumn(r3.text, r3.caret)).toEqual({ line: 3, column: 3 });

    // Leading hashes without a space (`##スペース無し`) with caret on `#*` -> inserts space and moves right after it
    const noSpaceDoc = '##スペース無し';
    const r4 = stepHeadingLevelInText(noSpaceDoc, 2, 2, 'inc');
    expect(r4.changed).toBe(true);
    expect(r4.text).toBe('## スペース無し');
    expect(offsetToLineColumn(r4.text, r4.caret)).toEqual({ line: 1, column: 4 });
  });

  it('decrements heading level on Shift+Ctrl+I and never lets caret drift onto the previous line even at column 1', () => {
    const doc = '# 先頭見出し\n本文1\n## 対象見出し\n本文2';
    const col1OnTarget = lineColumnToOffset(doc, 3, 1);

    // ## -> # at column 1 keeps caret at line 3 column 1
    const dec1 = stepHeadingLevelInText(doc, col1OnTarget, col1OnTarget, 'dec');
    expect(dec1.changed).toBe(true);
    expect(dec1.text).toBe('# 先頭見出し\n本文1\n# 対象見出し\n本文2');
    expect(offsetToLineColumn(dec1.text, dec1.caret)).toEqual({ line: 3, column: 1 });

    // # -> plain text at column 1 STILL keeps caret at line 3 column 1 (never jumps to line 2!)
    const dec2 = stepHeadingLevelInText(dec1.text, dec1.caret, dec1.caret, 'dec');
    expect(dec2.changed).toBe(true);
    expect(dec2.text).toBe('# 先頭見出し\n本文1\n対象見出し\n本文2');
    expect(offsetToLineColumn(dec2.text, dec2.caret)).toEqual({ line: 3, column: 1 });

    // Caret inside heading (`## 対象見出し` col 5) tracks text back to col 4 -> col 2
    const midOff = lineColumnToOffset(doc, 3, 5);
    const decMid1 = stepHeadingLevelInText(doc, midOff, midOff, 'dec');
    expect(offsetToLineColumn(decMid1.text, decMid1.caret)).toEqual({ line: 3, column: 4 });
    const decMid2 = stepHeadingLevelInText(decMid1.text, decMid1.caret, decMid1.caret, 'dec');
    expect(offsetToLineColumn(decMid2.text, decMid2.caret)).toEqual({ line: 3, column: 2 });
  });

  it('normalizes Windows CRLF Think files to LF on load so Ctrl+I and Shift+Ctrl+I always edit the exact caret line', async () => {
    const crlfMd = serializeMdRecord({
      thinkid: '2026-12-28-090000',
      category: 'memo',
      title: 'CRLFテスト',
      keywords: '',
      createdAt: '2026-12-28T00:00:00.000Z',
      updatedAt: '2026-12-28T00:00:00.000Z',
      body: '# 見出し1\r\n本文行1\r\n本文行2\r\n## 見出し2\r\n本文行3\r\n',
    });

    const host = createMemoryPsccHost({
      vaultRoot: '/vault-crlf',
      initialFiles: { '2026-12-28-090000': crlfMd },
    });
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();
    await ctrl.openThinkInPane('Pane1', '2026-12-28-090000');
    ctrl.focusPaneById('Pane1');

    const loadedBody = ctrl.getSnapshot().focusedPane!.doc!.body;
    expect(loadedBody.includes('\r')).toBe(false);

    // Line 4 (`## 見出し2`), column 4 (past `#*` space) -> Ctrl+I increments to `### 見出し2`, keeping caret at (4, 4)
    const offL4 = lineColumnToOffset(loadedBody, 4, 4);
    ctrl.setPaneSelection('Pane1', offL4, offL4);
    ctrl.handleKeyInput({ key: 'i', code: 'KeyI', ctrlKey: true });

    const afterInc = ctrl.getSnapshot().focusedPane!;
    expect(afterInc.doc?.body.split('\n')[3]).toBe('### 見出し2');
    expect(offsetToLineColumn(afterInc.doc!.body, afterInc.caretPos)).toEqual({ line: 4, column: 4 });

    // Shift+Ctrl+I decrements line 4 back to `## 見出し2` (caret col 4 in `### ` -> col 3)
    ctrl.handleKeyInput({ key: 'i', code: 'KeyI', ctrlKey: true, shiftKey: true });
    const afterDec = ctrl.getSnapshot().focusedPane!;
    expect(afterDec.doc?.body.split('\n')[3]).toBe('## 見出し2');
    expect(offsetToLineColumn(afterDec.doc!.body, afterDec.caretPos)).toEqual({ line: 4, column: 3 });

    // Move to column 1 of line 4 -> Ctrl+I inserts a new `# ` heading line directly above line 4, placing caret at (4, 3)
    const offL4Col1 = lineColumnToOffset(afterDec.doc!.body, 4, 1);
    ctrl.setPaneSelection('Pane1', offL4Col1, offL4Col1);
    ctrl.handleKeyInput({ key: 'i', code: 'KeyI', ctrlKey: true });
    const afterInsert = ctrl.getSnapshot().focusedPane!;
    expect(afterInsert.doc?.body.split('\n')[3]).toBe('# ');
    expect(afterInsert.doc?.body.split('\n')[4]).toBe('## 見出し2');
    expect(offsetToLineColumn(afterInsert.doc!.body, afterInsert.caretPos)).toEqual({ line: 4, column: 3 });

    ctrl.dispose();
  });
});

describe('Pane 10-second debounced auto-save', () => {
  it('defaults to 10,000ms and auto-saves dirty editor panes after inactivity without pressing save', async () => {
    const host = createMemoryPsccHost({
      vaultRoot: '/vault-autosave',
      initialFiles: {
        '2026-12-28-100000': serializeMdRecord({
          thinkid: '2026-12-28-100000',
          category: 'memo',
          title: '自動保存テスト',
          keywords: '',
          createdAt: '2026-12-28T00:00:00.000Z',
          updatedAt: '2026-12-28T00:00:00.000Z',
          body: '# 自動保存テスト\n初期本文\n',
        }),
      },
    });

    // Verify default delay is 10 seconds (10_000ms)
    const defaultCtrl = new PsccController(host, defaultBindingsText);
    expect(defaultCtrl.autoSaveDelayMs).toBe(10_000);
    defaultCtrl.dispose();

    // Verify debounce, auto-save persistence, and manual save cancellation with short delay
    const ctrl = new PsccController(host, defaultBindingsText, { autoSaveDelayMs: 60 });
    await ctrl.initialize();
    await ctrl.openThinkInPane('Pane1', '2026-12-28-100000');

    // First edit -> dirty, not yet written before delay
    ctrl.editPaneThink('Pane1', { body: '# 自動保存テスト\n編集中1\n' });
    expect(ctrl.getSnapshot().panes[0].doc?.dirty).toBe(true);
    expect(host.files.get('2026-12-28-100000')?.md).not.toContain('編集中1');

    // Second edit within delay resets debounce timer
    await new Promise((r) => setTimeout(r, 30));
    ctrl.editPaneThink('Pane1', { body: '# 自動保存テスト\n編集中2\n' });
    expect(host.files.get('2026-12-28-100000')?.md).not.toContain('編集中1');

    // Wait past debounce delay -> automatically saved and dirty cleared
    await new Promise((r) => setTimeout(r, 110));
    expect(ctrl.getSnapshot().panes[0].doc?.dirty).toBe(false);
    expect(host.files.get('2026-12-28-100000')?.md).toContain('編集中2');
    expect(ctrl.getSnapshot().lastNotice?.message).toContain('自動保存しました');

    // Action-driven mutation (Ctrl+I) also triggers auto-save
    ctrl.setPaneSelection('Pane1', 2, 2);
    ctrl.handleKeyInput({ key: 'i', code: 'KeyI', ctrlKey: true });
    expect(ctrl.getSnapshot().panes[0].doc?.dirty).toBe(true);
    await new Promise((r) => setTimeout(r, 110));
    expect(ctrl.getSnapshot().panes[0].doc?.dirty).toBe(false);
    expect(host.files.get('2026-12-28-100000')?.md).toContain('## 自動保存テスト');

    ctrl.dispose();
  });
});

