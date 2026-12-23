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
import { parseOperationExpression, type OperationExpression } from '../parser/expression.ts';
import type { Registry } from '../registry/define.ts';
import type { StatusScope, StatusValue } from '../registry/types.ts';
import type { FocusMemoryManager, KeyFocusState } from '../store/focusMemory.ts';
import { StatusStore } from '../store/statusStore.ts';
import { generateThinkId, parseMdRecord, serializeMdRecord } from '../vault/mdFormat.ts';
import {
  clampPos,
  createEmptyUndoState,
  deleteForwardText,
  eraseBackwardText,
  moveCursor,
  moveCursorTo,
  pushUndoEntry,
  type EditorUndoState,
} from './editorTextOps.ts';
import type { PsccHost, PsccHostHello, PsccHtmlFileItem, PsccVaultInfo } from './hostAdapter.ts';
import {
  extractHtmlFromThinkBody,
  prepareSafeHtmlDocument,
  type PreparedHtmlResult,
} from './htmlSanitizer.ts';
import { matchKeyBinding, normalizeKeyInput, type KeyInputLike } from './keyMatcher.ts';
import {
  createHorizontalPaneLayout,
  createSinglePaneLayout,
  getLayoutPaneOrder,
  insertPaneInLayout,
  parsePaneLayout,
  removePaneFromLayout,
  resizeAdjacentChildren,
  serializePaneLayout,
  type PaneGroupNode,
  type PaneKind,
  type SplitDirection,
} from './paneLayout.ts';
import {
  clampAreaWidth,
  COLLAPSIBLE_PANELS,
  isCollapsiblePanel,
  MIN_AREA_WIDTH,
  PANEL_STATUS_KEYS,
  PANEL_UI_MODES,
  panelModeToFocusTarget,
  resolveTargetCollapsiblePanel,
  STEP_WIDTH_DELTA,
  type AreaWidthMode,
  type CollapsiblePanelId,
  type PanelAreaState,
} from './panelLayout.ts';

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

export type HtmlPaneSourceKind = 'file' | 'think';

export interface PsccPaneInfo {
  readonly id: string;
  readonly index: number; // 1-based in display order
  readonly title: string;
  readonly kind: PaneKind;
  readonly thinkid: string | null;
  readonly doc: OpenThinkDoc | null;
  readonly htmlSource: HtmlPaneSourceKind;
  readonly htmlPath: string | null;
  readonly htmlPrepared: PreparedHtmlResult | null;
  readonly fileHistory: readonly string[];
  readonly fileHistoryPos: number;
  readonly caretPos: number;
  readonly selectionEnd: number;
  readonly isFocused: boolean;
}

interface PersistedPaneEntry {
  id: string;
  kind: PaneKind;
  thinkid: string | null;
  htmlSource: HtmlPaneSourceKind;
  htmlPath: string | null;
}

interface InternalPane {
  id: string;
  kind: PaneKind;
  doc: OpenThinkDoc | null;
  htmlSource: HtmlPaneSourceKind;
  htmlPath: string | null;
  htmlRaw: string;
  htmlPrepared: PreparedHtmlResult | null;
  fileHistory: string[];
  fileHistoryPos: number;
  caretPos: number;
  selectionEnd: number;
  undoState: EditorUndoState;
}

