import { parseOperationExpression } from '../parser/expression.ts';
import type { Registry } from '../registry/define.ts';
import type { KeyFocusState } from '../store/focusMemory.ts';
import type { FocusCondition, KeyBinding, KeyBindingError, KeySpec } from './types.ts';

export const MODIFIER_ORDER = ['ctrl', 'alt', 'shift', 'meta'] as const;

const KEY_ALIAS_MAP: Readonly<Record<string, string>> = {
  uparrow: 'arrowup',
  downarrow: 'arrowdown',
  leftarrow: 'arrowleft',
  rightarrow: 'arrowright',
  up: 'arrowup',
  down: 'arrowdown',
  left: 'arrowleft',
  right: 'arrowright',
  esc: 'escape',
  ' ': 'space',
  spacebar: 'space',
};

/**
 * RFC 4180 CSV line parser matching ThinktankWebCC's `tableFormat.ts` behavior
 * (including mid-field quote handling such as `Alt+Shift+""""` -> `Alt+Shift+"`).
 */
export function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuote = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuote) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuote = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuote = true;
    } else if (ch === ',') {
      result.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}

export function normalizeFocusField(raw: string | undefined): string {
  const trimmed = (raw ?? '').trim();
  return trimmed === '' ? '*' : trimmed;
}

function matchesWildcardToken(pattern: string, value: string): boolean {
  if (pattern === '*') return true;
  const p = pattern.toLowerCase();
  const v = value.toLowerCase();
  if (p.endsWith('*') && p.startsWith('*') && p.length > 1) {
    return v.includes(p.slice(1, -1));
  }
  if (p.endsWith('*')) return v.startsWith(p.slice(0, -1));
  if (p.startsWith('*')) return v.endsWith(p.slice(1));
  return p === v;
}

function matchesAlternation(pattern: string, value: string): boolean {
  if (pattern === '*') return true;
  return pattern.split('|').some((part) => matchesWildcardToken(part.trim(), value));
}

/**
 * Check whether a KeyFocusState matches a FocusCondition
 * (`*` or empty = any, `|` = alternation, `*suffix` / `prefix*` = wildcard).
 */
export function matchesFocusCondition(cond: FocusCondition, focus: KeyFocusState): boolean {
  return (
    matchesAlternation(cond.panel, focus.panel) &&
    matchesAlternation(cond.subPanel, focus.subPanel) &&
    matchesAlternation(cond.uiComponent, focus.uiComponent)
  );
}

function normalizeSingleKey(rawKey: string): string {
  const trimmed = rawKey.trim();
  if (!trimmed) return '';
  // Split on '+' while preserving a literal '+' key if present at end
  const tokens: string[] = [];
  let buf = '';
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (ch === '+' && buf.length > 0) {
      tokens.push(buf.trim().toLowerCase());
      buf = '';
    } else {
      buf += ch;
    }
  }
  if (buf.length > 0) tokens.push(buf.trim().toLowerCase());

  const modSet = new Set<string>();
  const nonMods: string[] = [];
  for (const tok of tokens) {
    if ((MODIFIER_ORDER as readonly string[]).includes(tok)) {
      modSet.add(tok);
    } else {
      nonMods.push(KEY_ALIAS_MAP[tok] ?? tok);
    }
  }
  const mods = MODIFIER_ORDER.filter((m) => modSet.has(m));
  return [...mods, ...nonMods].join('+');
}

function splitMultiKey(raw: string): string[] {
  const result: string[] = [];
  let current = '';
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === '\\' && raw[i + 1] === '|') {
      current += '|';
      i++;
    } else if (ch === '|') {
      const normalized = normalizeSingleKey(current);
      if (normalized) result.push(normalized);
      current = '';
    } else {
      current += ch;
    }
  }
  const normalized = normalizeSingleKey(current);
  if (normalized) result.push(normalized);
  return result;
}

/**
 * Parse a key field such as `[ExApp] Shift+A`, `Alt+Shift+"`, `Ctrl+P`, `ThinkFileDrag`, or `a|b`.
 * Returns one KeySpec per `|`-separated alternative.
 */
export function parseKeySpecs(rawField: string): KeySpec[] {
  const trimmed = rawField.trim();
  if (!trimmed) {
    throw new Error('empty key specification');
  }

  let mode = '';
  let keyPart = trimmed;
  const modeMatch = /^\[([^\]]+)\]\s*(.+)$/.exec(trimmed);
  if (modeMatch) {
    mode = modeMatch[1].trim();
    keyPart = modeMatch[2].trim();
  } else if (trimmed.startsWith('[')) {
    throw new Error(`malformed mode prefix in key "${trimmed}"`);
  }

  const keys = splitMultiKey(keyPart);
  if (keys.length === 0) {
    throw new Error(`no key found in "${trimmed}"`);
  }

  return keys.map((key) =>
    Object.freeze({
      mode,
      key,
      raw: mode ? `[${mode}] ${keyPart}` : keyPart,
    }),
  );
}

