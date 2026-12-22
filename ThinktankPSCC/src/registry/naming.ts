import type { StatusType } from './types.ts';

/**
 * Curated verb list for Action ID naming validation.
 * The last segment of an Action ID must be a verb or a compound word containing a verb.
 */
export const ACTION_VERBS: ReadonlySet<string> = new Set([
  'Act',
  'Add',
  'Apply',
  'Clear',
  'Close',
  'Copy',
  'Cycle',
  'Delete',
  'Drop',
  'Erase',
  'Focus',
  'Insert',
  'Load',
  'Move',
  'Open',
  'Paste',
  'Redo',
  'Refocus',
  'Reset',
  'Save',
  'Search',
  'Set',
  'Show',
  'Step',
  'Toggle',
  'Undo',
  'Unfocus',
]);

/**
 * Boolean option Status names explicitly mandated by the migration table
 * (`ToolBar.HighlighterMode.MatchCase` / `MatchWidth` and `TextEditor.FindOption.*` / `ReplaceOption.*`).
 * Reported in the migration review list because they use verb-noun phrasing rather than `Is...` or a pure noun.
 */
export const MIGRATION_BOOLEAN_OPTION_STATUS_NAMES: ReadonlySet<string> = new Set([
  'MatchCase',
  'MatchWidth',
  'MatchWholeWord',
  'UseRexp',
  'PreserveCase',
]);

/**
 * Known pure-noun / identifier words that are valid as the last segment (or tail word) of a Status ID.
 * Note: Words that overlap with Action verbs (e.g. `Display`, `Focus`, `Search`) are checked carefully:
 * `Display` is a noun in `Table.CellContent.Display` and `WorkingPanel.Panes.Display`, and is NOT in ACTION_VERBS.
 */
const STATUS_DISALLOWED_LEADING_VERBS: ReadonlySet<string> = new Set([
  'Act',
  'Apply',
  'Clear',
  'Close',
  'Copy',
  'Cycle',
  'Delete',
  'Drop',
  'Erase',
  'Focus',
  'Insert',
  'Load',
  'Move',
  'Paste',
  'Redo',
  'Refocus',
  'Reset',
  'Save',
  'Set',
  'Show',
  'Step',
  'Toggle',
  'Undo',
  'Unfocus',
]);

/**
 * Words that look like secrets and must never be stored as a Status variable.
 */
const SECRET_SEGMENT_PATTERN = /(token|password|passwd|secret|apikey|api_key|credential|privatekey)/i;

const SEGMENT_PATTERN = /^[A-Z][A-Za-z0-9]*$/;

/** Split a PascalCase identifier into words (preserving acronyms like `ID`, `IDs`, `UI`, `GNB`, `PC`). */
export function splitPascalWords(segment: string): string[] {
  const matches = segment.match(/[A-Z]+(?=[A-Z][a-z]|$)|[A-Z][a-z0-9]*/g);
  return matches ?? [];
}

export interface NamingValidationResult {
  readonly ok: boolean;
  readonly reason?: string;
}

function validateIdStructure(id: string, kind: 'Action' | 'Status'): NamingValidationResult {
  if (!id || typeof id !== 'string') {
    return { ok: false, reason: `${kind} ID must be a non-empty string` };
  }
  if (id.includes(':')) {
    return { ok: false, reason: `${kind} ID "${id}" must not contain ":" (legacy colon format is forbidden)` };
  }
  if (/\s/.test(id)) {
    return { ok: false, reason: `${kind} ID "${id}" must not contain whitespace` };
  }
  const segments = id.split('.');
  if (segments.length < 2) {
    return { ok: false, reason: `${kind} ID "${id}" must have at least two dot-separated segments` };
  }
  for (const seg of segments) {
    if (!SEGMENT_PATTERN.test(seg)) {
      return {
        ok: false,
        reason: `${kind} ID "${id}" contains invalid segment "${seg}" (must be PascalCase alphanumeric)`,
      };
    }
  }
  return { ok: true };
}

/**
 * Validate Action ID naming rules:
 * - No colons, dot-separated PascalCase (>= 2 segments)
 * - Last segment must be a verb or a compound word containing a verb from ACTION_VERBS
 */
export function validateActionId(id: string): NamingValidationResult {
  const base = validateIdStructure(id, 'Action');
  if (!base.ok) return base;

  const segments = id.split('.');
  const last = segments[segments.length - 1];

  if (/^Is[A-Z]/.test(last)) {
    return {
      ok: false,
      reason: `Action ID "${id}" last segment "${last}" starts with "Is...", which is reserved for boolean Status IDs`,
    };
  }

  if (ACTION_VERBS.has(last)) {
    return { ok: true };
  }

  const words = splitPascalWords(last);
  const containsVerb = words.some((word) => ACTION_VERBS.has(word));
  if (!containsVerb) {
    return {
      ok: false,
      reason: `Action ID "${id}" last segment "${last}" must be a verb or verb-containing compound (matched words: [${words.join(', ')}])`,
    };
  }

  return { ok: true };
}

/**
 * Validate Status ID naming rules:
 * - No colons, dot-separated PascalCase (>= 2 segments)
 * - No secret-like names (tokens, passwords, secrets, API keys)
 * - Last segment must be a noun, OR `Is<...>` (only permitted when `type === 'boolean'`)
 *   (plus the 6 migration-table boolean option flags when `type === 'boolean'`).
 */
export function validateStatusId(id: string, type: StatusType): NamingValidationResult {
  const base = validateIdStructure(id, 'Status');
  if (!base.ok) return base;

  if (SECRET_SEGMENT_PATTERN.test(id)) {
    return {
      ok: false,
      reason: `Status ID "${id}" appears to store secret/credential data, which is forbidden in Status`,
    };
  }

  const segments = id.split('.');
  const last = segments[segments.length - 1];

  // Exact verb cannot be a Status last segment
  if (ACTION_VERBS.has(last)) {
    return {
      ok: false,
      reason: `Status ID "${id}" last segment "${last}" is a verb; Status IDs must end in a noun (or Is... for boolean)`,
    };
  }

  // `Is〜` exception: only permitted for boolean Statuses
  if (/^Is[A-Z]/.test(last)) {
    if (type !== 'boolean') {
      return {
        ok: false,
        reason: `Status ID "${id}" uses "Is..." naming, which is only permitted for boolean Statuses (got type "${type}")`,
      };
    }
    return { ok: true };
  }

  // Migration-table boolean option flags (MatchCase, MatchWidth, MatchWholeWord, UseRexp, PreserveCase)
  if (MIGRATION_BOOLEAN_OPTION_STATUS_NAMES.has(last)) {
    if (type !== 'boolean') {
      return {
        ok: false,
        reason: `Status ID "${id}" uses boolean option name "${last}" on non-boolean type "${type}"`,
      };
    }
    return { ok: true };
  }

  const words = splitPascalWords(last);
  const firstWord = words[0] ?? '';
  const lastWord = words[words.length - 1] ?? '';

  // Reject verb-led or verb-ended action compounds (e.g. SetWidth, ShowMenu, SectionMove, StepOpen)
  if (ACTION_VERBS.has(lastWord)) {
    return {
      ok: false,
      reason: `Status ID "${id}" last segment "${last}" ends with action verb "${lastWord}"; Status IDs must end in a noun`,
    };
  }
  if (STATUS_DISALLOWED_LEADING_VERBS.has(firstWord)) {
    return {
      ok: false,
      reason: `Status ID "${id}" last segment "${last}" starts with action verb "${firstWord}"; Status IDs must end in a noun`,
    };
  }

  return { ok: true };
}
