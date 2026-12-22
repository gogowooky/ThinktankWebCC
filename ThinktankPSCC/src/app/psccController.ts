import { createDefaultRegistry } from '../definitions/index.ts';
import {
  ActionHandlerRegistry,
  NotImplementedActionError,
  OperationDispatcher,
  type ExecutionResult,
} from '../executor/dispatcher.ts';
import { createDefaultHandlerRegistry, installDefaultStatusHooks } from '../handlers/index.ts';
import { parseKeyBindingsTable } from '../keybindings/parser.ts';
import type { KeyBinding, KeyBindingError } from '../keybindings/types.ts';
import { parseOperationExpression } from '../parser/expression.ts';
import type { Registry } from '../registry/define.ts';
import type { StatusScope, StatusValue } from '../registry/types.ts';
import type { FocusMemoryManager, KeyFocusState } from '../store/focusMemory.ts';
import { StatusStore } from '../store/statusStore.ts';
import { generateThinkId, parseMdRecord, serializeMdRecord } from '../vault/mdFormat.ts';
import type { PsccHost, PsccHostHello, PsccVaultInfo } from './hostAdapter.ts';
import { matchKeyBinding, normalizeKeyInput, type KeyInputLike } from './keyMatcher.ts';

export interface ThinkListItem {
  readonly thinkid: string;
  readonly title: string;
  readonly category: string;
  readonly keywords: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly mtimeMs: number;
  readonly size: number;
}

export interface OpenThinkDoc {
  readonly thinkid: string;
  readonly title: string;
  readonly category: string;
  readonly keywords: string;
  readonly relatedIds: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly body: string;
  readonly mtimeMs: number;
  readonly dirty: boolean;
}

export interface OperationNotice {
  readonly kind: 'ok' | 'unimplemented' | 'error' | 'info';
  readonly message: string;
  readonly expression?: string;
  readonly actionId?: string;
  readonly key?: string;
  readonly timestamp: number;
}

export interface PsccPaneInfo {
  readonly id: 'editor' | 'reference';
  readonly title: string;
  readonly kind: 'editor' | 'reference';
  readonly thinkid: string | null;
}

export interface PsccSnapshot {
  readonly initialized: boolean;
  readonly hostKind: 'webview2' | 'memory';
  readonly hello: PsccHostHello | null;
  readonly vault: PsccVaultInfo | null;
  readonly thinks: readonly ThinkListItem[];
  readonly filteredThinks: readonly ThinkListItem[];
  readonly filterQuery: string;
  readonly editorDoc: OpenThinkDoc | null;
  readonly referenceDoc: OpenThinkDoc | null;
  readonly showReferencePane: boolean;
  readonly panes: readonly PsccPaneInfo[];
  readonly focus: KeyFocusState;
  readonly exMode: string;
  readonly panelDisplayMode: string;
  readonly zoom: number;
  readonly isThinktankPanelOpen: boolean;
  readonly lineNumbersVisible: boolean;
  readonly wordWrapVisible: boolean;
  readonly isRemoteCopy: boolean;
  readonly inboxPendingCount: number;
  readonly syncState: string;
  readonly cursorPos: number;
  readonly cursorPosId: string;
  readonly checkedIds: readonly string[];
  readonly fileHistory: readonly string[];
  readonly fileHistoryPos: number;
  readonly fileHistoryMax: number;
  readonly bindingsCount: number;
  readonly bindingErrors: readonly KeyBindingError[];
  readonly implementedBindingsCount: number;
  readonly lastNotice: OperationNotice | null;
  readonly statusSnapshot: Readonly<Record<string, StatusValue>>;
}

export type PsccStateListener = (snapshot: PsccSnapshot) => void;

export interface KeyBindingStatusEntry {
  readonly binding: KeyBinding;
  readonly status: 'implemented' | 'unimplemented';
}

const PANEL_MODE_STATUS: Readonly<Record<string, string>> = {
  Thinktank: 'ThinktankPanel.Mode.Name',
  Seeds: 'SeedsPanel.Mode.Name',
  WorkingSetting: 'WorkingSettingPanel.Mode.Name',
  Harvest: 'HarvestPanel.Mode.Name',
  ToolBar: 'ToolBar.Mode.Name',
};

const PANEL_OPEN_STATUS: Readonly<Record<string, string>> = {
  Thinktank: 'ThinktankPanel.Area.IsOpen',
  Seeds: 'SeedsPanel.Area.IsOpen',
  WorkingSetting: 'WorkingSettingPanel.Area.IsOpen',
  Harvest: 'HarvestPanel.Area.IsOpen',
};

const PANEL_WIDTH_STATUS: Readonly<Record<string, string>> = {
  Thinktank: 'ThinktankPanel.Area.OpenWidth',
  Seeds: 'SeedsPanel.Area.OpenWidth',
  WorkingSetting: 'WorkingSettingPanel.Area.OpenWidth',
  Harvest: 'HarvestPanel.Area.OpenWidth',
};

