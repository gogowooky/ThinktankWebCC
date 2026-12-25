import { STYLE_ATTRIBUTES, type ColorValue, type StyleAttribute, type StyleSpec } from './types.ts';

export class StyleParseError extends Error {
  readonly input: string;

  constructor(input: string, reason: string) {
    super(`Invalid style/color "${input}": ${reason}`);
    this.name = 'StyleParseError';
    this.input = input;
  }
}

/** Standard CSS Color Module Level 4 named colors (lowercase -> #rrggbb). */
export const CSS_NAMED_COLORS: Readonly<Record<string, string>> = {
  aliceblue: '#f0f8ff',
  antiquewhite: '#faebd7',
  aqua: '#00ffff',
  aquamarine: '#7fffd4',
  azure: '#f0ffff',
  beige: '#f5f5dc',
  bisque: '#ffe4c4',
  black: '#000000',
  blanchedalmond: '#ffebcd',
  blue: '#0000ff',
  blueviolet: '#8a2be2',
  brown: '#a52a2a',
  burlywood: '#deb887',
  cadetblue: '#5f9ea0',
  chartreuse: '#7fff00',
  chocolate: '#d2691e',
  coral: '#ff7f50',
  cornflowerblue: '#6495ed',
  cornsilk: '#fff8dc',
  crimson: '#dc143c',
  cyan: '#00ffff',
  darkblue: '#00008b',
  darkcyan: '#008b8b',
  darkgoldenrod: '#b8860b',
  darkgray: '#a9a9a9',
  darkgreen: '#006400',
  darkgrey: '#a9a9a9',
  darkkhaki: '#bdb76b',
  darkmagenta: '#8b008b',
  darkolivegreen: '#556b2f',
  darkorange: '#ff8c00',
  darkorchid: '#9932cc',
  darkred: '#8b0000',
  darksalmon: '#e9967a',
  darkseagreen: '#8fbc8f',
  darkslateblue: '#483d8b',
  darkslategray: '#2f4f4f',
  darkslategrey: '#2f4f4f',
  darkturquoise: '#00ced1',
  darkviolet: '#9400d3',
  deeppink: '#ff1493',
  deepskyblue: '#00bfff',
  dimgray: '#696969',
  dimgrey: '#696969',
  dodgerblue: '#1e90ff',
  firebrick: '#b22222',
  floralwhite: '#fffaf0',
  forestgreen: '#228b22',
  fuchsia: '#ff00ff',
  gainsboro: '#dcdcdc',
  ghostwhite: '#f8f8ff',
  gold: '#ffd700',
  goldenrod: '#daa520',
  gray: '#808080',
  green: '#008000',
  greenyellow: '#adff2f',
  grey: '#808080',
  honeydew: '#f0fff0',
  hotpink: '#ff69b4',
  indianred: '#cd5c5c',
  indigo: '#4b0082',
  ivory: '#fffff0',
  khaki: '#f0e68c',
  lavender: '#e6e6fa',
  lavenderblush: '#fff0f5',
  lawngreen: '#7cfc00',
  lemonchiffon: '#fffacd',
  lightblue: '#add8e6',
  lightcoral: '#f08080',
  lightcyan: '#e0ffff',
  lightgoldenrodyellow: '#fafad2',
  lightgray: '#d3d3d3',
  lightgreen: '#90ee90',
  lightgrey: '#d3d3d3',
  lightpink: '#ffb6c1',
  lightsalmon: '#ffa07a',
  lightseagreen: '#20b2aa',
  lightskyblue: '#87cefa',
  lightslategray: '#778899',
  lightslategrey: '#778899',
  lightsteelblue: '#b0c4de',
  lightyellow: '#ffffe0',
  lime: '#00ff00',
  limegreen: '#32cd32',
  linen: '#faf0e6',
  magenta: '#ff00ff',
  maroon: '#800000',
  mediumaquamarine: '#66cdaa',
  mediumblue: '#0000cd',
  mediumorchid: '#ba55d3',
  mediumpurple: '#9370db',
  mediumseagreen: '#3cb371',
  mediumslateblue: '#7b68ee',
  mediumspringgreen: '#00fa9a',
  mediumturquoise: '#48d1cc',
  mediumvioletred: '#c71585',
  midnightblue: '#191970',
  mintcream: '#f5fffa',
  mistyrose: '#ffe4e1',
  moccasin: '#ffe4b5',
  navajowhite: '#ffdead',
  navy: '#000080',
  oldlace: '#fdf5e6',
  olive: '#808000',
  olivedrab: '#6b8e23',
  orange: '#ffa500',
  orangered: '#ff4500',
  orchid: '#da70d6',
  palegoldenrod: '#eee8aa',
  palegreen: '#98fb98',
  paleturquoise: '#afeeee',
  palevioletred: '#db7093',
  papayawhip: '#ffefd5',
  peachpuff: '#ffdab9',
  peru: '#cd853f',
  pink: '#ffc0cb',
  plum: '#dda0dd',
  powderblue: '#b0e0e6',
  purple: '#800080',
  rebeccapurple: '#663399',
  red: '#ff0000',
  rosybrown: '#bc8f8f',
  royalblue: '#4169e1',
  saddlebrown: '#8b4513',
  salmon: '#fa8072',
  sandybrown: '#f4a460',
  seagreen: '#2e8b57',
  seashell: '#fff5ee',
  sienna: '#a0522d',
  silver: '#c0c0c0',
  skyblue: '#87ceeb',
  slateblue: '#6a5acd',
  slategray: '#708090',
  slategrey: '#708090',
  snow: '#fffafa',
  springgreen: '#00ff7f',
  steelblue: '#4682b4',
  tan: '#d2b48c',
  teal: '#008080',
  thistle: '#d8bfd8',
  tomato: '#ff6347',
  turquoise: '#40e0d0',
  violet: '#ee82ee',
  wheat: '#f5deb3',
  white: '#ffffff',
  whitesmoke: '#f5f5f5',
  yellow: '#ffff00',
  yellowgreen: '#9acd32',
};

