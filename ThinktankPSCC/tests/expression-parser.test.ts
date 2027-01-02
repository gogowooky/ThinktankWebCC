import { describe, expect, it } from 'vitest';
import {
  createDefaultHandlerRegistry,
  createDefaultRegistry,
  ExpressionParseError,
  installDefaultStatusHooks,
  LEGACY_ACTION_MIGRATION_MAP,
  NotImplementedActionError,
  OperationDispatcher,
  parseOperationExpression,
  StatusStore,
} from '../src/index.ts';

describe('Operation expression parser & dispatcher', () => {
  const registry = createDefaultRegistry();

  it('parses and executes all 4 Status mutation verbs (set / toggle / cycle / step) as structured ASTs', () => {
    const store = new StatusStore(registry);
    const handlers = createDefaultHandlerRegistry(registry);
    const { focusMemory } = installDefaultStatusHooks(store, {
      getPanelOrder: () => ['Thinktank', 'Seeds', 'Working'],
      getOpenWorkingPanes: () => ['Doc1', 'Doc2'],
    });
    focusMemory.setFocus({ panel: 'Thinktank', subPanel: 'Filer', uiComponent: 'ThinkFiler' });

    const dispatcher = new OperationDispatcher(registry, store, handlers);

    // set
    const setExpr = parseOperationExpression('set Application.PanelDisplay.Mode Think', registry);
    expect(setExpr).toEqual({
      kind: 'status',
      verb: 'set',
      statusId: 'Application.PanelDisplay.Mode',
      value: 'Think',
      raw: 'set Application.PanelDisplay.Mode Think',
    });
    expect(dispatcher.execute(setExpr)).toEqual({
      kind: 'status',
      verb: 'set',
      statusId: 'Application.PanelDisplay.Mode',
      value: 'Think',
    });
    expect(store.get('Application.PanelDisplay.Mode')).toBe('Think');

    // toggle (boolean only)
    const toggleBool = parseOperationExpression('toggle TextEditor.LineNumbers.IsVisible', registry);
    expect(toggleBool.kind).toBe('status');
    dispatcher.execute(toggleBool);
    expect(store.get('TextEditor.LineNumbers.IsVisible')).toBe(true);

    // enum uses cycle (toggle on enum is load-time error)
    dispatcher.execute('cycle Table.CellContent.Display next');
    expect(store.get('Table.CellContent.Display')).toBe('FitToColumn');
    dispatcher.execute('cycle Table.CellContent.Position next');
    expect(store.get('Table.CellContent.Position')).toBe('Center');

    // cycle (writable enum + read-only KeyFocused exception via hook)
    dispatcher.execute('cycle ToolBar.Mode.Name next');
    expect(store.get('ToolBar.Mode.Name')).toBe('Highlighter');
    dispatcher.execute('cycle Thinktank.KeyFocused.Panel next');
    expect(store.get('Thinktank.KeyFocused.Panel')).toBe('Seeds');

    // step (number)
    const stepExpr = parseOperationExpression('step Application.Display.Zoom +10', registry);
    expect(stepExpr).toEqual({
      kind: 'status',
      verb: 'step',
      statusId: 'Application.Display.Zoom',
      delta: 10,
      raw: 'step Application.Display.Zoom +10',
    });
    dispatcher.execute(stepExpr);
    expect(store.get('Application.Display.Zoom')).toBe(110);

    // set StyleSpec via string expression
    dispatcher.execute('set WorkingPanel.Border.Style fg=var(--tt-accent);bg=transparent;attrs=bold');
    expect(store.get('WorkingPanel.Border.Style')).toEqual({
      foreground: { kind: 'var', token: '--tt-accent' },
      background: { kind: 'transparent' },
      attributes: ['bold'],
    });
  });

  it('parses Action expressions with named arguments, defaults, and pattern-validated numbers', () => {
    const addHtml = parseOperationExpression('WorkingPanel.Pane.Add kind=html', registry);
    expect(addHtml).toEqual({
      kind: 'action',
      actionId: 'WorkingPanel.Pane.Add',
      args: { kind: 'html' },
      raw: 'WorkingPanel.Pane.Add kind=html',
    });

    // Optional arg gets default when omitted
    const pasteDefault = parseOperationExpression('TextEditor.EditText.Paste', registry);
    expect(pasteDefault).toEqual({
      kind: 'action',
      actionId: 'TextEditor.EditText.Paste',
      args: { format: 'plain' },
      raw: 'TextEditor.EditText.Paste',
    });

    // WorkingPanel.Pane.Focus accepts first / last / positive integer
    expect(parseOperationExpression('WorkingPanel.Pane.Focus index=first', registry)).toMatchObject({
      kind: 'action',
      args: { index: 'first' },
    });
    expect(parseOperationExpression('WorkingPanel.Pane.Focus index=3', registry)).toMatchObject({
      kind: 'action',
      args: { index: '3' },
    });

    // TextEditor.EditDate.Format.Cycle accepts dir=next|prev
    expect(parseOperationExpression('TextEditor.EditDate.Format.Cycle dir=next', registry)).toMatchObject({
      kind: 'action',
      args: { dir: 'next' },
    });
    expect(parseOperationExpression('TextEditor.EditDate.Format.Cycle dir=prev', registry)).toMatchObject({
      kind: 'action',
      args: { dir: 'prev' },
    });
  });

  it('validates all 35 absorbed status expressions and all 188 mapped migration expressions cleanly', () => {
    const entries = Object.values(LEGACY_ACTION_MIGRATION_MAP);
    expect(entries).toHaveLength(191);

    const absorbed = entries.filter((e) => e.status === 'mapped' && e.category.startsWith('absorb-'));
    expect(absorbed).toHaveLength(35);
    expect(absorbed.filter((e) => e.status === 'mapped' && e.category === 'absorb-set')).toHaveLength(8);
    expect(absorbed.filter((e) => e.status === 'mapped' && e.category === 'absorb-toggle')).toHaveLength(13);
    expect(absorbed.filter((e) => e.status === 'mapped' && e.category === 'absorb-cycle')).toHaveLength(10);
    expect(absorbed.filter((e) => e.status === 'mapped' && e.category === 'absorb-step')).toHaveLength(4);

    for (const entry of entries) {
      if (entry.status === 'mapped') {
        const parsed = parseOperationExpression(entry.expression, registry);
        if (entry.category.startsWith('absorb-')) {
          expect(parsed.kind).toBe('status');
        } else {
          expect(parsed.kind).toBe('action');
        }
      }
    }
  });

  it('reports load-time errors (including expression and reason) for unknown verb, unknown ID, out-of-candidates, missing/extra args, non-boolean toggle, and read-only Status', () => {
    const expectError = (expr: string, expectedCode: string) => {
      try {
        parseOperationExpression(expr, registry);
        expect.unreachable(`Expected "${expr}" to fail with ${expectedCode}`);
      } catch (err) {
        expect(err).toBeInstanceOf(ExpressionParseError);
        const parseErr = err as ExpressionParseError;
        expect(parseErr.code).toBe(expectedCode);
        expect(parseErr.expression).toBe(expr);
        expect(parseErr.message).toContain(expr);
        expect(parseErr.reason.length).toBeGreaterThan(0);
      }
    };

    // Unknown verb
    expectError('flip TextEditor.LineNumbers.IsVisible', 'UNKNOWN_VERB');
    // Unknown StatusID
    expectError('set Unknown.Panel.Mode Edit', 'UNKNOWN_STATUS_ID');
    // Unknown ActionID
    expectError('Unknown.Panel.Open', 'UNKNOWN_ACTION_ID');
    // Legacy colon syntax rejected
    expectError('Application.PanelDisplay.Mode:Edit', 'LEGACY_COLON_FORBIDDEN');
    expectError('set ToolBar.SearchMode.Text:SearchID Google', 'LEGACY_COLON_FORBIDDEN');
    // Candidate out of range
    expectError('set Application.PanelDisplay.Mode Invalid', 'VALUE_OUT_OF_CANDIDATES');
    expectError('cycle ToolBar.Mode.Name sideways', 'VALUE_OUT_OF_CANDIDATES');
    expectError('WorkingPanel.Pane.Add kind=mail', 'VALUE_OUT_OF_CANDIDATES');
    expectError('WorkingPanel.Pane.Focus index=0', 'VALUE_OUT_OF_CANDIDATES');
    expectError('TextEditor.Cursor.Act kind=mail verb=open', 'VALUE_OUT_OF_CANDIDATES');
    // Non-boolean toggle rejected at load time
    expectError('toggle Table.CellContent.Position', 'UNSUPPORTED_VERB_FOR_TYPE');
    expectError('toggle Table.CellContent.Display', 'UNSUPPORTED_VERB_FOR_TYPE');
    expectError('toggle Application.Display.Zoom', 'UNSUPPORTED_VERB_FOR_TYPE');
    // Missing argument
    expectError('set Application.PanelDisplay.Mode', 'MISSING_ARGUMENT');
    expectError('cycle ToolBar.Mode.Name', 'MISSING_ARGUMENT');
    expectError('step Application.Display.Zoom', 'MISSING_ARGUMENT');
    expectError('WorkingPanel.Pane.Add', 'MISSING_ARGUMENT');
    expectError('TextEditor.Cursor.Move unit=line', 'MISSING_ARGUMENT');
    expectError('TextEditor.EditDate.Format.Cycle', 'MISSING_ARGUMENT');
    // Extra argument
    expectError('toggle TextEditor.LineNumbers.IsVisible true', 'EXTRA_ARGUMENT');
    expectError('set Application.PanelDisplay.Mode Edit extra', 'EXTRA_ARGUMENT');
    expectError('TextEditor.EditText.Undo foo=bar', 'EXTRA_ARGUMENT');
    expectError('WorkingPanel.Pane.Add kind=html unknown=1', 'EXTRA_ARGUMENT');
    // Read-only status rejected at load time (except KeyFocused Panel/SubPanel cycle)
    expectError('set WorkingPanel.Panes.Count 5', 'READ_ONLY_STATUS');
    expectError('set Thinktank.KeyFocused.Panel Working', 'READ_ONLY_STATUS');
    expectError('cycle Thinktank.KeyFocused.UIComponent next', 'READ_ONLY_STATUS');
  });

  it('binds handlers separately from definitions and throws NotImplementedActionError for stubs (never silently succeeds)', () => {
    const store = new StatusStore(registry);
    const handlers = createDefaultHandlerRegistry(registry);
    const dispatcher = new OperationDispatcher(registry, store, handlers);

    // Stubbed action must throw NotImplementedActionError, not silently return success
    expect(() => dispatcher.execute('WorkingPanel.Pane.Add kind=html')).toThrowError(
      NotImplementedActionError,
    );

    // Binding a concrete handler works independently of ActionDefinition
    const addedKinds: string[] = [];
    handlers.bind('WorkingPanel.Pane.Add', ({ args }) => {
      addedKinds.push(args.kind);
      return { added: args.kind };
    });

    const result = dispatcher.execute('WorkingPanel.Pane.Add kind=html');
    expect(result).toEqual({
      kind: 'action',
      actionId: 'WorkingPanel.Pane.Add',
      args: { kind: 'html' },
      result: { added: 'html' },
    });
    expect(addedKinds).toEqual(['html']);
  });
});
