import { matchesFocusCondition, MODIFIER_ORDER } from '../keybindings/parser.ts';
import type { KeyBinding } from '../keybindings/types.ts';
import type { KeyFocusState } from '../store/focusMemory.ts';

export interface KeyInputLike {
  readonly key: string;
  readonly code?: string;
  readonly ctrlKey?: boolean;
  readonly altKey?: boolean;
  readonly shiftKey?: boolean;
  readonly metaKey?: boolean;
  readonly repeat?: boolean;
}

const KEY_NAME_MAP: Readonly<Record<string, string>> = {
  ' ': 'space',
  esc: 'escape',
  arrowup: 'arrowup',
  arrowdown: 'arrowdown',
  arrowleft: 'arrowleft',
  arrowright: 'arrowright',
  pageup: 'pageup',
  pagedown: 'pagedown',
  home: 'home',
  end: 'end',
  backspace: 'backspace',
  delete: 'delete',
  enter: 'enter',
  tab: 'tab',
  escape: 'escape',
};

const CODE_KEY_MAP: Readonly<Record<string, string>> = {
  Enter: 'enter',
  NumpadEnter: 'enter',
  Escape: 'escape',
  Space: 'space',
  Tab: 'tab',
  Backspace: 'backspace',
  Delete: 'delete',
  Home: 'home',
  End: 'end',
  PageUp: 'pageup',
  PageDown: 'pagedown',
  ArrowUp: 'arrowup',
  ArrowDown: 'arrowdown',
  ArrowLeft: 'arrowleft',
  ArrowRight: 'arrowright',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  Backquote: '`',
};

const MODIFIER_ONLY_KEYS = new Set(['control', 'shift', 'alt', 'meta']);
const IME_NON_CHAR_KEYS = new Set(['process', 'unidentified', 'dead']);

const JIS_SHIFTED_DIGIT_MAP: Readonly<Record<string, string>> = {
  Digit1: '!',
  Digit2: '"',
  Digit3: '#',
  Digit4: '$',
  Digit5: '%',
  Digit6: '&',
  Digit7: "'",
  Digit8: '(',
  Digit9: ')',
};

function keyNameFromCode(code: string | undefined, shiftKey = false): string | null {
  if (!code) return null;
  if (/^Key([A-Z])$/.test(code)) return code.slice(3).toLowerCase();
  if (/^Digit([0-9])$/.test(code)) {
    if (shiftKey && JIS_SHIFTED_DIGIT_MAP[code]) return JIS_SHIFTED_DIGIT_MAP[code];
    return code.slice(5);
  }
  if (/^F([1-9]|1[0-2])$/.test(code)) return code.toLowerCase();
  return CODE_KEY_MAP[code] ?? null;
}

/** Normalize a DOM KeyboardEvent-like object into PSCC's canonical key string (e.g. `alt+shift+arrowup`). */
export function normalizeKeyInput(input: KeyInputLike): string | null {
  const rawKey = input.key;
  if (!rawKey && !input.code) return null;
  let lower = (rawKey ?? '').toLowerCase();
  if (MODIFIER_ONLY_KEYS.has(lower)) return null;

  // On Windows Japanese IME (key === 'Process', keyCode === 229) or macOS Option-composed chars
  // (e.g. Option+A -> 'å'), recover the physical key from KeyboardEvent.code when a modifier is held.
  const hasShortcutMod = Boolean(input.ctrlKey || input.altKey || input.metaKey);
  const isNonAsciiSingle = lower.length === 1 && lower.charCodeAt(0) > 0x7f;
  if (IME_NON_CHAR_KEYS.has(lower) || (hasShortcutMod && isNonAsciiSingle)) {
    const fromCode = keyNameFromCode(input.code, Boolean(input.shiftKey));
    if (fromCode) {
      lower = fromCode;
    } else if (IME_NON_CHAR_KEYS.has(lower)) {
      return null;
    }
  }

  const mods: string[] = [];
  if (input.ctrlKey) mods.push('ctrl');
  if (input.altKey) mods.push('alt');
  if (input.shiftKey) mods.push('shift');
  if (input.metaKey) mods.push('meta');

  const orderedMods = MODIFIER_ORDER.filter((m) => mods.includes(m));
  const keyName = KEY_NAME_MAP[lower] ?? lower;
  return [...orderedMods, keyName].join('+');
}

export interface ModifierInputLike {
  readonly ctrlKey?: boolean;
  readonly altKey?: boolean;
  readonly shiftKey?: boolean;
  readonly metaKey?: boolean;
}

/** Normalize a mouse event (`click` -> `left1`, `dblclick` -> `left2`, `contextmenu` -> `right1`) with modifiers. */
export function normalizeMouseInput(
  type: 'click' | 'dblclick' | 'contextmenu',
  mods: ModifierInputLike = {},
): string {
  const keyPart = type === 'dblclick' ? 'left2' : type === 'contextmenu' ? 'right1' : 'left1';
  const active: string[] = [];
  if (mods.ctrlKey) active.push('ctrl');
  if (mods.altKey) active.push('alt');
  if (mods.shiftKey) active.push('shift');
  if (mods.metaKey) active.push('meta');
  const ordered = MODIFIER_ORDER.filter((m) => active.includes(m));
  return [...ordered, keyPart].join('+');
}

