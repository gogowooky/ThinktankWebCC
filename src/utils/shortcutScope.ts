import type { KeyFocus } from './keyFocus';
import { canonicalPanelPrefix } from './panelNames';

export interface ShortcutScope {
  kfpanel: string;
  kfsubpanel: string;
  kfuicomp: string;
}

export const globalScope: ShortcutScope = { kfpanel: '*', kfsubpanel: '*', kfuicomp: '*' };
export const editorScope: ShortcutScope = { ...globalScope, kfuicomp: 'TextEditor' };

/** Read the scopes used by the old defaults the same way as their six-column replacements. */
export function legacyShortcutScope(focus: string): ShortcutScope {
  const name = canonicalPanelPrefix(focus);
  switch (name.toLowerCase()) {
    case '': case '*': return globalScope;
    case '*texteditor': return editorScope;
    case '*filter': return { ...globalScope, kfpanel: 'Thinktank|Seeds', kfsubpanel: 'Filer' };
    case '*chat': return { ...globalScope, kfpanel: 'Thinktank|Seeds|Harvest|WorkingSetting', kfsubpanel: 'AIChat' };
    case 'thinktank.filter': return { ...globalScope, kfpanel: 'Thinktank', kfsubpanel: 'Filer' };
    case 'seeds.filter': return { ...globalScope, kfpanel: 'Seeds', kfsubpanel: 'Filer' };
    case 'working*': return { ...globalScope, kfpanel: 'Working*' };
    case 'toolbar*': return { ...globalScope, kfpanel: 'ToolBar' };
    case 'toolbar.search': return { ...globalScope, kfpanel: 'ToolBar', kfsubpanel: 'Search' };
    case 'toolbar.highlighter': return { ...globalScope, kfpanel: 'ToolBar', kfsubpanel: 'Highlighter' };
    // Some custom patterns refer to the old media/view name, which cannot be
    // recovered from a pane title. Preserve their matcher across Save and Load.
    default: return { ...globalScope, kfpanel: 'focus:' + name };
  }
}

function matches(pattern: string, value: string, legacy = false): boolean {
  if (pattern === '*') return true;
  const p = pattern.toLowerCase();
  const v = value.toLowerCase();
  if (p.endsWith('*')) return v.startsWith(p.slice(0, -1));
  if (p.startsWith('*')) return v.endsWith(p.slice(1));
  return p === v || (legacy && v.endsWith('.' + p));
}

export function matchesShortcutScope(scope: ShortcutScope, focus: KeyFocus, legacyFocus: string): boolean {
  const panel = scope.kfpanel;
  const panelMatches = panel.startsWith('focus:')
    ? matches(panel.slice(6), legacyFocus, true)
    : panel.split('|').some(p => matches(p.trim(), focus.Panel));
  return panelMatches && matches(scope.kfsubpanel, focus.SubPanel) && matches(scope.kfuicomp, focus.UIComponent);
}

export function isFocusSpecific(s: ShortcutScope): boolean {
  return s.kfpanel !== '*' || s.kfsubpanel !== '*' || s.kfuicomp !== '*';
}
