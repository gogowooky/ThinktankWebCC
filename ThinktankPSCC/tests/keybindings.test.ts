import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  createDefaultRegistry,
  matchesFocusCondition,
  migrateLegacyShortcutTable,
  parseKeyBindingsTable,
  parseKeySpecs,
} from '../src/index.ts';

describe('KeyBindings format, focus matching, and mechanical migration from DefaultShortcut.md', () => {
  const registry = createDefaultRegistry();

  it('matches focus conditions with wildcards (*, empty, |, prefix*, *suffix)', () => {
    expect(
      matchesFocusCondition(
        { panel: '*', subPanel: '*', uiComponent: '*' },
        { panel: 'Working', subPanel: 'Doc.md', uiComponent: 'TextEditor' },
      ),
    ).toBe(true);

    expect(
      matchesFocusCondition(
        { panel: 'Working*', subPanel: '*', uiComponent: '*' },
        { panel: 'WorkingSetting', subPanel: 'PaneConfig', uiComponent: 'None' },
      ),
    ).toBe(true);

    expect(
      matchesFocusCondition(
        { panel: 'Thinktank|Seeds|Harvest|WorkingSetting', subPanel: '*Config', uiComponent: '*' },
        { panel: 'WorkingSetting', subPanel: 'TextEditorConfig', uiComponent: 'None' },
      ),
    ).toBe(true);

    expect(
      matchesFocusCondition(
        { panel: 'Thinktank|Seeds', subPanel: 'Filer', uiComponent: '*' },
        { panel: 'Working', subPanel: 'Filer', uiComponent: 'TextEditor' },
      ),
    ).toBe(false);
  });

  it('parses mode conditions ([ExApp], [ExOpt], [ExDate]) and special keys', () => {
    expect(parseKeySpecs('[ExApp] Shift+A')).toEqual([
      { mode: 'ExApp', key: 'shift+a', raw: '[ExApp] Shift+A' },
    ]);
    expect(parseKeySpecs('[ExOpt] L')).toEqual([
      { mode: 'ExOpt', key: 'l', raw: '[ExOpt] L' },
    ]);
    expect(parseKeySpecs('Alt+Shift+"')).toEqual([
      { mode: '', key: 'alt+shift+"', raw: 'Alt+Shift+"' },
    ]);
    expect(parseKeySpecs('Alt+ArrowUP')).toEqual([
      { mode: '', key: 'alt+arrowup', raw: 'Alt+ArrowUP' },
    ]);
  });

  it('mechanically migrates ThinktankWebCC DefaultShortcut.md with 0 unconvertible rows and 0 legacy colons', () => {
    const candidatePaths = [
      path.resolve(process.cwd(), '..', 'docs', 'DefaultShortcut.md'),
      path.resolve(process.cwd(), '..', 'gogowooky', 'ThinktankWebCC', 'docs', 'DefaultShortcut.md'),
    ];
    const shortcutPath = candidatePaths.find((p) => fs.existsSync(p)) ?? candidatePaths[0];
    const legacyContent = fs.readFileSync(shortcutPath, 'utf8');
    const migrated = migrateLegacyShortcutTable(legacyContent, registry);

    expect(migrated.totalDataRows).toBe(151);
    expect(migrated.duplicates).toHaveLength(1);
    expect(migrated.duplicates[0].firstLineNumber).toBe(73);
    expect(migrated.duplicates[0].lineNumber).toBe(74);
    expect(migrated.bindings).toHaveLength(150);
    expect(migrated.unconvertible).toEqual([]);

    // No legacy colon IDs remain in any converted operation expression
    for (const binding of migrated.bindings) {
      expect(binding.expression.raw).not.toContain(':');
    }

    // [ExDate] T maps to dir=next, [ExDate] Shift+T maps to dir=prev
    const exDateNext = migrated.bindings.find(
      (b) => b.keySpec.mode === 'ExDate' && b.keySpec.key === 't',
    );
    const exDatePrev = migrated.bindings.find(
      (b) => b.keySpec.mode === 'ExDate' && b.keySpec.key === 'shift+t',
    );
    expect(exDateNext?.expression.raw).toBe('TextEditor.EditDate.Format.Cycle dir=next');
    expect(exDatePrev?.expression.raw).toBe('TextEditor.EditDate.Format.Cycle dir=prev');

    // Special CSV quote line (Alt+Shift+"""" -> Alt+Shift+") preserved
    const lv1Binding = migrated.bindings.find(
      (b) =>
        b.expression.kind === 'action' &&
        b.expression.actionId === 'TextEditor.Folding.SetLevel' &&
        b.expression.args.level === '1',
    );
    expect(lv1Binding?.keySpec.key).toBe('alt+shift+"');

    // Serialized PSCC table round-trips cleanly with 0 errors
    const reparsed = parseKeyBindingsTable(migrated.psccTableText, registry);
    expect(reparsed.errors).toEqual([]);
    expect(reparsed.bindings).toHaveLength(150);
  });

  it('explicitly reports unconvertible rows instead of silently dropping them', () => {
    const sampleLegacy = [
      'Legacy Sample',
      '> kfpanel, kfsubpanel, kfuicomp, key, action, description',
      '*, *, *, Alt+1, TextEditor.EditText.Undo, valid undo',
      '*, *, *, Alt+2, TextEditor.CurrentEditor.DoOnCursorPos:Mail:Open, dropped mail action',
      '*, *, *, Alt+3, Application.Resource.RollbackAll, dropped rollback',
      '*, *, *, Alt+4, NonExistent.Legacy:Action, unknown legacy action',
    ].join('\n');

    const migrated = migrateLegacyShortcutTable(sampleLegacy, registry);
    expect(migrated.bindings).toHaveLength(1);
    expect(migrated.unconvertible).toHaveLength(3);
    expect(migrated.unconvertible.map((u) => u.legacyAction)).toEqual([
      'TextEditor.CurrentEditor.DoOnCursorPos:Mail:Open',
      'Application.Resource.RollbackAll',
      'NonExistent.Legacy:Action',
    ]);
  });
});
