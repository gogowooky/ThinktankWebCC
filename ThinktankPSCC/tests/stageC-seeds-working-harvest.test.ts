import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  buildDynamicThemeCss,
  createMemoryPsccHost,
  PsccController,
  serializeMdRecord,
  splitTextByHighlighterMatches,
} from '../src/index.ts';
import { App } from '../src/web/App.tsx';

const defaultBindingsText = fs.readFileSync(
  path.resolve(process.cwd(), 'docs', 'DefaultKeyBindings.md'),
  'utf8',
);

function createStageCHost() {
  return createMemoryPsccHost({
    initialFiles: {
      '2026-12-20-090000': serializeMdRecord({
        thinkid: '2026-12-20-090000',
        category: 'memo',
        title: 'アルファ設計メモ',
        keywords: 'design,alpha',
        createdAt: '2026-12-20T09:00:00.000Z',
        updatedAt: '2026-12-20T10:00:00.000Z',
        body: [
          '# 設計概要',
          'アルファの重要キーワード Alpha と Beta を含む本文です。',
          '別の行にも alpha が登場します。',
        ].join('\n'),
      }),
      '2026-12-21-100000': serializeMdRecord({
        thinkid: '2026-12-21-100000',
        category: 'memo',
        title: '未所属アイデアメモ',
        keywords: 'idea',
        createdAt: '2026-12-21T10:00:00.000Z',
        updatedAt: '2026-12-21T11:00:00.000Z',
        body: 'どのBundleにも属していない独立メモです。',
      }),
      '2026-12-22-110000': serializeMdRecord({
        thinkid: '2026-12-22-110000',
        category: 'memo',
        title: '他Bundle所属メモ',
        keywords: 'owned',
        createdAt: '2026-12-22T11:00:00.000Z',
        updatedAt: '2026-12-22T12:00:00.000Z',
        body: 'BundleB が #対象 として所有しているメモです。',
      }),
      '2026-12-23-080000': serializeMdRecord({
        thinkid: '2026-12-23-080000',
        category: 'project',
        title: 'BundleA',
        keywords: 'bundle',
        createdAt: '2026-12-23T08:00:00.000Z',
        updatedAt: '2026-12-23T08:30:00.000Z',
        body: [
          'BundleA',
          '==============================',
          '# 対象',
          '[memo:2026-12-20-090000] アルファ設計メモ',
          '# 参照',
          '',
          '# 規約',
          '規約参照 [memo:2026-12-20-090000] は除外で消えないこと',
        ].join('\n'),
      }),
      '2026-12-23-090000': serializeMdRecord({
        thinkid: '2026-12-23-090000',
        category: 'project',
        title: 'BundleB',
        keywords: 'bundle',
        createdAt: '2026-12-23T09:00:00.000Z',
        updatedAt: '2026-12-23T09:30:00.000Z',
        body: [
          'BundleB',
          '==============================',
          '# 対象',
          '[memo:2026-12-22-110000] 他Bundle所属メモ',
        ].join('\n'),
      }),
      '2026-12-23-070000': serializeMdRecord({
        thinkid: '2026-12-23-070000',
        category: 'project',
        title: 'Thinktank',
        keywords: 'root',
        createdAt: '2026-12-23T07:00:00.000Z',
        updatedAt: '2026-12-23T07:00:00.000Z',
        body: 'Thinktank\n==============================\n# 対象\n*\n',
      }),
    },
  });
}