/**
 * ThinktankPSCC Stage 1 application controller.
 * All UI interactions execute strictly through `OperationDispatcher` / `StatusStore` / `FocusMemoryManager`.
 * Unimplemented actions throw `NotImplementedActionError` and surface an explicit user-facing notice.
 */
export class PsccController {
  readonly host: PsccHost;
  readonly registry: Registry;
  readonly store: StatusStore;
  readonly handlers: ActionHandlerRegistry;
  readonly dispatcher: OperationDispatcher;
  readonly focusMemory: FocusMemoryManager;

  private readonly listeners = new Set<PsccStateListener>();
  private readonly disposeHooks: () => void;
  private readonly disposeStoreSub: () => void;
  private readonly disposeBeforeClose: () => void;

  private initialized = false;
  private hello: PsccHostHello | null = null;
  private vault: PsccVaultInfo | null = null;
  private thinks: ThinkListItem[] = [];
  private bodySearchHits: Set<string> | null = null;
  private filterQuery = '';
  private editorDoc: OpenThinkDoc | null = null;
  private referenceDoc: OpenThinkDoc | null = null;
  private showReferencePane = false;
  private fileHistory: string[] = [];
  private bindings: KeyBinding[] = [];
  private bindingErrors: KeyBindingError[] = [];
  private lastNotice: OperationNotice | null = null;
  private isRestoringPersistence = false;

  constructor(host: PsccHost, defaultKeyBindingsText = '') {
    this.host = host;
    this.registry = createDefaultRegistry();
    this.store = new StatusStore(this.registry);
    this.handlers = createDefaultHandlerRegistry(this.registry);
    this.dispatcher = new OperationDispatcher(this.registry, this.store, this.handlers);

    const hooks = installDefaultStatusHooks(this.store, {
      getPanelOrder: () => ['Thinktank', 'Working', 'ToolBar'],
      getOpenWorkingPanes: () => this.getOpenPaneTitles(),
      getSubPanelsForPanel: (panel) => {
        if (panel === 'Thinktank') return ['Filer'];
        if (panel === 'ToolBar') return [this.store.getString('ToolBar.Mode.Name')];
        return ['Main'];
      },
    });
    this.focusMemory = hooks.focusMemory;
    this.disposeHooks = hooks.dispose;

    // FileHistory navigation hook: changing FileHistoryPos opens that Think from history
    const origHistoryDispose = this.store.registerApplyHook(
      'WorkingPanel.FocusedPane.FileHistoryPos',
      ({ nextValue, store }) => {
        const max = store.getNumber('WorkingPanel.FocusedPane.FileHistoryMax');
        const pos = nextValue as number;
        if (max <= 0) return 0;
        if (pos < 1) return 1;
        if (pos > max) return max;
        return pos;
      },
    );
    const prevDispose = this.disposeHooks;
    this.disposeHooks = () => {
      prevDispose();
      origHistoryDispose();
    };

    this.bindStage1Handlers();

    if (defaultKeyBindingsText) {
      this.loadKeyBindingsTable(defaultKeyBindingsText);
    }

    // Persist any `persist: true` Status automatically when changed
    this.disposeStoreSub = this.store.subscribe((event) => {
      const def = this.registry.getStatus(event.statusId);
      if (def?.persist && !this.isRestoringPersistence) {
        void this.savePersistedScope(def.scope);
      }
      if (event.statusId === 'WorkingPanel.FocusedPane.FileHistoryPos' && event.source === 'step') {
        const idx = (event.nextValue as number) - 1;
        const targetId = this.fileHistory[idx];
        if (targetId && targetId !== this.editorDoc?.thinkid) {
          void this.openThinkInEditor(targetId, { pushHistory: false });
        }
      }
      this.emit();
    });

    this.disposeBeforeClose = this.host.onBeforeClose(() => {
      void this.handleBeforeClose();
    });

    this.syncPaneCountStatus();
    this.focusMemory.setFocus({ panel: 'Thinktank', subPanel: 'Filer', uiComponent: 'ThinkFiler' });
  }

  dispose(): void {
    this.disposeStoreSub();
    this.disposeBeforeClose();
    this.disposeHooks();
    this.listeners.clear();
  }

