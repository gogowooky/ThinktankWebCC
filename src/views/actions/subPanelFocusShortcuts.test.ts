// @vitest-environment jsdom
// ExApp 中の N が、設定画面ではセクション移動、セクションの無い画面では Working* のペイン移動になることを
// docs/DefaultShortcut.md の割り当てどおりに TTShortcutManager 経由で確かめる。
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { TTApplication } from '../TTApplication';
import { TTActions } from '../TTActions';
import { TTShortcutManager } from '../TTShortcutManager';
import { readKeyFocus } from '../../utils/keyFocus';
import { registerSubPanelFocusActions } from './subPanelFocusActions';
import content from '../../../docs/DefaultShortcut.md?raw';

const paneNext = vi.fn();
let app: TTApplication;

beforeEach(() => {
  app = TTApplication.Instance;
  registerSubPanelFocusActions(app);
  TTActions.Register({ ActionID: 'WorkingPanel.FocusedPane.PaneNumber:Next', Completion: () => { paneNext(); } });
  const m = TTShortcutManager.instance;
  m.init(app);
  m.onThinkSaved(TTShortcutManager.THINK_ID, content);
  paneNext.mockReset();
});
afterEach(() => {
  app.Status.ClearExMode();
  document.body.innerHTML = '';
  TTApplication.resetInstance();
});

function pressInExApp(key: string) {
  const m = TTShortcutManager.instance;
  m.onKeyFocusChange(readKeyFocus());
  app.Status.SetExMode('ExApp', 'alt');
  m.handleKeyDown(new KeyboardEvent('keydown', { key, altKey: true, bubbles: true, cancelable: true }));
}

it('WorkingSetting の設定画面では [ExApp] N で次のセクションの見出しへ移る', () => {
  document.body.innerHTML = `
    <div data-key-panel="WorkingSetting" data-key-subpanel="TextEditorConfig"><div class="working-setting-area">
      <div class="working-setting-area__section-header" id="h1">文字色</div><input id="in1">
      <div class="working-setting-area__section-header" id="h2">セクション色</div>
    </div></div>`;
  document.getElementById('in1')!.focus();
  pressInExApp('n');
  expect(document.activeElement?.id).toBe('h2');
  expect(paneNext).not.toHaveBeenCalled();
});

it('セクションの無い WorkingSetting の画面では [ExApp] N がペイン移動になる', () => {
  document.body.innerHTML = `
    <div data-key-panel="WorkingSetting" data-key-subpanel="PaneConfig"><div class="working-setting-area"><input id="x"></div></div>`;
  document.getElementById('x')!.focus();
  pressInExApp('n');
  expect(paneNext).toHaveBeenCalledTimes(1);
});

it('[ExApp] E でサブパネルの主な部品へフォーカスする', () => {
  document.body.innerHTML = `
    <div data-key-panel="Thinktank" data-key-subpanel="Filer"><div class="thinktank-area">
      <input class="unified-filter-text-input" id="filter"><div class="thoughts-list" tabindex="0" id="list"></div>
    </div></div>`;
  document.getElementById('filter')!.focus();
  pressInExApp('e');
  expect(document.activeElement?.id).toBe('list');
});
