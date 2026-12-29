/**
 * Pure helpers to read StyleSpec Statuses from StatusStore and build live CSS variables / rules
 * for Panel theme colors, D&D ghost colors, Monaco TextEditor theme/decorations, and Highlighter marks.
 * Mirrors original ThinktankWebCC (`src/index.css` & `src/utils/panelTheme.ts`).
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

type Rgb = [number, number, number];

const WHITE_RGB = '255 255 255';
const BLACK_RGB = '0 0 0';
const RIBBON_SOFT_RATIO = 0.8;
const MIN_WHITE_CONTRAST = 3;

export function parseHexColor(value: string | undefined): Rgb | null {
  if (!value) return null;
  const m = /^#([0-9a-f]{3,8})$/i.exec(value.trim());
  if (!m) return null;
  const h = m[1];
  if (h.length === 3 || h.length === 4) {
    return [0, 1, 2].map((i) => parseInt(h[i] + h[i], 16)) as Rgb;
  }
  if (h.length === 6 || h.length === 8) {
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;
  }
  return null;
}

function relativeLuminance([r, g, b]: Rgb): number {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function readableTextRgb(bg: Rgb): string {
  const l = relativeLuminance(bg);
  const whiteContrast = 1.05 / (l + 0.05);
  const blackContrast = (l + 0.05) / 0.05;
  return whiteContrast >= MIN_WHITE_CONTRAST || whiteContrast >= blackContrast ? WHITE_RGB : BLACK_RGB;
}

export function isDarkHexColor(hex: string | undefined): boolean {
  const rgb = parseHexColor(hex);
  if (!rgb) return false;
  return relativeLuminance(rgb) < 0.35;
}

function computeRibbonTextRgb(
  baseHex: string | undefined,
  contentBgHex: string | undefined,
): { ribbon: string; soft: string } | null {
  const base = parseHexColor(baseHex);
  if (!base) return null;
  const contentBg = parseHexColor(contentBgHex) ?? ([255, 255, 255] as Rgb);
  const soft = base.map((c, i) => c * RIBBON_SOFT_RATIO + contentBg[i] * (1 - RIBBON_SOFT_RATIO)) as Rgb;
  return { ribbon: readableTextRgb(base), soft: readableTextRgb(soft) };
}

export function styleSpecToCssDeclarations(spec: StyleSpec, importantColor = false): string {
  const decls: string[] = [];
  const fg = colorToCss(spec.foreground);
  const bg = colorToCss(spec.background);
  if (fg) decls.push(`color: ${fg}${importantColor ? ' !important' : ''}`);
  if (bg) decls.push(`background-color: ${bg}${importantColor ? ' !important' : ''}`);

  const attrs = new Set<StyleAttribute>(spec.attributes);
  if (attrs.has('bold')) decls.push(`font-weight: 700${importantColor ? ' !important' : ''}`);
  if (attrs.has('italic')) decls.push(`font-style: italic${importantColor ? ' !important' : ''}`);
  const decos: string[] = [];
  if (attrs.has('underline')) decos.push('underline');
  if (attrs.has('strikethrough')) decos.push('line-through');
  if (decos.length > 0) decls.push(`text-decoration: ${decos.join(' ')}${importantColor ? ' !important' : ''}`);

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

export interface EditorThemePalette {
  readonly foreground: string;
  readonly background: string;
  readonly selectionBackground: string;
  readonly occurrenceBackground: string;
  readonly foldingHeaderBackground: string;
  readonly isDark: boolean;
}

export function getEditorThemePalette(store: StatusStore): EditorThemePalette {
  const textSpec = getStyle(store, 'TextEditor.Text.Style');
  const selSpec = getStyle(store, 'TextEditor.Selection.Theme');
  const occSpec = getStyle(store, 'TextEditor.Occurrence.Theme');
  const foldSpec = getStyle(store, 'TextEditor.FoldingHeader.Theme');

  const foreground = colorToHexInput(textSpec.foreground, '#1e1e1e');
  const background = colorToHexInput(textSpec.background, '#f5f5f5');
  const selectionBackground = colorToCss(selSpec.foreground) ?? '#cba8ff';
  const occurrenceBackground = colorToCss(occSpec.foreground) ?? '#ccffdd';
  const foldingHeaderBackground = colorToCss(foldSpec.foreground) ?? '#ffddff';

  return {
    foreground,
    background,
    selectionBackground,
    occurrenceBackground,
    foldingHeaderBackground,
    isDark: isDarkHexColor(background),
  };
}

/**
 * Generate a lightweight stylesheet string reflecting current StyleSpec Statuses
 * (panel themes, on-ribbon contrast RGB, border/ghost accents, editor heading/comment/bullet/indent/link/emphasis/highlighter styles).
 */
