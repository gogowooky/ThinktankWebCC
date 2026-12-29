import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  createMemoryPsccHost,
  forEditAreaWidth,
  INIT_AREA_WIDTH,
  PsccController,
  resolveAreaWidth,
} from '../src/index.ts';
import { App } from '../src/web/App.tsx';

const defaultBindingsText = fs.readFileSync(
  path.resolve(process.cwd(), 'docs', 'DefaultKeyBindings.md'),
  'utf8',
);

describe('Stage A UI Structure (4-panel layout, Think/Edit switch, FocusMemory & closed-panel redirect, forEdit preset, modifier-held ExMode)', () => {
  it('supports opening/closing, width resizing, and restart persistence for all 4 collapsible panels', async () => {
    const host = createMemoryPsccHost();

    // Session 1: configure all 4 panels (Thinktank, Seeds, WorkingSetting, Harvest)
    const s1 = new PsccController(host, defaultBindingsText);
    await s1.initialize();

    s1.executeExpression('set Application.PanelDisplay.Mode Think');
    s1.resizePanelArea('Thinktank', 340);
    s1.resizePanelArea('Seeds', 310);
    s1.togglePanelArea('WorkingSetting'); // false -> true
    s1.resizePanelArea('WorkingSetting', 260);
    s1.resizePanelArea('Harvest', 410);
    s1.executeExpression('set SeedsPanel.Area.IsOpen false');

    const snap1 = s1.getSnapshot();
    expect(snap1.panels.Thinktank).toMatchObject({ isOpen: true, openWidth: 'user', userWidth: 340 });
    expect(snap1.panels.Seeds).toMatchObject({ isOpen: false, openWidth: 'user', userWidth: 310 });
    expect(snap1.panels.WorkingSetting).toMatchObject({ isOpen: true, openWidth: 'user', userWidth: 260 });
    expect(snap1.panels.Harvest).toMatchObject({ isOpen: true, openWidth: 'user', userWidth: 410 });

    await s1.flushAllPersistedScopes();
    s1.dispose();

    // Session 2: fresh controller restores all 4 panels' open states, width modes, and pixel widths
    const s2 = new PsccController(host, defaultBindingsText);
    await s2.initialize();

    const snap2 = s2.getSnapshot();
    expect(snap2.panelDisplayMode).toBe('Think');
    expect(snap2.panels.Thinktank).toMatchObject({ isOpen: true, openWidth: 'user', userWidth: 340 });
    expect(snap2.panels.Seeds).toMatchObject({ isOpen: false, openWidth: 'user', userWidth: 310 });
    expect(snap2.panels.WorkingSetting).toMatchObject({ isOpen: true, openWidth: 'user', userWidth: 260 });
    expect(snap2.panels.Harvest).toMatchObject({ isOpen: true, openWidth: 'user', userWidth: 410 });

    // Width resolution checks (init / user / foredit)
    expect(resolveAreaWidth('Harvest', 'init', 410, 1400)).toBe(INIT_AREA_WIDTH.Harvest);
    expect(resolveAreaWidth('Harvest', 'user', 410, 1400)).toBe(410);
    expect(resolveAreaWidth('Harvest', 'foredit', 410, 1400)).toBe(forEditAreaWidth(1400));

    s2.dispose();
  });

  it('toggles Seeds and Harvest visibility on Think/Edit mode switch and never leaves focus on hidden panels', async () => {
    const host = createMemoryPsccHost();
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();

    // Default is Edit mode: Seeds and Harvest are NOT rendered
    const editHtml = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    expect(editHtml).not.toContain('pscc-topbar');
    expect(editHtml).toContain('data-key-panel="Thinktank"');
    expect(editHtml).toContain('data-key-panel="WorkingSetting"');
    expect(editHtml).toContain('data-key-panel="Working"');
    expect(editHtml).not.toContain('data-key-panel="Seeds"');
    expect(editHtml).not.toContain('data-key-panel="Harvest"');
    expect(editHtml).toContain('data-editor-host="monaco-slot"');
    // Card / Graph must not be revived
    expect(editHtml).not.toContain('WorkingCard');
    expect(editHtml).not.toContain('WorkingGraph');

    // Switch to Think mode: Seeds & mirrored Harvest appear in horizontal order Thinktank -> Seeds -> Working -> Harvest
    ctrl.executeExpression('set Application.PanelDisplay.Mode Think');
    const thinkHtml = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    const ttIdx = thinkHtml.indexOf('data-key-panel="Thinktank"');
    const seedsIdx = thinkHtml.indexOf('data-key-panel="Seeds"');
    const workingIdx = thinkHtml.indexOf('data-key-panel="Working"');
    const harvestIdx = thinkHtml.indexOf('data-key-panel="Harvest"');
    expect(ttIdx).toBeGreaterThan(-1);
    expect(seedsIdx).toBeGreaterThan(ttIdx);
    expect(workingIdx).toBeGreaterThan(seedsIdx);
    expect(harvestIdx).toBeGreaterThan(workingIdx);

    // Harvest is left-right mirrored: Splitter -> PanelArea -> VerticalTabBar (side="right")
    expect(thinkHtml).toContain('data-key-panel="Harvest"');
    expect(thinkHtml).toContain('data-mirrored="true"');
    expect(thinkHtml).toContain('data-vtab-panel="harvest" data-side="right"');
    const harvestSlice = thinkHtml.slice(harvestIdx);
    expect(harvestSlice.indexOf('pscc-panel-splitter--harvest')).toBeLessThan(
      harvestSlice.indexOf('pscc-panel-area--harvest'),
    );
    expect(harvestSlice.indexOf('pscc-panel-area--harvest')).toBeLessThan(
      harvestSlice.indexOf('pscc-vtab--harvest'),
    );

    // Focus Harvest in Think mode -> switch to Edit mode -> focus automatically redirects to Working and saves Harvest FocusMemory
    ctrl.focusPanelByName('Harvest');
    expect(ctrl.getSnapshot().focus.panel).toBe('Harvest');
    ctrl.executeExpression('set Application.PanelDisplay.Mode Edit');
    expect(ctrl.getSnapshot().focus.panel).toBe('Working');
    expect(ctrl.store.get('Harvest.FocusMemory.SubPanel')).toBe('AIView');

    ctrl.dispose();
  });

  it('preserves focus column & FocusMemory when Thinktank list closes, updates empty-pane text, and allows immediate reopen via [ExApp] Q', async () => {
    const host = createMemoryPsccHost({ initialFiles: {} });
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();

    // Focus Thinktank Filer, then close Thinktank via [ExApp] Q (position=user)
    ctrl.setFocus({ panel: 'Thinktank', subPanel: 'Filer', uiComponent: 'ThinkFiler' });
    ctrl.handleKeyInput({ key: 'a', altKey: true });
    ctrl.handleKeyInput({ key: 'q', altKey: true });

    expect(ctrl.getSnapshot().isThinktankPanelOpen).toBe(false);
    // Canonical behavior: closing a panel keeps focus on that panel's column with subPanel='None'
    // and preserves FocusMemory so [ExApp] Q can immediately reopen it.
    expect(ctrl.getSnapshot().focus).toEqual({
      panel: 'Thinktank',
      subPanel: 'None',
      uiComponent: 'None',
    });
    expect(ctrl.store.get('Thinktank.FocusMemory.SubPanel')).toBe('Filer');
    expect(ctrl.store.get('Thinktank.FocusMemory.UIComponent')).toBe('ThinkFiler');

    // Cycling panels in Edit mode follows canonical order: Thinktank -> WorkingSetting -> Working -> Thinktank
    ctrl.handleKeyInput({ key: 'd', altKey: true }); // Thinktank -> WorkingSetting
    expect(ctrl.getSnapshot().focus.panel).toBe('WorkingSetting');
    ctrl.handleKeyInput({ key: 'd', altKey: true }); // WorkingSetting -> Working
    expect(ctrl.getSnapshot().focus.panel).toBe('Working');
    ctrl.handleKeyInput({ key: 'd', altKey: true }); // Working -> Thinktank (closed, subPanel='None')
    expect(ctrl.getSnapshot().focus).toEqual({
      panel: 'Thinktank',
      subPanel: 'None',
      uiComponent: 'None',
    });
    ctrl.handleKeyUp({ key: 'Alt', altKey: false });
    expect(ctrl.getSnapshot().exMode).toBe('None');

    // Empty editor pane guidance when Thinktank list is closed (Stage 2 fix #2)
    const closedEmptyHtml = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    expect(closedEmptyHtml).toContain('一覧パネルを開くか、新規Thinkで作成');

    // Reopen Thinktank -> FocusMemory restored
    ctrl.togglePanelArea('Thinktank');
    expect(ctrl.getSnapshot().isThinktankPanelOpen).toBe(true);
    expect(ctrl.getSnapshot().focus).toEqual({
      panel: 'Thinktank',
      subPanel: 'Filer',
      uiComponent: 'ThinkFiler',
    });

    ctrl.dispose();
  });

  it('separates FocusedPanel.Area.Toggle position=forEdit (width preset toggle) from position=user (open/close)', async () => {
    const host = createMemoryPsccHost();
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();

    ctrl.executeExpression('set Application.PanelDisplay.Mode Think');
    ctrl.setFocus({ panel: 'Thinktank', subPanel: 'Filer', uiComponent: 'ThinkFiler' });

    // Initial state: Thinktank open, openWidth='init'
    expect(ctrl.getSnapshot().panels.Thinktank.isOpen).toBe(true);
    expect(ctrl.getSnapshot().panels.Thinktank.openWidth).toBe('init');

    // position=forEdit toggles width preset to 'foredit' WITHOUT closing the panel
    ctrl.executeExpression('FocusedPanel.Area.Toggle position=forEdit');
    expect(ctrl.getSnapshot().panels.Thinktank.isOpen).toBe(true);
    expect(ctrl.getSnapshot().panels.Thinktank.openWidth).toBe('foredit');

    // Pressing position=forEdit again toggles width preset back to 'user' WITHOUT closing
    ctrl.executeExpression('FocusedPanel.Area.Toggle position=forEdit');
    expect(ctrl.getSnapshot().panels.Thinktank.isOpen).toBe(true);
    expect(ctrl.getSnapshot().panels.Thinktank.openWidth).toBe('user');

    // Setting Seeds to foredit while Thinktank is foredit demotes Thinktank back to user
    ctrl.executeExpression('FocusedPanel.Area.Toggle position=forEdit');
    expect(ctrl.getSnapshot().panels.Thinktank.openWidth).toBe('foredit');
    ctrl.focusPanelByName('Seeds');
    ctrl.executeExpression('FocusedPanel.Area.Toggle position=forEdit');
    expect(ctrl.getSnapshot().panels.Seeds.openWidth).toBe('foredit');
    expect(ctrl.getSnapshot().panels.Thinktank.openWidth).toBe('user');

    // position=user closes Seeds (keeps focus on Seeds column with subPanel='None' so toggle can reopen)
    ctrl.executeExpression('FocusedPanel.Area.Toggle position=user');
    expect(ctrl.getSnapshot().panels.Seeds.isOpen).toBe(false);
    expect(ctrl.getSnapshot().focus).toEqual({
      panel: 'Seeds',
      subPanel: 'None',
      uiComponent: 'None',
    });

    // StepOpen / StepClose adjust userWidth
    ctrl.focusPanelByName('Thinktank');
    const beforeW = ctrl.getSnapshot().panels.Thinktank.userWidth;
    ctrl.executeExpression('FocusedPanel.Area.StepOpen');
    expect(ctrl.getSnapshot().panels.Thinktank.userWidth).toBe(beforeW + 60);
    ctrl.executeExpression('FocusedPanel.Area.StepClose');
    expect(ctrl.getSnapshot().panels.Thinktank.userWidth).toBe(beforeW);

    ctrl.dispose();
  });

  it('implements original modifier-held ExMode release (ExApp & ExOpt stay active while modifier held, clear on keyup & blur)', async () => {
    const host = createMemoryPsccHost();
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();

    ctrl.executeExpression('set Application.PanelDisplay.Mode Think');
    ctrl.setFocus({ panel: 'Thinktank', subPanel: 'Filer', uiComponent: 'ThinkFiler' });

    // Enter ExApp with Alt+A
    ctrl.handleKeyInput({ key: 'a', altKey: true });
    expect(ctrl.getSnapshot().exMode).toBe('ExApp');
    expect(ctrl.getSnapshot().exModeModKey).toBe('alt');

    // OS key-repeat of Alt+A right after entering ExApp must NOT trigger panel move
    ctrl.handleKeyInput({ key: 'a', altKey: true, repeat: true });
    expect(ctrl.getSnapshot().focus.panel).toBe('Thinktank');

    // Holding Alt and pressing D moves right: Thinktank -> Seeds -> WorkingSetting -> Working -> Harvest
    ctrl.handleKeyInput({ key: 'd', altKey: true });
    expect(ctrl.getSnapshot().focus.panel).toBe('Seeds');
    ctrl.handleKeyInput({ key: 'd', altKey: true });
    expect(ctrl.getSnapshot().focus.panel).toBe('WorkingSetting');
    ctrl.handleKeyInput({ key: 'd', altKey: true });
    expect(ctrl.getSnapshot().focus.panel).toBe('Working');
    ctrl.handleKeyInput({ key: 'd', altKey: true });
    expect(ctrl.getSnapshot().focus.panel).toBe('Harvest');

    // Releasing Shift while Alt is STILL held keeps ExApp active
    const clearedWhileAltHeld = ctrl.handleKeyUp({ key: 'Shift', altKey: true, shiftKey: false });
    expect(clearedWhileAltHeld).toBe(false);
    expect(ctrl.getSnapshot().exMode).toBe('ExApp');

    // Holding Alt and pressing A moves left: Harvest -> Working
    ctrl.handleKeyInput({ key: 'a', altKey: true });
    expect(ctrl.getSnapshot().focus.panel).toBe('Working');

    // Releasing Alt (no modifiers held) automatically exits ExApp
    const cleared = ctrl.handleKeyUp({ key: 'Alt', altKey: false, ctrlKey: false, shiftKey: false, metaKey: false });
    expect(cleared).toBe(true);
    expect(ctrl.getSnapshot().exMode).toBe('None');

    // ExOpt while holding Alt allows multiple toggles (L then W) until Alt is released
    ctrl.handleKeyInput({ key: 'o', altKey: true });
    expect(ctrl.getSnapshot().exMode).toBe('ExOpt');
    ctrl.handleKeyInput({ key: 'l', altKey: true });
    expect(ctrl.getSnapshot().lineNumbersVisible).toBe(true);
    expect(ctrl.getSnapshot().exMode).toBe('ExOpt'); // stays active while Alt is held
    expect(ctrl.getSnapshot().wordWrapVisible).toBe(false);
    ctrl.handleKeyInput({ key: 'w', altKey: true });
    expect(ctrl.getSnapshot().wordWrapVisible).toBe(true);
    expect(ctrl.getSnapshot().exMode).toBe('ExOpt');
    ctrl.handleKeyUp({ key: 'Alt', altKey: false });
    expect(ctrl.getSnapshot().exMode).toBe('None');

    // Window blur clears ExMode cleanly
    ctrl.handleKeyInput({ key: 'a', altKey: true });
    expect(ctrl.getSnapshot().exMode).toBe('ExApp');
    ctrl.handleWindowBlur();
    expect(ctrl.getSnapshot().exMode).toBe('None');

    ctrl.dispose();
  });
});
