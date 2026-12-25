import { parseOperationExpression } from '../parser/expression.ts';
import type { Registry } from '../registry/define.ts';
import { LEGACY_ACTION_MIGRATION_MAP } from './migrationMap.ts';
import {
  isCommentOrBlankLine,
  normalizeFocusField,
  parseCsvLine,
  parseKeySpecs,
  serializeKeyBindingsTable,
} from './parser.ts';
import type { FocusCondition, KeyBinding } from './types.ts';

export interface UnconvertibleShortcutRow {
  readonly lineNumber: number;
  readonly rawLine: string;
  readonly legacyAction: string;
  readonly reason: string;
}

export interface DuplicateShortcutNotice {
  readonly lineNumber: number;
  readonly firstLineNumber: number;
  readonly rawLine: string;
}

export interface ShortcutMigrationResult {
  readonly totalDataRows: number;
  readonly bindings: readonly KeyBinding[];
  readonly unconvertible: readonly UnconvertibleShortcutRow[];
  readonly duplicates: readonly DuplicateShortcutNotice[];
  readonly psccTableText: string;
}

/**
 * Mechanically convert a legacy ThinktankWebCC `DefaultShortcut.md` table
 * into ThinktankPSCC KeyBindings using `LEGACY_ACTION_MIGRATION_MAP`.
 *
 * Every converted expression is validated through `parseOperationExpression(expr, registry)`.
 * Any unmapped, dropped, or invalid row is explicitly reported in `unconvertible`
 * and never silently discarded.
 */
export function migrateLegacyShortcutTable(
  legacyContent: string,
  registry: Registry,
): ShortcutMigrationResult {
  const lines = legacyContent.split(/\r?\n/);
  const bindings: KeyBinding[] = [];
  const unconvertible: UnconvertibleShortcutRow[] = [];
  const duplicates: DuplicateShortcutNotice[] = [];
  const seenSignatures = new Map<string, number>();

  let headerIndices: {
    kfpanel: number;
    kfsubpanel: number;
    kfuicomp: number;
    key: number;
    action: number;
    description: number;
  } | null = null;

  let totalDataRows = 0;

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const lead = rawLine.trimStart();
    if (!lead) continue;

    if (lead.startsWith('>') && headerIndices === null) {
      const cols = parseCsvLine(lead.slice(1).trim()).map((c) => c.trim().toLowerCase());
      const idx = (name: string) => cols.indexOf(name);
      const kfpanel = idx('kfpanel');
      const kfsubpanel = idx('kfsubpanel');
      const kfuicomp = idx('kfuicomp');
      const key = idx('key');
      const action = idx('action');
      const description = idx('description');
      if (kfpanel >= 0 && kfsubpanel >= 0 && kfuicomp >= 0 && key >= 0 && action >= 0) {
        headerIndices = { kfpanel, kfsubpanel, kfuicomp, key, action, description };
      } else {
        unconvertible.push({
          lineNumber: i + 1,
          rawLine,
          legacyAction: '',
          reason: `unexpected header columns: "${lead}"`,
        });
      }
      continue;
    }

    if (headerIndices === null) continue;
    if (isCommentOrBlankLine(rawLine)) continue;

    totalDataRows++;
    const cells = parseCsvLine(rawLine);
    const panel = normalizeFocusField(cells[headerIndices.kfpanel]);
    const subPanel = normalizeFocusField(cells[headerIndices.kfsubpanel]);
    const uiComponent = normalizeFocusField(cells[headerIndices.kfuicomp]);
    const rawKey = (cells[headerIndices.key] ?? '').trim();
    const legacyAction = (cells[headerIndices.action] ?? '').trim();
    const description =
      headerIndices.description >= 0 ? (cells[headerIndices.description] ?? '').trim() : '';

    if (!rawKey || !legacyAction) {
      unconvertible.push({
        lineNumber: i + 1,
        rawLine,
        legacyAction,
        reason: !rawKey ? 'missing key column' : 'missing action column',
      });
      continue;
    }

    const migration = LEGACY_ACTION_MIGRATION_MAP[legacyAction];
    if (!migration) {
      unconvertible.push({
        lineNumber: i + 1,
        rawLine,
        legacyAction,
        reason: `legacy ActionID "${legacyAction}" is not in migration table`,
      });
      continue;
    }
    if (migration.status === 'dropped') {
      unconvertible.push({
        lineNumber: i + 1,
        rawLine,
        legacyAction,
        reason: migration.reason,
      });
      continue;
    }

    try {
      const keySpecs = parseKeySpecs(rawKey);
      const focus: FocusCondition = Object.freeze({ panel, subPanel, uiComponent });

      for (const keySpec of keySpecs) {
        let rawExpr = migration.expression;
        // [ExDate] Shift+T maps to dir=prev while [ExDate] T maps to dir=next
        if (
          legacyAction === 'TextEditor.EditDate.ChangeFormat' &&
          keySpec.mode === 'ExDate' &&
          keySpec.key.includes('shift+')
        ) {
          rawExpr = 'TextEditor.EditDate.Format.Cycle dir=prev';
        }
        const expression = parseOperationExpression(rawExpr, registry);

        const sig = `${panel}|${subPanel}|${uiComponent}|${keySpec.mode}|${keySpec.key}|${expression.raw}`;
        const prevLine = seenSignatures.get(sig);
        if (prevLine !== undefined) {
          duplicates.push({ lineNumber: i + 1, firstLineNumber: prevLine, rawLine });
          continue;
        }
        seenSignatures.set(sig, i + 1);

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
      unconvertible.push({
        lineNumber: i + 1,
        rawLine,
        legacyAction,
        reason: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return {
    totalDataRows,
    bindings,
    unconvertible,
    duplicates,
    psccTableText: serializeKeyBindingsTable(bindings),
  };
}