export function buildDynamicThemeCss(store: StatusStore): string {
  const rootVars: string[] = [];
  const pushVar = (name: string, val: string | undefined) => {
    if (val) rootVars.push(`  ${name}: ${val};`);
  };

  const panelDefs: readonly { statusId: string; prefix: string; vtabAlias?: string }[] = [
    { statusId: 'Thinktank.Theme', prefix: 'thinktank', vtabAlias: '--tt-vtab-thinktank' },
    { statusId: 'Seeds.Theme', prefix: 'seeds', vtabAlias: '--tt-vtab-seeds' },
    { statusId: 'Working.Theme', prefix: 'working', vtabAlias: '--tt-vtab-working' },
    { statusId: 'Harvest.Theme', prefix: 'harvest', vtabAlias: '--tt-vtab-harvest' },
    { statusId: 'ToolBar.Theme', prefix: 'toolbar', vtabAlias: '--tt-toolbar-theme' },
  ];

  for (const { statusId, prefix, vtabAlias } of panelDefs) {
    const spec = getStyle(store, statusId);
    const fg = colorToCss(spec.foreground);
    const bg = colorToCss(spec.background);
    pushVar(`--${prefix}-base`, fg);
    pushVar(`--${prefix}-content-bg`, bg);
    if (vtabAlias) pushVar(vtabAlias, fg);

    if (prefix !== 'toolbar') {
      const textRgb = computeRibbonTextRgb(fg, bg);
      if (textRgb) {
        pushVar(`--${prefix}-on-ribbon-rgb`, textRgb.ribbon);
        pushVar(`--${prefix}-on-ribbon-soft-rgb`, textRgb.soft);
      }
    }
  }

  const focusingBorder = colorToCss(getStyle(store, 'FocusingBorder.Theme').foreground);
  pushVar('--focusing-border', focusingBorder);
  pushVar('--tt-focus-border', focusingBorder);

  const ddAdded = colorToCss(getStyle(store, 'DDGhost.Added.Theme').foreground);
  const ddDivided = colorToCss(getStyle(store, 'DDGhost.Divided.Theme').foreground);
  const ddReplaced = colorToCss(getStyle(store, 'DDGhost.Replaced.Theme').foreground);
  pushVar('--ddghost-added', ddAdded);
  pushVar('--ddghost-divided', ddDivided);
  pushVar('--ddghost-replaced', ddReplaced);
  pushVar('--tt-ddghost-added', ddAdded);
  pushVar('--tt-ddghost-divided', ddDivided);
  pushVar('--tt-ddghost-replaced', ddReplaced);

  const editorPalette = getEditorThemePalette(store);
  pushVar('--tt-editor-fg', editorPalette.foreground);
  pushVar('--tt-editor-bg', editorPalette.background);
  pushVar('--tt-folding-header-bg', editorPalette.foldingHeaderBackground);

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
    if (decl) rules.push(`.pscc-ed-comment-${i}, .pscc-ed-comment-${i} * { ${decl}; }`);
  }

  // Bullet styles 1..9
  for (let i = 1; i <= 9; i++) {
    const decl = styleSpecToCssDeclarations(getStyle(store, `TextEditor.Bullet.Style${i}`), true);
    if (decl) rules.push(`.pscc-ed-bullet-${i}, .pscc-ed-bullet-${i} * { ${decl}; }`);
  }

  // Indent styles 1..6
  for (let i = 1; i <= 6; i++) {
    const decl = styleSpecToCssDeclarations(getStyle(store, `TextEditor.Indent.Style${i}`), true);
    if (decl) rules.push(`.pscc-ed-indent-${i}, .pscc-ed-indent-${i} * { ${decl}; }`);
  }

  // Highlighter styles 1..6 (shared by Monaco Editor & ThinkListPanel!)
  for (let i = 1; i <= 6; i++) {
    const spec = getStyle(store, `TextEditor.Highlighter.Style${i}`);
    const decl = styleSpecToCssDeclarations(spec, true);
    if (decl) {
      const fgFallback = !spec.foreground && spec.background ? '; color: #1e1e1e !important' : '';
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

  // Collapsed heading row background (TextEditor.FoldingHeader.Theme)
  rules.push('.pscc-ed-folding-header { background-color: var(--tt-folding-header-bg); }');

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
