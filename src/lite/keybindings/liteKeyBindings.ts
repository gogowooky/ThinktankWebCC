/**
 * liteKeyBindings.ts
 * 簡易版のエディタのキー割り当て。表は本体と同じ docs/DefaultShortcut.md（と本体の既定）を
 * TTShortcutManager で読み、エディタに当てはまる行（Working パネルの TextEditor にフォーカスがあるとき
 * 一致する行）のうち、簡易版で登録したアクションの行だけを使う。
 * Vault に「ThinktankKeyBinding」というメモがあれば、本体の TextEditor.KeyBinding.Load と同じく上書きする。
 *
 * 一致の仕方は本体の TTShortcutManager に合わせる:
 *   - TextEditor.CurrentEditor.DefaultAction の行があるキーは、何もせず Monaco に渡す
 *   - ExMode 中は、モードに入ったときの修飾キー（Alt+T なら Alt）を押したまま打つ前提で、行のキーに足して比べる
 *   - 修飾キーをすべて離すと ExMode を終える
 *   - マウス（RIGHT1・LEFT2）と D&D の疑似キー（LocalFileDrag）も同じ表から引く
 */
import { TTActions } from '../../views/TTActions';
import { DEFAULT_ACTION, TTShortcutManager } from '../../views/TTShortcutManager';
import { currentModStr, keyEventToStr, mouseEventToStr, MOD_ORDER } from '../../utils/keyboardUtils';
import { matchesShortcutScope } from '../../utils/shortcutScope';
import type { KeyFocus } from '../../utils/keyFocus';

export interface LiteShortcut {
  exmode: string;
  key: string;
  action: string;
}

/** 簡易版のエディタにフォーカスがあるときのフォーカス（本体の readKeyFocus が Working の TextEditor で返す形） */
const EDITOR_FOCUS: KeyFocus = { Panel: 'Working', SubPanel: 'None', UIComponent: 'TextEditor' };

export const KEY_BINDING_MEMO_TITLE = 'ThinktankKeyBinding';

/** 本体と同じ表を読み、簡易版のエディタで使える行だけを返す。memo は ThinktankKeyBinding の本文 */
export function loadLiteShortcuts(memo?: string): LiteShortcut[] {
  const manager = TTShortcutManager.instance;
  manager.resetToDefault();
  if (memo) manager.mergeContent(memo);
  return manager.GetShortcuts()
    .filter((s) => matchesShortcutScope(s, EDITOR_FOCUS, 'None'))
    .filter((s) => s.action === DEFAULT_ACTION || TTActions.Has(s.action))
    .map((s) => ({ exmode: s.exmode, key: s.key, action: s.action }));
}

/** "shift+z" に ExMode の修飾キー "alt" を足して "alt+shift+z" にする（本体の _mergeExModeKey と同じ） */
export function mergeExModeKey(shortcutKey: string, exModeMods: string): string {
  if (!exModeMods || exModeMods === '-') return shortcutKey;
  const parts = shortcutKey.split('+');
  const mods: readonly string[] = MOD_ORDER;
  const added = exModeMods.split('+').filter((p) => mods.includes(p));
  const allMods = MOD_ORDER.filter((m) => parts.includes(m) || added.includes(m));
  const rest = parts.filter((p) => !mods.includes(p));
  return [...allMods, ...rest].join('+');
}

export interface LiteKeyDispatcher {
  setShortcuts(shortcuts: LiteShortcut[]): void;
  /**
   * 疑似キー（"alt+localfiledrag" など。keyboardUtils の dragEventToStr で作る）の行を実行する。
   * 当てはまる行が無い・エディタ既定の行なら false（呼び出し側が既定の動作をする）
   */
  runKey(keyStr: string, mods: string): boolean;
  setExMode(mode: string, modKey: string): void;
  clearExMode(): void;
  readonly exMode: string;
  dispose(): void;
}