export interface PsccSnapshot {
  readonly initialized: boolean;
  readonly hostKind: 'webview2' | 'memory';
  readonly hello: PsccHostHello | null;
  readonly vault: PsccVaultInfo | null;
  readonly thinks: readonly ThinkListItem[];
  readonly filteredThinks: readonly ThinkListItem[];
  readonly htmlFiles: readonly PsccHtmlFileItem[];
  readonly filterQuery: string;
  /** Focused editor doc (or first editor pane's doc for Stage 1 compatibility). */
  readonly editorDoc: OpenThinkDoc | null;
  /** First reference pane's doc (for Stage 1 compatibility). */
  readonly referenceDoc: OpenThinkDoc | null;
  /** Whether any reference pane is currently open (for Stage 1 compatibility). */
  readonly showReferencePane: boolean;
  readonly panes: readonly PsccPaneInfo[];
  readonly layout: PaneGroupNode;
  readonly focusedPaneId: string;
  readonly focusedPane: PsccPaneInfo | null;
  readonly maxPanes: number;
  readonly pendingClosePaneId: string | null;
  readonly paneMenuOpenForId: string | null;
  readonly historyMenuOpenForId: string | null;
  readonly activeSubComponentIndex: number;
  readonly focusVersion: number;
  readonly lastCopiedTag: string | null;
  readonly focus: KeyFocusState;
  readonly exMode: string;
  readonly exModeModKey: string;
  readonly panelDisplayMode: string;
  readonly zoom: number;
  readonly isThinktankPanelOpen: boolean;
  readonly panels: Readonly<Record<CollapsiblePanelId, PanelAreaState>>;
  readonly toolBarMode: string;
  readonly lineNumbersVisible: boolean;
  readonly wordWrapVisible: boolean;
  readonly minimapVisible: boolean;
  readonly fullWidthSpaceVisible: boolean;
  readonly unicodeHighlightVisible: boolean;
  readonly bracketPairColorizationVisible: boolean;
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

const OPEN_STATUS_TO_PANEL: Readonly<Record<string, CollapsiblePanelId>> = {
  'ThinktankPanel.Area.IsOpen': 'Thinktank',
  'SeedsPanel.Area.IsOpen': 'Seeds',
  'WorkingSettingPanel.Area.IsOpen': 'WorkingSetting',
  'HarvestPanel.Area.IsOpen': 'Harvest',
};

const MODE_STATUS_TO_PANEL: Readonly<Record<string, CollapsiblePanelId>> = {
  'ThinktankPanel.Mode.Name': 'Thinktank',
  'SeedsPanel.Mode.Name': 'Seeds',
  'WorkingSettingPanel.Mode.Name': 'WorkingSetting',
  'HarvestPanel.Mode.Name': 'Harvest',
};

const SUPPORTED_PANE_MODES = ['Texteditor', 'Markdown', 'Html'] as const;

function paneUiComponent(kind: PaneKind): 'TextEditor' | 'MarkdownViewer' | 'Html' {
  if (kind === 'reference') return 'MarkdownViewer';
  if (kind === 'html') return 'Html';
  return 'TextEditor';
}

function paneModeFromKind(kind: PaneKind): 'Texteditor' | 'Markdown' | 'Html' {
  if (kind === 'reference') return 'Markdown';
  if (kind === 'html') return 'Html';
  return 'Texteditor';
}

function kindFromPaneMode(mode: string): PaneKind | null {
  if (mode === 'Texteditor' || mode === 'Working') return 'editor';
  if (mode === 'Markdown') return 'reference';
  if (mode === 'Html') return 'html';
  return null;
}

function formatPaneDisplayTitle(pane: InternalPane): string {
  if (pane.kind === 'editor') {
    return pane.doc ? `編集: ${pane.doc.title}` : '編集ペイン';
  }
  if (pane.kind === 'reference') {
    return pane.doc ? `参照: ${pane.doc.title}` : '参照ペイン';
  }
  if (pane.htmlSource === 'file' && pane.htmlPath) {
    return `HTML: ${pane.htmlPath}`;
  }
  if (pane.htmlSource === 'think' && pane.doc) {
    return `HTML(Think): ${pane.doc.title}`;
  }
  return 'HTMLペイン';
}

/**
 * ThinktankPSCC Stage 2 application controller (Multi-Pane, HTML Pane, Editor-centric Keys + ExMode, FocusMemory).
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
  private htmlFiles: PsccHtmlFileItem[] = [];
  private bodySearchHits: Set<string> | null = null;
  private filterQuery = '';

  private nextPaneSeq = 1;
  private panes = new Map<string, InternalPane>();
  private layout: PaneGroupNode;
  private focusedPaneId: string;
  private pendingClosePaneId: string | null = null;
  private paneMenuOpenForId: string | null = null;
  private historyMenuOpenForId: string | null = null;
  private activeSubComponentIndex = 0;
  private focusVersion = 0;
  private lastCopiedTag: string | null = null;
  private exModeModKey = '';
  private exModeEntryKey: string | null = null;

  private bindings: KeyBinding[] = [];
  private bindingErrors: KeyBindingError[] = [];
  private lastNotice: OperationNotice | null = null;
  private isRestoringPersistence = false;
  private isSyncingPaneStatuses = false;
  private persistenceLoaded = false;

  constructor(host: PsccHost, defaultKeyBindingsText = '') {
    this.host = host;
    this.registry = createDefaultRegistry();
    this.store = new StatusStore(this.registry);
    this.handlers = createDefaultHandlerRegistry(this.registry);
    this.dispatcher = new OperationDispatcher(this.registry, this.store, this.handlers);

    // Initialize default single Editor pane
    const initialPane = this.createEmptyInternalPane('editor', 'Pane1');
    this.nextPaneSeq = 2;
    this.panes.set(initialPane.id, initialPane);
    this.layout = createSinglePaneLayout(initialPane.id);
    this.focusedPaneId = initialPane.id;

    const hooks = installDefaultStatusHooks(this.store, {
      getPanelOrder: () => this.getFocusablePanelOrder(),
      getOpenWorkingPanes: () => this.getOrderedPaneIds(),
      getUiComponentForWorkingPane: (paneId) => {
        const p = this.panes.get(paneId);
        return p ? paneUiComponent(p.kind) : 'TextEditor';
      },
      getSubPanelsForPanel: (panel) => {
        if (isCollapsiblePanel(panel)) {
          const mode = this.store.getString(PANEL_STATUS_KEYS[panel].modeName);
          return [panelModeToFocusTarget(panel, mode).subPanel];
        }
        if (panel === 'ToolBar') return [this.store.getString('ToolBar.Mode.Name')];
        return ['Main'];
      },
      getDefaultTargetForPanel: (panel) => {
        if (isCollapsiblePanel(panel)) {
          const mode = this.store.getString(PANEL_STATUS_KEYS[panel].modeName);
          return panelModeToFocusTarget(panel, mode);
        }
        if (panel === 'ToolBar') {
          return { subPanel: this.store.getString('ToolBar.Mode.Name'), uiComponent: 'None' };
        }
        return null;
      },
    });
    this.focusMemory = hooks.focusMemory;

    // Cycle WorkingPanel.FocusedPane.Mode through implemented pane modes (Texteditor <-> Markdown <-> Html)
    const disposeModeCycle = this.store.registerCycleHook(
      'WorkingPanel.FocusedPane.Mode',
      ({ currentValue, direction }) => {
        const cur = String(currentValue);
        const idx = (SUPPORTED_PANE_MODES as readonly string[]).indexOf(cur);
        const base = idx >= 0 ? idx : 0;
        const delta = direction === 'next' ? 1 : -1;
        return SUPPORTED_PANE_MODES[(base + delta + SUPPORTED_PANE_MODES.length) % SUPPORTED_PANE_MODES.length];
      },
    );

    // Apply hook for WorkingPanel.FocusedPane.Mode -> convert focused pane kind safely
    const disposeModeApply = this.store.registerApplyHook(
      'WorkingPanel.FocusedPane.Mode',
      ({ previousValue, nextValue, source }) => {
        if (source === 'internal' || source === 'restore' || this.isSyncingPaneStatuses) return;
        const pane = this.getFocusedPaneInternal();
        if (!pane) return previousValue;

        const targetMode = String(nextValue);
        const targetKind = kindFromPaneMode(targetMode);
        if (!targetKind) {
          this.setNotice({
            kind: 'unimplemented',
            message: `未実装: ペインモード「${targetMode}」は段階Aの範囲外です（候補のみ維持）`,
            expression: `set WorkingPanel.FocusedPane.Mode ${targetMode}`,
          });
          return previousValue;
        }

        const converted = this.tryConvertPaneKind(pane, targetKind);
        if (!converted.ok) {
          this.setNotice({
            kind: 'info',
            message: converted.reason,
          });
          return previousValue;
        }
        return paneModeFromKind(pane.kind);
      },
    );

    // Apply hook for WorkingPanel.Panes.Layout -> accept validated layout JSON through StatusStore
    const disposeLayoutApply = this.store.registerApplyHook(
      'WorkingPanel.Panes.Layout',
      ({ nextValue, source }) => {
        if (this.isSyncingPaneStatuses || source === 'internal' || source === 'restore') return;
        const parsed = parsePaneLayout(String(nextValue), this.getOrderedPaneIds());
        if (parsed) {
          this.layout = parsed;
          return serializePaneLayout(parsed);
        }
        return serializePaneLayout(this.layout);
      },
    );

    this.disposeHooks = () => {
      hooks.dispose();
      disposeModeCycle();
      disposeModeApply();
      disposeLayoutApply();
    };

    this.bindHandlers();

    if (defaultKeyBindingsText) {
      this.loadKeyBindingsTable(defaultKeyBindingsText);
    }

    // Persist any `persist: true` Status automatically when changed (only after initial scopes load)
    this.disposeStoreSub = this.store.subscribe((event) => {
      const def = this.registry.getStatus(event.statusId);
      if (
        def?.persist &&
        this.persistenceLoaded &&
        !this.isRestoringPersistence &&
        event.source !== 'internal' &&
        event.source !== 'restore'
      ) {
        void this.savePersistedScope(def.scope);
      }

      if (event.statusId === 'Application.Status.ExMode' && event.nextValue === 'None') {
        this.exModeModKey = '';
        this.exModeEntryKey = null;
      }

      // Auto-redirect focus to Working when a focused panel's Area closes (preserving FocusMemory!)
      const closedPanel = OPEN_STATUS_TO_PANEL[event.statusId];
      if (closedPanel && event.nextValue === false) {
        const curPanel = this.store.getString('Thinktank.KeyFocused.Panel');
        if (curPanel === closedPanel) {
          this.redirectFocusToWorking();
        }
      }

      // Auto-redirect focus to Working when Edit mode hides Seeds/Harvest while focused
      if (event.statusId === 'Application.PanelDisplay.Mode' && event.nextValue === 'Edit') {
        const curPanel = this.store.getString('Thinktank.KeyFocused.Panel');
        if (curPanel === 'Seeds' || curPanel === 'Harvest') {
          this.redirectFocusToWorking();
        }
      }

      // Sync SubPanel/UIComponent when a focused panel switches its Mode.Name
      const modePanel = MODE_STATUS_TO_PANEL[event.statusId];
      if (modePanel && event.source !== 'restore') {
        const curPanel = this.store.getString('Thinktank.KeyFocused.Panel');
        if (curPanel === modePanel) {
          const target = panelModeToFocusTarget(modePanel, String(event.nextValue));
          this.focusMemory.setFocus({
            panel: modePanel,
            subPanel: target.subPanel,
            uiComponent: target.uiComponent,
          });
          this.activeSubComponentIndex = 0;
          this.focusVersion += 1;
        }
      }

      if (event.statusId === 'Thinktank.KeyFocused.Panel' || event.statusId === 'Thinktank.KeyFocused.SubPanel') {
        const panel = this.store.getString('Thinktank.KeyFocused.Panel');
        const sub = this.store.getString('Thinktank.KeyFocused.SubPanel');
        this.activeSubComponentIndex = 0;
        this.focusVersion += 1;
        if (panel === 'Working' && this.panes.has(sub) && sub !== this.focusedPaneId) {
          this.focusedPaneId = sub;
          this.syncFocusedPaneStatuses();
        }
      }

      if (
        event.statusId === 'WorkingPanel.FocusedPane.FileHistoryPos' &&
        (event.source === 'step' || event.source === 'set')
      ) {
        const pane = this.getFocusedPaneInternal();
        if (pane) {
          const idx = (event.nextValue as number) - 1;
          const targetId = pane.fileHistory[idx];
          pane.fileHistoryPos = event.nextValue as number;
          if (targetId && targetId !== pane.doc?.thinkid) {
            void this.openThinkInPane(pane.id, targetId, { pushHistory: false });
          }
        }
      }
      this.emit();
    });

    this.disposeBeforeClose = this.host.onBeforeClose(() => {
      void this.handleBeforeClose();
    });

    this.store.setInternal('WorkingPanel.Panes.Count', this.panes.size);
    this.syncFocusedPaneStatuses();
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

  private createEmptyInternalPane(kind: PaneKind, explicitId?: string): InternalPane {
    const id = explicitId ?? `Pane${this.nextPaneSeq++}`;
    return {
      id,
      kind,
      doc: null,
      htmlSource: 'file',
      htmlPath: null,
      htmlRaw: '',
      htmlPrepared: null,
      fileHistory: [],
      fileHistoryPos: 0,
      caretPos: 0,
      selectionEnd: 0,
      undoState: createEmptyUndoState(),
    };
  }

  private getOrderedPaneIds(): string[] {
    const inLayout = getLayoutPaneOrder(this.layout).filter((id) => this.panes.has(id));
    for (const id of this.panes.keys()) {
      if (!inLayout.includes(id)) inLayout.push(id);
    }
    return inLayout;
  }

  private getFocusedPaneInternal(): InternalPane | null {
    const direct = this.panes.get(this.focusedPaneId);
    if (direct) return direct;
    const firstId = this.getOrderedPaneIds()[0];
    if (!firstId) return null;
    this.focusedPaneId = firstId;
    return this.panes.get(firstId) ?? null;
  }

  private findOtherEditorPaneForThink(thinkid: string, excludePaneId?: string): InternalPane | null {
    for (const pane of this.panes.values()) {
      if (pane.id === excludePaneId) continue;
      if (pane.kind === 'editor' && pane.doc?.thinkid === thinkid) {
        return pane;
      }
    }
    return null;
  }

  private serializeDisplayEntries(): string {
    const entries: PersistedPaneEntry[] = this.getOrderedPaneIds()
      .map((id) => this.panes.get(id))
      .filter((p): p is InternalPane => Boolean(p))
      .map((p) => ({
        id: p.id,
        kind: p.kind,
        thinkid: p.doc?.thinkid ?? null,
        htmlSource: p.htmlSource,
        htmlPath: p.htmlPath,
      }));
    return JSON.stringify(entries);
  }

  private syncFocusedPaneStatuses(): void {
    const order = this.getOrderedPaneIds();
    const pane = this.getFocusedPaneInternal();
    const prevSync = this.isSyncingPaneStatuses;
    this.isSyncingPaneStatuses = true;
    try {
      if (!pane) {
        this.store.setInternal('WorkingPanel.FocusedPane.ID', '');
        this.store.setInternal('WorkingPanel.FocusedPane.Kind', 'editor');
        this.store.setInternal('WorkingPanel.FocusedPane.Target', '');
        this.store.setInternal('WorkingPanel.FocusedPane.Index', 0);
        this.store.setInternal('WorkingPanel.FocusedPane.Mode', 'Working');
        this.store.setInternal('WorkingPanel.FocusedPane.FileHistory', '');
        this.store.setInternal('WorkingPanel.FocusedPane.FileHistoryMax', 0);
        this.store.setInternal('WorkingPanel.FocusedPane.FileHistoryPos', 0);
        this.store.setInternal('TextEditor.CurrentEditor.CursorPos', 0);
        return;
      }
      const idx = order.indexOf(pane.id);
      const target =
        pane.kind === 'html' && pane.htmlSource === 'file'
          ? (pane.htmlPath ?? '')
          : (pane.doc?.thinkid ?? '');
      this.store.setInternal('WorkingPanel.FocusedPane.ID', pane.id);
      this.store.setInternal('WorkingPanel.FocusedPane.Kind', pane.kind);
      this.store.setInternal('WorkingPanel.FocusedPane.Target', target);
      this.store.setInternal('WorkingPanel.FocusedPane.Index', idx >= 0 ? idx + 1 : 0);
      this.store.setInternal('WorkingPanel.FocusedPane.Mode', paneModeFromKind(pane.kind));
      this.store.setInternal('WorkingPanel.FocusedPane.FileHistory', pane.fileHistory.join(','));
      this.store.setInternal('WorkingPanel.FocusedPane.FileHistoryMax', pane.fileHistory.length);
      this.store.setInternal('WorkingPanel.FocusedPane.FileHistoryPos', pane.fileHistoryPos);
      this.store.setInternal('TextEditor.CurrentEditor.CursorPos', pane.caretPos);
      this.store.setInternal(
        'WorkingPanel.FocusedPane.IsRemoteCopy',
        Boolean(this.vault?.isReadOnly),
      );
    } finally {
      this.isSyncingPaneStatuses = prevSync;
    }
  }

  private syncAllPaneStatuses(opts: { persistToStore?: boolean } = {}): void {
    const order = this.getOrderedPaneIds();
    const prevSync = this.isSyncingPaneStatuses;
    this.isSyncingPaneStatuses = true;
    try {
      this.store.setInternal('WorkingPanel.Panes.Count', order.length);
      const layoutJson = serializePaneLayout(this.layout);
      const displayJson = this.serializeDisplayEntries();
      if (opts.persistToStore !== false && !this.isRestoringPersistence) {
        this.store.set('WorkingPanel.Panes.Layout', layoutJson);
        this.store.set('WorkingPanel.Panes.Display', displayJson);
      } else {
        this.store.setInternal('WorkingPanel.Panes.Layout', layoutJson);
        this.store.setInternal('WorkingPanel.Panes.Display', displayJson);
      }
    } finally {
      this.isSyncingPaneStatuses = prevSync;
    }
    this.syncFocusedPaneStatuses();
  }

  private tryConvertPaneKind(pane: InternalPane, targetKind: PaneKind): { ok: true } | { ok: false; reason: string } {
    if (pane.kind === targetKind) return { ok: true };

    if (pane.kind === 'editor' && pane.doc?.dirty) {
      return {
        ok: false,
        reason: `ペイン ${pane.id} に未保存の変更があるため、先に保存してください (Ctrl+S)。`,
      };
    }

    if (targetKind === 'editor' && pane.doc) {
      const conflict = this.findOtherEditorPaneForThink(pane.doc.thinkid, pane.id);
      if (conflict) {
        return {
          ok: false,
          reason: `Think「${pane.doc.thinkid}」は別ペイン(${conflict.id})で編集中のため、重複編集を防止して参照モードを維持します。`,
        };
      }
    }

    pane.kind = targetKind;
    if (targetKind === 'html') {
      if (pane.doc) {
        pane.htmlSource = 'think';
        const extracted = extractHtmlFromThinkBody(pane.doc.body);
        pane.htmlRaw = extracted.html;
        pane.htmlPrepared = prepareSafeHtmlDocument(extracted.html, { title: pane.doc.title });
      } else if (this.htmlFiles.length > 0) {
        pane.htmlSource = 'file';
        pane.htmlPath = this.htmlFiles[0].path;
        void this.loadHtmlFileIntoPane(pane.id, this.htmlFiles[0].path);
      } else {
        pane.htmlPrepared = prepareSafeHtmlDocument(extractHtmlFromThinkBody('').html, { title: 'HTML' });
      }
    } else if (pane.doc) {
      pane.doc = { ...pane.doc, dirty: false };
    }

    const curFocus = this.focusMemory.getCurrentFocus();
    if (curFocus.panel === 'Working' && curFocus.subPanel === pane.id) {
      this.focusMemory.setFocus({
        panel: 'Working',
        subPanel: pane.id,
        uiComponent: paneUiComponent(pane.kind),
      });
    }
    this.syncAllPaneStatuses({ persistToStore: true });
    return { ok: true };
  }

  /** Replace active KeyBindings table at runtime (all expressions validated at load time). */
  loadKeyBindingsTable(tableText: string): { bindings: readonly KeyBinding[]; errors: readonly KeyBindingError[] } {
    const parsed = parseKeyBindingsTable(tableText, this.registry);
    this.bindings = [...parsed.bindings];
    this.bindingErrors = [...parsed.errors];
    this.emit();
    return parsed;
  }

