// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { TTApplication } from './TTApplication';
import { TTShortcutManager } from './TTShortcutManager';
import content from '../../docs/DefaultShortcut.md?raw';

it('writes the current shortcuts so that loading them back restores the same table', () => {
  const m = TTShortcutManager.instance;
  m.onThinkSaved(TTShortcutManager.THINK_ID, content);
  // "," や '"' を含むキー、複数キーの区切りと紛らわしい "|" を含むキーも往復させる
  m.mergeContent('t\n> focus,exmode,key,action,description\n*TextEditor,,"Alt+,",Test.Comma,"説明, カンマ入り"\n*TextEditor,,Ctrl+\\|,Test.Pipe,縦線');
  const before = m.GetShortcuts();
  expect(before.some(s => s.key === 'alt+,')).toBe(true);
  expect(before.some(s => s.key === 'ctrl+|')).toBe(true);
  expect(m.serializeTable().split('\n')[0]).toBe('> kfpanel,kfsubpanel,kfuicomp,key,action,description');

  m.onThinkSaved(TTShortcutManager.THINK_ID, `ThinktankKeyBinding\n${m.serializeTable()}`);
  expect(m.GetShortcuts()).toEqual(before);
});

it('dispatches a scoped drop only when panel, pane title, component and held mode modifiers match', () => {
  const m = TTShortcutManager.instance;
  const app = TTApplication.Instance;
  m.init(app);
  try {
    m.onThinkSaved(TTShortcutManager.THINK_ID, [
      'shortcuts', '> kfpanel,kfsubpanel,kfuicomp,key,action,description',
      ',,,[ExApp] LocalFileDrag,Mode.Drop,',
      'Working,"計画, A",TextEditor,[ExApp] LocalFileDrag,Editor.Drop,',
    ].join('\n'));
    const drop = (altKey = true) => m.resolveDragAction('LocalFileDrag', new MouseEvent('drop', { altKey }));
    const focus = { Panel: 'Working', SubPanel: '計画, A', UIComponent: 'TextEditor' };
    m.onKeyFocusChange(focus);
    expect(drop()).toBeNull();
    app.Status.SetExMode('ExApp', 'alt');
    expect(drop(false)).toBeNull();
    expect(drop()).toBe('Editor.Drop');
    for (const other of [{ Panel: 'Seeds' }, { SubPanel: '計画B' }, { UIComponent: 'Menu' }]) {
      m.onKeyFocusChange({ ...focus, ...other });
      expect(drop()).toBe('Mode.Drop');
    }
    app.Status.ClearExMode();
    expect(drop()).toBeNull();
  } finally {
    TTApplication.resetInstance();
  }
});
