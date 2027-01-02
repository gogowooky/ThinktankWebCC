import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { buildDynamicThemeCss, getEditorThemePalette } from '../src/app/styleCss.ts';
import {
  AUTO_COLLAPSE_MIN_PANEL_WIDTH,
  createMemoryPsccHost,
  INIT_AREA_WIDTH,
  MIN_AREA_WIDTH,
  MIN_WORKING_WIDTH,
  PsccController,
  resolveResponsivePanelLayout,
} from '../src/index.ts';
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

    // Check WorkingSetting DataGrid / Chat / Markdown tabs (Skill / Html settings are omitted)
    expect(defaultHtml).not.toContain('id="WorkingSkillSetting"');
    expect(defaultHtml).not.toContain('id="WorkingHtml"');
    for (const mode of ['Chatsetting', 'Datagrid', 'Markdown'] as const) {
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

  it('Decision 1: auto-collapses / narrows side panels on narrow viewports to protect Working width while keeping canonical defaults on wide viewports', async () => {
    const host = createMemoryPsccHost();
    const ctrl = new PsccController(host);
    await ctrl.initialize();
    ctrl.executeExpression('set Application.PanelDisplay.Mode Think');
    const snap = ctrl.getSnapshot();

    // Wide desktop (1600px): exact canonical defaults (Thinktank 280 + Seeds 280 + Harvest 320 + 4x40 tabs)
    const wide = resolveResponsivePanelLayout({
      panels: snap.panels,
      panelDisplayMode: 'Think',
      viewportWidth: 1600,
      focusedPanel: 'Working',
    });
    expect(wide.isNarrowAdjusted).toBe(false);
    expect(wide.panels.Thinktank).toMatchObject({ isOpen: true, autoCollapsed: false, width: INIT_AREA_WIDTH.Thinktank });
    expect(wide.panels.Seeds).toMatchObject({ isOpen: true, autoCollapsed: false, width: INIT_AREA_WIDTH.Seeds });
    expect(wide.panels.Harvest).toMatchObject({ isOpen: true, autoCollapsed: false, width: INIT_AREA_WIDTH.Harvest });
    expect(wide.workingWidth).toBe(1600 - 160 - (280 + 280 + 320 + 9));

    // Mid-wide (1440px): keeps all 3 open with smooth width adjustment above comfortable minimum
    const mid = resolveResponsivePanelLayout({
      panels: snap.panels,
      panelDisplayMode: 'Think',
      viewportWidth: 1440,
      focusedPanel: 'Working',
    });
    expect(mid.isNarrowAdjusted).toBe(true);
    expect(mid.panels.Thinktank.isOpen).toBe(true);
    expect(mid.panels.Seeds.isOpen).toBe(true);
    expect(mid.panels.Harvest.isOpen).toBe(true);
    expect(mid.panels.Thinktank.width).toBeGreaterThanOrEqual(AUTO_COLLAPSE_MIN_PANEL_WIDTH);
    expect(mid.panels.Seeds.width).toBeGreaterThanOrEqual(AUTO_COLLAPSE_MIN_PANEL_WIDTH);
    expect(mid.panels.Harvest.width).toBeGreaterThanOrEqual(AUTO_COLLAPSE_MIN_PANEL_WIDTH);
    expect(mid.workingWidth).toBeGreaterThanOrEqual(MIN_WORKING_WIDTH);

    // Narrow desktop (1280px): auto-collapses Harvest so Working keeps generous usable width
    const narrow1280 = resolveResponsivePanelLayout({
      panels: snap.panels,
      panelDisplayMode: 'Think',
      viewportWidth: 1280,
      focusedPanel: 'Working',
    });
    expect(narrow1280.isNarrowAdjusted).toBe(true);
    expect(narrow1280.panels.Harvest).toMatchObject({ isOpen: false, autoCollapsed: true, width: 0 });
    expect(narrow1280.panels.Thinktank).toMatchObject({ isOpen: true, autoCollapsed: false, width: 280 });
    expect(narrow1280.panels.Seeds).toMatchObject({ isOpen: true, autoCollapsed: false, width: 280 });
    expect(narrow1280.workingWidth).toBeGreaterThanOrEqual(MIN_WORKING_WIDTH);

    // Narrow 1280px with Harvest explicitly preferred: keeps Harvest open and auto-collapses Seeds instead
    const narrow1280Harvest = resolveResponsivePanelLayout({
      panels: snap.panels,
      panelDisplayMode: 'Think',
      viewportWidth: 1280,
      focusedPanel: 'Working',
      preferredPanel: 'Harvest',
    });
    expect(narrow1280Harvest.panels.Harvest).toMatchObject({ isOpen: true, autoCollapsed: false, width: 320 });
    expect(narrow1280Harvest.panels.Seeds).toMatchObject({ isOpen: false, autoCollapsed: true, width: 0 });
    expect(narrow1280Harvest.workingWidth).toBeGreaterThanOrEqual(MIN_WORKING_WIDTH);

    // Very narrow (760px Window.ps1 minimum): collapses Harvest & Seeds and shrinks Thinktank to fit Working
    const narrow760 = resolveResponsivePanelLayout({
      panels: snap.panels,
      panelDisplayMode: 'Think',
      viewportWidth: 760,
      focusedPanel: 'Working',
    });
    expect(narrow760.panels.Harvest.autoCollapsed).toBe(true);
    expect(narrow760.panels.Seeds.autoCollapsed).toBe(true);
    expect(narrow760.panels.Thinktank.isOpen).toBe(true);
    expect(narrow760.panels.Thinktank.width).toBeGreaterThanOrEqual(MIN_AREA_WIDTH);
    expect(narrow760.workingWidth).toBeGreaterThanOrEqual(MIN_WORKING_WIDTH);

    // Ultra narrow (640px): collapses all side panels so Working stays usable
    const narrow640 = resolveResponsivePanelLayout({
      panels: snap.panels,
      panelDisplayMode: 'Think',
      viewportWidth: 640,
      focusedPanel: 'Working',
    });
    expect(narrow640.panels.Thinktank.autoCollapsed).toBe(true);
    expect(narrow640.workingWidth).toBe(640 - 160);

    // Edit mode at 1280px needs no adjustment (Thinktank 280 + 2x40 tabs + 3 splitter = 363 -> Working 917px)
    const edit1280 = resolveResponsivePanelLayout({
      panels: snap.panels,
      panelDisplayMode: 'Edit',
      viewportWidth: 1280,
      focusedPanel: 'Working',
    });
    expect(edit1280.isNarrowAdjusted).toBe(false);
    expect(edit1280.panels.Thinktank.width).toBe(280);
    expect(edit1280.workingWidth).toBe(1280 - 80 - 283);

    // Verify SSR rendering reflects narrow (1280px) vs wide (1600px) layout accurately
    const wideHtml = renderToStaticMarkup(
      React.createElement(App, { controller: ctrl, initialViewportWidth: 1600 }),
    );
    expect(wideHtml).not.toContain('data-narrow-adjusted="true"');
    expect(wideHtml).toContain('data-working-width="551"');
    expect(wideHtml).toContain('data-panel-width="320"');

    const narrowHtml = renderToStaticMarkup(
      React.createElement(App, { controller: ctrl, initialViewportWidth: 1280 }),
    );
    expect(narrowHtml).toContain('data-narrow-adjusted="true"');
    expect(narrowHtml).toContain('data-auto-collapsed="true"');
    expect(narrowHtml).toContain('data-working-width="554"');

    ctrl.dispose();
  });

  it('Decision 2: renders Working pane header as canonical 22x22px icon-only buttons with tooltips and zero Japanese button labels', async () => {
    const host = createMemoryPsccHost();
    const ctrl = new PsccController(host);
    await ctrl.initialize();

    const html = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    const headerStart = html.indexOf('class="pscc-pane-header');
    const actionsStart = html.indexOf('class="pscc-pane-actions"', headerStart);
    const editorWrapStart = html.indexOf('class="pscc-editor-wrap"', actionsStart);
    expect(headerStart).toBeGreaterThan(-1);
    expect(actionsStart).toBeGreaterThan(headerStart);
    expect(editorWrapStart).toBeGreaterThan(actionsStart);

    const headerSlice = html.slice(headerStart, editorWrapStart);

    // Content-type badge in drag handle + canonical tooltip (no ⋮⋮ text)
    expect(headerSlice).toContain('class="pscc-pane-drag-handle"');
    expect(headerSlice).toContain('data-tip="ドラッグして移動"');
    expect(headerSlice).not.toContain('⋮⋮');

    // Canonical icon-only action buttons for default memo Think (Texteditor + Markdown only; no mode-html, no pane-menu)
    for (const action of [
      'mode-texteditor',
      'mode-markdown',
      'history-back',
      'history-forward',
      'history-menu',
      'save',
      'close',
    ]) {
      expect(headerSlice).toContain(`data-pane-action="${action}"`);
    }
    expect(headerSlice).not.toContain('data-pane-action="mode-html"');
    expect(headerSlice).not.toContain('data-pane-action="pane-menu"');
    expect(headerSlice).toContain('data-tip="テキストエディタ（Shift+クリック: Metadata付き）"');
    expect(headerSlice).toContain('data-tip="Markdown"');
    expect(headerSlice).toContain('data-tip="ファイル履歴 (Shift+Alt+Backspace)"');
    expect(headerSlice).toContain('data-tip="保存 (Ctrl+S)"');

    // No Japanese text labels inside pane header action buttons
    const actionsSlice = html.slice(actionsStart, editorWrapStart);
    expect(actionsSlice).not.toMatch(/>(編集|参照|HTML|履歴|保存)</);
    // Every button inside pscc-pane-actions renders an inline <svg icon
    const buttonMatches = actionsSlice.match(/<button\b[^>]*>[\s\S]*?<\/button>/g) ?? [];
    expect(buttonMatches.length).toBeGreaterThanOrEqual(7);
    for (const btn of buttonMatches) {
      expect(btn).toContain('<svg ');
      expect(btn).toContain('data-tip="');
      expect(btn).toContain('aria-label="');
    }

    // Verify 22x22px button size in styles.css
    const stylesCss = fs.readFileSync(path.resolve(process.cwd(), 'src', 'web', 'styles.css'), 'utf8');
    expect(stylesCss).toMatch(/\.pscc-pane-btn\s*\{[^}]*width:\s*22px;[^}]*height:\s*22px;/s);

    ctrl.dispose();
  });

  it('Decision 3: keeps panel backgrounds as plain 8% tint with no webp watermark overlays', () => {
    const stylesCss = fs.readFileSync(path.resolve(process.cwd(), 'src', 'web', 'styles.css'), 'utf8');
    expect(stylesCss).toContain('--thinktank-area-bg: color-mix(in srgb, var(--thinktank-base)  8%, var(--thinktank-content-bg));');
    expect(stylesCss).toContain('--seeds-area-bg:     color-mix(in srgb, var(--seeds-base)      8%, var(--seeds-content-bg));');
    expect(stylesCss).toContain('--harvest-area-bg:   color-mix(in srgb, var(--harvest-base)    8%, var(--harvest-content-bg));');
    expect(stylesCss.toLowerCase()).not.toContain('.webp');
    expect(stylesCss).not.toMatch(/background-image\s*:/i);
  });
});