  subscribe(listener: PsccStateListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  private setNotice(notice: Omit<OperationNotice, 'timestamp'>): void {
    this.lastNotice = { ...notice, timestamp: Date.now() };
    this.emit();
  }

  private getOpenPaneTitles(): string[] {
    const titles = [this.editorDoc ? `Editor:${this.editorDoc.thinkid}` : 'Editor'];
    if (this.showReferencePane) {
      titles.push(this.referenceDoc ? `Reference:${this.referenceDoc.thinkid}` : 'Reference');
    }
    return titles;
  }

  private syncPaneCountStatus(): void {
    const panes = this.getOpenPaneTitles();
    this.store.setInternal('WorkingPanel.Panes.Count', panes.length);
  }

  /** Replace active KeyBindings table at runtime (all expressions validated at load time). */
  loadKeyBindingsTable(tableText: string): { bindings: readonly KeyBinding[]; errors: readonly KeyBindingError[] } {
    const parsed = parseKeyBindingsTable(tableText, this.registry);
    this.bindings = [...parsed.bindings];
    this.bindingErrors = [...parsed.errors];
    this.emit();
    return parsed;
  }

  listKeyBindingsWithStatus(): KeyBindingStatusEntry[] {
    return this.bindings.map((binding) => {
      const implemented =
        binding.expression.kind === 'status' || this.handlers.isImplemented(binding.expression.actionId);
      return { binding, status: implemented ? 'implemented' : 'unimplemented' };
    });
  }

  private bindStage1Handlers(): void {
    // ── FocusedPanel ──
    this.handlers.bind('FocusedPanel.Area.Toggle', () => {
      const panel = this.store.getString('Thinktank.KeyFocused.Panel');
      const statusId = PANEL_OPEN_STATUS[panel] ?? 'ThinktankPanel.Area.IsOpen';
      return this.store.toggle(statusId);
    });

    this.handlers.bind('FocusedPanel.Area.SetWidth', ({ args }) => {
      const panel = this.store.getString('Thinktank.KeyFocused.Panel');
      const statusId = PANEL_WIDTH_STATUS[panel] ?? 'ThinktankPanel.Area.OpenWidth';
      if (args.preset === 'toggle') {
        return this.store.cycle(statusId, 'next');
      }
      const mapped = args.preset === 'initial' ? 'init' : args.preset;
      return this.store.set(statusId, mapped);
    });

    this.handlers.bind('FocusedPanel.Mode.Cycle', ({ args }) => {
      const panel = this.store.getString('Thinktank.KeyFocused.Panel');
      const statusId = PANEL_MODE_STATUS[panel];
      if (!statusId) {
        if (panel === 'Working') {
          return this.store.cycle('WorkingPanel.FocusedPane.Mode', args.dir as 'next' | 'prev');
        }
        return null;
      }
      return this.store.cycle(statusId, args.dir as 'next' | 'prev');
    });

    this.handlers.bind('FocusedPanel.List.Move', ({ args }) => {
      if (args.list !== 'filter') {
        throw new NotImplementedActionError('FocusedPanel.List.Move', args);
      }
      const list = this.getFilteredThinks();
      if (list.length === 0) return null;
      const curPos = this.store.getNumber('ThinktankPanel.Filter.CursorPos');
      const nextPos =
        curPos <= 0
          ? 1
          : args.dir === 'next'
            ? Math.min(list.length, curPos + 1)
            : Math.max(1, curPos - 1);
      const item = list[nextPos - 1];
      this.store.setInternal('ThinktankPanel.Filter.CursorPos', nextPos);
      this.store.setInternal('ThinktankPanel.Filter.CursorPosID', item.thinkid);
      this.store.setInternal('ThinktankPanel.CurrentItem.ID', item.thinkid);
      return item.thinkid;
    });

    this.handlers.bind('FocusedPanel.List.Act', ({ args }) => {
      if (args.list !== 'filter') {
        throw new NotImplementedActionError('FocusedPanel.List.Act', args);
      }
      const id = this.store.getString('ThinktankPanel.Filter.CursorPosID');
      if (!id) return null;
      if (args.action === 'open') {
        void this.openThinkInEditor(id);
        return id;
      }
      if (args.action === 'toggleCheck') {
        const current = this.store.getString('Application.CheckedItem.IDs');
        const set = new Set(current ? current.split(',').filter(Boolean) : []);
        if (set.has(id)) set.delete(id);
        else set.add(id);
        const csv = [...set].join(',');
        this.store.setInternal('Application.CheckedItem.IDs', csv);
        return csv;
      }
      return null;
    });

    // ── WorkingPanel (Stage 1: up to 1 editor + 1 reference; Stage 2 extension points preserved) ──
    this.handlers.bind('WorkingPanel.Pane.Add', ({ args }) => {
      if (args.kind === 'reference') {
        if (this.showReferencePane) {
          this.setNotice({
            kind: 'info',
            message: '段階1では参照ペインは最大1つまでです（3ペイン以上の多重化は段階2の拡張点）。',
            expression: 'WorkingPanel.Pane.Add kind=reference',
            actionId: 'WorkingPanel.Pane.Add',
          });
          return { opened: 'reference', alreadyOpen: true };
        }
        this.showReferencePane = true;
        if (!this.referenceDoc && this.editorDoc) {
          this.referenceDoc = { ...this.editorDoc, dirty: false };
        }
        this.syncPaneCountStatus();
        this.emit();
        return { opened: 'reference', alreadyOpen: false };
      }
      // `kind=html` or adding a 2nd editor pane is intentionally deferred to Stage 2
      throw new NotImplementedActionError('WorkingPanel.Pane.Add', args);
    });

    this.handlers.bind('WorkingPanel.Pane.Close', () => {
      if (this.showReferencePane) {
        this.showReferencePane = false;
        this.syncPaneCountStatus();
        const cur = this.focusMemory.getCurrentFocus();
        if (cur.panel === 'Working' && cur.subPanel.startsWith('Reference')) {
          this.focusMemory.setFocus({
            panel: 'Working',
            subPanel: this.getOpenPaneTitles()[0] ?? 'Editor',
            uiComponent: 'TextEditor',
          });
        }
        this.emit();
        return { closed: 'reference' };
      }
      this.setNotice({
        kind: 'info',
        message: '編集ペインは段階1の主ペインのため閉じられません。',
        expression: 'WorkingPanel.Pane.Close',
        actionId: 'WorkingPanel.Pane.Close',
      });
      return { closed: null };
    });

    this.handlers.bind('WorkingPanel.Pane.Refocus', () => {
      return this.focusMemory.focusPanel('Working');
    });

    this.handlers.bind('WorkingPanel.Pane.Move', ({ args }) => {
      const cur = this.focusMemory.getCurrentFocus();
      if (cur.panel !== 'Working') {
        this.focusMemory.focusPanel('Working');
      }
      const nextSub = this.store.cycle('Thinktank.KeyFocused.SubPanel', args.dir as 'next' | 'prev');
      const ui = String(nextSub).startsWith('Reference') ? 'MarkdownViewer' : 'TextEditor';
      this.focusMemory.setFocus({ panel: 'Working', subPanel: String(nextSub), uiComponent: ui });
      return nextSub;
    });

    this.handlers.bind('WorkingPanel.Pane.Focus', ({ args }) => {
      const panes = this.getOpenPaneTitles();
      if (panes.length === 0) return null;
      let targetIdx = 0;
      if (args.index === 'first') targetIdx = 0;
      else if (args.index === 'last') targetIdx = panes.length - 1;
      else targetIdx = Math.max(0, Math.min(panes.length - 1, Number(args.index) - 1));
      const subPanel = panes[targetIdx];
      const uiComponent = subPanel.startsWith('Reference') ? 'MarkdownViewer' : 'TextEditor';
      return this.focusMemory.setFocus({ panel: 'Working', subPanel, uiComponent });
    });

    this.handlers.bind('WorkingPanel.Pane.HistoryAct', ({ args }) => {
      if (args.action === 'addNew') {
        void this.createNewThink();
        return 'created';
      }
      throw new NotImplementedActionError('WorkingPanel.Pane.HistoryAct', args);
    });

    // ── ToolBar ──
    this.handlers.bind('ToolBar.Text.Focus', ({ args }) => {
      const modeMap: Record<string, string> = {
        search: 'Search',
        highlighter: 'Highlighter',
        command: 'Command',
      };
      const targetMode = modeMap[args.mode] ?? this.store.getString('ToolBar.Mode.Name');
      if (modeMap[args.mode]) {
        this.store.set('ToolBar.Mode.Name', targetMode);
      }
      return this.focusMemory.setFocus({
        panel: 'ToolBar',
        subPanel: targetMode,
        uiComponent: 'None',
      });
    });

    this.handlers.bind('ToolBar.Text.Unfocus', () => {
      return this.focusMemory.focusPanel('Working');
    });

    this.handlers.bind('ToolBar.Text.Clear', ({ args }) => {
      const mode = args.mode === 'current' ? this.store.getString('ToolBar.Mode.Name').toLowerCase() : args.mode;
      if (mode === 'highlighter') return this.store.set('ToolBar.HighlighterMode.Text', '');
      if (mode === 'search') return this.store.set('ToolBar.SearchMode.Text', '');
      if (mode === 'command') return this.store.set('ToolBar.CommandMode.Text', '');
      return '';
    });

    // ── TextEditor ──
    this.handlers.bind('TextEditor.Cursor.Focus', () => {
      return this.focusMemory.setFocus({
        panel: 'Working',
        subPanel: this.getOpenPaneTitles()[0] ?? 'Editor',
        uiComponent: 'TextEditor',
      });
    });

    this.handlers.bind('TextEditor.CurrentEditor.ActDefault', () => {
      return { passThrough: true };
    });
  }

  /** Execute any PSCC operation expression (Status mutation or Action) with explicit unimplemented notice. */
  executeExpression(
    rawExpression: string,
    meta?: { key?: string },
  ): { ok: true; result: ExecutionResult } | { ok: false; unimplemented: boolean; error: string } {
    try {
      const parsed = parseOperationExpression(rawExpression, this.registry);
      const result = this.dispatcher.execute(parsed);
      this.setNotice({
        kind: 'ok',
        message: `実行: ${parsed.raw}`,
        expression: parsed.raw,
        key: meta?.key,
      });
      return { ok: true, result };
    } catch (err) {
      if (err instanceof NotImplementedActionError) {
        const msg = `未実装: ${err.actionId}（式: ${rawExpression}）`;
        this.setNotice({
          kind: 'unimplemented',
          message: msg,
          expression: rawExpression,
          actionId: err.actionId,
          key: meta?.key,
        });
        return { ok: false, unimplemented: true, error: msg };
      }
      const msg = err instanceof Error ? err.message : String(err);
      this.setNotice({
        kind: 'error',
        message: `エラー: ${msg}`,
        expression: rawExpression,
        key: meta?.key,
      });
      return { ok: false, unimplemented: false, error: msg };
    }
  }

  /**
   * Dispatch a keyboard shortcut through the loaded KeyBindings table.
   * Returns `{ handled: true }` when a binding matched (even if unimplemented, so it never silently succeeds).
   */
  handleKeyInput(input: KeyInputLike): {
    handled: boolean;
    passThrough: boolean;
    binding?: KeyBinding;
    unimplemented?: boolean;
  } {
    const normalized = normalizeKeyInput(input);
    if (!normalized) return { handled: false, passThrough: false };

    const focus = this.focusMemory.getCurrentFocus();
    const exMode = this.store.getString('Application.Status.ExMode');

    // Escape exits active ExMode via Status mutation expression
    if (normalized === 'escape' && exMode !== 'None') {
      this.executeExpression('set Application.Status.ExMode None', { key: 'Escape' });
      return { handled: true, passThrough: false };
    }

    const matched = matchKeyBinding(this.bindings, focus, exMode, normalized);
    if (!matched) {
      return { handled: false, passThrough: false };
    }

    const outcome = this.executeExpression(matched.expression.raw, { key: matched.keySpec.raw });

    // Auto-exit ExMode after a one-shot ExApp / ExOpt command completes (except when entering ExMode itself)
    if (
      exMode !== 'None' &&
      !(
        matched.expression.kind === 'status' &&
        matched.expression.statusId === 'Application.Status.ExMode'
      )
    ) {
      this.store.set('Application.Status.ExMode', 'None');
    }

    if (
      outcome.ok &&
      outcome.result.kind === 'action' &&
      outcome.result.actionId === 'TextEditor.CurrentEditor.ActDefault'
    ) {
      return { handled: false, passThrough: true, binding: matched };
    }

    return {
      handled: true,
      passThrough: false,
      binding: matched,
      unimplemented: !outcome.ok && outcome.unimplemented,
    };
  }

  /** Focus a panel/subPanel/uiComponent cleanly through FocusMemoryManager. */
  setFocus(target: KeyFocusState): void {
    this.focusMemory.setFocus(target);
    this.emit();
  }

  // ── Persistence (`persist: true` separated by scope: app / pc / vault) ──

  async loadPersistedScope(scope: StatusScope): Promise<{ restored: string[]; skipped: { id: string; reason: string }[] }> {
    const raw = await this.host.loadPersistedStatus(scope);
    if (!raw) return { restored: [], skipped: [] };
    try {
      const data = JSON.parse(raw) as Record<string, unknown>;
      this.isRestoringPersistence = true;
      const summary = this.store.importPersisted(data, scope);
      this.emit();
      return summary;
    } catch {
      return { restored: [], skipped: [{ id: '*', reason: 'invalid JSON' }] };
    } finally {
      this.isRestoringPersistence = false;
    }
  }

  async savePersistedScope(scope: StatusScope): Promise<void> {
    if (scope === 'vault' && (!this.vault || this.vault.isReadOnly)) return;
    const data = this.store.exportPersisted(scope);
    await this.host.savePersistedStatus(scope, JSON.stringify(data, null, 2) + '\n');
  }

  async flushAllPersistedScopes(): Promise<void> {
    await this.savePersistedScope('app');
    await this.savePersistedScope('pc');
    if (this.vault && !this.vault.isReadOnly) {
      await this.savePersistedScope('vault');
    }
  }

  // ── Lifecycle & Vault operations ──

  async initialize(): Promise<void> {
    this.hello = await this.host.hello();
    await this.loadPersistedScope('app');
    await this.loadPersistedScope('pc');

    const savedVaultPath = this.store.getString('App.Vault.Path');
    if (savedVaultPath) {
      try {
        await this.openVault(savedVaultPath, false);
      } catch (err) {
        this.setNotice({
          kind: 'error',
          message: `前回のVaultを開けませんでした (${savedVaultPath}): ${err instanceof Error ? err.message : String(err)}`,
        });
      }
    } else if (this.host.kind === 'memory') {
      await this.openVault('/memory-vault', false);
    }

    this.initialized = true;
    await this.host.ready();
    this.emit();
  }

  async pickAndOpenVault(create = false): Promise<PsccVaultInfo | null> {
    const initial = this.store.getString('App.Vault.Path');
    const chosen = await this.host.pickFolder(initial);
    if (!chosen) return null;
    return this.openVault(chosen, create);
  }

  async openVault(rootPath: string, create = false): Promise<PsccVaultInfo> {
    if (this.editorDoc?.dirty) {
      await this.saveCurrentThink();
    }
    const info = await this.host.openVault(rootPath, create);
    this.vault = info;

    // Persist App.Vault.Path via Status expression (pc scope, persist: true)
    this.dispatcher.execute({
      kind: 'status',
      verb: 'set',
      statusId: 'App.Vault.Path',
      value: info.root,
      raw: `set App.Vault.Path ${JSON.stringify(info.root)}`,
    });

    // Update read-only indicator & local sync status
    this.store.setInternal('WorkingPanel.FocusedPane.IsRemoteCopy', info.isReadOnly);
    this.store.setInternal('Sync.LocalPC.State', 'idle');

    await this.loadPersistedScope('vault');
    await this.refreshThinkList();

    await this.host.setTitle(`ThinktankPSCC - ${info.root}`);

    if (this.thinks.length > 0) {
      await this.openThinkInEditor(this.thinks[0].thinkid);
    } else {
      this.editorDoc = null;
      this.referenceDoc = null;
    }

    this.setNotice({
      kind: 'info',
      message: `Vaultを開きました: ${info.root} (${this.thinks.length}件${info.isReadOnly ? '・閲覧専用' : ''})`,
    });
    this.emit();
    return info;
  }

  async refreshThinkList(): Promise<ThinkListItem[]> {
    if (!this.vault) return [];
    const heads = await this.host.listThinks();
    const list: ThinkListItem[] = heads.map((h) => {
      const parsed = parseMdRecord(h.head, h.id);
      const fallbackIso = new Date(h.mtimeMs).toISOString();
      return {
        thinkid: h.id,
        title: parsed.title || h.id,
        category: parsed.category,
        keywords: parsed.keywords ?? '',
        createdAt: parsed.createdAt || fallbackIso,
        updatedAt: parsed.updatedAt || fallbackIso,
        mtimeMs: h.mtimeMs,
        size: h.size,
      };
    });
    list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.thinkid.localeCompare(a.thinkid));
    this.thinks = list;

    if (list.length > 0 && !this.store.getString('ThinktankPanel.Filter.CursorPosID')) {
      this.store.setInternal('ThinktankPanel.Filter.CursorPos', 1);
      this.store.setInternal('ThinktankPanel.Filter.CursorPosID', list[0].thinkid);
      this.store.setInternal('ThinktankPanel.CurrentItem.ID', list[0].thinkid);
    }
    this.emit();
    return list;
  }

