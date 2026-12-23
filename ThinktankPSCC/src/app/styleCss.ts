/**
 * Pure helpers to read StyleSpec Statuses from StatusStore and build live CSS variables / rules
 * for Panel theme colors, D&D ghost colors, Monaco TextEditor decorations, and Highlighter marks.
 */

import { formatColorValue } from '../registry/style.ts';
import type { ColorValue, StyleAttribute, StyleSpec } from '../registry/types.ts';
import type { StatusStore } from '../store/statusStore.ts';

export function colorToCss(color: ColorValue | undefined): string | undefined {
  if (!color) return undefined;
  if (color.kind === 'transparent') return 'transparent';
  if (color.kind === 'var') return `var(${color.token})`;
  return color.hex;
}

export function colorToHexInput(color: ColorValue | undefined, fallback = '#000000'): string {
  if (!color || color.kind !== 'color') return fallback;
  return color.hex.slice(0, 7);
}

export function styleSpecToCssDeclarations(spec: StyleSpec, importantColor = false): string {
  const decls: string[] = [];
  const fg = colorToCss(spec.foreground);
  const bg = colorToCss(spec.background);
  if (fg) decls.push(`color: ${fg}${importantColor ? ' !important' : ''}`);
  if (bg) decls.push(`background-color: ${bg}`);

  const attrs = new Set<StyleAttribute>(spec.attributes);
  if (attrs.has('bold')) decls.push('font-weight: 700');
  if (attrs.has('italic')) decls.push('font-style: italic');
  const decos: string[] = [];
  if (attrs.has('underline')) decos.push('underline');
  if (attrs.has('strikethrough')) decos.push('line-through');
  if (decos.length > 0) decls.push(`text-decoration: ${decos.join(' ')}`);

  return decls.join('; ');
}

export function styleSpecToReactStyle(spec: StyleSpec): Record<string, string | number> {
  const style: Record<string, string | number> = {};
  const fg = colorToCss(spec.foreground);
  const bg = colorToCss(spec.background);
  if (fg) style.color = fg;
  if (bg) style.backgroundColor = bg;
  const attrs = new Set<StyleAttribute>(spec.attributes);
  if (attrs.has('bold')) style.fontWeight = 700;
  if (attrs.has('italic')) style.fontStyle = 'italic';
  const decos: string[] = [];
  if (attrs.has('underline')) decos.push('underline');
  if (attrs.has('strikethrough')) decos.push('line-through');
  if (decos.length > 0) style.textDecoration = decos.join(' ');
  return style;
}

function getStyle(store: StatusStore, id: string): StyleSpec {
  const v = store.get(id);
  if (v && typeof v === 'object' && 'attributes' in v) {
    return v as StyleSpec;
  }
  return { attributes: [] };
}

/**
 * Generate a lightweight stylesheet string reflecting current StyleSpec Statuses
 * (panel themes, border/ghost accents, editor heading/comment/bullet/indent/link/emphasis/highlighter styles).
 */
export function buildDynamicThemeCss(store: StatusStore): string {
  const rootVars: string[] = [];
  const setVar = (name: string, id: string, field: 'foreground' | 'background' = 'foreground') => {
    const spec = getStyle(store, id);
    const css = colorToCss(spec[field]);
    if (css) rootVars.push(`  ${name}: ${css};`);
  };

  setVar('--tt-vtab-thinktank', 'Thinktank.Theme');
  setVar('--tt-vtab-seeds', 'Seeds.Theme');
  setVar('--tt-vtab-working', 'Working.Theme');
  setVar('--tt-vtab-harvest', 'Harvest.Theme');
  setVar('--tt-toolbar-theme', 'ToolBar.Theme');
  setVar('--tt-focus-border', 'FocusingBorder.Theme');
  setVar('--tt-ddghost-added', 'DDGhost.Added.Theme');
  setVar('--tt-ddghost-divided', 'DDGhost.Divided.Theme');
  setVar('--tt-ddghost-replaced', 'DDGhost.Replaced.Theme');

  const rules: string[] = [];
  if (rootVars.length > 0) {
    rules.push(`:root {\n${rootVars.join('\n')}\n}`);
  }

  // Heading styles 1..6
  for (let i = 1; i <= 6; i++) {
    const decl = styleSpecToCssDeclarations(getStyle(store, `TextEditor.Heading.Style${i}`), true);
    if (decl) rules.push(`.pscc-ed-h${i} { ${decl}; }`);
  }

  // Comment styles 1..6
  for (let i = 1; i <= 6; i++) {
    const decl = styleSpecToCssDeclarations(getStyle(store, `TextEditor.Comment.Style${i}`), true);
    if (decl) rules.push(`.pscc-ed-comment-${i} { ${decl}; }`);
  }

  // Bullet styles 1..9
  for (let i = 1; i <= 9; i++) {
    const decl = styleSpecToCssDeclarations(getStyle(store, `TextEditor.Bullet.Style${i}`), true);
    if (decl) rules.push(`.pscc-ed-bullet-${i} { ${decl}; }`);
  }

  // Indent styles 1..6
  for (let i = 1; i <= 6; i++) {
    const decl = styleSpecToCssDeclarations(getStyle(store, `TextEditor.Indent.Style${i}`), true);
    if (decl) rules.push(`.pscc-ed-indent-${i} { ${decl}; }`);
  }

  // Highlighter styles 1..6 (shared by Monaco Editor & ThinkListPanel!)
  for (let i = 1; i <= 6; i++) {
    const spec = getStyle(store, `TextEditor.Highlighter.Style${i}`);
    const decl = styleSpecToCssDeclarations(spec, true);
    if (decl) {
      const fgFallback = !spec.foreground && spec.background ? '; color: #151821 !important' : '';
      rules.push(`.pscc-ed-hl-${i}, .pscc-hl-${i} { ${decl}${fgFallback}; border-radius: 2px; }`);
    }
  }

  // Inline emphasis & links
  const simpleBindings: [string, string][] = [
    ['.pscc-ed-bold', 'TextEditor.Bold.Style'],
    ['.pscc-ed-italic', 'TextEditor.Italic.Style'],
    ['.pscc-ed-underline', 'TextEditor.Underline.Style'],
    ['.pscc-ed-strike', 'TextEditor.Strikethrough.Style'],
    ['.pscc-ed-url', 'TextEditor.Url.Style'],
    ['.pscc-ed-filepath', 'TextEditor.Filepath.Style'],
    ['.pscc-ed-tag', 'TextEditor.Tag.Style'],
  ];
  for (const [selector, statusId] of simpleBindings) {
    const decl = styleSpecToCssDeclarations(getStyle(store, statusId), true);
    if (decl) rules.push(`${selector} { ${decl}; }`);
  }

  return rules.join('\n');
}

export function formatStatusDisplayValue(val: unknown): string {
  if (val && typeof val === 'object' && 'attributes' in val) {
    const spec = val as StyleSpec;
    const parts: string[] = [];
    if (spec.foreground) parts.push(`fg=${formatColorValue(spec.foreground)}`);
    if (spec.background) parts.push(`bg=${formatColorValue(spec.background)}`);
    if (spec.attributes.length > 0) parts.push(`attrs=${spec.attributes.join('|')}`);
    return parts.length > 0 ? parts.join(';') : 'inherit';
  }
  return String(val ?? '');
}