const VALID_ATTR_SET = new Set<string>(STYLE_ATTRIBUTES);
const ALLOWED_STYLE_KEYS = new Set(['foreground', 'background', 'attributes']);

function toByteHex(n: number): string {
  const clamped = Math.max(0, Math.min(255, Math.round(n)));
  return clamped.toString(16).padStart(2, '0');
}

function parseAlphaToken(raw: string, input: string): number {
  const trimmed = raw.trim();
  if (trimmed.endsWith('%')) {
    const pct = Number(trimmed.slice(0, -1));
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
      throw new StyleParseError(input, `alpha percentage out of range: "${trimmed}"`);
    }
    return pct / 100;
  }
  const val = Number(trimmed);
  if (!Number.isFinite(val) || val < 0 || val > 1) {
    throw new StyleParseError(input, `alpha value must be between 0 and 1: "${trimmed}"`);
  }
  return val;
}

function parseRgbChannel(raw: string, input: string): number {
  const trimmed = raw.trim();
  if (trimmed.endsWith('%')) {
    const pct = Number(trimmed.slice(0, -1));
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
      throw new StyleParseError(input, `RGB percentage out of range: "${trimmed}"`);
    }
    return (pct / 100) * 255;
  }
  const val = Number(trimmed);
  if (!Number.isFinite(val) || val < 0 || val > 255) {
    throw new StyleParseError(input, `RGB channel must be between 0 and 255: "${trimmed}"`);
  }
  return val;
}