describe('Stage C: Seeds Bundle ops, WorkingSetting Area, Harvest AI shells, and 7-mode ToolBar', () => {
  it('supports Seeds Bundle load, root guard, D&D #対象/#参照 ownership routing, multi-check batch drop, scoped exclusion, and profile settings', async () => {
    const host = createStageCHost();
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();

    ctrl.executeExpression('set Application.PanelDisplay.Mode Think');

    // Both Thinktank and Seeds default to the root "Thinktank" project
    expect(ctrl.getSnapshot().panelLists.Thinktank.projectId).toBe('2026-12-23-070000');
    expect(ctrl.getSnapshot().panelLists.Seeds.projectId).toBe('2026-12-23-070000');

    // Drop BundleA onto Seeds loads it as active Bundle
    await ctrl.dropThinkOnProjectPanel('Seeds', '2026-12-23-080000');
    expect(ctrl.getSnapshot().panelLists.Seeds.projectId).toBe('2026-12-23-080000');
    expect(ctrl.getSnapshot().panelLists.Seeds.projectTargetIds).toEqual(['2026-12-20-090000']);
    expect(ctrl.getSnapshot().panelLists.Seeds.projectReferenceIds).toEqual([]);

    // Drop unowned Think -> goes into # 対象; Drop Think owned by BundleB -> goes into # 参照
    // Test both in one multi-check batch drop!
    ctrl.setCheckedIds(['2026-12-21-100000', '2026-12-22-110000']);
    await ctrl.dropThinkOnProjectPanel('Seeds', '2026-12-21-100000');

    const afterDrop = ctrl.getSnapshot().panelLists.Seeds;
    expect(afterDrop.projectTargetIds).toEqual(['2026-12-20-090000', '2026-12-21-100000']);
    expect(afterDrop.projectReferenceIds).toEqual(['2026-12-22-110000']);
    expect(afterDrop.population.map((t) => t.thinkid)).toEqual(
      expect.arrayContaining(['2026-12-20-090000', '2026-12-21-100000', '2026-12-22-110000']),
    );

    // SSR of ThinkListPanel in Seeds marks reference-only Think with `参` badge
    const seedsListHtml = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    expect(seedsListHtml).toContain('pscc-ref-tag');
    expect(seedsListHtml).toContain('他Bundle所属メモ');

    // Switch Seeds to Settings tab (SeedsSettingsView) and verify profile SSR + title rename
    ctrl.executeExpression('set SeedsPanel.Mode.Name Settings');
    const settingsHtml = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    expect(settingsHtml).toContain('data-seeds-settings="profile"');
    expect(settingsHtml).toContain('BundleA');
    expect(settingsHtml).toContain('# 対象 (2)');
    expect(settingsHtml).toContain('# 参照 (1)');

    const renamed = await ctrl.updateProjectTitle('Seeds', 'BundleA改');
    expect(renamed).toBe(true);
    expect(ctrl.getSnapshot().panelLists.Seeds.projectDoc?.title).toBe('BundleA改');
    expect(ctrl.getSnapshot().panelLists.Seeds.projectDoc?.body.split('\n')[0]).toBe('BundleA改');

    // Exclude checked items from Seeds Bundle: removes from #対象 / #参照, preserves #規約
    ctrl.setCheckedIds(['2026-12-20-090000', '2026-12-22-110000']);
    const removed = await ctrl.excludeCheckedFromProject('Seeds');
    expect(removed).toBe(true);

    const afterExclude = ctrl.getSnapshot().panelLists.Seeds;
    expect(afterExclude.projectTargetIds).toEqual(['2026-12-21-100000']);
    expect(afterExclude.projectReferenceIds).toEqual([]);
    // The mention inside `# 規約` MUST still be untouched
    expect(afterExclude.projectDoc?.body).toContain('規約参照 [memo:2026-12-20-090000] は除外で消えないこと');

    ctrl.dispose();
  });

  it('supports WorkingSetting Pane ops (split 4-dir, edge add, equalize, close not-in-bundle, clear all) and TextEditor display/color/config-memo Save/Load/Reset', async () => {
    const host = createStageCHost();
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();

    ctrl.executeExpression('set Application.PanelDisplay.Mode Think');
    ctrl.togglePanelArea('WorkingSetting'); // open WorkingSetting
    expect(ctrl.getSnapshot().panels.WorkingSetting.isOpen).toBe(true);

    // Load BundleA into Seeds (contains 2026-12-20-090000)
    await ctrl.loadProject('Seeds', '2026-12-23-080000');

    // Open an in-bundle Think in pane 1, split right, open an out-of-bundle Think in pane 2, add top edge pane
    await ctrl.openThinkInFocusedOrEditorPane('2026-12-20-090000');
    ctrl.splitFocusedPane('right');
    expect(ctrl.getSnapshot().panes).toHaveLength(2);
    await ctrl.openThinkInFocusedOrEditorPane('2026-12-21-100000');
    ctrl.addPaneAtEdge('top');
    expect(ctrl.getSnapshot().panes).toHaveLength(3);

    // Equalize width & height
    ctrl.equalizePanes('width');
    ctrl.equalizePanes('height');
    expect(ctrl.getSnapshot().layout.children.every((c) => Math.abs(c.ratio - 50) < 0.01)).toBe(true);

    // Close panes not in Seeds Bundle (keeps pane with 2026-12-20-090000)
    const closedCount = ctrl.closePanesNotInSeedsBundle();
    expect(closedCount).toBe(2);
    expect(ctrl.getSnapshot().panes).toHaveLength(1);
    expect(ctrl.getSnapshot().panes[0].doc?.thinkid).toBe('2026-12-20-090000');

    // Clear all panes resets to 1 empty editor pane
    ctrl.clearAllPanes();
    expect(ctrl.getSnapshot().panes).toHaveLength(1);
    expect(ctrl.getSnapshot().panes[0].doc).toBeNull();

    // Update panel theme and heading color -> styleVersion increments and dynamicThemeCss updates
    const prevStyleVer = ctrl.getSnapshot().styleVersion;
    ctrl.updateStyleStatus('Seeds.Theme', { foreground: '#2a1830' });
    ctrl.updateStyleStatus('TextEditor.Heading.Style1', { foreground: '#ff9900', setAttr: { attr: 'bold', enabled: true } });
    const styledSnap = ctrl.getSnapshot();
    expect(styledSnap.styleVersion).toBeGreaterThan(prevStyleVer);
    expect(styledSnap.dynamicThemeCss).toContain('#2a1830');
    expect(styledSnap.dynamicThemeCss).toContain('#ff9900');

    // SSR renders WorkingPaneSettings, dynamic theme <style>, and switches cleanly to WorkingTextEditorSettings
    ctrl.executeExpression('set WorkingSettingPanel.Mode.Name Panes');
    const panesSettingsHtml = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    expect(panesSettingsHtml).toContain('data-working-settings="panes"');
    expect(panesSettingsHtml).toContain('data-pscc-theme-styles="true"');

    ctrl.executeExpression('set WorkingSettingPanel.Mode.Name Texteditor');
    const editorSettingsHtml = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    expect(editorSettingsHtml).toContain('data-working-settings="texteditor"');
    expect(editorSettingsHtml).toContain('ThinktankColorBinding');

    // Config section keyboard navigation & toggle (index 0: configMemo, index 1: display)
    ctrl.setFocus({ panel: 'WorkingSetting', subPanel: 'TextEditorConfig', uiComponent: 'None' });
    ctrl.executeExpression('FocusedPanel.Config.SectionMove dir=next');
    expect(ctrl.getSnapshot().configSectionFocus.TextEditorConfig).toBe(1);
    ctrl.executeExpression('FocusedPanel.Config.SectionToggle');
    expect(ctrl.getConfigSectionState('TextEditorConfig', 'display', true)).toBe(false);
    ctrl.executeExpression('FocusedPanel.Config.SectionToggle');
    expect(ctrl.getConfigSectionState('TextEditorConfig', 'display', true)).toBe(true);
    ctrl.executeExpression('FocusedPanel.Config.SectionMove dir=prev');
    expect(ctrl.getSnapshot().configSectionFocus.TextEditorConfig).toBe(0);

    // TextEditor.Config.Save / Reset / Load for colorBinding (PSCC StyleSpec + legacy CSV)
    ctrl.executeExpression('TextEditor.Config.Save target=colorBinding');
    await new Promise((r) => setTimeout(r, 20));
    const colorMemo = ctrl.getSnapshot().thinks.find((t) => t.title === 'ThinktankColorBinding');
    expect(colorMemo).toBeDefined();

    ctrl.executeExpression('TextEditor.Config.Reset target=colorBinding');
    expect(buildDynamicThemeCss(ctrl.store)).not.toContain('#ff9900');

    ctrl.executeExpression('TextEditor.Config.Load target=colorBinding');
    await new Promise((r) => setTimeout(r, 20));
    expect(ctrl.getSnapshot().dynamicThemeCss).toContain('#ff9900');

    // Verify legacy CSV format can also be loaded from ThinktankColorBinding
    await host.writeThink(
      colorMemo!.thinkid,
      serializeMdRecord({
        thinkid: colorMemo!.thinkid,
        category: 'memo',
        title: 'ThinktankColorBinding',
        keywords: '',
        createdAt: '2026-12-23T10:00:00.000Z',
        updatedAt: '2026-12-23T10:00:00.000Z',
        body: 'TextEditor.Heading.Style2, #12ab34, none, bold, legacy heading2\n',
      }),
      false,
    );
    await ctrl.refreshThinkList();
    ctrl.executeExpression('TextEditor.Config.Load target=colorBinding');
    await new Promise((r) => setTimeout(r, 20));
    expect(ctrl.getSnapshot().dynamicThemeCss).toContain('#12ab34');

    // TextEditor.Config.Save / Load / Reset for searchTag
    ctrl.executeExpression('TextEditor.Config.Save target=searchTag');
    await new Promise((r) => setTimeout(r, 20));
    const tagMemo = ctrl.getSnapshot().thinks.find((t) => t.title === 'ThinktankSearchTag');
    expect(tagMemo).toBeDefined();
    await host.writeThink(
      tagMemo!.thinkid,
      serializeMdRecord({
        thinkid: tagMemo!.thinkid,
        category: 'memo',
        title: 'ThinktankSearchTag',
        keywords: '',
        createdAt: '2026-12-23T10:00:00.000Z',
        updatedAt: '2026-12-23T10:00:00.000Z',
        body: 'CustomSite, "カスタム検索", https://custom.example/search?q={0}\n',
      }),
      false,
    );
    await ctrl.refreshThinkList();
    ctrl.executeExpression('TextEditor.Config.Load target=searchTag');
    await new Promise((r) => setTimeout(r, 20));
    expect(ctrl.getSnapshot().searchSites.some((s) => s.id === 'CustomSite')).toBe(true);

    ctrl.executeExpression('TextEditor.Config.Reset target=searchTag');
    expect(ctrl.getSnapshot().searchSites.some((s) => s.id === 'Google')).toBe(true);

    // TextEditor.Config.Save / Load / Reset for keyBinding
    ctrl.executeExpression('TextEditor.Config.Save target=keyBinding');
    await new Promise((r) => setTimeout(r, 20));
    const keyMemo = ctrl.getSnapshot().thinks.find((t) => t.title === 'ThinktankKeyBinding');
    expect(keyMemo).toBeDefined();
    ctrl.executeExpression('TextEditor.Config.Reset target=keyBinding');
    expect(ctrl.getSnapshot().bindingsCount).toBe(154);

    ctrl.dispose();
  });

  it('renders Harvest AIView and AIChat Stage C containers with mirrored layout, linked Bundle, and provider switching', async () => {
    const host = createStageCHost();
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();

    ctrl.executeExpression('set Application.PanelDisplay.Mode Think');
    await ctrl.loadProject('Seeds', '2026-12-23-080000');

    // AIView shell (default Harvest mode)
    const aiViewHtml = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    expect(aiViewHtml).toContain('data-mirrored="true"');
    expect(aiViewHtml).toContain('data-vtab-panel="harvest" data-side="right"');
    expect(aiViewHtml).toContain('data-aiview-panel="Harvest"');
    expect(aiViewHtml).toContain('data-ai-stage="stageC-shell"');
    expect(aiViewHtml).toContain('BundleA');
    // Card / Graph must remain absent; KeyBindings drawer toggle preserved
    expect(aiViewHtml).not.toContain('WorkingCard');
    expect(aiViewHtml).not.toContain('WorkingGraph');
    expect(aiViewHtml).toContain('キーバインディング一覧');

    // Switch Harvest mode to Aichat and change AI provider
    ctrl.executeExpression('set HarvestPanel.Mode.Name Aichat');
    ctrl.executeExpression('set HarvestPanel.AIChat.ModelName Gemini');
    expect(ctrl.store.getString('HarvestPanel.AIChat.ModelName')).toBe('Gemini');

    const aiChatHtml = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    expect(aiChatHtml).toContain('data-aichat-panel="Harvest"');
    expect(aiChatHtml).toContain('要約＋単発相談');
    expect(aiChatHtml).toContain('Gemini');

    ctrl.dispose();
  });

  it('switches all 5 ToolBar modes via ExApp Z/Shift+Z (Command & Status omitted), searches externally, and reflects Highlighter in both Editor and Think list', async () => {
    const host = createStageCHost();
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();

    // Verify key cycling through all 5 modes via [ExApp] Shift+Z (next) and [ExApp] Z (prev)
    ctrl.executeExpression('set ToolBar.Mode.Name Highlighter');
    const seenModes: string[] = [ctrl.getSnapshot().toolBarMode];
    ctrl.handleKeyInput({ key: 'a', altKey: true }); // Enter ExApp (Alt held)
    for (let i = 0; i < 4; i++) {
      ctrl.handleKeyInput({ key: 'Z', altKey: true, shiftKey: true });
      seenModes.push(ctrl.getSnapshot().toolBarMode);
    }
    expect(seenModes).toEqual([
      'Highlighter',
      'KeyAction',
      'Search',
      'Reminder',
      'Copyright',
    ]);

    // [ExApp] Z goes backward (prev): Copyright -> Reminder
    ctrl.handleKeyInput({ key: 'z', altKey: true });
    expect(ctrl.getSnapshot().toolBarMode).toBe('Reminder');
    ctrl.handleKeyUp({ key: 'Alt', altKey: false });
    expect(ctrl.getSnapshot().exMode).toBe('None');

    // 1. Status CSV formatting helper + ToolBar omits Status & Command mode buttons
    const statusLine = ctrl.getStatusDisplayLine('Application.PanelDisplay.Mode, ToolBar.Mode.Name');
    expect(statusLine).toContain('Edit');
    expect(statusLine).toContain('Reminder');
    const tbHtml = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    expect(tbHtml).not.toContain('data-toolbar-mode-btn="Status"');
    expect(tbHtml).not.toContain('data-toolbar-mode-btn="Command"');
    expect(tbHtml).toContain('data-toolbar-drawer-btn="keybindings"');
    expect(tbHtml).toContain('data-toolbar-drawer-btn="statuses"');

    // 2. KeyAction mode telemetry + SSR
    ctrl.executeExpression('set ToolBar.Mode.Name KeyAction');
    ctrl.recordMouseTelemetry('Left');
    const kaSnap = ctrl.getSnapshot();
    expect(kaSnap.keyActionState.mouse).toBe('Left');
    expect(kaSnap.keyActionState.lastActionDisplay).not.toBe('-');
    const kaHtml = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    expect(kaHtml).toContain('data-toolbar-panel="KeyAction"');
    expect(kaHtml).toContain('Left');

    // 3. Programmatic command execution helper still works directly
    const candidates = ctrl.listCommandCandidates('WorkingPanel.Pane');
    expect(candidates.some((c) => c.id === 'WorkingPanel.Pane.Add')).toBe(true);

    const beforePanes = ctrl.getSnapshot().panes.length;
    const cmdRes1 = ctrl.executeToolBarCommand('WorkingPanel.Pane.Add kind=reference');
    expect(cmdRes1.ok).toBe(true);
    expect(ctrl.getSnapshot().panes.length).toBe(beforePanes + 1);

    const prevLineNum = ctrl.getSnapshot().lineNumbersVisible;
    const cmdRes2 = ctrl.executeToolBarCommand('toggle TextEditor.LineNumbers.IsVisible');
    expect(cmdRes2.ok).toBe(true);
    expect(ctrl.getSnapshot().lineNumbersVisible).toBe(!prevLineNum);

    // 4. Search mode: from TextEditor, Alt+F focuses Search, Alt+Enter toggles site menu, external browser search via host.openExternal
    const editorPaneId = ctrl.getSnapshot().panes[0].id;
    ctrl.focusPaneById(editorPaneId);
    ctrl.handleKeyInput({ key: 'f', altKey: true });
    expect(ctrl.getSnapshot().toolBarMode).toBe('Search');
    expect(ctrl.getSnapshot().focus.panel).toBe('ToolBar');
    ctrl.executeExpression('ToolBar.Text.ShowMenu mode=search');
    expect(ctrl.getSnapshot().searchMenuOpen).toBe(true);
    ctrl.selectSearchSite('Wikipedia', false);
    expect(ctrl.getSnapshot().toolBarSearchSiteId).toBe('Wikipedia');
    ctrl.store.set('ToolBar.SearchMode.Text', 'Thinktank');
    ctrl.executeExpression('ToolBar.Text.Search mode=search');
    expect(host.openedExternals.some((u) => u.includes('wikipedia.org') && u.includes('Thinktank'))).toBe(true);
    // Alt+F while in ToolBar Search returns focus to pane
    ctrl.handleKeyInput({ key: 'f', altKey: true });
    expect(ctrl.getSnapshot().focus.panel).toBe('Working');

    // 5. Highlighter mode: Alt+X focus from TextEditor, multi-group highlight reflected in Editor AND Think list
    await ctrl.openThinkInFocusedOrEditorPane('2026-12-20-090000');
    ctrl.focusPaneById(editorPaneId);
    ctrl.handleKeyInput({ key: 'x', altKey: true });
    expect(ctrl.getSnapshot().toolBarMode).toBe('Highlighter');
    ctrl.store.set('ToolBar.HighlighterMode.Text', 'アルファ, Beta');

    // Verify multi-group match splitting (up to 6 groups)
    const segs = splitTextByHighlighterMatches(
      'アルファ設計メモ Beta',
      ctrl.getSnapshot().highlighterText,
      ctrl.getSnapshot().highlighterOptions,
    );
    expect(segs.some((s) => s.groupIndex === 0 && s.text === 'アルファ')).toBe(true);
    expect(segs.some((s) => s.groupIndex === 1 && s.text === 'Beta')).toBe(true);

    // Verify Editor highlighter jump moves caret to matching word in body (Alt+S -> TextEditor.Cursor.Move unit=highlighter dir=next)
    ctrl.focusPaneById(editorPaneId);
    ctrl.setPaneSelection(editorPaneId, 0, 0);
    ctrl.executeExpression('TextEditor.Cursor.Move unit=highlighter dir=next');
    expect(ctrl.getSnapshot().focusedPane!.caretPos).toBeGreaterThan(0);

    // Verify ThinkListPanel SSR highlights matching text with <mark class="pscc-hl-mark pscc-hl-1">
    const hlHtml = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    expect(hlHtml).toContain('data-toolbar-panel="Highlighter"');
    expect(hlHtml).toContain('class="pscc-hl-mark pscc-hl-1"');
    expect(hlHtml).toContain('data-hl-match="true"');

    // Alt+C clears Highlighter text
    ctrl.executeExpression('ToolBar.Text.Clear mode=highlighter');
    expect(ctrl.getSnapshot().highlighterText).toBe('');

    // 6. Reminder & 7. Copyright modes render cleanly
    ctrl.executeExpression('set ToolBar.Mode.Name Reminder');
    const remHtml = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    expect(remHtml).toContain('data-toolbar-panel="Reminder"');

    ctrl.executeExpression('set ToolBar.Mode.Name Copyright');
    const copyHtml = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    expect(copyHtml).toContain('data-toolbar-panel="Copyright"');

    ctrl.dispose();
  });
});
