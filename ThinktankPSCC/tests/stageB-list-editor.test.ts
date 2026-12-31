import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  createMemoryPsccHost,
  PsccController,
  renderCollapsibleMarkdownHtml,
  serializeMdRecord,
  type MonacoEditorBridge,
} from '../src/index.ts';
import { App } from '../src/web/App.tsx';

const defaultBindingsText = fs.readFileSync(
  path.resolve(process.cwd(), 'docs', 'DefaultKeyBindings.md'),
  'utf8',
);

function createStageBHost() {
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
          '# 見出し1',
          '本文1 https://example.com/docs',
          '## 見出し1-1',
          'ハイライト対象の設計メモ',
          '## 見出し1-2',
          '詳細テキスト',
          '# 見出し2',
          '最後のセクション 設計メモ',
        ].join('\n'),
      }),
      '2026-12-22-120000': serializeMdRecord({
        thinkid: '2026-12-22-120000',
        category: 'table',
        title: 'ベータ一覧テーブル',
        keywords: 'beta,grid',
        createdAt: '2026-12-22T12:00:00.000Z',
        updatedAt: '2026-12-22T14:00:00.000Z',
        body: '> col1, col2\nval1, val2\n',
      }),
      '2026-12-23-080000': serializeMdRecord({
        thinkid: '2026-12-23-080000',
        category: 'project',
        title: '親プロジェクトA',
        keywords: 'proj',
        createdAt: '2026-12-23T08:00:00.000Z',
        updatedAt: '2026-12-23T08:30:00.000Z',
        body: [
          '親プロジェクトA',
          '==============================',
          '# 対象',
          '[memo:2026-12-20-090000] アルファ設計メモ',
          '[project:2026-12-23-081000] 子プロジェクトB',
          '# 参照',
          '[table:2026-12-22-120000] ベータ一覧テーブル',
        ].join('\n'),
      }),
      '2026-12-23-081000': serializeMdRecord({
        thinkid: '2026-12-23-081000',
        category: 'project',
        title: '子プロジェクトB',
        keywords: 'subproj',
        createdAt: '2026-12-23T08:10:00.000Z',
        updatedAt: '2026-12-23T08:20:00.000Z',
        body: [
          '子プロジェクトB',
          '==============================',
          '# 対象',
          '[memo:2026-12-20-090000] アルファ設計メモ',
        ].join('\n'),
      }),
    },
  });
}

