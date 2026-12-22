import { describe, expect, it } from 'vitest';
import {
  createDefaultRegistry,
  createStyleSpec,
  installDefaultStatusHooks,
  MemoryPersistenceAdapter,
  StatusStore,
  StatusStoreError,
} from '../src/index.ts';

describe('StatusStore validation, writability, hooks, and scoped persistence', () => {
  it('holds defaults, validates values, and runs apply hooks on change', () => {
    const registry = createDefaultRegistry();
    const store = new StatusStore(registry);

    expect(store.get('Application.Display.Zoom')).toBe(100);
    expect(store.get('TextEditor.LineNumbers.IsVisible')).toBe(false);

    const hookedEvents: string[] = [];
    store.registerApplyHook('Application.Display.Zoom', ({ previousValue, nextValue }) => {
      hookedEvents.push(`${String(previousValue)}->${String(nextValue)}`);
    });

    expect(store.step('Application.Display.Zoom', 10)).toBe(110);
    expect(store.step('Application.Display.Zoom', -20)).toBe(90);
    expect(hookedEvents).toEqual(['100->110', '110->90']);

    // Bounds clamping on step
    expect(store.step('Application.Display.Zoom', 500)).toBe(200);
    expect(store.step('Application.Display.Zoom', -500)).toBe(50);

    // Invalid candidate rejected on set
    expect(() => store.set('Application.PanelDisplay.Mode', 'InvalidMode')).toThrowError(
      StatusStoreError,
    );
  });

  it('rejects modifications to writable: false Statuses, allowing ONLY KeyFocused Panel/SubPanel cycle via hook', () => {
    const registry = createDefaultRegistry();
    const store = new StatusStore(registry);

    // Derived read-only status cannot be set/toggled/cycled/stepped
    expect(() => store.set('WorkingPanel.Panes.Count', 3)).toThrowError(/READ_ONLY_STATUS/);
    expect(() => store.step('WorkingPanel.Panes.Count', 1)).toThrowError(/READ_ONLY_STATUS/);
    expect(() => store.toggle('WorkingPanel.FocusedPane.IsRemoteCopy')).toThrowError(/READ_ONLY_STATUS/);
    expect(() => store.cycle('Sync.LocalPC.State', 'next')).toThrowError(/READ_ONLY_STATUS/);
    expect(() => store.set('Thinktank.KeyFocused.Panel', 'Working')).toThrowError(/READ_ONLY_STATUS/);
    expect(() => store.cycle('Thinktank.KeyFocused.UIComponent', 'next')).toThrowError(/READ_ONLY_STATUS/);

    // Even KeyFocused.Panel cycle fails if no focus-move apply hook is registered
    expect(() => store.cycle('Thinktank.KeyFocused.Panel', 'next')).toThrowError(/MISSING_APPLY_HOOK/);

    // Once the focus-move cycle hook is installed, cycle passes through the hook
    const { focusMemory } = installDefaultStatusHooks(store, {
      getPanelOrder: () => ['Thinktank', 'Working', 'Harvest'],
      getOpenWorkingPanes: () => ['NoteA', 'NoteB', 'HtmlPreview'],
    });
    focusMemory.setFocus({ panel: 'Thinktank', subPanel: 'Filer', uiComponent: 'ThinkFiler' });

    expect(store.cycle('Thinktank.KeyFocused.Panel', 'next')).toBe('Working');
    expect(store.get('Thinktank.KeyFocused.SubPanel')).toBe('NoteA');
    expect(store.cycle('Thinktank.KeyFocused.SubPanel', 'next')).toBe('NoteB');
    expect(store.cycle('Thinktank.KeyFocused.SubPanel', 'next')).toBe('HtmlPreview');
  });

  it('clamps WorkingPanel.FocusedPane.FileHistoryPos to 1..FileHistoryMax without wrapping', () => {
    const registry = createDefaultRegistry();
    const store = new StatusStore(registry);
    installDefaultStatusHooks(store);

    store.setInternal('WorkingPanel.FocusedPane.FileHistoryMax', 3);
    store.setInternal('WorkingPanel.FocusedPane.FileHistoryPos', 1);

    expect(store.step('WorkingPanel.FocusedPane.FileHistoryPos', 1)).toBe(2);
    expect(store.step('WorkingPanel.FocusedPane.FileHistoryPos', 1)).toBe(3);
    expect(store.step('WorkingPanel.FocusedPane.FileHistoryPos', 1)).toBe(3); // clamped at max
    expect(store.step('WorkingPanel.FocusedPane.FileHistoryPos', -1)).toBe(2);
    expect(store.step('WorkingPanel.FocusedPane.FileHistoryPos', -10)).toBe(1); // clamped at 1
  });

  it('persists and restores only persist: true statuses separated by scope (app / pc / vault)', () => {
    const registry = createDefaultRegistry();
    const store1 = new StatusStore(registry);
    const persistence = new MemoryPersistenceAdapter();

    // Modify app, pc, vault persistent statuses + non-persistent status
    store1.set('Application.PanelDisplay.Mode', 'Think'); // app, persist: true
    store1.set('Application.Status.ExMode', 'ExApp'); // app, persist: false
    store1.set('Application.Display.Zoom', 130); // pc, persist: true
    store1.set('App.Vault.Path', 'C:\\Users\\demo\\Vault'); // pc, persist: true
    store1.set('WorkingPanel.Border.Style', createStyleSpec({ foreground: 'var(--tt-border)' })); // pc, persist: true
    store1.set('Vault.Sync.IntervalSeconds', 120); // vault, persist: true
    store1.set('Vault.DefaultPane.Kind', 'html'); // vault, persist: true

    // Exported buckets are strictly separated by scope and exclude persist: false
    const appData = store1.exportPersisted('app');
    const pcData = store1.exportPersisted('pc');
    const vaultData = store1.exportPersisted('vault');

    expect(appData['Application.PanelDisplay.Mode']).toBe('Think');
    expect(appData['Application.Status.ExMode']).toBeUndefined();
    expect(appData['App.Vault.Path']).toBeUndefined();

    expect(pcData['Application.Display.Zoom']).toBe(130);
    expect(pcData['App.Vault.Path']).toBe('C:\\Users\\demo\\Vault');
    expect(pcData['Vault.Sync.IntervalSeconds']).toBeUndefined();

    expect(vaultData['Vault.Sync.IntervalSeconds']).toBe(120);
    expect(vaultData['Vault.DefaultPane.Kind']).toBe('html');
    expect(vaultData['App.Vault.Path']).toBeUndefined();

    // Save & restore into a fresh store
    store1.saveTo(persistence);

    const store2 = new StatusStore(registry);
    const summary = store2.loadFrom(persistence);
    expect(summary.app.skipped).toEqual([]);
    expect(summary.pc.skipped).toEqual([]);
    expect(summary.vault.skipped).toEqual([]);

    expect(store2.get('Application.PanelDisplay.Mode')).toBe('Think');
    expect(store2.get('Application.Status.ExMode')).toBe('None'); // not persisted
    expect(store2.get('Application.Display.Zoom')).toBe(130);
    expect(store2.get('App.Vault.Path')).toBe('C:\\Users\\demo\\Vault');
    expect(store2.get('WorkingPanel.Border.Style')).toEqual({
      foreground: { kind: 'var', token: '--tt-border' },
      attributes: [],
    });
    expect(store2.get('Vault.Sync.IntervalSeconds')).toBe(120);
    expect(store2.get('Vault.DefaultPane.Kind')).toBe('html');

    // Attempting to import a persist:false or wrong-scope status is skipped
    const badImport = store2.importPersisted(
      {
        'Application.Status.ExMode': 'ExOpt',
        'App.Vault.Path': 'wrong-scope',
      },
      'vault',
    );
    expect(badImport.restored).toEqual([]);
    expect(badImport.skipped).toHaveLength(2);
  });

  it('rejects toggle on non-boolean Statuses (enums must use cycle)', () => {
    const registry = createDefaultRegistry();
    const store = new StatusStore(registry);

    expect(() => store.toggle('Table.CellContent.Position')).toThrowError(/UNSUPPORTED_OPERATION/);
    expect(() => store.toggle('Table.CellContent.Display')).toThrowError(/UNSUPPORTED_OPERATION/);
    expect(store.cycle('Table.CellContent.Position', 'next')).toBe('Center');
    expect(store.cycle('Table.CellContent.Position', 'next')).toBe('Right');
    expect(store.cycle('Table.CellContent.Position', 'next')).toBe('Left');
  });
});