function parseHue(raw: string, input: string): number {
  const trimmed = raw.trim().toLowerCase();
  let deg: number;
  if (trimmed.endsWith('deg')) {
    deg = Number(trimmed.slice(0, -3));
  } else if (trimmed.endsWith('turn')) {
    deg = Number(trimmed.slice(0, -4)) * 360;
  } else if (trimmed.endsWith('rad')) {
    deg = (Number(trimmed.slice(0, -3)) * 180) / Math.PI;
  } else if (trimmed.endsWith('grad')) {
    deg = Number(trimmed.slice(0, -4)) * 0.9;
  } else {
    deg = Number(trimmed);
  }
  if (!Number.isFinite(deg)) {
    throw new StyleParseError(input, `invalid hue value: "${raw}"`);
  }
  return ((deg % 360) + 360) % 360;
}

function parsePercent(raw: string, label: string, input: string): number {
  const trimmed = raw.trim();
  if (!trimmed.endsWith('%')) {
    throw new StyleParseError(input, `${label} must be a percentage: "${raw}"`);
  }
  const pct = Number(trimmed.slice(0, -1));
  if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
    throw new StyleParseError(input, `${label} percentage out of range: "${raw}"`);
  }
  return pct / 100;
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r: number;
  let g: number;
  let b: number;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}

function splitFuncArgs(inner: string, input: string): { channels: string[]; alpha?: string } {
  const trimmed = inner.trim();
  if (trimmed.includes(',')) {
    const parts = trimmed.split(',').map((s) => s.trim()).filter(Boolean);
    if (parts.length === 3) return { channels: parts };
    if (parts.length === 4) return { channels: parts.slice(0, 3), alpha: parts[3] };
    throw new StyleParseError(input, `expected 3 or 4 arguments, got ${parts.length}`);
  }
  const slashParts = trimmed.split('/');
  if (slashParts.length > 2) {
    throw new StyleParseError(input, 'multiple "/" separators in color function');
  }
  const channels = slashParts[0].trim().split(/\s+/).filter(Boolean);
  if (channels.length !== 3) {
    throw new StyleParseError(input, `expected 3 color channels, got ${channels.length}`);
  }
  const alpha = slashParts[1]?.trim();
  if (slashParts.length === 2 && !alpha) {
    throw new StyleParseError(input, 'missing alpha after "/"');
  }
  return { channels, alpha };
}

function formatRgbaHex(r: number, g: number, b: number, alpha?: number): string {
  const rgbHex = `#${toByteHex(r)}${toByteHex(g)}${toByteHex(b)}`;
  if (alpha === undefined) return rgbHex;
  return `${rgbHex}${toByteHex(alpha * 255)}`;
}

/**
 * Parse a color string in any of the 5 supported forms (+ `transparent`):
 * 1. Hex: `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`
 * 2. CSS Named color: `red`, `rebeccapurple`, etc.
 * 3. `rgb(...)` / `rgba(...)`
 * 4. `hsl(...)` / `hsla(...)`
 * 5. Theme variable reference: `var(--tt-...)` (kept unresolved)
 * + `transparent` (explicitly no color; distinct from `undefined`/inherit)
 */