describe('Stage B: Think list, Project (AbstractView), Monaco editor actions, Marked collapsible Markdown, D&D, and Alt+1..4 reopen shortcuts', () => {
  it('supports filtering (title/date/content/type/checkedOnly), checkboxes, column & sort config via Statuses, project tree, and restart persistence', async () => {
    const host = createStageBHost();
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();

    expect(ctrl.getSnapshot().panelLists.Thinktank.filteredThinks).toHaveLength(4);

    // ContentType toggle (Status-backed)
    ctrl.setAllListContentTypes('Thinktank', false);
    ctrl.toggleListContentType('Thinktank', 'memo');
    expect(ctrl.getSnapshot().panelLists.Thinktank.filteredThinks.map((t) => t.thinkid)).toEqual([
      '2026-12-20-090000',
    ]);

    // Project-only view builds a hierarchical project tree with collapse toggle
    ctrl.setAllListContentTypes('Thinktank', false);
    ctrl.toggleListContentType('Thinktank', 'project');
    const treeSnap = ctrl.getSnapshot().panelLists.Thinktank;
    expect(treeSnap.treeRows).not.toBeNull();
    expect(treeSnap.filteredThinks.map((t) => t.thinkid)).toEqual([
      '2026-12-23-080000',
      '2026-12-23-081000',
    ]);
    expect(treeSnap.treeRows?.map((r) => r.depth)).toEqual([0, 1]);
    expect(treeSnap.treeRows?.[0].hasChildren).toBe(true);

    // Collapse parent project -> hides child row
    ctrl.toggleTreeNodeCollapsed('Thinktank', treeSnap.treeRows![0].key);
    expect(ctrl.getSnapshot().panelLists.Thinktank.filteredThinks).toHaveLength(1);
    ctrl.toggleTreeNodeCollapsed('Thinktank', treeSnap.treeRows![0].key);
    expect(ctrl.getSnapshot().panelLists.Thinktank.filteredThinks).toHaveLength(2);

    // Restore all types, test title filter + history + date range filter
    ctrl.setAllListContentTypes('Thinktank', true);
    ctrl.setListFilterText('Thinktank', 'TitleText', 'ベータ');
    ctrl.commitTitleHistory('Thinktank', 'ベータ');
    expect(ctrl.getSnapshot().panelLists.Thinktank.filteredThinks.map((t) => t.thinkid)).toEqual([
      '2026-12-22-120000',
    ]);
    expect(ctrl.getSnapshot().panelLists.Thinktank.titleHistory).toContain('ベータ');
    ctrl.setListFilterText('Thinktank', 'TitleText', '');

    // Created date range (+1d from 2026-12-22 includes 12-22 and 12-23, excludes 12-20)
    ctrl.setListFilterText('Thinktank', 'CreatedDate', '2026-12-22');
    ctrl.setListFilterText('Thinktank', 'CreatedRange', '+1d');
    expect(ctrl.getSnapshot().panelLists.Thinktank.filteredThinks.map((t) => t.thinkid)).not.toContain(
      '2026-12-20-090000',
    );
    ctrl.setListFilterText('Thinktank', 'CreatedDate', '');
    ctrl.setListFilterText('Thinktank', 'CreatedRange', '');

    // Checkboxes + CheckedOnly toggle
    ctrl.toggleCheckById('2026-12-20-090000');
    ctrl.toggleListCheckedOnly('Thinktank');
    expect(ctrl.getSnapshot().panelLists.Thinktank.filteredThinks.map((t) => t.thinkid)).toEqual([
      '2026-12-20-090000',
    ]);
    ctrl.toggleListCheckedOnly('Thinktank');

    // Column & Sort settings saved via Status and persisted across restart
    const reorderedCols = [...ctrl.getSnapshot().panelLists.Thinktank.columns].reverse();
    ctrl.setListColumns('Thinktank', reorderedCols);
    ctrl.setListSort('Thinktank', 'Name', 'asc');
    expect(ctrl.store.get('ThinktankPanel.Filter.SortField')).toBe('Name');
    expect(ctrl.store.get('ThinktankPanel.Filter.SortOrder')).toBe('asc');

    await ctrl.flushAllPersistedScopes();
    ctrl.dispose();

    const ctrl2 = new PsccController(host, defaultBindingsText);
    await ctrl2.initialize();
    expect(ctrl2.getSnapshot().panelLists.Thinktank.sortField).toBe('Name');
    expect(ctrl2.getSnapshot().panelLists.Thinktank.sortOrder).toBe('asc');
    expect(ctrl2.getSnapshot().panelLists.Thinktank.columns[0].field).toBe(reorderedCols[0].field);
    expect(ctrl2.getSnapshot().panelLists.Thinktank.titleHistory).toContain('ベータ');
    ctrl2.dispose();
  });

  it('switches Thinktank and Seeds list population when loading/clearing/creating Projects (AbstractView)', async () => {
    const host = createStageBHost();
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();

    // Initially both Thinktank and Seeds default to root "Thinktank" project (all 4 vault thinks)
    expect(ctrl.getSnapshot().panelLists.Thinktank.population).toHaveLength(4);
    expect(ctrl.getSnapshot().panelLists.Seeds.population).toHaveLength(4);

    // Load 子プロジェクトB into Seeds -> population switches strictly to its # 対象 member (アルファ設計メモ)
    await ctrl.loadProject('Seeds', '2026-12-23-081000');
    expect(ctrl.getSnapshot().panelLists.Seeds.projectId).toBe('2026-12-23-081000');
    expect(ctrl.getSnapshot().panelLists.Seeds.population.map((t) => t.thinkid)).toEqual([
      '2026-12-20-090000',
    ]);

    // Load 親プロジェクトA into Thinktank -> population switches to # 対象 + # 参照 (3 items, excluding itself)
    await ctrl.loadProject('Thinktank', '2026-12-23-080000');
    expect(ctrl.getSnapshot().panelLists.Thinktank.population.map((t) => t.thinkid).sort()).toEqual([
      '2026-12-20-090000',
      '2026-12-22-120000',
      '2026-12-23-081000',
    ]);

    // Open root project ("Thinktank", # 対象 = *) -> population includes all thinks (excluding root itself)
    const rootDoc = await ctrl.openRootProject('Thinktank');
    expect(rootDoc?.title).toBe('Thinktank');
    expect(ctrl.getSnapshot().panelLists.Thinktank.population.length).toBe(ctrl.getSnapshot().thinks.length - 1);

    // Clear project on Seeds -> reverts to root "Thinktank" project (never unselected)
    await ctrl.loadProject('Seeds', null);
    expect(ctrl.getSnapshot().panelLists.Seeds.projectDoc?.title).toBe('Thinktank');
    expect(ctrl.getSnapshot().panelLists.Seeds.population.length).toBe(ctrl.getSnapshot().thinks.length - 1);

    // Create project from checked items
    ctrl.setCheckedIds(['2026-12-20-090000', '2026-12-22-120000']);
    const createdProj = await ctrl.createProject('Seeds', { title: 'チェック束', fromChecked: true });
    expect(createdProj?.category).toBe('project');
    expect(ctrl.getSnapshot().panelLists.Seeds.population.map((t) => t.thinkid).sort()).toEqual([
      '2026-12-20-090000',
      '2026-12-22-120000',
    ]);

    // Exclude one checked item from Seeds project
    ctrl.setCheckedIds(['2026-12-22-120000']);
    await ctrl.excludeCheckedFromProject('Seeds');
    expect(ctrl.getSnapshot().panelLists.Seeds.population.map((t) => t.thinkid)).toEqual([
      '2026-12-20-090000',
    ]);

    ctrl.dispose();
  });

  it('executes key editor actions (heading level/nav, folding, bullet/comment style, find/replace, highlighter, external URL) via Action dispatcher & Monaco bridge', async () => {
    const host = createStageBHost();
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();

    const pane1 = ctrl.getSnapshot().panes[0];
    await ctrl.openThinkInPane(pane1.id, '2026-12-20-090000');
    ctrl.focusPaneById(pane1.id);

    const bridgeCalls: string[] = [];
    const mockBridge: MonacoEditorBridge = {
      showFind: () => bridgeCalls.push('showFind'),
      showReplace: () => bridgeCalls.push('showReplace'),
      setFoldedLines: (lines) => bridgeCalls.push(`fold:${[...lines].sort((a, b) => a - b).join(',')}`),
      revealOffset: (off) => bridgeCalls.push(`reveal:${off}`),
      focus: () => bridgeCalls.push('focus'),
    };
    ctrl.registerEditorBridge(pane1.id, mockBridge);

    // 1. Heading navigation (Alt+ArrowDown / Alt+P / Alt+Ctrl+P)
    ctrl.setPaneSelection(pane1.id, 0, 0);
    ctrl.handleKeyInput({ key: 'ArrowDown', altKey: true }); // -> ## 見出し1-1 (line 3)
    expect(ctrl.store.get('TextEditor.CurrentFolding.HeadingNumber')).toBe('1.1');

    ctrl.handleKeyInput({ key: 'n', altKey: true }); // -> ## 見出し1-2 (line 5)
    expect(ctrl.store.get('TextEditor.CurrentFolding.HeadingNumber')).toBe('1.2');

    ctrl.handleKeyInput({ key: 'p', altKey: true, ctrlKey: true }); // parent -> # 見出し1
    expect(ctrl.store.get('TextEditor.CurrentFolding.HeadingNumber')).toBe('1');

    // 2. Folding level & stepwise fold (Alt+Shift+! / Alt+Shift+$ / Alt+ArrowLeft / Alt+ArrowRight)
    ctrl.handleKeyInput({ key: '!', altKey: true, shiftKey: true }); // level=none (fold all)
    expect(ctrl.getSnapshot().panes[0].foldedLines.length).toBeGreaterThan(0);
    expect(bridgeCalls.some((c) => c.startsWith('fold:'))).toBe(true);

    ctrl.handleKeyInput({ key: '$', altKey: true, shiftKey: true }); // level=all (unfold all)
    expect(ctrl.getSnapshot().panes[0].foldedLines).toEqual([]);

    ctrl.setPaneSelection(pane1.id, 0, 0);
    ctrl.handleKeyInput({ key: 'ArrowLeft', altKey: true }); // Heading.Step dir=close (closes deepest children first)
    expect(ctrl.getSnapshot().panes[0].foldedLines.length).toBeGreaterThan(0);
    ctrl.handleKeyInput({ key: 'ArrowRight', altKey: true }); // Heading.Step dir=open
    expect(ctrl.getSnapshot().panes[0].foldedLines).toEqual([]);

    // 3. Find & Replace widgets via Shift+Ctrl+F / Shift+Ctrl+H
    ctrl.handleKeyInput({ key: 'f', ctrlKey: true, shiftKey: true });
    expect(ctrl.getSnapshot().panes[0].findWidgetMode).toBe('find');
    expect(bridgeCalls).toContain('showFind');
    ctrl.handleKeyInput({ key: 'h', ctrlKey: true, shiftKey: true });
    expect(ctrl.getSnapshot().panes[0].findWidgetMode).toBe('replace');
    expect(bridgeCalls).toContain('showReplace');

    // 4. Heading level step (Ctrl+I inc inside heading / Shift+Ctrl+I dec) & Style cycle (Ctrl+/ bullet, Ctrl+. comment)
    ctrl.setPaneSelection(pane1.id, 2, 2);
    ctrl.handleKeyInput({ key: 'i', ctrlKey: true });
    expect(ctrl.getSnapshot().panes[0].doc?.body.startsWith('## 見出し1')).toBe(true);
    ctrl.handleKeyInput({ key: 'i', ctrlKey: true, shiftKey: true });
    expect(ctrl.getSnapshot().panes[0].doc?.body.startsWith('# 見出し1')).toBe(true);

    // Move to line 2 (`本文1 https://example.com/docs`), open URL externally via Alt+Enter
    const body = ctrl.getSnapshot().panes[0].doc!.body;
    const urlIdx = body.indexOf('https://example.com/docs');
    ctrl.setPaneSelection(pane1.id, urlIdx + 4, urlIdx + 4);
    ctrl.handleKeyInput({ key: 'Enter', altKey: true });
    expect(host.openedExternals).toContain('https://example.com/docs');

    // Bullet cycle on line 2
    ctrl.handleKeyInput({ key: '/', ctrlKey: true });
    expect(ctrl.getSnapshot().panes[0].doc?.body.split('\n')[1].startsWith('・ ')).toBe(true);
    // Comment cycle on line 2
    ctrl.handleKeyInput({ key: '.', ctrlKey: true });
    expect(ctrl.getSnapshot().panes[0].doc?.body.split('\n')[1].startsWith('> ')).toBe(true);

    // 5. Highlighter jump (Alt+S next / Shift+Alt+W first)
    ctrl.executeExpression('set ToolBar.HighlighterMode.Text "設計メモ"');
    ctrl.setPaneSelection(pane1.id, 0, 0);
    ctrl.handleKeyInput({ key: 's', altKey: true });
    const firstHit = ctrl.store.getNumber('TextEditor.CurrentEditor.CursorPos');
    expect(firstHit).toBeGreaterThan(0);
    ctrl.handleKeyInput({ key: 's', altKey: true });
    const secondHit = ctrl.store.getNumber('TextEditor.CurrentEditor.CursorPos');
    expect(secondHit).toBeGreaterThan(firstHit);
    ctrl.handleKeyInput({ key: 'w', altKey: true, shiftKey: true });
    expect(ctrl.store.getNumber('TextEditor.CurrentEditor.CursorPos')).toBe(firstHit);

    ctrl.dispose();
  });

  it('renders marked collapsible Markdown sections with sanitized HTML and external browser links', () => {
    const md = [
      '# 見出しA',
      '段落テキストと [リンク](https://example.com) と [危険](javascript:alert(1))',
      '## 小見出しB',
      '- 項目1',
      '- 項目2',
      '<script>alert("xss")</script>',
    ].join('\n');

    const html = renderCollapsibleMarkdownHtml(md, new Set([3]));
    expect(html).toContain('<details class="md-section md-section-l1" data-tt-line="1" open>');
    expect(html).toContain('<details class="md-section md-section-l2" data-tt-line="3">'); // closed!
    expect(html).toContain('href="https://example.com"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('data-external-link="true"');
    expect(html).not.toContain('javascript:alert');
    expect(html).not.toContain('<script>');
  });

  it('supports D&D (Think -> pane load/split/insert, Think -> filter field, Think -> Seeds project, Pane move/swap) and Alt+1..4 closed-panel reopen shortcuts', async () => {
    const host = createStageBHost();
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();

    const pane1Id = ctrl.getSnapshot().panes[0].id;
    await ctrl.openThinkInPane(pane1Id, '2026-12-20-090000');

    // Think -> pane insert mode (Alt+Drop) inserts reference tag via WorkingPanel.DroppedFile.Act
    ctrl.setPaneSelection(pane1Id, 0, 0);
    ctrl.dropThinkOnPane('2026-12-22-120000', pane1Id, { mode: 'insert' });
    expect(ctrl.getSnapshot().panes[0].doc?.body.startsWith('[table:2026-12-22-120000]')).toBe(true);

    // Think -> pane edge split (load right) opens a 2nd pane with the dropped Think
    ctrl.dropThinkOnPane('2026-12-22-120000', pane1Id, { mode: 'load', placement: 'right' });
    await new Promise((r) => setTimeout(r, 10));
    expect(ctrl.getSnapshot().panes).toHaveLength(2);
    const pane2Id = ctrl.getSnapshot().panes[1].id;
    expect(ctrl.getSnapshot().panes[1].thinkid).toBe('2026-12-22-120000');

    // Pane D&D swap: Pane2 <-> Pane1 reverses display order
    ctrl.movePane(pane2Id, pane1Id, 'swap');
    expect(ctrl.getSnapshot().panes.map((p) => p.id)).toEqual([pane2Id, pane1Id]);

    // Think -> FilterPanel title & createdDate fields
    const droppedTitle = ctrl.dropThinkOnFilterField('Thinktank', 'title', '2026-12-22-120000');
    expect(droppedTitle).toBe('ベータ一覧テーブル');
    expect(ctrl.store.get('ThinktankPanel.Filter.TitleText')).toBe('ベータ一覧テーブル');
    ctrl.dropThinkOnFilterField('Thinktank', 'createdDate', '2026-12-22-120000');
    expect(ctrl.store.get('ThinktankPanel.Filter.CreatedDate')).toBe('2026-12-22');

    // Think -> Seeds project panel: dropping a project loads it, dropping a memo adds to # 対象
    await ctrl.dropThinkOnProjectPanel('Seeds', '2026-12-23-081000');
    expect(ctrl.getSnapshot().panelLists.Seeds.projectId).toBe('2026-12-23-081000');
    await ctrl.dropThinkOnProjectPanel('Seeds', '2026-12-22-120000');
    expect(ctrl.getSnapshot().panelLists.Seeds.population.map((t) => t.thinkid)).toContain('2026-12-22-120000');

    // Alt+1..4 closed panel reopen shortcuts
    // Close Thinktank -> focus goes to Working -> Alt+1 reopens & focuses Thinktank
    ctrl.executeExpression('set ThinktankPanel.Area.IsOpen false');
    expect(ctrl.getSnapshot().panels.Thinktank.isOpen).toBe(false);
    ctrl.handleKeyInput({ key: '1', altKey: true });
    expect(ctrl.getSnapshot().panels.Thinktank.isOpen).toBe(true);
    expect(ctrl.getSnapshot().focus.panel).toBe('Thinktank');

    // WorkingSetting starts closed -> Alt+3 reopens & focuses WorkingSetting
    expect(ctrl.getSnapshot().panels.WorkingSetting.isOpen).toBe(false);
    ctrl.handleKeyInput({ key: '3', altKey: true });
    expect(ctrl.getSnapshot().panels.WorkingSetting.isOpen).toBe(true);
    expect(ctrl.getSnapshot().focus.panel).toBe('WorkingSetting');

    // In Edit mode, pressing Alt+2 switches to Think mode and opens Seeds!
    ctrl.executeExpression('set Application.PanelDisplay.Mode Edit');
    ctrl.executeExpression('set SeedsPanel.Area.IsOpen false');
    ctrl.handleKeyInput({ key: '2', altKey: true });
    expect(ctrl.getSnapshot().panelDisplayMode).toBe('Think');
    expect(ctrl.getSnapshot().panels.Seeds.isOpen).toBe(true);
    expect(ctrl.getSnapshot().focus.panel).toBe('Seeds');

    // SSR smoke check: ThinkListPanel, AbstractProjectView, Monaco slot, MarkdownViewer, no Card/Graph
    ctrl.selectPanelMode('Seeds', 'Project');
    ctrl.executeExpression('WorkingPanel.Pane.Add kind=reference dir=right');
    const html = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    expect(html).toContain('data-thinklist-panel="Thinktank"');
    expect(html).toContain('data-abstract-panel="Seeds"');
    expect(html).toContain('data-editor-host="monaco-slot"');
    expect(html).toContain('data-markdown-renderer="marked-collapsible"');
    expect(html).not.toContain('WorkingCard');
    expect(html).not.toContain('WorkingGraph');

    ctrl.dispose();
  });
});