  async setFilterQuery(query: string): Promise<void> {
    this.filterQuery = query;
    const trimmed = query.trim();
    if (!trimmed || !this.vault) {
      this.bodySearchHits = null;
      this.emit();
      return;
    }
    const terms = trimmed.split(/\s+/).filter(Boolean);
    const hits = await this.host.searchBodies(terms);
    const allMatch = new Set<string>();
    for (const [id, idxs] of Object.entries(hits)) {
      if (idxs.length >= terms.length) allMatch.add(id);
    }
    this.bodySearchHits = allMatch;
    this.emit();
  }

  getFilteredThinks(): ThinkListItem[] {
    const trimmed = this.filterQuery.trim().toLowerCase();
    if (!trimmed) return [...this.thinks];
    const terms = trimmed.split(/\s+/).filter(Boolean);
    return this.thinks.filter((item) => {
      const metaHay = `${item.thinkid} ${item.title} ${item.keywords} ${item.category}`.toLowerCase();
      if (terms.every((t) => metaHay.includes(t))) return true;
      return this.bodySearchHits?.has(item.thinkid) ?? false;
    });
  }

  async openThinkInEditor(thinkid: string, opts: { pushHistory?: boolean } = {}): Promise<OpenThinkDoc | null> {
    if (!this.vault) return null;
    if (this.editorDoc?.dirty && this.editorDoc.thinkid !== thinkid) {
      await this.saveCurrentThink();
    }
    const raw = await this.host.readThink(thinkid);
    if (!raw) return null;
    const parsed = parseMdRecord(raw.md, thinkid);
    const fallbackIso = new Date(raw.mtimeMs).toISOString();

    this.editorDoc = {
      thinkid,
      title: parsed.title || thinkid,
      category: parsed.category,
      keywords: parsed.keywords ?? '',
      relatedIds: parsed.relatedIds ?? '',
      createdAt: parsed.createdAt || fallbackIso,
      updatedAt: parsed.updatedAt || fallbackIso,
      body: parsed.body,
      mtimeMs: raw.mtimeMs,
      dirty: false,
    };

    if (opts.pushHistory !== false) {
      const existingIdx = this.fileHistory.indexOf(thinkid);
      if (existingIdx >= 0) this.fileHistory.splice(existingIdx, 1);
      this.fileHistory.push(thinkid);
      if (this.fileHistory.length > 30) this.fileHistory.shift();
      this.store.setInternal('WorkingPanel.FocusedPane.FileHistory', this.fileHistory.join(','));
      this.store.setInternal('WorkingPanel.FocusedPane.FileHistoryMax', this.fileHistory.length);
      this.store.setInternal('WorkingPanel.FocusedPane.FileHistoryPos', this.fileHistory.length);
    }

    const idxInList = this.getFilteredThinks().findIndex((t) => t.thinkid === thinkid);
    if (idxInList >= 0) {
      this.store.setInternal('ThinktankPanel.Filter.CursorPos', idxInList + 1);
      this.store.setInternal('ThinktankPanel.Filter.CursorPosID', thinkid);
      this.store.setInternal('ThinktankPanel.CurrentItem.ID', thinkid);
    }

    this.focusMemory.setFocus({
      panel: 'Working',
      subPanel: `Editor:${thinkid}`,
      uiComponent: 'TextEditor',
    });

    this.syncPaneCountStatus();
    this.emit();
    return this.editorDoc;
  }

