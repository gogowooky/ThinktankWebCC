import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createMemoryPsccHost, PsccController } from '../src/index.ts';

const defaultBindingsText = fs.readFileSync(
  path.resolve(process.cwd(), 'docs', 'DefaultKeyBindings.md'),
  'utf8',
);

describe('Stage 2 Editor-centric KeyBindings, ExMode (ExApp / ExOpt), and FocusMemory E2E', () => {
  it('enters ExApp via Alt+A, performs chained panel/pane/mode navigation, supports Alt-held chord, and exits via Escape', async () => {
    const host = createMemoryPsccHost();
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();

    // Set up 3 panes: Pane1 (editor), Pane2 (reference), Pane3 (html)
    ctrl.executeExpression('WorkingPanel.Pane.Add kind=reference dir=right');
    ctrl.executeExpression('WorkingPanel.Pane.Add kind=html dir=right');
    await new Promise((r) => setTimeout(r, 10));
    expect(ctrl.getSnapshot().panes).toHaveLength(3);

    // Start in Thinktank panel
    ctrl.setFocus({ panel: 'Thinktank', subPanel: 'Filer', uiComponent: 'ThinkFiler' });

    // Alt+A enters ExApp
    const enterExApp = ctrl.handleKeyInput({ key: 'a', altKey: true });
    expect(enterExApp.handled).toBe(true);
    expect(ctrl.getSnapshot().exMode).toBe('ExApp');

    // D cycles panel right: Thinktank -> WorkingSetting -> Working (restores FocusMemory = Pane3 / Html)
    ctrl.handleKeyInput({ key: 'd' });
    expect(ctrl.getSnapshot().focus.panel).toBe('WorkingSetting');
    expect(ctrl.getSnapshot().exMode).toBe('ExApp'); // remains in ExApp for chained navigation
    ctrl.handleKeyInput({ key: 'd' });
    expect(ctrl.getSnapshot().focus.panel).toBe('Working');
    expect(ctrl.getSnapshot().exMode).toBe('ExApp');

    // Shift+P jumps to first pane (Pane1 / editor)
    ctrl.handleKeyInput({ key: 'P', shiftKey: true });
    expect(ctrl.store.get('WorkingPanel.FocusedPane.Index')).toBe(1);
    expect(ctrl.getSnapshot().focus.uiComponent).toBe('TextEditor');

    // N moves to next pane (Pane2 / reference)
    ctrl.handleKeyInput({ key: 'n' });
    expect(ctrl.store.get('WorkingPanel.FocusedPane.Index')).toBe(2);
    expect(ctrl.getSnapshot().focus.uiComponent).toBe('MarkdownViewer');

    // Alt-held chord (Alt+N while still in ExApp) also moves to next pane (Pane3 / html)
    ctrl.handleKeyInput({ key: 'n', altKey: true });
    expect(ctrl.store.get('WorkingPanel.FocusedPane.Index')).toBe(3);
    expect(ctrl.getSnapshot().focus.uiComponent).toBe('Html');

    // M cycles pane mode (Html -> Markdown)
    ctrl.handleKeyInput({ key: 'm' });
    expect(ctrl.getSnapshot().focusedPane?.kind).toBe('reference');

    // Escape exits ExApp cleanly
    ctrl.handleKeyInput({ key: 'Escape' });
    expect(ctrl.getSnapshot().exMode).toBe('None');

    // Re-entering ExApp: holding Alt + pressing A executes [ExApp] A (panel left: Working -> WorkingSetting -> Thinktank), and releasing Alt exits ExApp
    ctrl.handleKeyInput({ key: 'a', altKey: true });
    expect(ctrl.getSnapshot().exMode).toBe('ExApp');
    ctrl.handleKeyInput({ key: 'a', altKey: true });
    expect(ctrl.getSnapshot().focus.panel).toBe('WorkingSetting');
    ctrl.handleKeyInput({ key: 'a', altKey: true });
    expect(ctrl.getSnapshot().focus.panel).toBe('Thinktank');
    expect(ctrl.getSnapshot().exMode).toBe('ExApp');
    ctrl.handleKeyUp({ key: 'Alt', altKey: false, ctrlKey: false, shiftKey: false, metaKey: false });
    expect(ctrl.getSnapshot().exMode).toBe('None');

    ctrl.dispose();
  });

  it('prioritizes Editor single-key input outside ExMode, executes Editor basic shortcuts + Alt+PageDown/PageUp, and marks unimplemented bindings honestly', async () => {
    const host = createMemoryPsccHost();
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();

    ctrl.executeExpression('WorkingPanel.Pane.Add kind=reference dir=right');
    ctrl.executeExpression('WorkingPanel.Pane.Add kind=html dir=right');
    await new Promise((r) => setTimeout(r, 10));

    // Focus Pane1 (TextEditor) in normal mode
    ctrl.executeExpression('WorkingPanel.Pane.Focus index=first');
    expect(ctrl.getSnapshot().exMode).toBe('None');
    expect(ctrl.getSnapshot().focus.uiComponent).toBe('TextEditor');

    // Single keys (a, d, n, p, q, w, s, m, l) MUST NOT trigger ExApp/ExOpt in normal mode
    for (const ch of ['a', 'd', 'n', 'p', 'q', 'w', 's', 'm', 'l']) {
      const res = ctrl.handleKeyInput({ key: ch });
      expect(res.handled, `single key "${ch}" should pass to Editor`).toBe(false);
    }

    // Alt+PageDown / Alt+PageUp / Shift+Alt+PageDown / Shift+Alt+PageUp move between panes directly
    ctrl.handleKeyInput({ key: 'PageDown', altKey: true });
    expect(ctrl.store.get('WorkingPanel.FocusedPane.Index')).toBe(2);
    ctrl.handleKeyInput({ key: 'PageDown', altKey: true });
    expect(ctrl.store.get('WorkingPanel.FocusedPane.Index')).toBe(3);
    ctrl.handleKeyInput({ key: 'PageUp', altKey: true });
    expect(ctrl.store.get('WorkingPanel.FocusedPane.Index')).toBe(2);
    ctrl.handleKeyInput({ key: 'PageUp', altKey: true, shiftKey: true });
    expect(ctrl.store.get('WorkingPanel.FocusedPane.Index')).toBe(1);

    // Editor basic shortcuts: Ctrl+E (lineEnd), Ctrl+A (lineStart), Ctrl+N (next line), Ctrl+H (EraseBackward), Ctrl+Z (Undo), Ctrl+Y (Redo)
    const pane1 = ctrl.getSnapshot().panes[0];
    ctrl.editPaneThink(pane1.id, { body: 'hello world\nsecond line' });
    ctrl.setPaneSelection(pane1.id, 0, 0);

    ctrl.handleKeyInput({ key: 'e', ctrlKey: true }); // lineEnd -> pos 11
    expect(ctrl.store.get('TextEditor.CurrentEditor.CursorPos')).toBe(11);

    ctrl.handleKeyInput({ key: 'a', ctrlKey: true }); // lineStart -> pos 0
    expect(ctrl.store.get('TextEditor.CurrentEditor.CursorPos')).toBe(0);

    ctrl.handleKeyInput({ key: 'n', ctrlKey: true }); // next line -> pos 12 ('s' of 'second')
    expect(ctrl.store.get('TextEditor.CurrentEditor.CursorPos')).toBe(12);

    ctrl.handleKeyInput({ key: 'f', ctrlKey: true }); // next word -> pos 19 (start of 'line', after space)
    expect(ctrl.store.get('TextEditor.CurrentEditor.CursorPos')).toBe(19);

    ctrl.handleKeyInput({ key: 'h', ctrlKey: true }); // EraseBackward -> deletes space -> 'secondline'
    expect(ctrl.getSnapshot().panes[0].doc?.body).toBe('hello world\nsecondline');

    ctrl.handleKeyInput({ key: 'z', ctrlKey: true }); // Undo -> restores 'second line'
    expect(ctrl.getSnapshot().panes[0].doc?.body).toBe('hello world\nsecond line');

    ctrl.handleKeyInput({ key: 'y', ctrlKey: true }); // Redo -> back to 'secondline'
    expect(ctrl.getSnapshot().panes[0].doc?.body).toBe('hello world\nsecondline');

    // Alt+T date edit insert is implemented and enters ExDate mode cleanly
    const enterDate = ctrl.handleKeyInput({ key: 't', altKey: true });
    expect(enterDate.handled).toBe(true);
    expect(enterDate.unimplemented).toBe(false);
    expect(ctrl.getSnapshot().exMode).toBe('ExDate');
    ctrl.handleKeyInput({ key: 'q', altKey: true });
    expect(ctrl.getSnapshot().exMode).toBe('None');

    // Verify listKeyBindingsWithStatus classifies all implemented actions accurately
    const entries = ctrl.listKeyBindingsWithStatus();
    const aichatMove = entries.find((e) => e.binding.expression.raw === 'FocusedPanel.List.Move list=aichat dir=next');
    expect(aichatMove?.status).toBe('implemented');
    const highlighterMove = entries.find((e) => e.binding.expression.raw === 'TextEditor.Cursor.Move unit=highlighter dir=prev');
    expect(highlighterMove?.status).toBe('implemented');
    const lineMove = entries.find((e) => e.binding.expression.raw === 'TextEditor.Cursor.Move unit=line dir=next');
    expect(lineMove?.status).toBe('implemented');

    // Unimplemented action notice contract remains intact
    ctrl.notifyUnimplemented('未実装機能テスト');
    expect(ctrl.getSnapshot().lastNotice?.kind).toBe('unimplemented');

    ctrl.dispose();
  });

  it('records, restores, and falls back FocusMemory in PsccController across 3 panes (session-only)', async () => {
    const host = createMemoryPsccHost();
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();

    // Open 3 panes: Pane1 (editor), Pane2 (reference), Pane3 (html)
    ctrl.executeExpression('WorkingPanel.Pane.Add kind=reference dir=right');
    ctrl.executeExpression('WorkingPanel.Pane.Add kind=html dir=right');
    await new Promise((r) => setTimeout(r, 10));

    const pane1Id = ctrl.getSnapshot().panes[0].id;
    const pane3Id = ctrl.getSnapshot().panes[2].id;
    expect(ctrl.getSnapshot().focus).toEqual({
      panel: 'Working',
      subPanel: pane3Id,
      uiComponent: 'Html',
    });

    // Leave Working -> WorkingSetting -> Thinktank (via ExApp A)
    ctrl.handleKeyInput({ key: 'a', altKey: true });
    ctrl.handleKeyInput({ key: 'a' }); // Working -> WorkingSetting
    expect(ctrl.getSnapshot().focus.panel).toBe('WorkingSetting');
    expect(ctrl.store.get('Working.FocusMemory.PaneTitle')).toBe(pane3Id);
    expect(ctrl.store.get('Working.FocusMemory.UIComponent')).toBe('Html');
    ctrl.handleKeyInput({ key: 'a' }); // WorkingSetting -> Thinktank
    expect(ctrl.getSnapshot().focus.panel).toBe('Thinktank');

    // Return to Working (via ExApp D x2) -> restores Pane3 + Html
    ctrl.handleKeyInput({ key: 'd' }); // Thinktank -> WorkingSetting
    expect(ctrl.store.get('Thinktank.FocusMemory.SubPanel')).toBe('Filer');
    ctrl.handleKeyInput({ key: 'd' }); // WorkingSetting -> Working
    expect(ctrl.getSnapshot().focus).toEqual({
      panel: 'Working',
      subPanel: pane3Id,
      uiComponent: 'Html',
    });

    // Leave Working again -> close remembered Pane3 while focused in Thinktank -> return to Working
    ctrl.handleKeyInput({ key: 'a' }); // Working -> WorkingSetting
    ctrl.handleKeyInput({ key: 'a' }); // WorkingSetting -> Thinktank
    expect(ctrl.getSnapshot().focus.panel).toBe('Thinktank');
    ctrl.closePaneById(pane3Id);
    expect(ctrl.getSnapshot().panes).toHaveLength(2);

    // Return to Working -> safely falls back to Pane1 with exact UIComponent = 'TextEditor'
    ctrl.handleKeyInput({ key: 'd' }); // Thinktank -> WorkingSetting
    ctrl.handleKeyInput({ key: 'd' }); // WorkingSetting -> Working
    expect(ctrl.getSnapshot().focus).toEqual({
      panel: 'Working',
      subPanel: pane1Id,
      uiComponent: 'TextEditor',
    });

    // Verify FocusMemory is NOT persisted across restarts
    await ctrl.flushAllPersistedScopes();
    ctrl.dispose();

    const ctrl2 = new PsccController(host, defaultBindingsText);
    await ctrl2.initialize();
    expect(ctrl2.store.get('Working.FocusMemory.PaneTitle')).toBe('None');
    expect(ctrl2.store.get('Working.FocusMemory.UIComponent')).toBe('None');
    ctrl2.dispose();
  });
});