  /** Accurate per-expression implementation check (including arg-level partial support). */
  isExpressionImplemented(expr: OperationExpression): boolean {
    if (expr.kind === 'status') return true;
    if (!this.handlers.isImplemented(expr.actionId)) return false;

    if (expr.actionId === 'FocusedPanel.List.Move' || expr.actionId === 'FocusedPanel.List.Act') {
      return expr.args.list === 'filter';
    }
    if (expr.actionId === 'TextEditor.Cursor.Move') {
      return expr.args.unit === 'char' || expr.args.unit === 'word' || expr.args.unit === 'line';
    }
    if (expr.actionId === 'TextEditor.Cursor.MoveTo') {
      return expr.args.target === 'lineStart' || expr.args.target === 'lineEnd';
    }
    return true;
  }

  listKeyBindingsWithStatus(): KeyBindingStatusEntry[] {
    return this.bindings.map((binding) => ({
      binding,
      status: this.isExpressionImplemented(binding.expression) ? 'implemented' : 'unimplemented',
    }));
  }

  private isPanelVisibleInCurrentMode(panel: CollapsiblePanelId): boolean {
    if (panel === 'Seeds' || panel === 'Harvest') {
      return this.store.getString('Application.PanelDisplay.Mode') === 'Think';
    }
    return true;
  }

  private isPanelOpen(panel: CollapsiblePanelId): boolean {
    return this.isPanelVisibleInCurrentMode(panel) && this.store.getBoolean(PANEL_STATUS_KEYS[panel].isOpen);
  }

  private getFocusablePanelOrder(): string[] {
    const order: string[] = [];
    if (this.isPanelOpen('Thinktank')) order.push('Thinktank');
    if (this.isPanelOpen('Seeds')) order.push('Seeds');
    if (this.isPanelOpen('WorkingSetting')) order.push('WorkingSetting');
    order.push('Working');
    if (this.isPanelOpen('Harvest')) order.push('Harvest');
    order.push('ToolBar');
    return order;
  }

  private redirectFocusToWorking(): void {
    const restored = this.focusMemory.focusPanel('Working');
    if (this.panes.has(restored.subPanel)) {
      this.focusedPaneId = restored.subPanel;
      this.syncFocusedPaneStatuses();
    }
    this.activeSubComponentIndex = 0;
    this.focusVersion += 1;
  }

  private demoteOtherForEditPanels(except: CollapsiblePanelId): void {
    for (const p of COLLAPSIBLE_PANELS) {
      if (p === except) continue;
      const key = PANEL_STATUS_KEYS[p].openWidth;
      if (this.store.getString(key) === 'foredit') {
        this.store.set(key, 'user');
      }
    }
  }