  async openThinkInReference(thinkid: string): Promise<OpenThinkDoc | null> {
    if (!this.vault) return null;
    const raw = await this.host.readThink(thinkid);
    if (!raw) return null;
    const parsed = parseMdRecord(raw.md, thinkid);
    const fallbackIso = new Date(raw.mtimeMs).toISOString();
    this.referenceDoc = {
      thinkid,
      title: parsed.title || thinkid,
      category: parsed.category,
      keywords: parsed.keywords ?? '',
      relatedIds: parsed.relatedIds ?? '',
      createdAt: parsed.createdAt || fallbackIso,
      updatedAt: parsed.updatedAt || fallbackIso,
      body: parsed.body,
      mtimeMs: raw.mtimeMs,
      dirty: false,
    };
    if (!this.showReferencePane) {
      this.executeExpression('WorkingPanel.Pane.Add kind=reference');
    }
    this.emit();
    return this.referenceDoc;
  }

  async createNewThink(initialTitle = '新しいThink'): Promise<OpenThinkDoc | null> {
    if (!this.vault) {
      this.setNotice({ kind: 'error', message: '先にVaultフォルダを開いてください。' });
      return null;
    }
    if (this.vault.isReadOnly) {
      this.setNotice({ kind: 'error', message: '閲覧専用Vaultでは新規作成できません。' });
      return null;
    }
    if (this.editorDoc?.dirty) {
      await this.saveCurrentThink();
    }

    const now = new Date();
    const nowIso = now.toISOString();
    let thinkid = generateThinkId(now);
    const existingIds = new Set(this.thinks.map((t) => t.thinkid));
    let seq = 1;
    while (existingIds.has(thinkid)) {
      thinkid = `${generateThinkId(now)}-${seq++}`;
    }

    const md = serializeMdRecord({
      thinkid,
      category: 'memo',
      title: initialTitle,
      keywords: null,
      relatedIds: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      body: `# ${initialTitle}\n\n`,
    });

    await this.host.writeThink(thinkid, md, false);
    await this.refreshThinkList();
    const doc = await this.openThinkInEditor(thinkid);
    this.setNotice({ kind: 'ok', message: `新規Thinkを作成しました: ${thinkid}` });
    return doc;
  }

