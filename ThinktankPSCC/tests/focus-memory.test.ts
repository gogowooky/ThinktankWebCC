import { describe, expect, it } from 'vitest';
import {
  createDefaultRegistry,
  FocusMemoryManager,
  MemoryPersistenceAdapter,
  StatusStore,
} from '../src/index.ts';

describe('FocusMemory recording, restoration, session-only behavior, and closed-pane fallback', () => {
  it('automatically records focus when leaving a panel and restores it on refocus', () => {
    const registry = createDefaultRegistry();
    const store = new StatusStore(registry);
    const openPanes = ['MainNote.md', 'RefSpec.md', 'Preview.html'];

    const manager = new FocusMemoryManager(store, {
      getOpenWorkingPanes: () => openPanes,
    });

    // Focus Working on 2nd pane
    manager.setFocus({ panel: 'Working', subPanel: 'RefSpec.md', uiComponent: 'TextEditor' });
    // Leave Working -> move to Thinktank Filer
    manager.setFocus({ panel: 'Thinktank', subPanel: 'Filer', uiComponent: 'ThinkFiler' });

    // Working focus was automatically recorded at the moment of departure
    expect(store.get('Working.FocusMemory.PaneTitle')).toBe('RefSpec.md');
    expect(store.get('Working.FocusMemory.UIComponent')).toBe('TextEditor');

    // Refocus Working -> restores RefSpec.md + TextEditor, and records Thinktank departure
    const restoredWorking = manager.focusPanel('Working');
    expect(restoredWorking).toEqual({
      panel: 'Working',
      subPanel: 'RefSpec.md',
      uiComponent: 'TextEditor',
    });
    expect(store.get('Thinktank.FocusMemory.SubPanel')).toBe('Filer');
    expect(store.get('Thinktank.FocusMemory.UIComponent')).toBe('ThinkFiler');

    // Refocus Thinktank -> restores Filer + ThinkFiler
    const restoredThinktank = manager.focusPanel('Thinktank');
    expect(restoredThinktank).toEqual({
      panel: 'Thinktank',
      subPanel: 'Filer',
      uiComponent: 'ThinkFiler',
    });
  });

  it('falls back to the first open Pane when the remembered Working Pane has been closed', () => {
    const registry = createDefaultRegistry();
    const store = new StatusStore(registry);
    let openPanes = ['FirstPane.md', 'SecondPane.md', 'HtmlPane.html'];

    const manager = new FocusMemoryManager(store, {
      getOpenWorkingPanes: () => openPanes,
    });

    // Focus HtmlPane.html, then leave to Seeds
    manager.setFocus({ panel: 'Working', subPanel: 'HtmlPane.html', uiComponent: 'Html' });
    manager.setFocus({ panel: 'Seeds', subPanel: 'Project', uiComponent: 'ThinkFiler' });
    expect(store.get('Working.FocusMemory.PaneTitle')).toBe('HtmlPane.html');

    // Close HtmlPane.html
    openPanes = ['FirstPane.md', 'SecondPane.md'];

    // Refocus Working -> falls back to first open pane ("FirstPane.md")
    const afterClose = manager.focusPanel('Working');
    expect(afterClose.panel).toBe('Working');
    expect(afterClose.subPanel).toBe('FirstPane.md');

    // If all panes are closed, falls back to 'None'
    manager.setFocus({ panel: 'Harvest', subPanel: 'AIView', uiComponent: 'MarkdownViewer' });
    openPanes = [];
    const whenEmpty = manager.focusPanel('Working');
    expect(whenEmpty).toEqual({
      panel: 'Working',
      subPanel: 'None',
      uiComponent: 'None',
    });
  });

  it('keeps FocusMemory strictly session-only (persist: false, writable: false)', () => {
    const registry = createDefaultRegistry();
    const store = new StatusStore(registry);
    const manager = new FocusMemoryManager(store, {
      getOpenWorkingPanes: () => ['Pane1'],
    });

    manager.setFocus({ panel: 'Working', subPanel: 'Pane1', uiComponent: 'TextEditor' });
    manager.setFocus({ panel: 'ToolBar', subPanel: 'Search', uiComponent: 'None' });

    // Read-only from user expressions
    expect(() => store.set('Working.FocusMemory.PaneTitle', 'Hacked')).toThrowError(/READ_ONLY_STATUS/);

    // Not exported or restored across sessions
    const persistence = new MemoryPersistenceAdapter();
    store.saveTo(persistence);
    const nextSessionStore = new StatusStore(registry);
    nextSessionStore.loadFrom(persistence);
    expect(nextSessionStore.get('Working.FocusMemory.PaneTitle')).toBe('None');
  });

  it('records and restores WorkingSetting.FocusMemory.* just like the other 5 panels', () => {
    const registry = createDefaultRegistry();
    const store = new StatusStore(registry);
    const manager = new FocusMemoryManager(store, {
      getOpenWorkingPanes: () => ['Main.md'],
    });

    manager.setFocus({
      panel: 'WorkingSetting',
      subPanel: 'TextEditorConfig',
      uiComponent: 'DataGrid',
    });
    manager.setFocus({
      panel: 'Working',
      subPanel: 'Main.md',
      uiComponent: 'TextEditor',
    });

    expect(store.get('WorkingSetting.FocusMemory.SubPanel')).toBe('TextEditorConfig');
    expect(store.get('WorkingSetting.FocusMemory.UIComponent')).toBe('DataGrid');

    const restored = manager.focusPanel('WorkingSetting');
    expect(restored).toEqual({
      panel: 'WorkingSetting',
      subPanel: 'TextEditorConfig',
      uiComponent: 'DataGrid',
    });
  });
});