export function parseColorValue(input: string): ColorValue {
  if (typeof input !== 'string') {
    throw new StyleParseError(String(input), 'color must be a string');
  }
  const trimmed = input.trim();
  if (!trimmed) {
    throw new StyleParseError(input, 'empty color string');
  }
  const lower = trimmed.toLowerCase();

  // Explicit transparent
  if (lower === 'transparent') {
    return { kind: 'transparent' };
  }

  // Form 5: Theme variable reference `var(--tt-...)`
  const varMatch = /^var\(\s*(--tt-[a-z0-9-]+)\s*\)$/i.exec(trimmed);
  if (varMatch) {
    return { kind: 'var', token: varMatch[1].toLowerCase() };
  }
  if (lower.startsWith('var(')) {
    throw new StyleParseError(input, 'theme reference must use var(--tt-...) prefix');
  }

  // Form 1: Hex
  if (trimmed.startsWith('#')) {
    const hex = lower.slice(1);
    if (/^[0-9a-f]{3}$/.test(hex)) {
      const expanded = hex.split('').map((c) => c + c).join('');
      return { kind: 'color', hex: `#${expanded}` };
    }
    if (/^[0-9a-f]{4}$/.test(hex)) {
      const expanded = hex.split('').map((c) => c + c).join('');
      return { kind: 'color', hex: `#${expanded}` };
    }
    if (/^[0-9a-f]{6}$/.test(hex) || /^[0-9a-f]{8}$/.test(hex)) {
      return { kind: 'color', hex: `#${hex}` };
    }
    throw new StyleParseError(input, 'hex color must have 3, 4, 6, or 8 hex digits');
  }

  // Form 3: rgb() / rgba()
  const rgbMatch = /^rgba?\(([^)]+)\)$/i.exec(trimmed);
  if (rgbMatch) {
    const { channels, alpha } = splitFuncArgs(rgbMatch[1], input);
    const r = parseRgbChannel(channels[0], input);
    const g = parseRgbChannel(channels[1], input);
    const b = parseRgbChannel(channels[2], input);
    const a = alpha !== undefined ? parseAlphaToken(alpha, input) : undefined;
    return { kind: 'color', hex: formatRgbaHex(r, g, b, a) };
  }

  // Form 4: hsl() / hsla()
  const hslMatch = /^hsla?\(([^)]+)\)$/i.exec(trimmed);
  if (hslMatch) {
    const { channels, alpha } = splitFuncArgs(hslMatch[1], input);
    const h = parseHue(channels[0], input);
    const s = parsePercent(channels[1], 'saturation', input);
    const l = parsePercent(channels[2], 'lightness', input);
    const a = alpha !== undefined ? parseAlphaToken(alpha, input) : undefined;
    const [r, g, b] = hslToRgb(h, s, l);
    return { kind: 'color', hex: formatRgbaHex(r, g, b, a) };
  }

  // Form 2: CSS Named color
  if (Object.prototype.hasOwnProperty.call(CSS_NAMED_COLORS, lower)) {
    return { kind: 'color', hex: CSS_NAMED_COLORS[lower] };
  }

  throw new StyleParseError(input, 'unrecognized color format');
}

/**
 * Parse an optional color string where empty / `undefined` / `inherit` / `none`
 * represents unset (`undefined`, i.e., inherit), while `transparent` stays `{ kind: 'transparent' }`.
 */
export function parseOptionalColorValue(input: string | undefined | null): ColorValue | undefined {
  if (input === undefined || input === null) return undefined;
  const trimmed = input.trim();
  const lower = trimmed.toLowerCase();
  if (lower === '' || lower === 'undefined' || lower === 'inherit' || lower === 'none') {
    return undefined;
  }
  return parseColorValue(trimmed);
}

export function formatColorValue(color: ColorValue | undefined): string {
  if (!color) return 'inherit';
  if (color.kind === 'transparent') return 'transparent';
  if (color.kind === 'var') return `var(${color.token})`;
  return color.hex;
}

export function normalizeAttributes(attrs: readonly string[]): readonly StyleAttribute[] {
  const set = new Set<StyleAttribute>();
  for (const raw of attrs) {
    const attr = raw.trim().toLowerCase();
    if (!attr || attr === 'undefined' || attr === 'none') continue;
    if (!VALID_ATTR_SET.has(attr)) {
      throw new StyleParseError(raw, `attribute must be one of ${STYLE_ATTRIBUTES.join(', ')}`);
    }
    set.add(attr as StyleAttribute);
  }
  return STYLE_ATTRIBUTES.filter((a) => set.has(a));
}

export function parseAttributesString(raw: string | undefined | null): readonly StyleAttribute[] {
  if (!raw) return [];
  const trimmed = raw.trim();
  const lower = trimmed.toLowerCase();
  if (!trimmed || lower === 'undefined' || lower === 'none') return [];
  return normalizeAttributes(trimmed.split('|'));
}

