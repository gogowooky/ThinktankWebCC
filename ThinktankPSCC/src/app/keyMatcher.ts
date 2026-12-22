import { matchesFocusCondition, MODIFIER_ORDER } from '../keybindings/parser.ts';
import type { KeyBinding } from '../keybindings/types.ts';
import type { KeyFocusState } from '../store/focusMemory.ts';

export interface KeyInputLike {
  readonly key: string;
  readonly ctrlKey?: boolean;
  readonly altKey?: boolean;
  readonly shiftKey?: boolean;
  readonly metaKey?: boolean;
}

const KEY_NAME_MAP: Readonly<Record<string, string>> = {
  ' ': 'space',
  esc: 'escape',
  arrowup: 'arrowup',
  arrowdown: 'arrowdown',
  arrowleft: 'arrowleft',
  arrowright: 'arrowright',
  backspace: 'backspace',
  delete: 'delete',
  enter: 'enter',
  tab: 'tab',
  escape: 'escape',
};

const MODIFIER_ONLY_KEYS = new Set(['control', 'shift', 'alt', 'meta']);

/** Normalize a DOM KeyboardEvent-like object into PSCC's canonical key string (e.g. `alt+shift+arrowup`). */
export function normalizeKeyInput(input: KeyInputLike): string | null {
  const rawKey = input.key;
  if (!rawKey) return null;
  const lower = rawKey.toLowerCase();
  if (MODIFIER_ONLY_KEYS.has(lower)) return null;

  const mods: string[] = [];
  if (input.ctrlKey) mods.push('ctrl');
  if (input.altKey) mods.push('alt');
  if (input.shiftKey) mods.push('shift');
  if (input.metaKey) mods.push('meta');

  const orderedMods = MODIFIER_ORDER.filter((m) => mods.includes(m));
  const keyName = KEY_NAME_MAP[lower] ?? lower;
  return [...orderedMods, keyName].join('+');
}

function specificityScore(binding: KeyBinding): number {
  let score = 0;
  if (binding.focus.panel !== '*') score += binding.focus.panel.includes('*') ? 1 : 2;
  if (binding.focus.subPanel !== '*') score += binding.focus.subPanel.includes('*') ? 1 : 2;
  if (binding.focus.uiComponent !== '*') score += binding.focus.uiComponent.includes('*') ? 1 : 2;
  return score;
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
): KeyBinding | null {
  const requiredMode = exMode === 'None' ? '' : exMode;
  let best: KeyBinding | null = null;
  let bestScore = -1;

  for (const b of bindings) {
    if (b.keySpec.mode !== requiredMode) continue;
    if (b.keySpec.key !== normalizedKey) continue;
    if (!matchesFocusCondition(b.focus, focus)) continue;
    const score = specificityScore(b);
    if (score > bestScore) {
      best = b;
      bestScore = score;
    }
  }

  return best;
}
