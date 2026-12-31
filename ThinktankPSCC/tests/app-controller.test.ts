import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createMemoryPsccHost, PsccController } from '../src/index.ts';

const defaultBindingsText = fs.readFileSync(
  path.resolve(process.cwd(), 'docs', 'DefaultKeyBindings.md'),
  'utf8',
);

describe('PsccController (Stage 1 minimal app, Action/Status routing, KeyBindings, persistence)', () => {
  it('opens Vault, lists, reads, creates, edits, and saves local .md with pre-overwrite backup', async () => {
    const host = createMemoryPsccHost();
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();

    const snap1 = ctrl.getSnapshot();
    expect(snap1.vault?.root).toBe('/memory-vault');
    // Default 2 sample thinks + auto-created root "Thinktank" project
    expect(snap1.thinks).toHaveLength(3);
    expect(snap1.panelLists.Thinktank.projectDoc?.title).toBe('Thinktank');
    expect(snap1.editorDoc).not.toBeNull();
    expect(snap1.bindingsCount).toBe(154);
    expect(snap1.bindingErrors).toEqual([]);

    // Create a new Think via Action expression
    const created = await ctrl.createNewThink('新規テストノート');
    expect(created).not.toBeNull();
    expect(ctrl.getSnapshot().thinks).toHaveLength(4);
    expect(host.trash.size).toBe(0); // create does not create backup

    // Edit and save existing Think -> overwrites .md and creates backup in trash
    ctrl.editCurrentThink({
      title: '編集後テストノート',
      body: '# 編集後テストノート\n\n本文を更新しました。\n',
    });
    expect(ctrl.getSnapshot().editorDoc?.dirty).toBe(true);

    const saved = await ctrl.saveCurrentThink();
    expect(saved).toBe(true);
    expect(ctrl.getSnapshot().editorDoc?.dirty).toBe(false);
    expect(host.trash.size).toBe(1);

    const raw = await host.readThink(created!.thinkid);
    expect(raw?.md).toContain('編集後テストノート');
    expect(raw?.md).toContain('本文を更新しました。');

    ctrl.dispose();
  });

  it('executes implemented keybindings through Action/Status and explicitly reports unimplemented ones (never silent success)', async () => {
    const host = createMemoryPsccHost();
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();

    // Focus TextEditor and press Alt+O -> enters ExOpt via Status expression
    ctrl.setFocus({ panel: 'Working', subPanel: 'Editor', uiComponent: 'TextEditor' });
    const enterExOpt = ctrl.handleKeyInput({ key: 'o', altKey: true });
    expect(enterExOpt.handled).toBe(true);
    expect(enterExOpt.unimplemented).toBe(false);
    expect(ctrl.getSnapshot().exMode).toBe('ExOpt');

    // Press L in ExOpt -> toggles TextEditor.LineNumbers.IsVisible and auto-exits ExOpt
    const toggleLines = ctrl.handleKeyInput({ key: 'l' });
    expect(toggleLines.handled).toBe(true);
    expect(toggleLines.unimplemented).toBe(false);
    expect(ctrl.getSnapshot().lineNumbersVisible).toBe(true);
    expect(ctrl.getSnapshot().exMode).toBe('None');

    // Press Alt+T in TextEditor -> TextEditor.EditDate.Insert enters ExDate mode (implemented)
    const enterExDate = ctrl.handleKeyInput({ key: 't', altKey: true });
    expect(enterExDate.handled).toBe(true);
    expect(enterExDate.unimplemented).toBe(false);
    expect(ctrl.getSnapshot().exMode).toBe('ExDate');
    ctrl.handleKeyInput({ key: 'q', altKey: true }); // reset & exit ExDate
    expect(ctrl.getSnapshot().exMode).toBe('None');

    // Explicit unimplemented reporting never fails silently
    ctrl.notifyUnimplemented('AIView 要約生成', 'Stage D-2');
    expect(ctrl.getSnapshot().lastNotice?.kind).toBe('unimplemented');
    expect(ctrl.getSnapshot().lastNotice?.message).toContain('AIView 要約生成');

    // Stage 2 pane controls: open Reference pane + HTML pane (3 panes), then close them back to 1
    const openRef = ctrl.executeExpression('WorkingPanel.Pane.Add kind=reference');
    expect(openRef.ok).toBe(true);
    expect(ctrl.getSnapshot().showReferencePane).toBe(true);
    expect(ctrl.getSnapshot().panes).toHaveLength(2);

    const addHtml = ctrl.executeExpression('WorkingPanel.Pane.Add kind=html');
    expect(addHtml.ok).toBe(true);
    expect(ctrl.getSnapshot().panes).toHaveLength(3);
    expect(ctrl.getSnapshot().focusedPane?.kind).toBe('html');

    const closeHtml = ctrl.executeExpression('WorkingPanel.Pane.Close');
    expect(closeHtml.ok).toBe(true);
    expect(ctrl.getSnapshot().panes).toHaveLength(2);

    const closeRef = ctrl.executeExpression('WorkingPanel.Pane.Close');
    expect(closeRef.ok).toBe(true);
    expect(ctrl.getSnapshot().showReferencePane).toBe(false);
    expect(ctrl.getSnapshot().panes).toHaveLength(1);

    ctrl.dispose();
  });

  it('persists and restores persist: true Statuses across restarts (app / pc / vault scopes) without persisting persist: false Statuses', async () => {
    const host = createMemoryPsccHost();

    // Session 1: change persistent statuses in app, pc, vault scopes + non-persistent ExMode
    const session1 = new PsccController(host, defaultBindingsText);
    await session1.initialize();

    session1.executeExpression('set Application.PanelDisplay.Mode Think'); // app, persist: true
    session1.executeExpression('step Application.Display.Zoom +20'); // pc, persist: true -> 120
    session1.executeExpression('toggle TextEditor.LineNumbers.IsVisible'); // pc, persist: true -> true
    session1.executeExpression('set Vault.DefaultPane.Kind html'); // vault, persist: true
    session1.executeExpression('set Application.Status.ExMode ExApp'); // app, persist: false
    await session1.flushAllPersistedScopes();
    session1.dispose();

    // Session 2: fresh PsccController using same host -> restores all persist: true values across all 3 scopes
    const session2 = new PsccController(host, defaultBindingsText);
    await session2.initialize();

    const snap2 = session2.getSnapshot();
    expect(snap2.panelDisplayMode).toBe('Think');
    expect(snap2.zoom).toBe(120);
    expect(snap2.lineNumbersVisible).toBe(true);
    expect(session2.store.get('Vault.DefaultPane.Kind')).toBe('html');
    expect(snap2.vault?.root).toBe('/memory-vault');
    // persist: false status resets to default on restart
    expect(snap2.exMode).toBe('None');

    session2.dispose();
  });
});
