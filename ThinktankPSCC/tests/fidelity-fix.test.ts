import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { buildDynamicThemeCss, getEditorThemePalette } from '../src/app/styleCss.ts';
import { createMemoryPsccHost, PsccController } from '../src/index.ts';
import { App } from '../src/web/App.tsx';

describe('Fidelity & Responsiveness Fix (2026-12-24)', () => {
  it('emits canonical light panel theme variables and light Monaco editor palette by default', async () => {
    const host = createMemoryPsccHost();
    const ctrl = new PsccController(host);
    await ctrl.initialize();

    const css = buildDynamicThemeCss(ctrl.store);
    expect(css).toContain('--thinktank-base: #1d618f;');
    expect(css).toContain('--thinktank-content-bg: #ffffff;');
    expect(css).toContain('--seeds-base: #873960;');
    expect(css).toContain('--working-base: #382830;');
    expect(css).toContain('--harvest-base: #324f46;');
    expect(css).toContain('--toolbar-base: #2d2d2d;');
    expect(css).toContain('--thinktank-on-ribbon-rgb: 255 255 255;');
    expect(css).toContain('--focusing-border: #5cbeff;');

    const palette = getEditorThemePalette(ctrl.store);
    expect(palette.isDark).toBe(false);
    expect(palette.background).toBe('#f5f5f5');
    expect(palette.foreground).toBe('#1e1e1e');
    expect(palette.selectionBackground).toBe('#cba8ff');
    expect(palette.occurrenceBackground).toBe('#ccffdd');
    ctrl.dispose();
  });

  it('batches compound actions into a single snapshot emit and separates passive mouse focus from domFocusVersion', async () => {
    const host = createMemoryPsccHost();
    const ctrl = new PsccController(host);
    await ctrl.initialize();

    let emitCount = 0;
    const unsub = ctrl.subscribe(() => {
      emitCount += 1;
    });

    emitCount = 0;
    ctrl.executeExpression('WorkingPanel.Pane.Add kind=reference dir=right');
    expect(emitCount).toBeLessThanOrEqual(2);

    emitCount = 0;
    ctrl.resetConfigTarget('colorBinding');
    expect(emitCount).toBe(1);

    const domVerBefore = ctrl.getSnapshot().domFocusVersion;
    ctrl.setFocus(
      { panel: 'Thinktank', subPanel: 'Filer', uiComponent: 'ThinkFiler' },
      { syncDomFocus: false },
    );
    expect(ctrl.getSnapshot().focus.panel).toBe('Thinktank');
    expect(ctrl.getSnapshot().domFocusVersion).toBe(domVerBefore);

    ctrl.focusPanelByName('Working');
    expect(ctrl.getSnapshot().domFocusVersion).toBeGreaterThan(domVerBefore);

    unsub();
    ctrl.dispose();
  });

  it('debounces persisted scope writes during rapid panel resizing and flushes cleanly', async () => {
    const host = createMemoryPsccHost();
    const saveSpy = vi.spyOn(host, 'savePersistedStatus');
    const ctrl = new PsccController(host);
    await ctrl.initialize();
    saveSpy.mockClear();

    for (let w = 285; w <= 340; w += 5) {
      ctrl.resizePanelArea('Thinktank', w);
    }
    // Debounced: no synchronous disk storm during drag (12 resize calls -> 0 immediate writes)
    expect(saveSpy.mock.calls.length).toBe(0);

    await ctrl.flushAllPersistedScopes();
    expect(saveSpy.mock.calls.length).toBeGreaterThanOrEqual(1);
    expect(saveSpy.mock.calls.length).toBeLessThanOrEqual(3);
    ctrl.dispose();
  });

  it('updates think list in O(1) on savePane without triggering full host.listThinks rescan', async () => {
    const host = createMemoryPsccHost();
    const ctrl = new PsccController(host);
    await ctrl.initialize();

    const listSpy = vi.spyOn(host, 'listThinks');
    const pane = ctrl.getSnapshot().panes[0];
    expect(pane.doc).toBeTruthy();

    ctrl.editPaneThink(pane.id, { title: '高速保存タイトルテスト', body: '# 高速保存テスト\n本文' });
    const ok = await ctrl.savePane(pane.id);
    expect(ok).toBe(true);
    expect(listSpy).not.toHaveBeenCalled();
    expect(ctrl.getSnapshot().thinks.some((t) => t.title === '高速保存タイトルテスト')).toBe(true);
    ctrl.dispose();
  });

  it('stepTogglePanelArea targets the clicked panel even when that panel is currently closed', async () => {
    const host = createMemoryPsccHost();
    const ctrl = new PsccController(host);
    await ctrl.initialize();

    // WorkingSetting starts closed while focus is on Working
    expect(ctrl.getSnapshot().panels.WorkingSetting.isOpen).toBe(false);
    ctrl.stepTogglePanelArea('WorkingSetting');
    expect(ctrl.getSnapshot().panels.WorkingSetting.isOpen).toBe(true);
    expect(ctrl.getSnapshot().focus.panel).toBe('WorkingSetting');

    // Second stepTogglePanelArea steps close (narrows userWidth by STEP_WIDTH_DELTA)
    const widthBefore = ctrl.getSnapshot().panels.WorkingSetting.userWidth;
    ctrl.stepTogglePanelArea('WorkingSetting');
    expect(ctrl.getSnapshot().panels.WorkingSetting.userWidth).toBeLessThan(widthBefore);
    ctrl.dispose();
  });

  it('renders canonical panel titles, enables Harvest Settings, wires DataGrid statuses, and contains zero dev-stage strings', async () => {
    const host = createMemoryPsccHost();
    const ctrl = new PsccController(host);
    await ctrl.initialize();
    ctrl.executeExpression('set Application.PanelDisplay.Mode Think');

    // Check Think mode HTML (all 4 panels)
    const defaultHtml = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    expect(defaultHtml).toContain('Thinktank&gt;Think一覧');
    expect(defaultHtml).toContain('Seeds&gt;Think一覧');
    expect(defaultHtml).not.toContain('段階D');
    expect(defaultHtml).not.toContain('段階E');
    expect(defaultHtml).not.toContain('初期 280px');

    // Check Harvest Settings tab is enabled and clean
    ctrl.selectPanelMode('Harvest', 'Settings');
    const harvestSettingsHtml = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    expect(harvestSettingsHtml).toContain('Harvest&gt;設定');
    expect(harvestSettingsHtml).toContain('data-harvest-settings="true"');
    expect(harvestSettingsHtml).not.toContain('段階D');
    expect(harvestSettingsHtml).not.toContain('段階E');

    // Check WorkingSetting DataGrid / Chat / Skill / Html / Markdown tabs
    for (const mode of ['Chatsetting', 'Skillsetting', 'Datagrid', 'Html', 'Markdown'] as const) {
      ctrl.selectPanelMode('WorkingSetting', mode);
      const html = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
      expect(html).not.toContain('段階D');
      expect(html).not.toContain('段階E');
    }

    // Wire DataGrid Table.CellContent statuses live (default Line -> FitToColumn -> Line)
    expect(ctrl.store.getString('Table.CellContent.Display')).toBe('Line');
    ctrl.executeExpression('cycle Table.CellContent.Display next');
    expect(ctrl.store.getString('Table.CellContent.Display')).toBe('FitToColumn');
    ctrl.executeExpression('cycle Table.CellContent.Display next');
    expect(ctrl.store.getString('Table.CellContent.Display')).toBe('Line');
    ctrl.executeExpression('set Table.CellContent.Position Center');
    expect(ctrl.store.getString('Table.CellContent.Position')).toBe('Center');

    // Verify notifyUnimplemented gives immediate toast feedback and can be dismissed
    ctrl.notifyUnimplemented('Harvest 実績要約を作成', 'AI CLI要約生成');
    expect(ctrl.getSnapshot().toastNotice?.kind).toBe('unimplemented');
    expect(ctrl.getSnapshot().toastNotice?.message).toContain('Harvest 実績要約を作成');
    ctrl.dismissToast();
    expect(ctrl.getSnapshot().toastNotice).toBeNull();

    ctrl.dispose();
  });
});