  private bindHandlers(): void {
    // ── FocusedPanel ──
    this.handlers.bind('FocusedPanel.Area.Toggle', ({ args }) => {
      const focusedPanel = this.store.getString('Thinktank.KeyFocused.Panel');
      const target = resolveTargetCollapsiblePanel(focusedPanel);
      if (!target || !this.isPanelVisibleInCurrentMode(target)) {
        return null;
      }
      const keys = PANEL_STATUS_KEYS[target];
      const isOpen = this.store.getBoolean(keys.isOpen);

      if (args.position === 'forEdit') {
        // Width preset toggle (distinct from position=user open/close):
        // If closed, open directly at foredit width; if open, toggle foredit <-> user without closing.
        if (!isOpen) {
          this.store.set(keys.isOpen, true);
          this.demoteOtherForEditPanels(target);
          this.store.set(keys.openWidth, 'foredit');
          return { panel: target, isOpen: true, openWidth: 'foredit' };
        }
        const curWidthMode = this.store.getString(keys.openWidth);
        const nextWidthMode: AreaWidthMode = curWidthMode === 'foredit' ? 'user' : 'foredit';
        if (nextWidthMode === 'foredit') {
          this.demoteOtherForEditPanels(target);
        }
        this.store.set(keys.openWidth, nextWidthMode);
        return { panel: target, isOpen: true, openWidth: nextWidthMode };
      }

      // position === 'user': open / close toggle
      const nextOpen = this.store.toggle(keys.isOpen) as boolean;
      if (nextOpen && this.store.getString(keys.openWidth) === 'foredit') {
        this.store.set(keys.openWidth, 'user');
      }
      return { panel: target, isOpen: nextOpen };
    });

    this.handlers.bind('FocusedPanel.Area.StepOpen', () => {
      const target = resolveTargetCollapsiblePanel(this.store.getString('Thinktank.KeyFocused.Panel'));
      if (!target || !this.isPanelVisibleInCurrentMode(target)) return null;
      const keys = PANEL_STATUS_KEYS[target];
      if (!this.store.getBoolean(keys.isOpen)) {
        this.store.set(keys.isOpen, true);
        return { panel: target, isOpen: true };
      }
      const nextWidth = clampAreaWidth(this.store.getNumber(keys.userWidth) + STEP_WIDTH_DELTA);
      this.store.set(keys.userWidth, nextWidth);
      this.store.set(keys.openWidth, 'user');
      return { panel: target, userWidth: nextWidth };
    });

    this.handlers.bind('FocusedPanel.Area.StepClose', () => {
      const target = resolveTargetCollapsiblePanel(this.store.getString('Thinktank.KeyFocused.Panel'));
      if (!target || !this.isPanelVisibleInCurrentMode(target)) return null;
      const keys = PANEL_STATUS_KEYS[target];
      if (!this.store.getBoolean(keys.isOpen)) return { panel: target, isOpen: false };
      if (this.store.getString(keys.openWidth) === 'foredit') {
        this.store.set(keys.openWidth, 'user');
        return { panel: target, openWidth: 'user' };
      }
      const curWidth = this.store.getNumber(keys.userWidth);
      if (curWidth <= MIN_AREA_WIDTH + 40) {
        this.store.set(keys.isOpen, false);
        return { panel: target, isOpen: false };
      }
      const nextWidth = clampAreaWidth(curWidth - STEP_WIDTH_DELTA);
      this.store.set(keys.userWidth, nextWidth);
      this.store.set(keys.openWidth, 'user');
      return { panel: target, userWidth: nextWidth };
    });

    this.handlers.bind('FocusedPanel.Area.SetWidth', ({ args }) => {
      const target = resolveTargetCollapsiblePanel(this.store.getString('Thinktank.KeyFocused.Panel'));
      if (!target || !this.isPanelVisibleInCurrentMode(target)) return null;
      const keys = PANEL_STATUS_KEYS[target];
      if (args.preset === 'toggle') {
        const next: AreaWidthMode = this.store.getString(keys.openWidth) === 'foredit' ? 'user' : 'foredit';
        if (next === 'foredit') this.demoteOtherForEditPanels(target);
        return this.store.set(keys.openWidth, next);
      }
      const mapped = (args.preset === 'initial' ? 'init' : args.preset) as AreaWidthMode;
      if (mapped === 'foredit') this.demoteOtherForEditPanels(target);
      return this.store.set(keys.openWidth, mapped);
    });

    this.handlers.bind('FocusedPanel.Mode.Cycle', ({ args }) => {
      const panel = this.store.getString('Thinktank.KeyFocused.Panel');
      const dir = args.dir as 'next' | 'prev';
      if (panel === 'Working') {
        return this.store.cycle('WorkingPanel.FocusedPane.Mode', dir);
      }
      if (panel === 'ToolBar') {
        return this.store.cycle('ToolBar.Mode.Name', dir);
      }
      if (!isCollapsiblePanel(panel) || !this.isPanelVisibleInCurrentMode(panel)) {
        return null;
      }
      const keys = PANEL_STATUS_KEYS[panel];
      const modes = PANEL_UI_MODES[panel];
      const curMode = this.store.getString(keys.modeName);
      const curIdx = modes.indexOf(curMode);
      const base = curIdx >= 0 ? curIdx : 0;
      const delta = dir === 'next' ? 1 : -1;
      const nextMode = modes[(base + delta + modes.length) % modes.length];
      if (!this.store.getBoolean(keys.isOpen)) {
        this.store.set(keys.isOpen, true);
      }
      return this.store.set(keys.modeName, nextMode);
    });

    this.handlers.bind('FocusedPanel.SubPanel.Focus', () => {
      const cur = this.focusMemory.getCurrentFocus();
      this.activeSubComponentIndex = 0;
      this.focusVersion += 1;
      if (cur.panel === 'Working') {
        const pane = this.getFocusedPaneInternal();
        if (!pane) return cur;
        return this.focusMemory.setFocus({
          panel: 'Working',
          subPanel: pane.id,
          uiComponent: paneUiComponent(pane.kind),
        });
      }
      if (isCollapsiblePanel(cur.panel)) {
        if (!this.isPanelOpen(cur.panel)) {
          this.redirectFocusToWorking();
          return this.focusMemory.getCurrentFocus();
        }
        const mode = this.store.getString(PANEL_STATUS_KEYS[cur.panel].modeName);
        const target = panelModeToFocusTarget(cur.panel, mode);
        return this.focusMemory.setFocus({
          panel: cur.panel,
          subPanel: target.subPanel,
          uiComponent: target.uiComponent,
        });
      }
      if (cur.panel === 'ToolBar') {
        return this.focusMemory.setFocus({
          panel: 'ToolBar',
          subPanel: this.store.getString('ToolBar.Mode.Name'),
          uiComponent: 'None',
        });
      }
      return this.focusMemory.focusPanel(cur.panel);
    });

    this.handlers.bind('FocusedPanel.SubPanel.ComponentMove', ({ args }) => {
      const cur = this.focusMemory.getCurrentFocus();
      const delta = args.dir === 'prev' ? -1 : 1;
      const count = cur.panel === 'Working' ? 3 : 4;
      this.activeSubComponentIndex = (this.activeSubComponentIndex + delta + count) % count;
      this.focusVersion += 1;
      this.emit();
      return { panel: cur.panel, subPanel: cur.subPanel, componentIndex: this.activeSubComponentIndex };
    });

    this.handlers.bind('FocusedPanel.List.Move', ({ args }) => {
      if (args.list !== 'filter') {
        throw new NotImplementedActionError('FocusedPanel.List.Move', args);
      }
      const list = this.getFilteredThinks();
      if (list.length === 0) return null;
      const panel = this.store.getString('Thinktank.KeyFocused.Panel');
      const prefix = panel === 'Seeds' ? 'SeedsPanel' : 'ThinktankPanel';
      const curPos = this.store.getNumber(`${prefix}.Filter.CursorPos`);
      const nextPos =
        curPos <= 0
          ? 1
          : args.dir === 'next'
            ? Math.min(list.length, curPos + 1)
            : Math.max(1, curPos - 1);
      const item = list[nextPos - 1];
      this.store.setInternal(`${prefix}.Filter.CursorPos`, nextPos);
      this.store.setInternal(`${prefix}.Filter.CursorPosID`, item.thinkid);
      this.store.setInternal(`${prefix}.CurrentItem.ID`, item.thinkid);
      return item.thinkid;
    });

    this.handlers.bind('FocusedPanel.List.Act', ({ args }) => {
      if (args.list !== 'filter') {
        throw new NotImplementedActionError('FocusedPanel.List.Act', args);
      }
      const panel = this.store.getString('Thinktank.KeyFocused.Panel');
      const prefix = panel === 'Seeds' ? 'SeedsPanel' : 'ThinktankPanel';
      const id =
        this.store.getString(`${prefix}.Filter.CursorPosID`) ||
        this.store.getString('ThinktankPanel.Filter.CursorPosID');
      if (!id) return null;
      if (args.action === 'open') {
        void this.openThinkInFocusedOrEditorPane(id);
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

    // ── WorkingPanel (Stage 2: 3+ Panes, editor / reference / html, right / down split) ──
    this.handlers.bind('WorkingPanel.Pane.Add', ({ args }) => {
      const kind = args.kind as PaneKind;
      const dir = (args.dir ?? 'right') as SplitDirection;
      const maxPanes = this.store.getNumber('WorkingPanel.Panes.MaxCount');

      if (this.panes.size >= maxPanes) {
        this.setNotice({
          kind: 'info',
          message: `ペイン数の上限（${maxPanes}枚）に達しています。不要なペインを閉じるか WorkingPanel.Panes.MaxCount を変更してください。`,
          expression: `WorkingPanel.Pane.Add kind=${kind} dir=${dir}`,
          actionId: 'WorkingPanel.Pane.Add',
        });
        return { added: null, reason: 'max-panes', maxPanes };
      }

      const anchor = this.getFocusedPaneInternal();
      const newPane = this.createEmptyInternalPane(kind);
      this.panes.set(newPane.id, newPane);
      this.layout = anchor
        ? insertPaneInLayout(this.layout, anchor.id, newPane.id, dir)
        : createSinglePaneLayout(newPane.id);

      // Populate sensible default content for the new pane
      if (kind === 'reference') {
        const refSource = anchor?.doc ?? this.getFirstEditorPane()?.doc ?? null;
        if (refSource) {
          newPane.doc = { ...refSource, dirty: false };
          newPane.fileHistory = [refSource.thinkid];
          newPane.fileHistoryPos = 1;
        }
      } else if (kind === 'editor') {
        // Pick an unedited Think if one exists (avoiding duplicate-editor conflict)
        const editedIds = new Set(
          [...this.panes.values()]
            .filter((p) => p.kind === 'editor' && p.doc)
            .map((p) => p.doc!.thinkid),
        );
        const candidate = this.thinks.find((t) => !editedIds.has(t.thinkid));
        if (candidate) {
          void this.openThinkInPane(newPane.id, candidate.thinkid);
        }
      } else if (kind === 'html') {
        if (this.htmlFiles.length > 0) {
          newPane.htmlSource = 'file';
          newPane.htmlPath = this.htmlFiles[0].path;
          newPane.htmlPrepared = prepareSafeHtmlDocument('<p>読み込み中...</p>', {
            title: this.htmlFiles[0].name,
          });
          void this.loadHtmlFileIntoPane(newPane.id, this.htmlFiles[0].path);
        } else if (anchor?.doc) {
          newPane.htmlSource = 'think';
          newPane.doc = { ...anchor.doc, dirty: false };
          const extracted = extractHtmlFromThinkBody(anchor.doc.body);
          newPane.htmlRaw = extracted.html;
          newPane.htmlPrepared = prepareSafeHtmlDocument(extracted.html, { title: anchor.doc.title });
        } else {
          newPane.htmlSource = 'think';
          const extracted = extractHtmlFromThinkBody('');
          newPane.htmlRaw = extracted.html;
          newPane.htmlPrepared = prepareSafeHtmlDocument(extracted.html, { title: 'HTML' });
        }
      }

      this.focusedPaneId = newPane.id;
      this.paneMenuOpenForId = null;
      this.historyMenuOpenForId = null;
      this.focusMemory.setFocus({
        panel: 'Working',
        subPanel: newPane.id,
        uiComponent: paneUiComponent(newPane.kind),
      });
      this.syncAllPaneStatuses({ persistToStore: true });
      this.emit();
      return { added: newPane.id, kind, dir, count: this.panes.size };
    });

    this.handlers.bind('WorkingPanel.Pane.Close', () => {
      if (this.panes.size <= 1) {
        this.setNotice({
          kind: 'info',
          message: '最後の1枚のペインは閉じられません。',
          expression: 'WorkingPanel.Pane.Close',
          actionId: 'WorkingPanel.Pane.Close',
        });
        return { closed: null, reason: 'last-pane' };
      }

      const target = this.getFocusedPaneInternal();
      if (!target) return { closed: null };

      if (target.kind === 'editor' && target.doc?.dirty) {
        this.pendingClosePaneId = target.id;
        this.setNotice({
          kind: 'info',
          message: `ペイン ${target.id}（${target.doc.title}）に未保存の変更があります。「保存して閉じる」「破棄して閉じる」「キャンセル」を選択してください。`,
          expression: 'WorkingPanel.Pane.Close',
          actionId: 'WorkingPanel.Pane.Close',
        });
        return { closed: null, needsConfirmation: true, paneId: target.id };
      }

      return this.performClosePane(target.id);
    });

    this.handlers.bind('WorkingPanel.Pane.Refocus', () => {
      const restored = this.focusMemory.focusPanel('Working');
      if (this.panes.has(restored.subPanel)) {
        this.focusedPaneId = restored.subPanel;
        this.syncFocusedPaneStatuses();
      }
      return restored;
    });

    this.handlers.bind('WorkingPanel.Pane.Move', ({ args }) => {
      const order = this.getOrderedPaneIds();
      if (order.length === 0) return null;
      const cur = this.focusMemory.getCurrentFocus();
      if (cur.panel !== 'Working') {
        this.focusMemory.focusPanel('Working');
      }
      const nextSub = String(this.store.cycle('Thinktank.KeyFocused.SubPanel', args.dir as 'next' | 'prev'));
      const targetPane = this.panes.get(nextSub) ?? this.panes.get(order[0])!;
      this.focusedPaneId = targetPane.id;
      this.paneMenuOpenForId = null;
      this.historyMenuOpenForId = null;
      this.focusMemory.setFocus({
        panel: 'Working',
        subPanel: targetPane.id,
        uiComponent: paneUiComponent(targetPane.kind),
      });
      this.syncFocusedPaneStatuses();
      return targetPane.id;
    });

    this.handlers.bind('WorkingPanel.Pane.Focus', ({ args }) => {
      const order = this.getOrderedPaneIds();
      if (order.length === 0) return null;
      const targetIdx =
        args.index === 'first'
          ? 0
          : args.index === 'last'
            ? order.length - 1
            : Math.max(0, Math.min(order.length - 1, Number(args.index) - 1));
      const paneId = order[targetIdx];
      const pane = this.panes.get(paneId)!;
      this.focusedPaneId = pane.id;
      this.paneMenuOpenForId = null;
      this.historyMenuOpenForId = null;
      const state = this.focusMemory.setFocus({
        panel: 'Working',
        subPanel: pane.id,
        uiComponent: paneUiComponent(pane.kind),
      });
      this.syncFocusedPaneStatuses();
      return state;
    });

    this.handlers.bind('WorkingPanel.FocusedPane.ShowMenu', () => {
      const pane = this.getFocusedPaneInternal();
      if (!pane) return null;
      this.paneMenuOpenForId = this.paneMenuOpenForId === pane.id ? null : pane.id;
      this.historyMenuOpenForId = null;
      this.emit();
      return { paneId: pane.id, open: this.paneMenuOpenForId === pane.id };
    });

    this.handlers.bind('WorkingPanel.Pane.CopyTag', () => {
      const pane = this.getFocusedPaneInternal();
      if (!pane) return null;
      const tag =
        pane.kind === 'html' && pane.htmlSource === 'file' && pane.htmlPath
          ? `[html:${pane.htmlPath}]`
          : pane.doc
            ? `[${pane.doc.thinkid}]`
            : '';
      if (!tag) return null;
      this.lastCopiedTag = tag;
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(tag).catch(() => {});
      }
      this.emit();
      return tag;
    });

    this.handlers.bind('WorkingPanel.Pane.HistoryAct', ({ args }) => {
      if (args.action === 'addNew') {
        void this.createNewThink();
        return 'created';
      }
      if (args.action === 'menu') {
        const pane = this.getFocusedPaneInternal();
        if (!pane) return null;
        this.historyMenuOpenForId = this.historyMenuOpenForId === pane.id ? null : pane.id;
        this.paneMenuOpenForId = null;
        this.emit();
        return { paneId: pane.id, open: this.historyMenuOpenForId === pane.id, count: pane.fileHistory.length };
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

    // ── TextEditor (Basic cursor navigation & edit ops) ──
    this.handlers.bind('TextEditor.Cursor.Focus', () => {
      const editorPane = this.getFocusedEditorOrFirstEditor();
      if (!editorPane) return null;
      this.focusedPaneId = editorPane.id;
      const res = this.focusMemory.setFocus({
        panel: 'Working',
        subPanel: editorPane.id,
        uiComponent: 'TextEditor',
      });
      this.syncFocusedPaneStatuses();
      return res;
    });

    this.handlers.bind('TextEditor.CurrentEditor.ActDefault', () => {
      return { passThrough: true };
    });

    this.handlers.bind('TextEditor.Cursor.Move', ({ args }) => {
      if (args.unit === 'highlighter') {
        throw new NotImplementedActionError('TextEditor.Cursor.Move', args);
      }
      const pane = this.getFocusedEditorPane();
      if (!pane || !pane.doc) return 0;
      const next = moveCursor(
        pane.doc.body,
        pane.caretPos,
        args.unit as 'char' | 'word' | 'line',
        args.dir as 'next' | 'prev',
      );
      pane.caretPos = next;
      pane.selectionEnd = next;
      this.store.setInternal('TextEditor.CurrentEditor.CursorPos', next);
      this.emit();
      return next;
    });

    this.handlers.bind('TextEditor.Cursor.MoveTo', ({ args }) => {
      if (args.target === 'highlighterFirst' || args.target === 'highlighterLast') {
        throw new NotImplementedActionError('TextEditor.Cursor.MoveTo', args);
      }
      const pane = this.getFocusedEditorPane();
      if (!pane || !pane.doc) return 0;
      const next = moveCursorTo(pane.doc.body, pane.caretPos, args.target as 'lineStart' | 'lineEnd');
      pane.caretPos = next;
      pane.selectionEnd = next;
      this.store.setInternal('TextEditor.CurrentEditor.CursorPos', next);
      this.emit();
      return next;
    });

    this.handlers.bind('TextEditor.EditText.EraseBackward', () => {
      const pane = this.getFocusedEditorPane();
      if (!pane || !pane.doc || this.vault?.isReadOnly) return null;
      const res = eraseBackwardText(pane.doc.body, pane.caretPos, pane.selectionEnd);
      if (!res.changed) return pane.caretPos;
      this.applyEditorBodyMutation(pane, res.text, res.caret);
      return res.caret;
    });

    this.handlers.bind('TextEditor.EditText.Delete', () => {
      const pane = this.getFocusedEditorPane();
      if (!pane || !pane.doc || this.vault?.isReadOnly) return null;
      const res = deleteForwardText(pane.doc.body, pane.caretPos, pane.selectionEnd);
      if (!res.changed) return pane.caretPos;
      this.applyEditorBodyMutation(pane, res.text, res.caret);
      return res.caret;
    });

    this.handlers.bind('TextEditor.EditText.Undo', () => {
      const pane = this.getFocusedEditorPane();
      if (!pane || !pane.doc || this.vault?.isReadOnly) return false;
      const stack = pane.undoState.undoStack;
      if (stack.length === 0) return false;
      const prev = stack[stack.length - 1];
      pane.undoState = {
        undoStack: stack.slice(0, -1),
        redoStack: [...pane.undoState.redoStack, { body: pane.doc.body, caretPos: pane.caretPos }],
      };
      pane.doc = { ...pane.doc, body: prev.body, dirty: true };
      pane.caretPos = clampPos(prev.body, prev.caretPos);
      pane.selectionEnd = pane.caretPos;
      this.store.setInternal('TextEditor.CurrentEditor.CursorPos', pane.caretPos);
      this.emit();
      return true;
    });

    this.handlers.bind('TextEditor.EditText.Redo', () => {
      const pane = this.getFocusedEditorPane();
      if (!pane || !pane.doc || this.vault?.isReadOnly) return false;
      const stack = pane.undoState.redoStack;
      if (stack.length === 0) return false;
      const next = stack[stack.length - 1];
      pane.undoState = {
        undoStack: [...pane.undoState.undoStack, { body: pane.doc.body, caretPos: pane.caretPos }],
        redoStack: stack.slice(0, -1),
      };
      pane.doc = { ...pane.doc, body: next.body, dirty: true };
      pane.caretPos = clampPos(next.body, next.caretPos);
      pane.selectionEnd = pane.caretPos;
      this.store.setInternal('TextEditor.CurrentEditor.CursorPos', pane.caretPos);
      this.emit();
      return true;
    });
  }

  private applyEditorBodyMutation(pane: InternalPane, nextBody: string, nextCaret: number): void {
    if (!pane.doc) return;
    pane.undoState = pushUndoEntry(pane.undoState, {
      body: pane.doc.body,
      caretPos: pane.caretPos,
    });
    pane.doc = { ...pane.doc, body: nextBody, dirty: true };
    pane.caretPos = clampPos(nextBody, nextCaret);
    pane.selectionEnd = pane.caretPos;
    this.store.setInternal('TextEditor.CurrentEditor.CursorPos', pane.caretPos);
    this.emit();
  }

  private getFirstEditorPane(): InternalPane | null {
    for (const id of this.getOrderedPaneIds()) {
      const p = this.panes.get(id);
      if (p?.kind === 'editor') return p;
    }
    return null;
  }

  private getFocusedEditorPane(): InternalPane | null {
    const p = this.getFocusedPaneInternal();
    return p?.kind === 'editor' ? p : null;
  }

  private getFocusedEditorOrFirstEditor(): InternalPane | null {
    return this.getFocusedEditorPane() ?? this.getFirstEditorPane();
  }

  private performClosePane(paneId: string): { closed: string | null } {
    if (!this.panes.has(paneId) || this.panes.size <= 1) return { closed: null };
    const order = this.getOrderedPaneIds();
    const closingIdx = order.indexOf(paneId);

    this.panes.delete(paneId);
    const nextLayout = removePaneFromLayout(this.layout, paneId);
    const remainingOrder = this.getOrderedPaneIds();
    this.layout = nextLayout ?? createHorizontalPaneLayout(remainingOrder);

    if (this.pendingClosePaneId === paneId) this.pendingClosePaneId = null;
    if (this.paneMenuOpenForId === paneId) this.paneMenuOpenForId = null;
    if (this.historyMenuOpenForId === paneId) this.historyMenuOpenForId = null;

    if (this.focusedPaneId === paneId && remainingOrder.length > 0) {
      const fallbackIdx = Math.max(0, Math.min(remainingOrder.length - 1, closingIdx - 1));
      const nextPane = this.panes.get(remainingOrder[fallbackIdx]) ?? this.panes.get(remainingOrder[0])!;
      this.focusedPaneId = nextPane.id;

      const cur = this.focusMemory.getCurrentFocus();
      if (cur.panel === 'Working') {
        this.focusMemory.setFocus({
          panel: 'Working',
          subPanel: nextPane.id,
          uiComponent: paneUiComponent(nextPane.kind),
        });
      }
    }

    this.syncAllPaneStatuses({ persistToStore: true });
    this.emit();
    return { closed: paneId };
  }

  /** Close a specific pane by ID (routing through `WorkingPanel.Pane.Close` for consistent unsaved & last-pane rules). */
  closePaneById(paneId: string): void {
    const pane = this.panes.get(paneId);
    if (!pane) return;
    if (paneId !== this.focusedPaneId) {
      // Focus target pane only if currently inside Working; otherwise close without disturbing external panel focus!
      const cur = this.focusMemory.getCurrentFocus();
      if (cur.panel === 'Working') {
        this.focusPaneById(paneId);
        this.executeExpression('WorkingPanel.Pane.Close');
        return;
      }
      // Closing a Working pane while focused in another panel (tests FocusMemory fallback cleanly!)
      if (this.panes.size <= 1) {
        this.setNotice({ kind: 'info', message: '最後の1枚のペインは閉じられません。' });
        return;
      }
      if (pane.kind === 'editor' && pane.doc?.dirty) {
        this.pendingClosePaneId = pane.id;
        this.setNotice({
          kind: 'info',
          message: `ペイン ${pane.id} に未保存の変更があります。保存または破棄を選択してください。`,
        });
        return;
      }
      this.performClosePane(pane.id);
      return;
    }
    this.executeExpression('WorkingPanel.Pane.Close');
  }

  /** Confirm closing a dirty pane (`save` saves with pre-overwrite backup first; `discard` closes without saving). */
  async confirmClosePane(choice: 'save' | 'discard'): Promise<boolean> {
    const paneId = this.pendingClosePaneId;
    if (!paneId) return false;
    const pane = this.panes.get(paneId);
    if (!pane) {
      this.pendingClosePaneId = null;
      this.emit();
      return false;
    }

    if (choice === 'save') {
      const ok = await this.savePane(paneId);
      if (!ok) return false;
    }

    this.pendingClosePaneId = null;
    const res = this.performClosePane(paneId);
    this.setNotice({
      kind: 'ok',
      message:
        choice === 'save'
          ? `ペイン ${paneId} を保存して閉じました。`
          : `ペイン ${paneId} の未保存変更を破棄して閉じました。`,
    });
    return res.closed !== null;
  }

  cancelClosePane(): void {
    if (!this.pendingClosePaneId) return;
    const id = this.pendingClosePaneId;
    this.pendingClosePaneId = null;
    this.setNotice({ kind: 'info', message: `ペイン ${id} を閉じる操作をキャンセルしました。` });
  }

  /** Focus a specific Working pane by ID (e.g. mouse click), updating FocusMemory and Statuses. */
  focusPaneById(paneId: string): void {
    const pane = this.panes.get(paneId);
    if (!pane) return;
    this.focusedPaneId = pane.id;
    this.focusMemory.setFocus({
      panel: 'Working',
      subPanel: pane.id,
      uiComponent: paneUiComponent(pane.kind),
    });
    this.syncFocusedPaneStatuses();
    this.emit();
  }

  /** Adjust adjacent pane ratios via `set WorkingPanel.Panes.Layout <json>` (persisted to pc scope). */
  resizePaneSplitter(groupId: string, splitterIndex: number, deltaPercent: number): void {
    const nextLayout = resizeAdjacentChildren(this.layout, groupId, splitterIndex, deltaPercent);
    const json = serializePaneLayout(nextLayout);
    this.executeExpression(`set WorkingPanel.Panes.Layout ${JSON.stringify(json)}`);
  }

  /** Sync caret/selection from DOM textarea into the pane state. */
  setPaneSelection(paneId: string, caretPos: number, selectionEnd = caretPos): void {
    const pane = this.panes.get(paneId);
    if (!pane || !pane.doc) return;
    pane.caretPos = clampPos(pane.doc.body, caretPos);
    pane.selectionEnd = clampPos(pane.doc.body, selectionEnd);
    if (pane.id === this.focusedPaneId) {
      this.store.setInternal('TextEditor.CurrentEditor.CursorPos', pane.caretPos);
    }
  }

  /** Execute any PSCC operation expression (Status mutation or Action) with explicit unimplemented notice. */
  executeExpression(
    rawExpression: string,
    meta?: { key?: string },
  ): { ok: true; result: ExecutionResult } | { ok: false; unimplemented: boolean; error: string } {
    try {
      const parsed = parseOperationExpression(rawExpression, this.registry);
      const noticeBefore = this.lastNotice;
      const result = this.dispatcher.execute(parsed);
      if (this.lastNotice === noticeBefore) {
        this.setNotice({
          kind: 'ok',
          message: `実行: ${parsed.raw}`,
          expression: parsed.raw,
          key: meta?.key,
        });
      }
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
   * - Outside ExMode, plain single keys are NOT matched against `[ExApp]` / `[ExOpt]` bindings
   *   so Editor typing always takes priority.
   * - ExMode follows the original modifier-held design: releasing all modifier keys (`handleKeyUp`)
   *   or losing window focus (`handleWindowBlur`) automatically exits ExMode back to `None`.
   * - Holding `Alt` in `ExApp` and pressing `A` executes `[ExApp] A` (panel left); key-repeat of the
   *   initial entry key is safely suppressed. `Escape` remains available as an emergency cancel.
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

    // Suppress OS key-repeat of the entry key right after entering ExMode (e.g. holding Alt+A)
    if (exMode !== 'None' && input.repeat && normalized === this.exModeEntryKey) {
      return { handled: true, passThrough: false };
    }

    // Escape exits any active ExMode, or closes open pane menus
    if (normalized === 'escape') {
      if (exMode !== 'None') {
        this.executeExpression('set Application.Status.ExMode None', { key: 'Escape' });
        return { handled: true, passThrough: false };
      }
      if (this.paneMenuOpenForId || this.historyMenuOpenForId) {
        this.paneMenuOpenForId = null;
        this.historyMenuOpenForId = null;
        this.emit();
        return { handled: true, passThrough: false };
      }
    }

    const matched = matchKeyBinding(this.bindings, focus, exMode, normalized);
    if (!matched) {
      // While in ExMode, consume unbound keys so they don't leak accidentally into the textarea
      if (exMode !== 'None' && !input.ctrlKey && !input.metaKey) {
        this.setNotice({
          kind: 'info',
          message: `[${exMode}] 未割当キー: ${normalized}（修飾キーを離すか Esc で解除）`,
          key: normalized,
        });
        return { handled: true, passThrough: false };
      }
      return { handled: false, passThrough: false };
    }

    const outcome = this.executeExpression(matched.expression.raw, { key: matched.keySpec.raw });

    const isExModeSetter =
      matched.expression.kind === 'status' &&
      matched.expression.statusId === 'Application.Status.ExMode';

    if (isExModeSetter && outcome.ok) {
      const nextMode = this.store.getString('Application.Status.ExMode');
      if (nextMode !== 'None') {
        const mods = [
          input.ctrlKey && 'ctrl',
          input.altKey && 'alt',
          input.shiftKey && 'shift',
          input.metaKey && 'meta',
        ]
          .filter(Boolean)
          .join('+');
        this.exModeModKey = mods;
        this.exModeEntryKey = normalized;
        this.emit();
      }
    } else if (exMode !== 'None') {
      // Once another key is pressed in ExMode, stop suppressing repeats of the entry key
      this.exModeEntryKey = null;

      // In ExOpt: keep active while modifier is held (original behavior); if invoked without modifiers
      // (e.g. single-shot or status-bar click), auto-exit back to None after executing the toggle.
      const modHeld = Boolean(input.ctrlKey || input.altKey || input.metaKey);
      if (exMode === 'ExOpt' && !modHeld) {
        this.store.set('Application.Status.ExMode', 'None');
      }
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

  /**
   * Release ExMode automatically when all modifier keys are released (original TTWebCC behavior).
   * Only clears ExMode that was entered with modifier keys (`exModeModKey !== ''`).
   */
  handleKeyUp(input: KeyInputLike): boolean {
    const exMode = this.store.getString('Application.Status.ExMode');
    if (exMode === 'None' || !this.exModeModKey) return false;
    const anyModHeld = Boolean(input.ctrlKey || input.altKey || input.shiftKey || input.metaKey);
    if (!anyModHeld) {
      this.store.set('Application.Status.ExMode', 'None');
      return true;
    }
    return false;
  }

  /** Clear active ExMode when the window loses focus (prevents stuck ExMode on Alt+Tab). */
  handleWindowBlur(): void {
    const exMode = this.store.getString('Application.Status.ExMode');
    if (exMode !== 'None') {
      this.store.set('Application.Status.ExMode', 'None');
    }
  }

  /** Focus a panel/subPanel/uiComponent cleanly through FocusMemoryManager. */
  setFocus(target: KeyFocusState): void {
    if (isCollapsiblePanel(target.panel) && !this.isPanelOpen(target.panel)) {
      this.redirectFocusToWorking();
      this.emit();
      return;
    }
    this.focusMemory.setFocus(target);
    this.activeSubComponentIndex = 0;
    this.focusVersion += 1;
    if (target.panel === 'Working' && this.panes.has(target.subPanel)) {
      this.focusedPaneId = target.subPanel;
      this.syncFocusedPaneStatuses();
    }
    this.emit();
  }

  /** Focus a panel by name, restoring its FocusMemory (refuses closed/hidden panels). */
  focusPanelByName(panel: string): KeyFocusState {
    if (isCollapsiblePanel(panel) && !this.isPanelOpen(panel)) {
      this.redirectFocusToWorking();
      this.emit();
      return this.focusMemory.getCurrentFocus();
    }
    const restored = this.focusMemory.focusPanel(panel);
    this.activeSubComponentIndex = 0;
    this.focusVersion += 1;
    if (restored.panel === 'Working' && this.panes.has(restored.subPanel)) {
      this.focusedPaneId = restored.subPanel;
      this.syncFocusedPaneStatuses();
    }
    this.emit();
    return restored;
  }

  /** Toggle a collapsible panel's Area open/close; restores FocusMemory when opening, redirects to Working when closing. */
  togglePanelArea(panel: CollapsiblePanelId): void {
    if (!this.isPanelVisibleInCurrentMode(panel)) return;
    const keys = PANEL_STATUS_KEYS[panel];
    const wasOpen = this.store.getBoolean(keys.isOpen);
    this.executeExpression(`toggle ${keys.isOpen}`);
    if (!wasOpen && this.store.getBoolean(keys.isOpen)) {
      this.focusPanelByName(panel);
    }
  }

  /** VerticalTabBar tab rule: closed -> open in mode; open & same mode -> close; open & other mode -> switch mode. */
  selectPanelMode(panel: CollapsiblePanelId, mode: string): void {
    if (!this.isPanelVisibleInCurrentMode(panel)) return;
    const keys = PANEL_STATUS_KEYS[panel];
    const isOpen = this.store.getBoolean(keys.isOpen);
    const curMode = this.store.getString(keys.modeName);

    if (!isOpen) {
      this.executeExpression(`set ${keys.modeName} ${mode}`);
      this.executeExpression(`set ${keys.isOpen} true`);
      const target = panelModeToFocusTarget(panel, mode);
      this.setFocus({ panel, subPanel: target.subPanel, uiComponent: target.uiComponent });
      return;
    }

    if (curMode === mode) {
      this.executeExpression(`set ${keys.isOpen} false`);
      return;
    }

    this.executeExpression(`set ${keys.modeName} ${mode}`);
    const target = panelModeToFocusTarget(panel, mode);
    this.setFocus({ panel, subPanel: target.subPanel, uiComponent: target.uiComponent });
  }

  /** Resize a collapsible panel's Area via Splitter drag (persisted to pc scope via Status expressions). */
  resizePanelArea(panel: CollapsiblePanelId, widthPx: number): void {
    const clamped = clampAreaWidth(widthPx);
    const keys = PANEL_STATUS_KEYS[panel];
    this.store.set(keys.userWidth, clamped);
    if (this.store.getString(keys.openWidth) !== 'user') {
      this.store.set(keys.openWidth, 'user');
    }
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
    this.persistenceLoaded = true;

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

    const curFocus = this.focusMemory.getCurrentFocus();
    if (isCollapsiblePanel(curFocus.panel) && !this.isPanelOpen(curFocus.panel)) {
      this.redirectFocusToWorking();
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
    await this.saveAllDirtyPanes();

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

    this.store.setInternal('WorkingPanel.FocusedPane.IsRemoteCopy', info.isReadOnly);
    this.store.setInternal('Sync.LocalPC.State', 'idle');

    await this.loadPersistedScope('vault');
    await this.refreshThinkList();
    await this.refreshHtmlFileList();

    await this.host.setTitle(`ThinktankPSCC - ${info.root}`);

    const restoredCount = await this.restorePersistedPanes();
    if (restoredCount === 0) {
      // Fresh default layout: 1 editor pane with the first Think if present
      this.panes.clear();
      const first = this.createEmptyInternalPane('editor', 'Pane1');
      this.nextPaneSeq = 2;
      this.panes.set(first.id, first);
      this.layout = createSinglePaneLayout(first.id);
      this.focusedPaneId = first.id;
      if (this.thinks.length > 0) {
        await this.openThinkInPane(first.id, this.thinks[0].thinkid);
      }
      this.syncAllPaneStatuses({ persistToStore: true });
    }

    this.setNotice({
      kind: 'info',
      message: `Vaultを開きました: ${info.root} (${this.thinks.length}件${info.isReadOnly ? '・閲覧専用' : ''} / HTML ${this.htmlFiles.length}件)`,
    });
    this.emit();
    return info;
  }

  private async restorePersistedPanes(): Promise<number> {
    const rawDisplay = this.store.getString('WorkingPanel.Panes.Display');
    const rawLayout = this.store.getString('WorkingPanel.Panes.Layout');
    if (!rawDisplay || rawDisplay === '[]') return 0;

    let parsedEntries: unknown;
    try {
      parsedEntries = JSON.parse(rawDisplay);
    } catch {
      return 0;
    }
    if (!Array.isArray(parsedEntries) || parsedEntries.length === 0) return 0;

    const maxPanes = this.store.getNumber('WorkingPanel.Panes.MaxCount');
    const restoredMap = new Map<string, InternalPane>();
    const editedThinkIds = new Set<string>();
    const droppedReasons: string[] = [];
    let maxSeq = 0;

    for (const rawEntry of parsedEntries) {
      if (restoredMap.size >= maxPanes) break;
      if (!rawEntry || typeof rawEntry !== 'object') continue;
      const e = rawEntry as Record<string, unknown>;
      const id = typeof e.id === 'string' && e.id.trim() ? e.id.trim() : `Pane${++maxSeq}`;
      if (restoredMap.has(id)) continue;

      const numMatch = /^Pane(\d+)$/.exec(id);
      if (numMatch) maxSeq = Math.max(maxSeq, Number(numMatch[1]));

      const rawKind = e.kind;
      const kind: PaneKind =
        rawKind === 'reference' || rawKind === 'html' || rawKind === 'editor' ? rawKind : 'editor';
      const thinkid = typeof e.thinkid === 'string' && e.thinkid ? e.thinkid : null;
      const htmlSource: HtmlPaneSourceKind = e.htmlSource === 'think' ? 'think' : 'file';
      const htmlPath = typeof e.htmlPath === 'string' && e.htmlPath ? e.htmlPath : null;

      const pane = this.createEmptyInternalPane(kind, id);

      if (kind === 'html') {
        if (htmlSource === 'file') {
          if (!htmlPath) {
            droppedReasons.push(`${id} (HTMLパス未指定)`);
            continue;
          }
          try {
            const rawHtml = await this.host.readHtmlFile(htmlPath);
            if (!rawHtml) {
              droppedReasons.push(`${id} (${htmlPath} が見つかりません)`);
              continue;
            }
            pane.htmlSource = 'file';
            pane.htmlPath = rawHtml.path;
            pane.htmlRaw = rawHtml.html;
            pane.htmlPrepared = prepareSafeHtmlDocument(rawHtml.html, { title: rawHtml.path });
          } catch {
            droppedReasons.push(`${id} (${htmlPath} の読込不可)`);
            continue;
          }
        } else {
          if (!thinkid) {
            droppedReasons.push(`${id} (対象Think未指定)`);
            continue;
          }
          const loaded = await this.readParsedThink(thinkid);
          if (!loaded) {
            droppedReasons.push(`${id} (${thinkid}.md が見つかりません)`);
            continue;
          }
          pane.htmlSource = 'think';
          pane.doc = loaded;
          const extracted = extractHtmlFromThinkBody(loaded.body);
          pane.htmlRaw = extracted.html;
          pane.htmlPrepared = prepareSafeHtmlDocument(extracted.html, { title: loaded.title });
        }
      } else if (thinkid) {
        const loaded = await this.readParsedThink(thinkid);
        if (!loaded) {
          droppedReasons.push(`${id} (${thinkid}.md が見つかりません)`);
          continue;
        }
        // Prevent dual-editor conflict on restore
        if (pane.kind === 'editor') {
          if (editedThinkIds.has(thinkid)) {
            pane.kind = 'reference';
          } else {
            editedThinkIds.add(thinkid);
          }
        }
        pane.doc = loaded;
        pane.fileHistory = [thinkid];
        pane.fileHistoryPos = 1;
      }

      restoredMap.set(id, pane);
    }

    if (restoredMap.size === 0) return 0;

    this.panes = restoredMap;
    this.nextPaneSeq = Math.max(this.nextPaneSeq, maxSeq + 1);
    const validIds = [...restoredMap.keys()];
    this.layout = parsePaneLayout(rawLayout, validIds) ?? createHorizontalPaneLayout(validIds);
    const orderedIds = this.getOrderedPaneIds();
    this.focusedPaneId = orderedIds[0];

    this.syncAllPaneStatuses({ persistToStore: true });

    if (droppedReasons.length > 0) {
      this.setNotice({
        kind: 'info',
        message: `復元時に存在しないファイルのペインを安全に除外しました: ${droppedReasons.join(', ')}`,
      });
    }
    return restoredMap.size;
  }

  private async readParsedThink(thinkid: string): Promise<OpenThinkDoc | null> {
    const raw = await this.host.readThink(thinkid);
    if (!raw) return null;
    const parsed = parseMdRecord(raw.md, thinkid);
    const fallbackIso = new Date(raw.mtimeMs).toISOString();
    return {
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

  async refreshHtmlFileList(): Promise<PsccHtmlFileItem[]> {
    if (!this.vault) return [];
    try {
      this.htmlFiles = await this.host.listHtmlFiles();
    } catch {
      this.htmlFiles = [];
    }
    this.emit();
    return this.htmlFiles;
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

  /** Open a Think in the focused pane (or first editor pane if focused pane is HTML). */
  async openThinkInFocusedOrEditorPane(thinkid: string): Promise<OpenThinkDoc | null> {
    const focused = this.getFocusedPaneInternal();
    if (focused && (focused.kind === 'editor' || focused.kind === 'reference')) {
      return this.openThinkInPane(focused.id, thinkid);
    }
    const editor = this.getFirstEditorPane();
    if (editor) {
      return this.openThinkInPane(editor.id, thinkid);
    }
    return this.openThinkInPane(focused?.id ?? 'Pane1', thinkid);
  }

  /** Open a Think in a specific pane (enforcing edit-lock so the same Think is never edited in 2 panes). */
  async openThinkInPane(
    paneId: string,
    thinkid: string,
    opts: { pushHistory?: boolean; focusPane?: boolean } = {},
  ): Promise<OpenThinkDoc | null> {
    if (!this.vault) return null;
    const pane = this.panes.get(paneId);
    if (!pane) return null;

    if (pane.kind === 'editor' && pane.doc?.dirty && pane.doc.thinkid !== thinkid) {
      await this.savePane(pane.id);
    }

    const loaded = await this.readParsedThink(thinkid);
    if (!loaded) return null;

    // Conflict guard: if this pane is an editor and another editor pane already has this Think open,
    // demote this pane to reference (read-only) so the canonical .md cannot be corrupted.
    if (pane.kind === 'editor') {
      const conflict = this.findOtherEditorPaneForThink(thinkid, pane.id);
      if (conflict) {
        pane.kind = 'reference';
        this.setNotice({
          kind: 'info',
          message: `Think「${thinkid}」は別ペイン(${conflict.id})で編集中のため、競合防止のため参照（読み取り専用）として開きました。`,
        });
      }
    }

    pane.doc = loaded;
    pane.caretPos = 0;
    pane.selectionEnd = 0;
    pane.undoState = createEmptyUndoState();

    if (pane.kind === 'html') {
      pane.htmlSource = 'think';
      const extracted = extractHtmlFromThinkBody(loaded.body);
      pane.htmlRaw = extracted.html;
      pane.htmlPrepared = prepareSafeHtmlDocument(extracted.html, { title: loaded.title });
    }

    if (opts.pushHistory !== false) {
      const existingIdx = pane.fileHistory.indexOf(thinkid);
      if (existingIdx >= 0) pane.fileHistory.splice(existingIdx, 1);
      pane.fileHistory.push(thinkid);
      if (pane.fileHistory.length > 30) pane.fileHistory.shift();
      pane.fileHistoryPos = pane.fileHistory.length;
    }

    const idxInList = this.getFilteredThinks().findIndex((t) => t.thinkid === thinkid);
    if (idxInList >= 0) {
      this.store.setInternal('ThinktankPanel.Filter.CursorPos', idxInList + 1);
      this.store.setInternal('ThinktankPanel.Filter.CursorPosID', thinkid);
      this.store.setInternal('ThinktankPanel.CurrentItem.ID', thinkid);
    }

    if (opts.focusPane !== false) {
      this.focusedPaneId = pane.id;
      this.focusMemory.setFocus({
        panel: 'Working',
        subPanel: pane.id,
        uiComponent: paneUiComponent(pane.kind),
      });
    }

    this.syncAllPaneStatuses({ persistToStore: true });
    this.emit();
    return pane.doc;
  }

  /** Stage 1 compatible helper: open Think in focused editor pane (or first editor pane). */
  async openThinkInEditor(thinkid: string, opts: { pushHistory?: boolean } = {}): Promise<OpenThinkDoc | null> {
    const target = this.getFocusedEditorOrFirstEditor();
    if (!target) {
      const addRes = this.executeExpression('WorkingPanel.Pane.Add kind=editor');
      if (!addRes.ok) return null;
      return this.openThinkInPane(this.focusedPaneId, thinkid, opts);
    }
    return this.openThinkInPane(target.id, thinkid, opts);
  }

  /** Open Think in an existing reference pane, or add a new reference pane if none exists. */
  async openThinkInReference(thinkid: string): Promise<OpenThinkDoc | null> {
    if (!this.vault) return null;
    let refPane = [...this.panes.values()].find((p) => p.kind === 'reference') ?? null;
    if (!refPane) {
      const addRes = this.executeExpression('WorkingPanel.Pane.Add kind=reference');
      if (!addRes.ok) return null;
      refPane = this.panes.get(this.focusedPaneId) ?? null;
    }
    if (!refPane) return null;
    return this.openThinkInPane(refPane.id, thinkid, { focusPane: true });
  }

  /** Load a Vault-internal `.html` / `.htm` file into an HTML pane (strictly offline, scripts disabled). */
  async loadHtmlFileIntoPane(paneId: string, relPath: string): Promise<PreparedHtmlResult | null> {
    if (!this.vault) return null;
    const pane = this.panes.get(paneId);
    if (!pane) return null;
    try {
      const raw = await this.host.readHtmlFile(relPath);
      if (!raw) {
        this.setNotice({ kind: 'error', message: `HTMLファイルが見つかりません: ${relPath}` });
        return null;
      }
      pane.kind = 'html';
      pane.htmlSource = 'file';
      pane.htmlPath = raw.path;
      pane.htmlRaw = raw.html;
      pane.htmlPrepared = prepareSafeHtmlDocument(raw.html, { title: raw.path });

      if (this.focusMemory.getCurrentFocus().panel === 'Working' && this.focusedPaneId === pane.id) {
        this.focusMemory.setFocus({ panel: 'Working', subPanel: pane.id, uiComponent: 'Html' });
      }
      this.syncAllPaneStatuses({ persistToStore: true });

      if (pane.htmlPrepared.blockedExternalRefs.length > 0) {
        this.setNotice({
          kind: 'info',
          message: `HTML表示 (${raw.path}): 外部リソース参照 ${pane.htmlPrepared.blockedExternalRefs.length}件を遮断しました（外部接続なし・スクリプト無効）`,
        });
      } else {
        this.emit();
      }
      return pane.htmlPrepared;
    } catch (err) {
      this.setNotice({
        kind: 'error',
        message: `HTML読み込み拒否: ${err instanceof Error ? err.message : String(err)}`,
      });
      return null;
    }
  }

  /** Display HTML embedded inside a Think's Markdown body in an HTML pane (offline, scripts disabled). */
  async loadThinkHtmlIntoPane(paneId: string, thinkid: string): Promise<PreparedHtmlResult | null> {
    if (!this.vault) return null;
    const pane = this.panes.get(paneId);
    if (!pane) return null;
    const loaded = await this.readParsedThink(thinkid);
    if (!loaded) return null;

    pane.kind = 'html';
    pane.htmlSource = 'think';
    pane.doc = loaded;
    const extracted = extractHtmlFromThinkBody(loaded.body);
    pane.htmlRaw = extracted.html;
    pane.htmlPrepared = prepareSafeHtmlDocument(extracted.html, { title: loaded.title });

    if (this.focusMemory.getCurrentFocus().panel === 'Working' && this.focusedPaneId === pane.id) {
      this.focusMemory.setFocus({ panel: 'Working', subPanel: pane.id, uiComponent: 'Html' });
    }
    this.syncAllPaneStatuses({ persistToStore: true });
    this.emit();
    return pane.htmlPrepared;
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

    const targetEditor = this.getFocusedEditorOrFirstEditor();
    if (targetEditor?.doc?.dirty) {
      await this.savePane(targetEditor.id);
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

  /** Edit a specific editor pane's Think document. */
  editPaneThink(
    paneId: string,
    patch: { title?: string; body?: string; keywords?: string; category?: string },
  ): void {
    const pane = this.panes.get(paneId);
    if (!pane || pane.kind !== 'editor' || !pane.doc || this.vault?.isReadOnly) return;

    if (patch.body !== undefined && patch.body !== pane.doc.body) {
      pane.undoState = pushUndoEntry(pane.undoState, {
        body: pane.doc.body,
        caretPos: pane.caretPos,
      });
    }

    pane.doc = {
      ...pane.doc,
      ...(patch.title !== undefined ? { title: patch.title } : {}),
      ...(patch.body !== undefined ? { body: patch.body } : {}),
      ...(patch.keywords !== undefined ? { keywords: patch.keywords } : {}),
      ...(patch.category !== undefined ? { category: patch.category } : {}),
      dirty: true,
    };
    this.emit();
  }

  /** Stage 1 compatible helper: edit the focused editor pane (or first editor pane). */
  editCurrentThink(patch: { title?: string; body?: string; keywords?: string; category?: string }): void {
    const pane = this.getFocusedEditorOrFirstEditor();
    if (!pane) return;
    this.editPaneThink(pane.id, patch);
  }

  /** Save a specific editor pane's Think to local `.md` (creating pre-overwrite backup in `trash/`). */
  async savePane(paneId: string): Promise<boolean> {
    const pane = this.panes.get(paneId);
    if (!pane || pane.kind !== 'editor' || !pane.doc || !this.vault) return false;
    if (this.vault.isReadOnly) {
      this.setNotice({ kind: 'error', message: '閲覧専用Vaultは保存できません。' });
      return false;
    }

    const nowIso = new Date().toISOString();
    const md = serializeMdRecord({
      thinkid: pane.doc.thinkid,
      category: pane.doc.category,
      title: pane.doc.title,
      keywords: pane.doc.keywords || null,
      relatedIds: pane.doc.relatedIds || null,
      createdAt: pane.doc.createdAt || nowIso,
      updatedAt: nowIso,
      body: pane.doc.body,
    });

    const saved = await this.host.writeThink(pane.doc.thinkid, md, true);
    pane.doc = {
      ...pane.doc,
      updatedAt: nowIso,
      mtimeMs: saved.mtimeMs,
      dirty: false,
    };

    // Sync any reference or Think-HTML panes displaying the same Think
    for (const other of this.panes.values()) {
      if (other.id === pane.id) continue;
      if (other.doc?.thinkid === pane.doc.thinkid) {
        other.doc = { ...pane.doc, dirty: false };
        if (other.kind === 'html' && other.htmlSource === 'think') {
          const extracted = extractHtmlFromThinkBody(pane.doc.body);
          other.htmlRaw = extracted.html;
          other.htmlPrepared = prepareSafeHtmlDocument(extracted.html, { title: pane.doc.title });
        }
      }
    }

    await this.refreshThinkList();
    this.setNotice({
      kind: 'ok',
      message: `保存しました: ${pane.doc.thinkid}.md${saved.backupFile ? `（直前版を退避: ${saved.backupFile}）` : ''}`,
    });
    return true;
  }

  /** Save the currently focused editor pane (or first dirty editor pane). */
  async saveCurrentThink(): Promise<boolean> {
    const focused = this.getFocusedEditorPane();
    if (focused?.doc) return this.savePane(focused.id);
    const first = this.getFirstEditorPane();
    if (first?.doc) return this.savePane(first.id);
    return false;
  }

  private async saveAllDirtyPanes(): Promise<void> {
    if (!this.vault || this.vault.isReadOnly) return;
    for (const pane of this.panes.values()) {
      if (pane.kind === 'editor' && pane.doc?.dirty) {
        await this.savePane(pane.id);
      }
    }
  }

  private async handleBeforeClose(): Promise<void> {
    try {
      await this.saveAllDirtyPanes();
      await this.flushAllPersistedScopes();
    } finally {
      await this.host.closeWindow();
    }
  }

  getSnapshot(): PsccSnapshot {
    const checkedCsv = this.store.getString('Application.CheckedItem.IDs');
    const historyCsv = this.store.getString('WorkingPanel.FocusedPane.FileHistory');
    const order = this.getOrderedPaneIds();

    const paneInfos: PsccPaneInfo[] = [];
    for (let idx = 0; idx < order.length; idx++) {
      const p = this.panes.get(order[idx]);
      if (!p) continue;
      paneInfos.push({
        id: p.id,
        index: paneInfos.length + 1,
        title: formatPaneDisplayTitle(p),
        kind: p.kind,
        thinkid: p.doc?.thinkid ?? null,
        doc: p.doc ? { ...p.doc } : null,
        htmlSource: p.htmlSource,
        htmlPath: p.htmlPath,
        htmlPrepared: p.htmlPrepared,
        fileHistory: [...p.fileHistory],
        fileHistoryPos: p.fileHistoryPos,
        caretPos: p.caretPos,
        selectionEnd: p.selectionEnd,
        isFocused: p.id === this.focusedPaneId,
      });
    }

    const focusedPane = paneInfos.find((p) => p.id === this.focusedPaneId) ?? paneInfos[0] ?? null;
    const primaryEditor =
      (focusedPane?.kind === 'editor' ? focusedPane : paneInfos.find((p) => p.kind === 'editor')) ?? null;
    const firstReference = paneInfos.find((p) => p.kind === 'reference') ?? null;

    const implementedBindingsCount = this.bindings.filter((b) =>
      this.isExpressionImplemented(b.expression),
    ).length;

    const panels: Record<CollapsiblePanelId, PanelAreaState> = {
      Thinktank: {
        panel: 'Thinktank',
        isOpen: this.store.getBoolean('ThinktankPanel.Area.IsOpen'),
        openWidth: this.store.getString('ThinktankPanel.Area.OpenWidth') as AreaWidthMode,
        userWidth: this.store.getNumber('ThinktankPanel.Area.UserWidth'),
        mode: this.store.getString('ThinktankPanel.Mode.Name'),
      },
      Seeds: {
        panel: 'Seeds',
        isOpen: this.store.getBoolean('SeedsPanel.Area.IsOpen'),
        openWidth: this.store.getString('SeedsPanel.Area.OpenWidth') as AreaWidthMode,
        userWidth: this.store.getNumber('SeedsPanel.Area.UserWidth'),
        mode: this.store.getString('SeedsPanel.Mode.Name'),
      },
      WorkingSetting: {
        panel: 'WorkingSetting',
        isOpen: this.store.getBoolean('WorkingSettingPanel.Area.IsOpen'),
        openWidth: this.store.getString('WorkingSettingPanel.Area.OpenWidth') as AreaWidthMode,
        userWidth: this.store.getNumber('WorkingSettingPanel.Area.UserWidth'),
        mode: this.store.getString('WorkingSettingPanel.Mode.Name'),
      },
      Harvest: {
        panel: 'Harvest',
        isOpen: this.store.getBoolean('HarvestPanel.Area.IsOpen'),
        openWidth: this.store.getString('HarvestPanel.Area.OpenWidth') as AreaWidthMode,
        userWidth: this.store.getNumber('HarvestPanel.Area.UserWidth'),
        mode: this.store.getString('HarvestPanel.Mode.Name'),
      },
    };

    const statusSnapshot: Record<string, StatusValue> = {
      'Application.PanelDisplay.Mode': this.store.get('Application.PanelDisplay.Mode'),
      'Application.Display.Zoom': this.store.get('Application.Display.Zoom'),
      'Application.Status.ExMode': this.store.get('Application.Status.ExMode'),
      'App.Vault.Path': this.store.get('App.Vault.Path'),
      'Thinktank.KeyFocused.Panel': this.store.get('Thinktank.KeyFocused.Panel'),
      'Thinktank.KeyFocused.SubPanel': this.store.get('Thinktank.KeyFocused.SubPanel'),
      'Thinktank.KeyFocused.UIComponent': this.store.get('Thinktank.KeyFocused.UIComponent'),
      'Thinktank.FocusMemory.SubPanel': this.store.get('Thinktank.FocusMemory.SubPanel'),
      'Thinktank.FocusMemory.UIComponent': this.store.get('Thinktank.FocusMemory.UIComponent'),
      'Working.FocusMemory.PaneTitle': this.store.get('Working.FocusMemory.PaneTitle'),
      'Working.FocusMemory.UIComponent': this.store.get('Working.FocusMemory.UIComponent'),
      'ThinktankPanel.Area.IsOpen': this.store.get('ThinktankPanel.Area.IsOpen'),
      'ThinktankPanel.Area.OpenWidth': this.store.get('ThinktankPanel.Area.OpenWidth'),
      'ThinktankPanel.Area.UserWidth': this.store.get('ThinktankPanel.Area.UserWidth'),
      'SeedsPanel.Area.IsOpen': this.store.get('SeedsPanel.Area.IsOpen'),
      'SeedsPanel.Area.OpenWidth': this.store.get('SeedsPanel.Area.OpenWidth'),
      'SeedsPanel.Area.UserWidth': this.store.get('SeedsPanel.Area.UserWidth'),
      'WorkingSettingPanel.Area.IsOpen': this.store.get('WorkingSettingPanel.Area.IsOpen'),
      'WorkingSettingPanel.Area.OpenWidth': this.store.get('WorkingSettingPanel.Area.OpenWidth'),
      'WorkingSettingPanel.Area.UserWidth': this.store.get('WorkingSettingPanel.Area.UserWidth'),
      'HarvestPanel.Area.IsOpen': this.store.get('HarvestPanel.Area.IsOpen'),
      'HarvestPanel.Area.OpenWidth': this.store.get('HarvestPanel.Area.OpenWidth'),
      'HarvestPanel.Area.UserWidth': this.store.get('HarvestPanel.Area.UserWidth'),
      'WorkingPanel.Panes.Count': this.store.get('WorkingPanel.Panes.Count'),
      'WorkingPanel.Panes.MaxCount': this.store.get('WorkingPanel.Panes.MaxCount'),
      'WorkingPanel.Panes.Layout': this.store.get('WorkingPanel.Panes.Layout'),
      'WorkingPanel.Panes.Display': this.store.get('WorkingPanel.Panes.Display'),
      'WorkingPanel.FocusedPane.ID': this.store.get('WorkingPanel.FocusedPane.ID'),
      'WorkingPanel.FocusedPane.Kind': this.store.get('WorkingPanel.FocusedPane.Kind'),
      'WorkingPanel.FocusedPane.Target': this.store.get('WorkingPanel.FocusedPane.Target'),
      'WorkingPanel.FocusedPane.Index': this.store.get('WorkingPanel.FocusedPane.Index'),
      'WorkingPanel.FocusedPane.Mode': this.store.get('WorkingPanel.FocusedPane.Mode'),
      'WorkingPanel.FocusedPane.IsRemoteCopy': this.store.get('WorkingPanel.FocusedPane.IsRemoteCopy'),
      'TextEditor.LineNumbers.IsVisible': this.store.get('TextEditor.LineNumbers.IsVisible'),
      'TextEditor.WordWrap.IsVisible': this.store.get('TextEditor.WordWrap.IsVisible'),
      'TextEditor.Minimap.IsVisible': this.store.get('TextEditor.Minimap.IsVisible'),
      'TextEditor.FullWidthSpace.IsVisible': this.store.get('TextEditor.FullWidthSpace.IsVisible'),
      'TextEditor.UnicodeHighlight.IsVisible': this.store.get('TextEditor.UnicodeHighlight.IsVisible'),
      'TextEditor.BracketPairColorization.IsVisible': this.store.get('TextEditor.BracketPairColorization.IsVisible'),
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
      htmlFiles: [...this.htmlFiles],
      filterQuery: this.filterQuery,
      editorDoc: primaryEditor?.doc ?? null,
      referenceDoc: firstReference?.doc ?? null,
      showReferencePane: paneInfos.some((p) => p.kind === 'reference'),
      panes: paneInfos,
      layout: this.layout,
      focusedPaneId: this.focusedPaneId,
      focusedPane,
      maxPanes: this.store.getNumber('WorkingPanel.Panes.MaxCount'),
      pendingClosePaneId: this.pendingClosePaneId,
      paneMenuOpenForId: this.paneMenuOpenForId,
      historyMenuOpenForId: this.historyMenuOpenForId,
      activeSubComponentIndex: this.activeSubComponentIndex,
      focusVersion: this.focusVersion,
      lastCopiedTag: this.lastCopiedTag,
      focus: this.focusMemory.getCurrentFocus(),
      exMode: this.store.getString('Application.Status.ExMode'),
      exModeModKey: this.exModeModKey,
      panelDisplayMode: this.store.getString('Application.PanelDisplay.Mode'),
      zoom: this.store.getNumber('Application.Display.Zoom'),
      isThinktankPanelOpen: panels.Thinktank.isOpen,
      panels,
      toolBarMode: this.store.getString('ToolBar.Mode.Name'),
      lineNumbersVisible: this.store.getBoolean('TextEditor.LineNumbers.IsVisible'),
      wordWrapVisible: this.store.getBoolean('TextEditor.WordWrap.IsVisible'),
      minimapVisible: this.store.getBoolean('TextEditor.Minimap.IsVisible'),
      fullWidthSpaceVisible: this.store.getBoolean('TextEditor.FullWidthSpace.IsVisible'),
      unicodeHighlightVisible: this.store.getBoolean('TextEditor.UnicodeHighlight.IsVisible'),
      bracketPairColorizationVisible: this.store.getBoolean('TextEditor.BracketPairColorization.IsVisible'),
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