/** Validate and normalize a StyleSpec object (strictly forbidding nested border/scrollbar). */
export function validateStyleSpec(input: unknown): StyleSpec {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new StyleParseError(String(input), 'StyleSpec must be an object');
  }
  const obj = input as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (!ALLOWED_STYLE_KEYS.has(key)) {
      throw new StyleParseError(
        JSON.stringify(input),
        `disallowed property "${key}" in StyleSpec (only foreground, background, attributes are allowed; borders/scrollbars must be independent Statuses)`,
      );
    }
  }

  let foreground: ColorValue | undefined;
  if (obj.foreground !== undefined) {
    foreground = validateColorValueObject(obj.foreground, 'foreground');
  }

  let background: ColorValue | undefined;
  if (obj.background !== undefined) {
    background = validateColorValueObject(obj.background, 'background');
  }

  let attributes: readonly StyleAttribute[] = [];
  if (obj.attributes !== undefined) {
    if (!Array.isArray(obj.attributes)) {
      throw new StyleParseError(String(obj.attributes), 'StyleSpec.attributes must be an array');
    }
    attributes = normalizeAttributes(obj.attributes.map(String));
  }

  return Object.freeze({
    ...(foreground !== undefined ? { foreground } : {}),
    ...(background !== undefined ? { background } : {}),
    attributes: Object.freeze([...attributes]),
  });
}

function validateColorValueObject(val: unknown, field: string): ColorValue {
  if (typeof val === 'string') {
    return parseColorValue(val);
  }
  if (!val || typeof val !== 'object') {
    throw new StyleParseError(String(val), `${field} must be a ColorValue`);
  }
  const obj = val as Record<string, unknown>;
  if (obj.kind === 'transparent') {
    return { kind: 'transparent' };
  }
  if (obj.kind === 'var' && typeof obj.token === 'string') {
    return parseColorValue(`var(${obj.token})`);
  }
  if (obj.kind === 'color' && typeof obj.hex === 'string') {
    return parseColorValue(obj.hex);
  }
  throw new StyleParseError(JSON.stringify(val), `invalid ColorValue for ${field}`);
}

/**
 * Convenience pure-data builder for StyleSpec definitions.
 * Accepts string color literals (parsed & normalized) or undefined (inherit).
 */
export function createStyleSpec(spec: {
  foreground?: string | ColorValue;
  background?: string | ColorValue;
  attributes?: readonly StyleAttribute[];
} = {}): StyleSpec {
  const foreground =
    typeof spec.foreground === 'string'
      ? parseOptionalColorValue(spec.foreground)
      : spec.foreground;
  const background =
    typeof spec.background === 'string'
      ? parseOptionalColorValue(spec.background)
      : spec.background;
  const attributes = normalizeAttributes(spec.attributes ?? []);
  return Object.freeze({
    ...(foreground !== undefined ? { foreground } : {}),
    ...(background !== undefined ? { background } : {}),
    attributes: Object.freeze([...attributes]),
  });
}

/**
 * Parse a StyleSpec from a `set` expression value string.
 * Supports:
 * - `inherit` / `unset` -> empty StyleSpec
 * - `fg=#1e1e1e;bg=transparent;attrs=bold|underline` (keys: fg/foreground, bg/background, attrs/attributes)
 * - JSON object string `{"foreground":"#1e1e1e","background":"transparent","attributes":["bold"]}`
 */