/**
 * document の keydown を capture で受け、エディタにフォーカスがあるときだけ表の行を実行する。
 * capture にするのは、Monaco が自分のキー割り当て（Ctrl+F の検索など）で先に処理してしまわないようにするため。
 */
export function createLiteKeyDispatcher(isEditorTarget: (target: EventTarget | null) => boolean,
  onExModeChange: (mode: string) => void,
  onResult: (actionId: string, result: string) => void = () => {}): LiteKeyDispatcher {
  let table = new Map<string, LiteShortcut[]>();
  let all: LiteShortcut[] = [];
  let exMode = '';
  let exModeMods = '';

  const rebuild = () => {
    table = new Map();
    const mode = exMode.toLowerCase();
    for (const s of all) {
      if (s.exmode !== mode) continue;
      const key = mode ? mergeExModeKey(s.key, exModeMods) : s.key;
      const list = table.get(key) ?? [];
      list.push(s);
      table.set(key, list);
    }
  };

  /** 表の行を実行する。行が無い・エディタ既定の行なら false */
  const run = (keyStr: string, mods: string): boolean => {
    const candidates = table.get(keyStr);
    if (!candidates || candidates.length === 0) return false;
    if (candidates.some((s) => s.action === DEFAULT_ACTION)) return false;
    for (const s of candidates) {
      const result = TTActions.Execute(s.action, mods);
      // Allow が立ったときだけ次の行も実行する（本体と同じ）。非同期のアクションはそこで止める
      if (result instanceof Promise) {
        void result.then((item) => onResult(s.action, item.Result), () => {});
        break;
      }
      onResult(s.action, result.Result);
      if (!result.Allow) break;
    }
    return true;
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.defaultPrevented || !isEditorTarget(e.target)) return;
    const keyStr = keyEventToStr(e);
    if (!keyStr) return;
    const candidates = table.get(keyStr);
    if (!candidates || candidates.length === 0) return;
    if (candidates.some((s) => s.action === DEFAULT_ACTION)) return;
    e.preventDefault();
    e.stopPropagation();
    run(keyStr, currentModStr(e));
  };

  // 右クリック（RIGHT1）・ダブルクリック（LEFT2）。位置はエディタが mousedown で先にカーソルを送っている
  const onMouse = (type: 'contextmenu' | 'dblclick') => (e: MouseEvent) => {
    if (e.defaultPrevented || !isEditorTarget(e.target)) return;
    const keyStr = mouseEventToStr(type, e);
    if (!table.get(keyStr)?.length) return;
    if (type === 'contextmenu') e.preventDefault();
    run(keyStr, currentModStr(e));
  };
  const onContextMenu = onMouse('contextmenu');
  const onDblClick = onMouse('dblclick');

  const onKeyUp = (e: KeyboardEvent) => {
    if (exMode && !(e.ctrlKey || e.altKey || e.shiftKey || e.metaKey)) dispatcher.clearExMode();
  };
  const onBlur = () => dispatcher.clearExMode();

  document.addEventListener('keydown', onKeyDown, { capture: true });
  document.addEventListener('contextmenu', onContextMenu, { capture: true });
  document.addEventListener('dblclick', onDblClick, { capture: true });
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  const dispatcher: LiteKeyDispatcher = {
    setShortcuts(shortcuts) { all = shortcuts; rebuild(); },
    runKey: run,
    setExMode(mode, modKey) {
      exMode = mode;
      exModeMods = modKey;
      rebuild();
      onExModeChange(mode);
    },
    clearExMode() {
      if (!exMode) return;
      exMode = '';
      exModeMods = '';
      rebuild();
      onExModeChange('');
    },
    get exMode() { return exMode; },
    dispose() {
      document.removeEventListener('keydown', onKeyDown, { capture: true });
      document.removeEventListener('contextmenu', onContextMenu, { capture: true });
      document.removeEventListener('dblclick', onDblClick, { capture: true });
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    },
  };
  return dispatcher;
}