  editCurrentThink(patch: { title?: string; body?: string; keywords?: string; category?: string }): void {
    if (!this.editorDoc || this.vault?.isReadOnly) return;
    this.editorDoc = {
      ...this.editorDoc,
      ...(patch.title !== undefined ? { title: patch.title } : {}),
      ...(patch.body !== undefined ? { body: patch.body } : {}),
      ...(patch.keywords !== undefined ? { keywords: patch.keywords } : {}),
      ...(patch.category !== undefined ? { category: patch.category } : {}),
      dirty: true,
    };
    this.emit();
  }

  async saveCurrentThink(): Promise<boolean> {
    if (!this.editorDoc || !this.vault) return false;
    if (this.vault.isReadOnly) {
      this.setNotice({ kind: 'error', message: '閲覧専用Vaultは保存できません。' });
      return false;
    }
    const nowIso = new Date().toISOString();
    const md = serializeMdRecord({
      thinkid: this.editorDoc.thinkid,
      category: this.editorDoc.category,
      title: this.editorDoc.title,
      keywords: this.editorDoc.keywords || null,
      relatedIds: this.editorDoc.relatedIds || null,
      createdAt: this.editorDoc.createdAt || nowIso,
      updatedAt: nowIso,
      body: this.editorDoc.body,
    });

    const saved = await this.host.writeThink(this.editorDoc.thinkid, md, true);
    this.editorDoc = {
      ...this.editorDoc,
      updatedAt: nowIso,
      mtimeMs: saved.mtimeMs,
      dirty: false,
    };
    await this.refreshThinkList();
    this.setNotice({
      kind: 'ok',
      message: `保存しました: ${this.editorDoc.thinkid}.md${saved.backupFile ? `（直前版を退避: ${saved.backupFile}）` : ''}`,
    });
    return true;
  }