export function parseStyleSpecString(input: string): StyleSpec {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new StyleParseError(input, 'empty StyleSpec string');
  }
  const lower = trimmed.toLowerCase();
  if (lower === 'inherit' || lower === 'unset') {
    return createStyleSpec();
  }
  if (trimmed.startsWith('{')) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      throw new StyleParseError(input, 'malformed JSON StyleSpec');
    }
    return validateStyleSpec(parsed);
  }

  let foreground: ColorValue | undefined;
  let background: ColorValue | undefined;
  let attributes: readonly StyleAttribute[] = [];

  const parts = trimmed.split(';').map((s) => s.trim()).filter(Boolean);
  for (const part of parts) {
    const eq = part.indexOf('=');
    if (eq < 1) {
      throw new StyleParseError(input, `expected key=value pair, got "${part}"`);
    }
    const key = part.slice(0, eq).trim().toLowerCase();
    const val = part.slice(eq + 1).trim();
    if (key === 'fg' || key === 'foreground') {
      foreground = parseOptionalColorValue(val);
    } else if (key === 'bg' || key === 'background') {
      background = parseOptionalColorValue(val);
    } else if (key === 'attrs' || key === 'attributes') {
      attributes = parseAttributesString(val);
    } else {
      throw new StyleParseError(input, `unknown StyleSpec field "${key}"`);
    }
  }

  return Object.freeze({
    ...(foreground !== undefined ? { foreground } : {}),
    ...(background !== undefined ? { background } : {}),
    attributes: Object.freeze([...attributes]),
  });
}

export function formatStyleSpec(spec: StyleSpec): string {
  const parts: string[] = [];
  if (spec.foreground !== undefined) parts.push(`fg=${formatColorValue(spec.foreground)}`);
  if (spec.background !== undefined) parts.push(`bg=${formatColorValue(spec.background)}`);
  if (spec.attributes.length > 0) parts.push(`attrs=${spec.attributes.join('|')}`);
  return parts.length > 0 ? parts.join(';') : 'inherit';
}

// ── Legacy CSV (`DefaultColor.md`: StatusID, Color, BgColor, Attrs) Conversion ─

export interface LegacyColorCsvEntry {
  readonly lineNumber: number;
  readonly legacyStatusId: string;
  readonly psccStatusId: string;
  readonly style: StyleSpec;
}

export interface LegacyColorCsvError {
  readonly lineNumber: number;
  readonly rawLine: string;
  readonly reason: string;
}

export interface LegacyColorCsvResult {
  readonly entries: readonly LegacyColorCsvEntry[];
  readonly errors: readonly LegacyColorCsvError[];
}

/** Legacy IDs whose single-word/non-Style ending maps to `<ID>.Style` in PSCC. */
const LEGACY_TO_PSCC_STYLE_ID: Readonly<Record<string, string>> = {
  'TextEditor.Underline': 'TextEditor.Underline.Style',
  'TextEditor.Italic': 'TextEditor.Italic.Style',
  'TextEditor.Strikethrough': 'TextEditor.Strikethrough.Style',
  'TextEditor.Bold': 'TextEditor.Bold.Style',
  'TextEditor.Text': 'TextEditor.Text.Style',
  'TextEditor.Selection': 'TextEditor.Selection.Theme',
  'TextEditor.Occurrence': 'TextEditor.Occurrence.Theme',
  'TextEditor.FoldingHeader': 'TextEditor.FoldingHeader.Theme',
};

/**
 * Convert a single legacy CSV tuple `(Color, BgColor, Attrs)` into a normalized `StyleSpec`.
 */
export function convertLegacyColorTuple(
  color: string | undefined,
  bgColor: string | undefined,
  attrs: string | undefined,
): StyleSpec {
  const foreground = parseOptionalColorValue(color);
  const background = parseOptionalColorValue(bgColor);
  const attributes = parseAttributesString(attrs);
  return Object.freeze({
    ...(foreground !== undefined ? { foreground } : {}),
    ...(background !== undefined ? { background } : {}),
    attributes: Object.freeze([...attributes]),
  });
}

/**
 * Mechanically convert legacy `DefaultColor.md` / ColorBinding CSV text
 * (`StatusID, Color, BgColor, Attrs`) into PSCC `StyleSpec` entries.
 */