export function isCommentOrBlankLine(rawLine: string): boolean {
  const lead = rawLine.trimStart();
  return (
    lead.length === 0 ||
    lead.startsWith('#') ||
    lead.startsWith(';') ||
    lead.startsWith('>') ||
    lead.startsWith('|')
  );
}

export interface ParsedKeyBindingsResult {
  readonly bindings: readonly KeyBinding[];
  readonly errors: readonly KeyBindingError[];
}

/**
 * Parse a PSCC KeyBindings table (`> panel, subPanel, uiComponent, key, operation, description`).
 * Every operation expression is parsed and validated at load time against `registry`.
 * Invalid rows are never silently dropped; they are returned in `errors`.
 */
export function parseKeyBindingsTable(text: string, registry: Registry): ParsedKeyBindingsResult {
  const bindings: KeyBinding[] = [];
  const errors: KeyBindingError[] = [];
  const lines = text.split(/\r?\n/);

  let headerIndices: {
    panel: number;
    subPanel: number;
    uiComponent: number;
    key: number;
    operation: number;
    description: number;
  } | null = null;

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const lead = rawLine.trimStart();
    if (!lead) continue;

    // Column header row starting with `>`
    if (lead.startsWith('>') && headerIndices === null) {
      const cols = parseCsvLine(lead.slice(1).trim()).map((c) => c.trim().toLowerCase());
      const findCol = (...names: string[]) => cols.findIndex((c) => names.includes(c));
      const panel = findCol('panel', 'kfpanel');
      const subPanel = findCol('subpanel', 'kfsubpanel');
      const uiComponent = findCol('uicomponent', 'kfuicomp');
      const key = findCol('key');
      const operation = findCol('operation', 'action');
      const description = findCol('description');
      if (panel >= 0 && subPanel >= 0 && uiComponent >= 0 && key >= 0 && operation >= 0) {
        headerIndices = { panel, subPanel, uiComponent, key, operation, description };
      } else {
        errors.push({
          lineNumber: i + 1,
          rawLine,
          reason: `invalid header columns "${lead}" (required: panel, subPanel, uiComponent, key, operation)`,
        });
      }
      continue;
    }

    // Skip title line (before header) and comment lines
    if (headerIndices === null) continue;
    if (isCommentOrBlankLine(rawLine)) continue;

    const cells = parseCsvLine(rawLine);
    const panel = normalizeFocusField(cells[headerIndices.panel]);
    const subPanel = normalizeFocusField(cells[headerIndices.subPanel]);
    const uiComponent = normalizeFocusField(cells[headerIndices.uiComponent]);
    const rawKey = (cells[headerIndices.key] ?? '').trim();
    const rawOp = (cells[headerIndices.operation] ?? '').trim();
    const description =
      headerIndices.description >= 0 ? (cells[headerIndices.description] ?? '').trim() : '';

    if (!rawKey || !rawOp) {
      errors.push({
        lineNumber: i + 1,
        rawLine,
        reason: !rawKey ? 'missing key column' : 'missing operation expression column',
      });
      continue;
    }

    let keySpecs: KeySpec[];
    try {
      keySpecs = parseKeySpecs(rawKey);
    } catch (err) {
      errors.push({
        lineNumber: i + 1,
        rawLine,
        reason: err instanceof Error ? err.message : String(err),
      });
      continue;
    }

    try {
      const expression = parseOperationExpression(rawOp, registry);
      const focus: FocusCondition = Object.freeze({ panel, subPanel, uiComponent });
      for (const keySpec of keySpecs) {
        bindings.push(
          Object.freeze({
            lineNumber: i + 1,
            focus,
            keySpec,
            expression,
            description,
          }),
        );
      }
    } catch (err) {
      errors.push({
        lineNumber: i + 1,
        rawLine,
        reason: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return { bindings, errors };
}

function escapeCsvCell(value: string): string {
  if (value.includes(',') || value.includes('"') || value.includes('\n')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/** Serialize PSCC KeyBindings into canonical CSV table text. */
export function serializeKeyBindingsTable(bindings: readonly KeyBinding[]): string {
  const lines: string[] = [
    'ThinktankPSCC Default KeyBindings',
    '',
    '> panel, subPanel, uiComponent, key, operation, description',
    '; フォーカス条件3列は Thinktank.KeyFocused.Panel / SubPanel / UIComponent に対応。空欄と * は任意。',
    '; key の先頭 [ExApp] / [ExDate] / [ExOpt] はモード条件。省略行は通常モード。',
    '; operation は Action式（ActionID key=value ...）または Status変更式（set / toggle / cycle / step）。',
    '',
  ];

  for (const b of bindings) {
    const keyDisplay = b.keySpec.raw.replace(/\|/g, '\\|');
    const row = [
      b.focus.panel,
      b.focus.subPanel,
      b.focus.uiComponent,
      keyDisplay,
      b.expression.raw,
      b.description,
    ].map(escapeCsvCell);
    lines.push(row.join(', '));
  }

  return `${lines.join('\n')}\n`;
}