  private async handleBeforeClose(): Promise<void> {
    try {
      if (this.editorDoc?.dirty) {
        await this.saveCurrentThink();
      }
      await this.flushAllPersistedScopes();
    } finally {
      await this.host.closeWindow();
    }
  }

  getSnapshot(): PsccSnapshot {
    const checkedCsv = this.store.getString('Application.CheckedItem.IDs');
    const historyCsv = this.store.getString('WorkingPanel.FocusedPane.FileHistory');
    const panes: PsccPaneInfo[] = [
      {
        id: 'editor',
        title: this.editorDoc ? `編集: ${this.editorDoc.title}` : '編集ペイン',
        kind: 'editor',
        thinkid: this.editorDoc?.thinkid ?? null,
      },
    ];
    if (this.showReferencePane) {
      panes.push({
        id: 'reference',
        title: this.referenceDoc ? `参照: ${this.referenceDoc.title}` : '参照ペイン',
        kind: 'reference',
        thinkid: this.referenceDoc?.thinkid ?? null,
      });
    }

    const implementedBindingsCount = this.bindings.filter(
      (b) => b.expression.kind === 'status' || this.handlers.isImplemented(b.expression.actionId),
    ).length;

    const statusSnapshot: Record<string, StatusValue> = {
      'Application.PanelDisplay.Mode': this.store.get('Application.PanelDisplay.Mode'),
      'Application.Display.Zoom': this.store.get('Application.Display.Zoom'),
      'Application.Status.ExMode': this.store.get('Application.Status.ExMode'),
      'App.Vault.Path': this.store.get('App.Vault.Path'),
      'Thinktank.KeyFocused.Panel': this.store.get('Thinktank.KeyFocused.Panel'),
      'Thinktank.KeyFocused.SubPanel': this.store.get('Thinktank.KeyFocused.SubPanel'),
      'Thinktank.KeyFocused.UIComponent': this.store.get('Thinktank.KeyFocused.UIComponent'),
      'ThinktankPanel.Area.IsOpen': this.store.get('ThinktankPanel.Area.IsOpen'),
      'WorkingPanel.Panes.Count': this.store.get('WorkingPanel.Panes.Count'),
      'WorkingPanel.FocusedPane.IsRemoteCopy': this.store.get('WorkingPanel.FocusedPane.IsRemoteCopy'),
      'TextEditor.LineNumbers.IsVisible': this.store.get('TextEditor.LineNumbers.IsVisible'),
      'TextEditor.WordWrap.IsVisible': this.store.get('TextEditor.WordWrap.IsVisible'),
      'Inbox.PendingItem.Count': this.store.get('Inbox.PendingItem.Count'),
      'Sync.LocalPC.State': this.store.get('Sync.LocalPC.State'),
    };

    return {
      initialized: this.initialized,
      hostKind: this.host.kind,
      hello: this.hello,
      vault: this.vault,
      thinks: [...this.thinks],
      filteredThinks: this.getFilteredThinks(),
      filterQuery: this.filterQuery,
      editorDoc: this.editorDoc ? { ...this.editorDoc } : null,
      referenceDoc: this.referenceDoc ? { ...this.referenceDoc } : null,
      showReferencePane: this.showReferencePane,
      panes,
      focus: this.focusMemory.getCurrentFocus(),
      exMode: this.store.getString('Application.Status.ExMode'),
      panelDisplayMode: this.store.getString('Application.PanelDisplay.Mode'),
      zoom: this.store.getNumber('Application.Display.Zoom'),
      isThinktankPanelOpen: this.store.getBoolean('ThinktankPanel.Area.IsOpen'),
      lineNumbersVisible: this.store.getBoolean('TextEditor.LineNumbers.IsVisible'),
      wordWrapVisible: this.store.getBoolean('TextEditor.WordWrap.IsVisible'),
      isRemoteCopy: this.store.getBoolean('WorkingPanel.FocusedPane.IsRemoteCopy'),
      inboxPendingCount: this.store.getNumber('Inbox.PendingItem.Count'),
      syncState: this.store.getString('Sync.LocalPC.State'),
      cursorPos: this.store.getNumber('ThinktankPanel.Filter.CursorPos'),
      cursorPosId: this.store.getString('ThinktankPanel.Filter.CursorPosID'),
      checkedIds: checkedCsv ? checkedCsv.split(',').filter(Boolean) : [],
      fileHistory: historyCsv ? historyCsv.split(',').filter(Boolean) : [],
      fileHistoryPos: this.store.getNumber('WorkingPanel.FocusedPane.FileHistoryPos'),
      fileHistoryMax: this.store.getNumber('WorkingPanel.FocusedPane.FileHistoryMax'),
      bindingsCount: this.bindings.length,
      bindingErrors: [...this.bindingErrors],
      implementedBindingsCount,
      lastNotice: this.lastNotice,
      statusSnapshot,
    };
  }
}
