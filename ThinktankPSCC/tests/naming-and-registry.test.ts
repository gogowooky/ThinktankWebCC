import { describe, expect, it } from 'vitest';
import {
  ACTION_DEFINITIONS,
  createDefaultRegistry,
  defineAction,
  defineStatus,
  Registry,
  RegistryValidationError,
  STATUS_DEFINITIONS,
  validateActionId,
  validateStatusId,
} from '../src/index.ts';

describe('Registry definitions & startup validation', () => {
  it('registers exactly 62 new Actions and all Statuses without legacy colons', () => {
    const registry = createDefaultRegistry();
    expect(registry.listActions()).toHaveLength(62);
    expect(ACTION_DEFINITIONS).toHaveLength(62);
    expect(registry.listStatuses()).toHaveLength(STATUS_DEFINITIONS.length);

    // No colon-based legacy IDs anywhere
    for (const action of registry.listActions()) {
      expect(action.id).not.toContain(':');
    }
    for (const status of registry.listStatuses()) {
      expect(status.id).not.toContain(':');
    }

    // New WorkingPanel pane actions exist
    const addPane = registry.getAction('WorkingPanel.Pane.Add');
    expect(addPane?.args?.kind.candidates).toEqual(['editor', 'reference', 'html']);
    expect(registry.hasAction('WorkingPanel.Pane.Close')).toBe(true);

    // Dropped legacy focus statuses, Mail, Card/Graph, BigQuery rollback, Sync/Exec, Local AI must NOT exist
    expect(registry.hasStatus('Application.FocusedPanel.Name')).toBe(false);
    expect(registry.hasStatus('Application.FocusedArea.Name')).toBe(false);
    expect(registry.hasStatus('Application.Synchronization.Status')).toBe(false);
    expect(registry.hasStatus('Application.Execution.Status')).toBe(false);
    expect(registry.hasStatus('AIChat.ModelNames.Local')).toBe(false);
    expect(registry.hasStatus('FocusedPanel.Mode')).toBe(false);
    expect(registry.hasAction('Application.Resource.RollbackAll')).toBe(false);
    expect(registry.hasAction('Application.Resource.RollbackFocusedThink')).toBe(false);
    expect(registry.getAction('TextEditor.Cursor.Act')?.args?.kind.candidates).not.toContain('mail');

    // Card/Graph excluded, Datagrid/DataGrid preserved
    expect(registry.getStatus('WorkingPanel.FocusedPane.Mode')?.candidates).not.toContain('Card');
    expect(registry.getStatus('WorkingPanel.FocusedPane.Mode')?.candidates).not.toContain('Graph');
    expect(registry.getStatus('WorkingPanel.FocusedPane.Mode')?.candidates).toContain('Datagrid');
    expect(registry.getStatus('WorkingSettingPanel.Mode.Name')?.candidates).toContain('Datagrid');
    expect(registry.getStatus('Thinktank.KeyFocused.UIComponent')?.candidates).not.toContain('Card');
    expect(registry.getStatus('Thinktank.KeyFocused.UIComponent')?.candidates).not.toContain('Graph');
    expect(registry.getStatus('Thinktank.KeyFocused.UIComponent')?.candidates).toContain('DataGrid');

    // Gemini kept, Local omitted
    expect(registry.hasStatus('AIChat.ModelNames.Gemini')).toBe(true);
    expect(registry.getStatus('ThinktankPanel.AIChat.ModelName')?.candidates).toContain('Gemini');
    expect(registry.getStatus('ThinktankPanel.AIChat.ModelName')?.candidates).not.toContain('Local');

    // WorkingSetting.FocusMemory.* added
    expect(registry.hasStatus('WorkingSetting.FocusMemory.SubPanel')).toBe(true);
    expect(registry.hasStatus('WorkingSetting.FocusMemory.UIComponent')).toBe(true);

    // 6 boolean option statuses renamed to Is...
    for (const renamedId of [
      'ToolBar.HighlighterMode.IsCaseSensitive',
      'ToolBar.HighlighterMode.IsWidthSensitive',
      'TextEditor.FindOption.IsCaseSensitive',
      'TextEditor.FindOption.IsWholeWord',
      'TextEditor.FindOption.IsRegex',
      'TextEditor.ReplaceOption.IsCasePreserved',
    ]) {
      expect(registry.hasStatus(renamedId)).toBe(true);
    }
    for (const oldId of [
      'ToolBar.HighlighterMode.MatchCase',
      'ToolBar.HighlighterMode.MatchWidth',
      'TextEditor.FindOption.MatchCase',
      'TextEditor.FindOption.MatchWholeWord',
      'TextEditor.FindOption.UseRexp',
      'TextEditor.ReplaceOption.PreserveCase',
    ]) {
      expect(registry.hasStatus(oldId)).toBe(false);
    }
  });

  it('contains pure data declarations only (zero functions/callbacks in any definition)', () => {
    const assertNoFunctions = (val: unknown) => {
      expect(typeof val).not.toBe('function');
      if (val && typeof val === 'object') {
        for (const child of Object.values(val as Record<string, unknown>)) {
          assertNoFunctions(child);
        }
      }
    };
    for (const action of ACTION_DEFINITIONS) assertNoFunctions(action);
    for (const status of STATUS_DEFINITIONS) assertNoFunctions(status);
  });

  it('rejects functions/callbacks embedded in definitions at registration time', () => {
    const registry = new Registry();
    expect(() =>
      registry.registerAction({
        id: 'Sample.Item.Open',
        title: 'Open',
        description: 'Open item',
        // @ts-expect-error testing runtime rejection of embedded callbacks
        handler: () => {},
      }),
    ).toThrowError(RegistryValidationError);

    try {
      registry.registerStatus({
        id: 'Sample.Item.Count',
        title: 'Count',
        description: 'Item count',
        type: 'number',
        default: 0,
        writable: true,
        persist: false,
        scope: 'app',
        // @ts-expect-error testing runtime rejection of embedded callbacks
        onChange: () => {},
      });
    } catch (err) {
      expect(err).toBeInstanceOf(RegistryValidationError);
      expect((err as RegistryValidationError).code).toBe('LOGIC_IN_DEFINITION');
    }
  });

  it('detects duplicate IDs (Action-Action, Status-Status, and Action-Status)', () => {
    const registry = new Registry();
    const act = defineAction({
      id: 'Sample.Pane.Open',
      title: 'Open',
      description: 'Open pane',
    });
    registry.registerAction(act);

    expect(() => registry.registerAction(act)).toThrowError(/DUPLICATE_ID/);

    const st = defineStatus({
      id: 'Sample.Pane.Mode',
      title: 'Mode',
      description: 'Pane mode',
      type: 'string',
      default: 'normal',
      writable: true,
      persist: false,
      scope: 'app',
    });
    registry.registerStatus(st);
    expect(() => registry.registerStatus(st)).toThrowError(/DUPLICATE_ID/);
  });

  it('detects missing required fields at registration time', () => {
    const registry = new Registry();
    expect(() =>
      registry.registerAction({
        id: 'Sample.Item.Open',
        title: '',
        description: 'Missing title',
      }),
    ).toThrowError(/MISSING_FIELD/);

    expect(() =>
      registry.registerAction({
        id: 'Sample.Item.Open',
        title: 'Open',
        description: '   ',
      }),
    ).toThrowError(/MISSING_FIELD/);

    expect(() =>
      registry.registerStatus({
        id: 'Sample.Item.Count',
        title: 'Count',
        description: 'Missing default',
        type: 'number',
        // @ts-expect-error missing default
        default: undefined,
        writable: true,
        persist: false,
        scope: 'app',
      }),
    ).toThrowError(/MISSING_FIELD/);

    expect(() =>
      registry.registerStatus({
        id: 'Sample.Item.Mode',
        title: 'Mode',
        description: 'Enum without candidates',
        type: 'enum',
        default: 'A',
        writable: true,
        persist: false,
        scope: 'app',
      }),
    ).toThrowError(/INVALID_CANDIDATES/);
  });

  it('enforces Action and Status naming rules (verb vs noun / Is... / no colon / no secrets)', () => {
    // Valid Action IDs (single verb & verb-containing compounds)
    expect(validateActionId('WorkingPanel.Pane.Add').ok).toBe(true);
    expect(validateActionId('FocusedPanel.Config.SectionToggle').ok).toBe(true);
    expect(validateActionId('TextEditor.EditText.EraseBackward').ok).toBe(true);

    // Invalid Action IDs
    expect(validateActionId('WorkingPanel.Pane.Mode').ok).toBe(false); // noun
    expect(validateActionId('WorkingPanel.Pane.IsOpen').ok).toBe(false); // boolean Is...
    expect(validateActionId('WorkingPanel.Pane:Add').ok).toBe(false); // colon
    expect(validateActionId('Add').ok).toBe(false); // single segment

    // Valid Status IDs
    expect(validateStatusId('WorkingPanel.Panes.Count', 'number').ok).toBe(true);
    expect(validateStatusId('TextEditor.LineNumbers.IsVisible', 'boolean').ok).toBe(true);
    expect(validateStatusId('WorkingPanel.Border.Style', 'style').ok).toBe(true);

    // Invalid Status IDs
    expect(validateStatusId('WorkingPanel.Pane.Close', 'string').ok).toBe(false); // verb
    expect(validateStatusId('WorkingPanel.Pane.SetWidth', 'string').ok).toBe(false); // verb compound
    expect(validateStatusId('WorkingPanel.Pane.SectionMove', 'string').ok).toBe(false); // noun+verb
    expect(validateStatusId('WorkingPanel.Pane.IsOpen', 'string').ok).toBe(false); // Is... on non-boolean
    expect(validateStatusId('ToolBar.SearchMode.Text:SearchID', 'string').ok).toBe(false); // colon
    expect(validateStatusId('App.Auth.ApiToken', 'string').ok).toBe(false); // secret forbidden
    expect(validateStatusId('App.User.Password', 'string').ok).toBe(false); // secret forbidden

    // Verify Registry throws NAMING_VIOLATION at startup registration
    const registry = new Registry();
    expect(() =>
      registry.registerAction({
        id: 'WorkingPanel.Pane.Title',
        title: 'Invalid noun action',
        description: 'Should fail naming validation',
      }),
    ).toThrowError(/NAMING_VIOLATION/);

    expect(() =>
      registry.registerStatus({
        id: 'WorkingPanel.Pane.Move',
        title: 'Invalid verb status',
        description: 'Should fail naming validation',
        type: 'string',
        default: '',
        writable: true,
        persist: false,
        scope: 'app',
      }),
    ).toThrowError(/NAMING_VIOLATION/);
  });
});
