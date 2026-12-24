import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  createMemoryPsccHost,
  getAllowedPaneModesForCategory,
  normalizeKeyInput,
  PsccController,
} from '../src/index.ts';
import { App } from '../src/web/App.tsx';

const defaultBindingsText = fs.readFileSync(
  path.resolve(process.cwd(), 'docs', 'DefaultKeyBindings.md'),
  'utf8',
);

function makeThinkFile(opts: {
  id: string;
  title: string;
  category: string;
  body: string;
}): string {
  return [
    '---',
    `thinkid: ${opts.id}`,
    `title: ${opts.title}`,
    `category: ${opts.category}`,
    'keywords: test',
    'created: 2026-12-24 10:00:00',
    'updated: 2026-12-24 10:00:00',
    '---',
    opts.body,
  ].join('\n');
}

describe('2026-12-24 Night Fixes — [ExApp], Working>Think一覧 vertical tabs, and per-type display modes', () => {
  it('Req 1: [ExApp] works with Windows Japanese IME (key=Process + code), macOS Option chars, closed-panel Q toggle, W/S in Working, and sectionless N/P fallthrough', async () => {
    // Key normalizer resolves IME Process & macOS Option characters via e.code
    expect(normalizeKeyInput({ key: 'Process', code: 'KeyA', altKey: true })).toBe('alt+a');
    expect(normalizeKeyInput({ key: 'å', code: 'KeyA', altKey: true })).toBe('alt+a');
    expect(normalizeKeyInput({ key: '∂', code: 'KeyD', altKey: true })).toBe('alt+d');

    const host = createMemoryPsccHost();
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();

    // Add a second pane so we can test N/P fallthrough
    ctrl.executeExpression('WorkingPanel.Pane.Add kind=editor dir=right');
    await new Promise((r) => setTimeout(r, 10));
    expect(ctrl.getSnapshot().panes).toHaveLength(2);

    // Start in Thinktank panel
    ctrl.setFocus({ panel: 'Thinktank', subPanel: 'Filer', uiComponent: 'ThinkFiler' });

    // Enter ExApp via Windows IME Alt+A (key='Process', code='KeyA')
    const enterRes = ctrl.handleKeyInput({ key: 'Process', code: 'KeyA', altKey: true });
    expect(enterRes.handled).toBe(true);
    expect(ctrl.getSnapshot().exMode).toBe('ExApp');

    // [ExApp] Q closes Thinktank while keeping focus on Thinktank column, then second [ExApp] Q reopens it
    ctrl.handleKeyInput({ key: 'Process', code: 'KeyQ', altKey: true });
    expect(ctrl.getSnapshot().panels.Thinktank.isOpen).toBe(false);
    expect(ctrl.getSnapshot().focus).toEqual({ panel: 'Thinktank', subPanel: 'None', uiComponent: 'None' });

    ctrl.handleKeyInput({ key: 'Process', code: 'KeyQ', altKey: true });
    expect(ctrl.getSnapshot().panels.Thinktank.isOpen).toBe(true);
    expect(ctrl.getSnapshot().focus).toEqual({
      panel: 'Thinktank',
      subPanel: 'Filer',
      uiComponent: 'ThinkFiler',
    });

    // [ExApp] D moves to closed WorkingSetting -> [ExApp] Q opens WorkingSetting!
    ctrl.handleKeyInput({ key: 'Process', code: 'KeyD', altKey: true });
    expect(ctrl.getSnapshot().focus.panel).toBe('WorkingSetting');
    expect(ctrl.getSnapshot().panels.WorkingSetting.isOpen).toBe(false);

    ctrl.handleKeyInput({ key: 'q', altKey: true });
    expect(ctrl.getSnapshot().panels.WorkingSetting.isOpen).toBe(true);
    expect(ctrl.getSnapshot().focus.panel).toBe('WorkingSetting');

    // [ExApp] D moves to Working, then [ExApp] W/S cycles WorkingSettingPanel.Mode.Name (canonical focusedPanelAreaActions)
    ctrl.handleKeyInput({ key: 'd', altKey: true });
    expect(ctrl.getSnapshot().focus.panel).toBe('Working');
    const modeBefore = ctrl.getSnapshot().panels.WorkingSetting.mode;
    expect(modeBefore).toBe('Panes');

    ctrl.handleKeyInput({ key: 'w', altKey: true }); // prev: Panes -> Filter (Working>Think一覧)
    expect(ctrl.getSnapshot().panels.WorkingSetting.mode).toBe('Filter');

    ctrl.handleKeyInput({ key: 's', altKey: true }); // next: Filter -> Panes
    expect(ctrl.getSnapshot().panels.WorkingSetting.mode).toBe('Panes');

    // Fallthrough test: in sectionless WorkingSetting mode (e.g. Aiview), [ExApp] N falls through to WorkingPanel.Pane.Move
    ctrl.selectPanelMode('WorkingSetting', 'Aiview');
    expect(ctrl.getSnapshot().focus.panel).toBe('WorkingSetting');
    const paneIdxBefore = ctrl.store.get('WorkingPanel.FocusedPane.Index');
    ctrl.handleKeyInput({ key: 'n', altKey: true });
    expect(ctrl.store.get('WorkingPanel.FocusedPane.Index')).not.toBe(paneIdxBefore);

    // Releasing Alt clears ExApp and returns true so App.tsx suppresses menu bar
    const cleared = ctrl.handleKeyUp({ key: 'Alt', code: 'AltLeft', altKey: false });
    expect(cleared).toBe(true);
    expect(ctrl.getSnapshot().exMode).toBe('None');

    ctrl.dispose();
  });

  it('Req 2: removes horizontal Working tabs and renders Working>Think一覧 vertical tabs above Working>Pane設定 with switch/dirty/close behavior', async () => {
    const host = createMemoryPsccHost({
      initialFiles: {
        '2026-12-24-100001': makeThinkFile({
          id: '2026-12-24-100001',
          title: 'First Memo',
          category: 'memo',
          body: 'First body',
        }),
        '2026-12-24-100002': makeThinkFile({
          id: '2026-12-24-100002',
          title: 'Second Memo',
          category: 'memo',
          body: 'Second body',
        }),
      },
    });
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();

    // Open both Thinks so workingTabs accumulates both
    await ctrl.openThinkInPane(ctrl.getSnapshot().focusedPaneId, '2026-12-24-100001');
    await ctrl.openThinkInPane(ctrl.getSnapshot().focusedPaneId, '2026-12-24-100002');

    // Open WorkingSetting in Filter (Working>Think一覧) mode
    ctrl.selectPanelMode('WorkingSetting', 'Filter');
    const html = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));

    // 1. No horizontal tab strip above Working panes (.pscc-working directly contains .pscc-pane-group)
    const workingStart = html.indexOf('class="pscc-working"');
    const paneGroupStart = html.indexOf('class="pscc-pane-group', workingStart);
    expect(workingStart).toBeGreaterThan(-1);
    expect(paneGroupStart).toBeGreaterThan(workingStart);
    const workingHeaderBetween = html.slice(workingStart, paneGroupStart);
    expect(workingHeaderBetween).not.toContain('role="tablist"');
    expect(workingHeaderBetween).not.toContain('tab');

    // 2. Working>Think一覧 (id="WorkingThinkList") is positioned directly ABOVE Working>Pane設定 (id="WorkingPanes")
    const thinkListTabPos = html.indexOf('id="WorkingThinkList"');
    const panesTabPos = html.indexOf('id="WorkingPanes"');
    expect(thinkListTabPos).toBeGreaterThan(-1);
    expect(panesTabPos).toBeGreaterThan(thinkListTabPos);
    expect(html).toContain('Working&gt;Think一覧');

    // 3. Vertical tablist renders both opened Thinks vertically with active state & close buttons
    expect(html).toContain('data-working-tabs="true"');
    expect(html).toContain('role="tablist" aria-orientation="vertical" aria-label="開いているThink一覧"');
    expect(html).toContain('data-think-id="2026-12-24-100001"');
    expect(html).toContain('data-think-id="2026-12-24-100002"');
    expect(html).toContain('data-working-tab-close="2026-12-24-100001"');
    expect(html).toContain('data-working-tab-close="2026-12-24-100002"');

    // 4. Switching tabs activates the clicked Think in the Working pane
    await ctrl.activateWorkingTab('2026-12-24-100001');
    expect(ctrl.getSnapshot().focusedPane?.doc?.thinkid).toBe('2026-12-24-100001');
    expect(ctrl.getSnapshot().workingTabs.find((t) => t.thinkid === '2026-12-24-100001')?.isActive).toBe(true);

    // 5. Dirty indicator & unsaved guard on tab close
    ctrl.editPaneThink(ctrl.getSnapshot().focusedPaneId, { body: 'Edited first body' });
    expect(ctrl.getSnapshot().workingTabs.find((t) => t.thinkid === '2026-12-24-100001')?.dirty).toBe(true);
    const dirtyHtml = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    expect(dirtyHtml).toContain('class="pscc-working-tab-dirty"');

    // Attempting to close dirty tab triggers pendingClosePaneId guard
    const closedImmediately = await ctrl.closeWorkingTab('2026-12-24-100001');
    expect(closedImmediately).toBe(false);
    expect(ctrl.getSnapshot().pendingClosePaneId).toBe(ctrl.getSnapshot().focusedPaneId);

    // Cancel preserves tab
    ctrl.cancelClosePane();
    expect(ctrl.getSnapshot().pendingClosePaneId).toBeNull();
    expect(ctrl.getSnapshot().workingTabs.map((t) => t.thinkid)).toContain('2026-12-24-100001');

    // Confirm discard removes tab and switches pane to remaining tab
    await ctrl.closeWorkingTab('2026-12-24-100001');
    await ctrl.confirmClosePane('discard');
    expect(ctrl.getSnapshot().workingTabs.map((t) => t.thinkid)).toEqual(['2026-12-24-100002']);
    expect(ctrl.getSnapshot().focusedPane?.doc?.thinkid).toBe('2026-12-24-100002');

    // Closing last clean tab leaves empty workingTabs and empty pane
    const closedLast = await ctrl.closeWorkingTab('2026-12-24-100002');
    expect(closedLast).toBe(true);
    expect(ctrl.getSnapshot().workingTabs).toHaveLength(0);
    expect(ctrl.getSnapshot().focusedPane?.doc).toBeNull();

    ctrl.dispose();
  });

  it('Req 3: switches allowed display modes per Think ContentType identically to canonical app (excluding Card/Graph)', async () => {
    // Verify canonical mapping table directly
    expect(getAllowedPaneModesForCategory('memo')).toEqual(['Texteditor', 'Markdown']);
    expect(getAllowedPaneModesForCategory('aiview')).toEqual(['Texteditor', 'Markdown']);
    expect(getAllowedPaneModesForCategory('skill')).toEqual(['Texteditor', 'Markdown']);
    expect(getAllowedPaneModesForCategory('html')).toEqual(['Texteditor', 'Html']);
    expect(getAllowedPaneModesForCategory('links')).toEqual(['Texteditor', 'Markdown', 'Html']);
    expect(getAllowedPaneModesForCategory('project')).toEqual(['Texteditor']);
    expect(getAllowedPaneModesForCategory('bundle')).toEqual(['Texteditor']);
    expect(getAllowedPaneModesForCategory('table')).toEqual(['Texteditor', 'Datagrid']);
    expect(getAllowedPaneModesForCategory('chat')).toEqual(['Texteditor', 'Chat']);

    const host = createMemoryPsccHost({
      initialFiles: {
        '2026-12-24-200001': makeThinkFile({
          id: '2026-12-24-200001',
          title: 'Memo Doc',
          category: 'memo',
          body: '# Memo Heading\nHello',
        }),
        '2026-12-24-200002': makeThinkFile({
          id: '2026-12-24-200002',
          title: 'Html Doc',
          category: 'html',
          body: '<h1>Safe HTML</h1>',
        }),
        '2026-12-24-200003': makeThinkFile({
          id: '2026-12-24-200003',
          title: 'Links Doc',
          category: 'links',
          body: '# Link\nhttps://example.com/docs\n\n# Memo\nUseful link',
        }),
        '2026-12-24-200004': makeThinkFile({
          id: '2026-12-24-200004',
          title: 'Project Doc',
          category: 'project',
          body: '# Target\n- [[2026-12-24-200001]]',
        }),
        '2026-12-24-200005': makeThinkFile({
          id: '2026-12-24-200005',
          title: 'Table Doc',
          category: 'table',
          body: '> Name, Score\nAlice, 95\nBob, 88',
        }),
        '2026-12-24-200006': makeThinkFile({
          id: '2026-12-24-200006',
          title: 'Chat Doc',
          category: 'chat',
          body: '## Hello AI\nHi there!\n## Second Q\nSecond answer.',
        }),
        '2026-12-24-200007': makeThinkFile({
          id: '2026-12-24-200007',
          title: 'AIView Doc',
          category: 'aiview',
          body: 'AI summary output',
        }),
      },
    });
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();
    const paneId = ctrl.getSnapshot().focusedPaneId;

    const getRenderedPaneMediaActions = () => {
      const html = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
      const mediaStart = html.indexOf('class="pscc-pane-media"');
      const mediaEnd = html.indexOf('</div>', mediaStart);
      const slice = html.slice(mediaStart, mediaEnd);
      return [...slice.matchAll(/data-pane-action="([^"]+)"/g)].map((m) => m[1]);
    };

    // 1. memo -> Texteditor + Markdown
    await ctrl.openThinkInPane(paneId, '2026-12-24-200001');
    expect(getRenderedPaneMediaActions()).toEqual(['mode-texteditor', 'mode-markdown']);
    // Cycling mode stays within [Texteditor, Markdown]
    ctrl.executeExpression('cycle WorkingPanel.FocusedPane.Mode next');
    expect(ctrl.getSnapshot().focusedPane?.displayMode).toBe('Markdown');
    ctrl.executeExpression('cycle WorkingPanel.FocusedPane.Mode next');
    expect(ctrl.getSnapshot().focusedPane?.displayMode).toBe('Texteditor');
    // Disallowed mode (Html) is rejected for memo
    ctrl.executeExpression('set WorkingPanel.FocusedPane.Mode Html');
    expect(ctrl.getSnapshot().focusedPane?.displayMode).toBe('Texteditor');

    // 2. html -> Texteditor (HTMLソース編集) + Html (HTML表示)
    await ctrl.openThinkInPane(paneId, '2026-12-24-200002');
    expect(getRenderedPaneMediaActions()).toEqual(['mode-texteditor', 'mode-html']);
    ctrl.executeExpression('set WorkingPanel.FocusedPane.Mode Html');
    expect(ctrl.getSnapshot().focusedPane?.displayMode).toBe('Html');
    const htmlModeMarkup = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    expect(htmlModeMarkup).toContain('data-tip="HTMLソース編集"');
    expect(htmlModeMarkup).toContain('data-tip="HTML表示"');

    // 3. links -> Texteditor + Markdown + Html (リンク先表示)
    await ctrl.openThinkInPane(paneId, '2026-12-24-200003');
    expect(getRenderedPaneMediaActions()).toEqual(['mode-texteditor', 'mode-markdown', 'mode-html']);
    ctrl.executeExpression('set WorkingPanel.FocusedPane.Mode Html');
    expect(ctrl.getSnapshot().focusedPane?.displayMode).toBe('Html');
    const linksMarkup = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    expect(linksMarkup).toContain('data-tip="リンク先表示"');
    expect(linksMarkup).toContain('data-pane-view="link-target"');
    expect(linksMarkup).toContain('https://example.com/docs');

    // 4. project -> Texteditor ONLY; opening in Html pane auto-coerces back to Texteditor
    await ctrl.openThinkInPane(paneId, '2026-12-24-200004');
    expect(ctrl.getSnapshot().focusedPane?.displayMode).toBe('Texteditor');
    expect(getRenderedPaneMediaActions()).toEqual(['mode-texteditor']);
    ctrl.executeExpression('set WorkingPanel.FocusedPane.Mode Markdown');
    expect(ctrl.getSnapshot().focusedPane?.displayMode).toBe('Texteditor');

    // 5. table -> Texteditor + Datagrid (renders HTML table)
    await ctrl.openThinkInPane(paneId, '2026-12-24-200005');
    expect(getRenderedPaneMediaActions()).toEqual(['mode-texteditor', 'mode-datagrid']);
    ctrl.executeExpression('set WorkingPanel.FocusedPane.Mode Datagrid');
    expect(ctrl.getSnapshot().focusedPane?.displayMode).toBe('Datagrid');
    const tableMarkup = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    expect(tableMarkup).toContain('data-pane-view="datagrid"');
    expect(tableMarkup).toContain('Alice');
    expect(tableMarkup).toContain('Score');

    // 6. chat -> Texteditor + Chat (opening chat in viewer-mode pane transitions Datagrid -> Chat; switching to Texteditor also works)
    await ctrl.openThinkInPane(paneId, '2026-12-24-200006');
    expect(ctrl.getSnapshot().focusedPane?.displayMode).toBe('Chat');
    expect(getRenderedPaneMediaActions()).toEqual(['mode-texteditor', 'mode-chat']);
    const chatMarkup = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    expect(chatMarkup).toContain('data-pane-view="chat"');
    expect(chatMarkup).toContain('Hello AI');
    expect(chatMarkup).toContain('Hi there!');
    ctrl.executeExpression('set WorkingPanel.FocusedPane.Mode Texteditor');
    expect(ctrl.getSnapshot().focusedPane?.displayMode).toBe('Texteditor');

    // 7. aiview -> Texteditor (read-only) + Markdown
    await ctrl.openThinkInPane(paneId, '2026-12-24-200007');
    expect(ctrl.getSnapshot().focusedPane?.displayMode).toBe('Texteditor');
    expect(getRenderedPaneMediaActions()).toEqual(['mode-texteditor', 'mode-markdown']);
    const aiviewMarkup = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    expect(aiviewMarkup).toContain('[閲覧専用]');
    expect(aiviewMarkup).toContain('テキストエディタ（読み取り専用）');

    ctrl.dispose();
  });
});