export function convertLegacyColorCsv(csvText: string): LegacyColorCsvResult {
  const entries: LegacyColorCsvEntry[] = [];
  const errors: LegacyColorCsvError[] = [];
  const lines = csvText.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || line.startsWith(';') || line.startsWith('>') || line.startsWith('|')) {
      continue;
    }

    const parts = line.split(',').map((p) => p.trim());
    const legacyStatusId = parts[0] ?? '';
    if (!legacyStatusId) {
      errors.push({ lineNumber: i + 1, rawLine, reason: 'missing StatusID' });
      continue;
    }

    try {
      const isLegacyThemeSwap =
        legacyStatusId === 'TextEditor.Selection' ||
        legacyStatusId === 'TextEditor.Occurrence' ||
        legacyStatusId === 'TextEditor.FoldingHeader';
      const colorCol = isLegacyThemeSwap ? parts[2] : parts[1];
      const bgCol = isLegacyThemeSwap ? parts[1] : parts[2];
      const attrsCol = parts[3];

      const style = convertLegacyColorTuple(colorCol, bgCol, attrsCol);
      const psccStatusId = LEGACY_TO_PSCC_STYLE_ID[legacyStatusId] ?? legacyStatusId;
      entries.push({ lineNumber: i + 1, legacyStatusId, psccStatusId, style });
    } catch (err) {
      errors.push({
        lineNumber: i + 1,
        rawLine,
        reason: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return { entries, errors };
}

// ── PSCC ColorBinding Write-back (New StyleSpec format ONLY; no CSV write-back) ──

export interface StyleBindingEntry {
  readonly statusId: string;
  readonly style: StyleSpec;
}

export interface StyleBindingParseError {
  readonly lineNumber: number;
  readonly rawLine: string;
  readonly reason: string;
}

/**
 * Serialize PSCC ColorBindings strictly in the new StyleSpec format
 * (`> statusId, styleSpec`). Legacy 4-column CSV write-back is intentionally not provided.
 */
export function serializeColorBindingTable(entries: readonly StyleBindingEntry[]): string {
  const lines: string[] = [
    'ThinktankPSCC ColorBindings (StyleSpec format)',
    '',
    '> statusId, styleSpec',
    '; 色は #hex / CSS名前付き色 / rgb() / hsl() / var(--tt-...) / transparent のみ許可（未指定は inherit）。',
    '; 旧CSV形式は読み込み変換のみ対応し、書き戻しは新形式（StyleSpec）のみ。',
    '',
  ];
  for (const entry of entries) {
    lines.push(`${entry.statusId}, ${formatStyleSpec(entry.style)}`);
  }
  return `${lines.join('\n')}\n`;
}

/** Parse a PSCC ColorBinding table in new StyleSpec format (`statusId, fg=...;bg=...;attrs=...`). */
export function parseColorBindingTable(text: string): {
  readonly entries: readonly StyleBindingEntry[];
  readonly errors: readonly StyleBindingParseError[];
} {
  const entries: StyleBindingEntry[] = [];
  const errors: StyleBindingParseError[] = [];
  const lines = text.split(/\r?\n/);
  let started = false;

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith('>')) {
      started = true;
      continue;
    }
    if (!started || line.startsWith('#') || line.startsWith(';') || line.startsWith('|')) {
      continue;
    }
    const commaIdx = line.indexOf(',');
    if (commaIdx <= 0) {
      errors.push({ lineNumber: i + 1, rawLine, reason: 'expected "statusId, styleSpec"' });
      continue;
    }
    const statusId = line.slice(0, commaIdx).trim();
    const specRaw = line.slice(commaIdx + 1).trim();
    try {
      const style = parseStyleSpecString(specRaw);
      entries.push({ statusId, style });
    } catch (err) {
      errors.push({
        lineNumber: i + 1,
        rawLine,
        reason: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return { entries, errors };
}

