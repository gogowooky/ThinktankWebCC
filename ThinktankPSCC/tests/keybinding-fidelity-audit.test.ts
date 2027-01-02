import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import {
  computeFoldingLevelState,
  lineColumnToOffset,
  moveCursor,
  offsetToLineColumn,
  resolveHeadingMove,
} from '../src/app/editorTextOps.ts';
import { createMemoryPsccHost } from '../src/app/hostAdapter.ts';
import { normalizeKeyInput, normalizeMouseInput } from '../src/app/keyMatcher.ts';
import { PsccController, type MonacoEditorBridge } from '../src/app/psccController.ts';
import { buildDynamicThemeCss } from '../src/app/styleCss.ts';
import { serializeMdRecord } from '../src/vault/mdFormat.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const psccRoot = resolve(__dirname, '..');
const defaultBindingsText = readFileSync(resolve(psccRoot, 'docs/DefaultKeyBindings.md'), 'utf8');

function makeMemo(thinkid: string, title: string, body: string, category = 'memo'): string {
  return serializeMdRecord({
    thinkid,
    category,
    title,
    keywords: '',
    createdAt: '2026-12-29T00:00:00.000Z',
    updatedAt: '2026-12-29T00:00:00.000Z',
    body,
  });
}

describe('Keybinding & Action Audit Parity Fixes', () => {
  it('implements 3-stage Ctrl+A (lineStart+) and Ctrl+E (lineEnd+) including select-all and doc-end unfold', async () => {
    const body = '# 見出し1\n2行目のテキスト\n## 見出し2\n末尾行';
    const host = createMemoryPsccHost({
      vaultRoot: '/vault-ctrla-e',
      initialFiles: { '2026-12-29-010000': makeMemo('2026-12-29-010000', 'CtrlAE', body) },
    });
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();
    await ctrl.openThinkInPane('Pane1', '2026-12-29-010000');
    ctrl.focusPaneById('Pane1');

    const unfoldLine = vi.fn();
    const bridge: MonacoEditorBridge = {
      showFind: vi.fn(),
      showReplace: vi.fn(),
      setFoldedLines: vi.fn(),
      revealOffset: vi.fn(),
      focus: vi.fn(),
      unfoldLine,
    };
    ctrl.registerEditorBridge('Pane1', bridge);

    // Start in the middle of line 2
    const midL2 = lineColumnToOffset(body, 2, 4);
    ctrl.setPaneSelection('Pane1', midL2, midL2);

    // Ctrl+A stage 1 -> line 2 start
    ctrl.handleKeyInput({ key: 'a', ctrlKey: true });
    expect(ctrl.getSnapshot().focusedPane?.caretPos).toBe(lineColumnToOffset(body, 2, 1));
    expect(ctrl.getSnapshot().focusedPane?.selectionEnd).toBe(lineColumnToOffset(body, 2, 1));

    // Ctrl+A stage 2 -> document start (0)
    ctrl.handleKeyInput({ key: 'a', ctrlKey: true });
    expect(ctrl.getSnapshot().focusedPane?.caretPos).toBe(0);
    expect(ctrl.getSnapshot().focusedPane?.selectionEnd).toBe(0);

    // Ctrl+A stage 3 -> select all (caret at 0, anchor at body.length)
    ctrl.handleKeyInput({ key: 'a', ctrlKey: true });
    expect(ctrl.getSnapshot().focusedPane?.caretPos).toBe(0);
    expect(ctrl.getSnapshot().focusedPane?.selectionEnd).toBe(body.length);

    // Reset to middle of line 2 and test Ctrl+E 3 stages
    ctrl.setPaneSelection('Pane1', midL2, midL2);
    const endL2 = lineColumnToOffset(body, 2, '2行目のテキスト'.length + 1);

    // Ctrl+E stage 1 -> line 2 end
    ctrl.handleKeyInput({ key: 'e', ctrlKey: true });
    expect(ctrl.getSnapshot().focusedPane?.caretPos).toBe(endL2);
    expect(unfoldLine).not.toHaveBeenCalled();

    // Ctrl+E stage 2 -> document end + unfolds regions hiding last line (line 4)
    ctrl.handleKeyInput({ key: 'e', ctrlKey: true });
    expect(ctrl.getSnapshot().focusedPane?.caretPos).toBe(body.length);
    expect(unfoldLine).toHaveBeenCalledWith(4);

    // Ctrl+E stage 3 -> select all (anchor at 0, caret at body.length)
    ctrl.handleKeyInput({ key: 'e', ctrlKey: true });
    expect(ctrl.getSnapshot().focusedPane?.caretPos).toBe(body.length);
    expect(ctrl.getSnapshot().focusedPane?.selectionEnd).toBe(0);

    ctrl.dispose();
  });

  it('implements canonical Japanese/ASCII width-switch & punctuation word boundaries and Monaco undo/cursor delegation', async () => {
    const line = 'ABC日本語。テスト word2\n次行';
    // Boundaries on line 1 ('ABC日本語。テスト word2'):
    // 0 ('A') -> 3 ('日', half->full) -> 7 ('テ', after '。') -> 11 ('w', after ' ') -> 16 (EOL) -> 17 (L2:C1)
    let p = 0;
    p = moveCursor(line, p, 'word', 'next');
    expect(p).toBe(3); // '日'
    p = moveCursor(line, p, 'word', 'next');
    expect(p).toBe(7); // 'テ' (after '。')
    p = moveCursor(line, p, 'word', 'next');
    expect(p).toBe(11); // 'w' (after space)
    p = moveCursor(line, p, 'word', 'next');
    expect(p).toBe(16); // line 1 end
    p = moveCursor(line, p, 'word', 'next');
    expect(p).toBe(17); // line 2 start

    // Backward reverses across the exact same boundaries
    p = moveCursor(line, p, 'word', 'prev');
    expect(p).toBe(16);
    p = moveCursor(line, p, 'word', 'prev');
    expect(p).toBe(11);
    p = moveCursor(line, p, 'word', 'prev');
    expect(p).toBe(7);
    p = moveCursor(line, p, 'word', 'prev');
    expect(p).toBe(3);
    p = moveCursor(line, p, 'word', 'prev');
    expect(p).toBe(0);

    // Bridge undo/redo & cursorUp/cursorDown delegation
    const host = createMemoryPsccHost({
      vaultRoot: '/vault-bridge',
      initialFiles: { '2026-12-29-020000': makeMemo('2026-12-29-020000', 'Bridge', 'line1\nline2\nline3') },
    });
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();
    await ctrl.openThinkInPane('Pane1', '2026-12-29-020000');
    ctrl.focusPaneById('Pane1');

    const undo = vi.fn();
    const redo = vi.fn();
    const runCursorCommand = vi.fn(() => 8);
    ctrl.registerEditorBridge('Pane1', {
      showFind: vi.fn(),
      showReplace: vi.fn(),
      setFoldedLines: vi.fn(),
      revealOffset: vi.fn(),
      focus: vi.fn(),
      undo,
      redo,
      runCursorCommand,
    });

    ctrl.handleKeyInput({ key: 'z', ctrlKey: true });
    expect(undo).toHaveBeenCalledTimes(1);
    ctrl.handleKeyInput({ key: 'y', ctrlKey: true });
    expect(redo).toHaveBeenCalledTimes(1);

    ctrl.setPaneSelection('Pane1', 2, 2); // L1:C3
    // PrevLine on line 1 moves to L1:C1 (0) without calling cursorUp
    ctrl.handleKeyInput({ key: 'p', ctrlKey: true });
    expect(ctrl.getSnapshot().focusedPane?.caretPos).toBe(0);
    expect(runCursorCommand).not.toHaveBeenCalled();

    // NextLine delegates to Monaco cursorDown
    ctrl.handleKeyInput({ key: 'n', ctrlKey: true });
    expect(runCursorCommand).toHaveBeenCalledWith('cursorDown');
    expect(ctrl.getSnapshot().focusedPane?.caretPos).toBe(8);

    ctrl.dispose();
  });

  it('matches canonical siblingFirst->parent, siblingLast->parentNextSibling, parent-on-Lv1=null, and OpenLv1/Lv2/CloseAll retreat', () => {
    const doc = [
      '前置き行', // L1 (before first heading)
      '# 章1', // L2
      '## 節1-1', // L3
      '### 項1-1-1', // L4
      '本文', // L5
      '## 節1-2', // L6
      '# 章2', // L7
    ].join('\n');

    const emptyFolded = new Set<number>();

    // parent on Lv1 (# 章1) returns null (does NOT jump)
    expect(resolveHeadingMove(doc, lineColumnToOffset(doc, 2, 3), emptyFolded, 'parent')).toBeNull();

    // siblingFirst when on ## 節1-2 -> moves to ## 節1-1 (L3)
    expect(resolveHeadingMove(doc, lineColumnToOffset(doc, 6, 1), emptyFolded, 'siblingFirst')?.line).toBe(3);
    // siblingFirst when already on ## 節1-1 -> falls back to parent # 章1 (L2)
    expect(resolveHeadingMove(doc, lineColumnToOffset(doc, 3, 1), emptyFolded, 'siblingFirst')?.line).toBe(2);

    // siblingLast when on ## 節1-1 -> moves to ## 節1-2 (L6)
    expect(resolveHeadingMove(doc, lineColumnToOffset(doc, 3, 1), emptyFolded, 'siblingLast')?.line).toBe(6);
    // siblingLast when already on ## 節1-2 -> falls back to parent's next sibling # 章2 (L7)
    expect(resolveHeadingMove(doc, lineColumnToOffset(doc, 6, 1), emptyFolded, 'siblingLast')?.line).toBe(7);

    // OpenLv1 (level='1', closeFromLevel=2) while caret is on L5 (under ### 項1-1-1) -> retreats to ## 節1-1 (L3), NOT # 章1 (L2)
    const lv1State = computeFoldingLevelState(doc, lineColumnToOffset(doc, 5, 1), '1');
    expect(lv1State.nextCaretOffset).toBe(lineColumnToOffset(doc, 3, 1));

    // OpenLv1 in a document without any Lv1 headings still retreats to ## heading row
    const noLv1Doc = '## 見出しA\n### 子見出し\n本文';
    const noLv1State = computeFoldingLevelState(noLv1Doc, lineColumnToOffset(noLv1Doc, 3, 1), '1');
    expect(noLv1State.nextCaretOffset).toBe(0);

    // CloseAll (level='none') when caret is BEFORE the first heading (L1) -> does NOT move caret forward
    const closeBeforeHeading = computeFoldingLevelState(doc, 1, 'none');
    expect(closeBeforeHeading.nextCaretOffset).toBeUndefined();
  });

  it('dispatches mouse bindings (RIGHT1, LEFT2, Shift+LEFT1), LocalFileDrag LINK.D&D menu, Project Monaco shortcuts, Alt+T selection, and JIS IME digits', async () => {
    const host = createMemoryPsccHost({
      vaultRoot: '/vault-mouse-drop',
      initialFiles: {
        '2026-12-29-030000': makeMemo('2026-12-29-030000', 'マウスD&D', 'URL: https://example.com/test\n選択テキスト'),
        '2026-12-29-030001': makeMemo('2026-12-29-030001', 'テストPJ', '# テストPJ\n\n# 対象\n- 項目1\n', 'project'),
      },
    });
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();
    await ctrl.openThinkInPane('Pane1', '2026-12-29-030000');
    ctrl.focusPaneById('Pane1');

    expect(normalizeMouseInput('contextmenu')).toBe('right1');
    expect(normalizeMouseInput('dblclick')).toBe('left2');
    expect(normalizeMouseInput('click', { shiftKey: true })).toBe('shift+left1');

    // IME Process key + Shift + Digit1..4 / Digit7 recovers JIS symbols
    expect(normalizeKeyInput({ key: 'Process', code: 'Digit1', altKey: true, shiftKey: true })).toBe('alt+shift+!');
    expect(normalizeKeyInput({ key: 'Process', code: 'Digit2', altKey: true, shiftKey: true })).toBe('alt+shift+"');
    expect(normalizeKeyInput({ key: 'Process', code: 'Digit7', altKey: true, shiftKey: true })).toBe("alt+shift+'");

    // 1. RIGHT1 on URL opens external link
    const body0 = ctrl.getSnapshot().focusedPane!.doc!.body;
    const urlPos = body0.indexOf('https://example.com') + 4;
    ctrl.setPaneSelection('Pane1', urlPos, urlPos);
    const rRight = ctrl.handleMouseInput('contextmenu');
    expect(rRight.handled).toBe(true);
    await new Promise((r) => setTimeout(r, 20));
    expect(host.openedExternals).toContain('https://example.com/test');

    // 2. LEFT2 on URL opens element cursor menu
    const rDbl = ctrl.handleMouseInput('dblclick');
    expect(rDbl.handled).toBe(true);
    expect(ctrl.getSnapshot().cursorMenu?.title).toContain('url:');
    ctrl.closeCursorMenu();

    // 3. Shift+LEFT1 in Working opens FocusedPane menu
    const rShiftClick = ctrl.handleMouseInput('click', { shiftKey: true });
    expect(rShiftClick.handled).toBe(true);
    expect(ctrl.getSnapshot().paneMenuOpenForId).toBe('Pane1');
    ctrl.closeOpenMenus();

    // 4. LocalFileDrag without Alt opens LINK.D&D menu; pressing 'L' quotes local file path
    const dropOff = body0.length;
    ctrl.handleExternalDropInPane('Pane1', ['C:\\Users\\demo\\photo.jpg'], { altKey: false }, { insertOffset: dropOff });
    expect(ctrl.getSnapshot().cursorMenu?.title).toContain('LINK.D&D:');
    ctrl.handleKeyInput({ key: 'l' });
    expect(ctrl.getSnapshot().focusedPane?.doc?.body).toContain('"C:\\Users\\demo\\photo.jpg"');

    // 5. Alt+T while text is selected inserts date at caret WITHOUT deleting selected text
    const body1 = ctrl.getSnapshot().focusedPane!.doc!.body;
    const selIdx = body1.indexOf('選択テキスト');
    ctrl.setPaneSelection('Pane1', selIdx, selIdx + 6);
    ctrl.handleKeyInput({ key: 't', altKey: true });
    expect(ctrl.getSnapshot().focusedPane?.doc?.body).toContain('選択テキスト');
    ctrl.handleKeyInput({ key: 'Escape' });

    // 6. FoldingHeader.Theme dynamic CSS rule is emitted
    expect(buildDynamicThemeCss(ctrl.store)).toContain('.pscc-ed-folding-header');

    // 7. Project subpanel Monaco executes TextEditor.* shortcuts (e.g. Ctrl+I) and preserves project caretPos
    await ctrl.loadProject('Thinktank', '2026-12-29-030001');
    ctrl.selectPanelMode('Thinktank', 'Project');
    const pjBody0 = ctrl.getSnapshot().panelLists.Thinktank.projectDoc!.body;
    const itemLineOff = lineColumnToOffset(pjBody0, 4, 2); // `- 項目1`, col 2
    ctrl.setPaneSelection('Project:Thinktank', itemLineOff, itemLineOff);
    ctrl.handleKeyInput({ key: 'i', ctrlKey: true });
    const pjBody1 = ctrl.getSnapshot().panelLists.Thinktank.projectDoc!.body;
    expect(pjBody1.split('\n')[3]).toBe('# - 項目1');
    expect(offsetToLineColumn(pjBody1, ctrl.getSnapshot().projectEditors.Thinktank.caretPos)).toEqual({
      line: 4,
      column: 2,
    });

    ctrl.dispose();
  });

  it('fixes Memo-only checkAllVisible with non-standard Think IDs, category-aware createNewThinkForList, filter tooltips, Vault button removal, and P/AI/C MenuBar badges', async () => {
    const React = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { App } = await import('../src/web/App.tsx');

    const host = createMemoryPsccHost({
      vaultRoot: '/vault-list-ui',
      initialFiles: {
        '2026-12-30-010000': makeMemo('2026-12-30-010000', '通常メモ', '# 通常メモ\n', 'memo'),
        'settings-custom-note': makeMemo('settings-custom-note', '設定系メモ', '# 設定系メモ\n', 'memo'),
        '2026-12-30-010001-1': makeMemo('2026-12-30-010001-1', '連番メモ', '# 連番メモ\n', 'memo'),
        '2026-12-30-020000': makeMemo('2026-12-30-020000', '表データ', '# 表データ\n', 'table'),
        '2026-12-30-030000': makeMemo('2026-12-30-030000', 'PJ1', '# PJ1\n', 'project'),
      },
    });
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();

    // 1. Filter to Memo only (includes custom / suffixed IDs) -> checkAllVisible checks all 3 without throwing, and clearAllChecks clears them
    ctrl.store.set('ThinktankPanel.Filter.ContentTypes', 'memo');
    expect(ctrl.getFilteredThinks('Thinktank').length).toBe(3);
    ctrl.checkAllVisible('Thinktank');
    expect(ctrl.getCheckedIds().sort()).toEqual([
      '2026-12-30-010000',
      '2026-12-30-010001-1',
      'settings-custom-note',
    ]);
    ctrl.clearAllChecks();
    expect(ctrl.getCheckedIds()).toEqual([]);

    // 2. createNewThinkForList: single filter type ('table') -> creates table
    ctrl.store.set('ThinktankPanel.Filter.ContentTypes', 'table');
    const createdTable = await ctrl.createNewThinkForList('Thinktank', '新規表');
    expect(createdTable?.category).toBe('table');

    // 3. createNewThinkForList: single filter type ('project') -> creates project with template
    ctrl.store.set('ThinktankPanel.Filter.ContentTypes', 'project');
    const createdProj = await ctrl.createNewThinkForList('Thinktank', '新規PJ');
    expect(createdProj?.category).toBe('project');
    expect(createdProj?.body).toContain('# 対象');

    // 4. createNewThinkForList: multiple filter types -> uses focused item's category ('table')
    ctrl.setAllListContentTypes('Thinktank', true);
    ctrl.setPanelCursor('Thinktank', '2026-12-30-020000', 0);
    const createdFromFocus = await ctrl.createNewThinkForList('Thinktank', 'フォーカス種別継承');
    expect(createdFromFocus?.category).toBe('table');

    // 5. createNewThinkForList: multiple filter types & no focused file -> falls back to 'memo'
    ctrl.store.setInternal('ThinktankPanel.Filter.CursorPosID', '');
    const pane = ctrl.getSnapshot().focusedPane;
    if (pane) {
      // Open a brand new controller with empty vault to test pure fallback
      const emptyHost = createMemoryPsccHost({ vaultRoot: '/vault-empty', initialFiles: {} });
      const emptyCtrl = new PsccController(emptyHost, defaultBindingsText);
      await emptyCtrl.initialize();
      const createdFallback = await emptyCtrl.createNewThinkForList('Thinktank', 'フォールバック');
      expect(createdFallback?.category).toBe('memo');
      emptyCtrl.dispose();
    }

    // 6. SSR HTML check:
    // - No "Vaultフォルダを開く" button inside ThinkListPanel ribbon
    // - Think file filter buttons use data-tip (top-start / top-end) instead of native title
    // - Vertical MenuBar renders P / AI / C badges for Project / AIView / AIChat
    const html = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    expect(html).not.toContain('aria-label="Vaultフォルダを開く"');
    expect(html).toContain('data-tip="メモ（Shift+クリック: 他を反転）" data-tip-side="top-start"');
    expect(html).toContain('data-tip="ツール（Shift+クリック: 他を反転）" data-tip-side="top-end"');
    expect(html).toContain('<span class="pscc-vtab-type-badge" aria-hidden="true">Pj</span>');
    expect(html).toContain('<span class="pscc-vtab-type-badge" aria-hidden="true">Ai</span>');
    expect(html).toContain('<span class="pscc-vtab-type-badge" aria-hidden="true">Ct</span>');

    ctrl.dispose();
  });
});