/** Normalize a drag pseudo-key (`LocalFileDrag`, `ThinkFileDrag`) with modifiers (e.g. `alt+localfiledrag`). */
export function normalizeDragInput(dragType: string, mods: ModifierInputLike = {}): string {
  const keyPart = dragType.trim().toLowerCase();
  const active: string[] = [];
  if (mods.ctrlKey) active.push('ctrl');
  if (mods.altKey) active.push('alt');
  if (mods.shiftKey) active.push('shift');
  if (mods.metaKey) active.push('meta');
  const ordered = MODIFIER_ORDER.filter((m) => active.includes(m));
  return [...ordered, keyPart].join('+');
}

function specificityScore(binding: KeyBinding): number {
  let score = 0;
  if (binding.focus.panel !== '*') score += binding.focus.panel.includes('*') ? 1 : 2;
  if (binding.focus.subPanel !== '*') score += binding.focus.subPanel.includes('*') ? 1 : 2;
  if (binding.focus.uiComponent !== '*') score += binding.focus.uiComponent.includes('*') ? 1 : 2;
  return score;
}

/**
 * Merge ExMode entry modifier keys into a binding key string (matching TTShortcutManager._mergeExModeKey).
 * Example: mergeExModeKey("shift+z", "alt") -> "alt+shift+z".
 */
export function mergeExModeKey(shortcutKey: string, exModeMods: string): string {
  const parts = shortcutKey.split('+').filter(Boolean);
  const addMods = exModeMods
    .toLowerCase()
    .split('+')
    .filter((p) => (MODIFIER_ORDER as readonly string[]).includes(p));
  const allMods = MODIFIER_ORDER.filter((m) => parts.includes(m) || addMods.includes(m));
  const nonMods = parts.filter((p) => !(MODIFIER_ORDER as readonly string[]).includes(p));
  return [...allMods, ...nonMods].join('+');
}

function collectMatches(
  bindings: readonly KeyBinding[],
  focus: KeyFocusState,
  requiredModeLower: string,
  targetKey: string,
  exModeMods: string,
): KeyBinding[] {
  const matched: Array<{ binding: KeyBinding; score: number; index: number }> = [];

  for (let i = 0; i < bindings.length; i++) {
    const b = bindings[i];
    if (b.keySpec.mode.toLowerCase() !== requiredModeLower) continue;
    if (!matchesFocusCondition(b.focus, focus)) continue;

    let keyMatches = b.keySpec.key === targetKey;
    if (!keyMatches && requiredModeLower && exModeMods && exModeMods !== '-') {
      keyMatches = mergeExModeKey(b.keySpec.key, exModeMods) === targetKey;
    }
    if (!keyMatches) continue;

    matched.push({ binding: b, score: specificityScore(b), index: i });
  }

  matched.sort((a, b) => b.score - a.score || a.index - b.index);
  return matched.map((m) => m.binding);
}

/**
 * Return all matching KeyBindings for `(focus, exMode, normalizedKey)` ordered by specificity descending.
 * Matches canonical TTShortcutManager behavior:
 * - When inside an ExMode (`ExApp` / `ExOpt` / `ExDate`), merges `exModeModKey` (default `alt`) into
 *   binding keys so holding the entry modifier matches `[ExMode] <key>` and `[ExMode] Shift+<key>`.
 * - Also allows direct match without the entry modifier when the key is dispatched directly.
 * - Preserves all matching candidates so fallthrough actions (e.g. Config.SectionMove with 0 sections ->
 *   WorkingPanel.Pane.Move) work just like canonical TTShortcutManager.
 */
export function matchKeyBindings(
  bindings: readonly KeyBinding[],
  focus: KeyFocusState,
  exMode: string,
  normalizedKey: string,
  exModeModKey = 'alt',
): KeyBinding[] {
  const requiredModeLower = exMode === 'None' ? '' : exMode.toLowerCase();
  const effectiveMods = requiredModeLower ? (exModeModKey || 'alt') : '';
  const direct = collectMatches(bindings, focus, requiredModeLower, normalizedKey, effectiveMods);
  if (direct.length > 0) return direct;

  // Fallback: if ExMode entry modifier is held (e.g. alt+...) and no merged match was found,
  // try stripping the entry modifier(s).
  if (requiredModeLower && effectiveMods && effectiveMods !== '-') {
    const modParts = new Set(
      effectiveMods
        .toLowerCase()
        .split('+')
        .filter((p) => (MODIFIER_ORDER as readonly string[]).includes(p)),
    );
    const stripped = normalizedKey
      .split('+')
      .filter((part) => !modParts.has(part))
      .join('+');
    if (stripped && stripped !== normalizedKey) {
      return collectMatches(bindings, focus, requiredModeLower, stripped, '');
    }
  }

  return [];
}

/**
 * Find the best matching KeyBinding for `(focus, exMode, normalizedKey)`.
 * More specific focus conditions take precedence over wildcard (`*`) bindings.
 */
export function matchKeyBinding(
  bindings: readonly KeyBinding[],
  focus: KeyFocusState,
  exMode: string,
  normalizedKey: string,
  exModeModKey = 'alt',
): KeyBinding | null {
  return matchKeyBindings(bindings, focus, exMode, normalizedKey, exModeModKey)[0] ?? null;
}
