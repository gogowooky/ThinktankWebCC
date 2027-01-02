import { createDefaultRegistry } from '../definitions/index.ts';
import {
  BORDER_SCROLLBAR_STATUS_DEFINITIONS,
  COLOR_STYLE_STATUS_DEFINITIONS,
} from '../definitions/statuses.ts';
import {
  ActionHandlerRegistry,
  NotImplementedActionError,
  OperationDispatcher,
  type ExecutionResult,
} from '../executor/dispatcher.ts';
import { createDefaultHandlerRegistry, installDefaultStatusHooks } from '../handlers/index.ts';
import { parseKeyBindingsTable, serializeKeyBindingsTable } from '../keybindings/parser.ts';
import type { KeyBinding, KeyBindingError } from '../keybindings/types.ts';
import { parseOperationExpression, type OperationExpression } from '../parser/expression.ts';
import type { Registry } from '../registry/define.ts';
import {
  convertLegacyColorCsv,
  createStyleSpec,
  formatStyleSpec,
  parseColorBindingTable,
  serializeColorBindingTable,
  type StyleBindingEntry,
} from '../registry/style.ts';
import type { StatusScope, StatusValue, StyleAttribute, StyleSpec } from '../registry/types.ts';
import type { FocusMemoryManager, KeyFocusState } from '../store/focusMemory.ts';
import { StatusStore } from '../store/statusStore.ts';
import { generateThinkId, normalizeCategory, parseMdRecord, serializeMdRecord } from '../vault/mdFormat.ts';
import {
  buildHeadingOutline,
  clampPos,
  computeFoldingLevelState,
  createEmptyUndoState,
  cycleLinePrefixStyle,
  deleteForwardText,
  detectRichCaretElement,
  eraseBackwardText,
  findCurrentHeadingEntry,
  findHighlighterMatchesInText,
  insertTextAtRange,
  moveCursor,
  moveCursorToRange,
  offsetToLineColumn,
  parentHeadingLevelAtOffset,
  parseMarksCsv,
  pickHighlighterMatchOffset,
  pushUndoEntry,
  reparentPastedHeadings,
  resolveHeadingMove,
  stepHeadingFoldState,
  stepHeadingLevelInText,
  type EditorUndoState,
  type HeadingMoveTarget,
  type RichCaretElement,
} from './editorTextOps.ts';
import {
  cycleDateBaseFormat,
  findDateAtOffset,
  formatEditDate,
  shiftEditDate,
  toggleDateTime,
  toggleDateWeekday,
  type DateBaseFormat,
  type DateStepUnit,
  type DateWeekTimeSuffix,
} from './editDateOps.ts';
import {
  baseNameOf,
  captionOfLinkFile,
  createLinkFile,
  fileUriToPath,
  formatLinkTagWithCaption,
  inferUrlTitle,
  isLocalPathTarget,
  linkTagOfFile,
  linkTargetKey,
  linkTargetOfLinkContent,
  parseLinkFile,
  serializeLinkFile,
  type LinkFile,
  type LinkSource,
  type LinkTagName,
} from './linkFormat.ts';
import {
  AI_CLI_PROVIDERS,
  buildAiChatPrompt,
  formatCliOutput,
  getAiCliMetaByProvider,
  providerToCliId,
  serializeAiChatMessagesToThinkBody,
  type AiCliId,
  type AiCliLoginState,
  type AiProviderName,
  type BundlePromptContext,
} from './aiCli.ts';
import type {
  PsccCliEvent,
  PsccHost,
  PsccHostHello,
  PsccHtmlFileItem,
  PsccVaultInfo,
} from './hostAdapter.ts';
import {
  extractHtmlFromThinkBody,
  prepareSafeHtmlDocument,
  type PreparedHtmlResult,
} from './htmlSanitizer.ts';
import {
  matchKeyBindings,
  normalizeDragInput,
  normalizeKeyInput,
  normalizeMouseInput,
  type KeyInputLike,
  type ModifierInputLike,
} from './keyMatcher.ts';
import {
  createHorizontalPaneLayout,
  createSinglePaneLayout,
  equalizePaneLayout,
  getLayoutPaneOrder,
  insertPaneAtEdge,
  insertPaneInLayout,
  insertPaneRelative,
  movePaneInLayout,
  movePaneToEdgeInLayout,
  parsePaneLayout,
  removePaneFromLayout,
  resizeAdjacentChildren,
  serializePaneLayout,
  type PaneDropPlacement,
  type PaneEdgeDirection,
  type PaneGroupNode,
  type PaneKind,
  type SplitDirection,
} from './paneLayout.ts';
import {
  defaultDisplayModeForPaneKind,
  extractLinkMemoSnippet,
  getAllowedPaneModesForCategory,
  normalizePaneDisplayMode,
  paneKindFromDisplayMode,
  paneUiComponentFromDisplayMode,
  type PaneDisplayMode,
} from './paneModes.ts';
import {
  getDefaultPanelColors,
  matchPanelColorPresetId,
  PANEL_COLOR_PRESETS,
  PANEL_COLOR_ROWS,
  USER_PANEL_COLOR_PRESET_ID,
  type PanelColorPresetId,
} from './panelColorPresets.ts';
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
import {
  buildKeywordSearchUrl,
  DEFAULT_SEARCH_TAGS,
  getWebSearchSites,
  parseSearchTagContent,
  serializeSearchTagContent,
  type SearchTagEntry,
} from './searchTags.ts';
import { buildDynamicThemeCss, colorToHexInput, formatStatusDisplayValue } from './styleCss.ts';
import {
  addFilesToProjectBody,
  ALL_CONTENT_TYPES,
  appendTitleHistory,
  createProjectTemplateBody,
  extractProjectFilterLine,
  filterAndSortThinks,
  flattenThinkTree,
  formatThinkReferenceTag,
  parseContentTypesCsv,
  parseFilterVisibility,
  parseListColumns,
  parseProjectBody,
  parseTitleHistory,
  removeProjectTargetIds,
  serializeContentTypesCsv,
  serializeFilterVisibility,
  serializeListColumns,
  thinkDropValueForField,
  type FilterFieldVisibility,
  type ListColumnConfig,
  type ParsedProjectContent,
  type SortDir,
  type SortField,
  type ThinkDropField,
  type ThinkListPanelId,
  type ThinkTreeRowMeta,
} from './thinkListUtils.ts';

export interface ThinkListItem {
  readonly thinkid: string;
  readonly title: string;
  readonly category: string;
  readonly keywords: string;
  readonly relatedIds: string;
  readonly projectIds?: string;
  readonly parentId?: string;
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
  readonly projectIds?: string;
  readonly parentId?: string;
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

export interface MonacoEditorBridge {
  showFind(): void;
  showReplace(): void;
  setFoldedLines(lines: ReadonlySet<number>): void;
  revealOffset(offset: number): void;
  focus(): void;
  /** Run Monaco native undo (keeps cursor / folding / edit grouping like the original app). */
  undo?(): void;
  /** Run Monaco native redo. */
  redo?(): void;
  /**
   * Run a Monaco native cursor command (`cursorUp` / `cursorDown` / `cursorLeft` / `cursorRight`)
   * so folding, word-wrap and column memory behave like the original app. Returns resulting caret offset.
   */
  runCursorCommand?(command: 'cursorUp' | 'cursorDown' | 'cursorLeft' | 'cursorRight'): number | null;
  /** Unfold any collapsed region hiding the given 1-based line. */
  unfoldLine?(lineNumber: number): void;
  /** Fold all regions in Monaco (works for both Markdown and HTML documents). */
  foldAll?(): void;
  /** Unfold all regions in Monaco (works for both Markdown and HTML documents). */
  unfoldAll?(): void;
}

export interface WorkingThinkTabItem {
  readonly thinkid: string;
  readonly title: string;
  readonly category: string;
  readonly dirty: boolean;
  readonly isActive: boolean;
  readonly openPaneIds: readonly string[];
}

export interface PsccPaneInfo {
  readonly id: string;
  readonly index: number; // 1-based in display order
  readonly title: string;
  readonly kind: PaneKind;
  readonly displayMode: PaneDisplayMode;
  readonly allowedModes: readonly PaneDisplayMode[];
  readonly thinkid: string | null;
  readonly doc: OpenThinkDoc | null;
  readonly htmlSource: HtmlPaneSourceKind;
  readonly htmlPath: string | null;
  readonly htmlPrepared: PreparedHtmlResult | null;
  readonly fileHistory: readonly string[];
  readonly fileHistoryPos: number;
  readonly caretPos: number;
  readonly selectionEnd: number;
  readonly selectionVersion: number;
  readonly showMetadata: boolean;
  readonly rawMetadataText: string | null;
  readonly foldedLines: readonly number[];
  readonly findWidgetMode: 'none' | 'find' | 'replace';
  readonly isFocused: boolean;
}

export type ConfigTarget = 'keyBinding' | 'colorBinding' | 'searchTag' | 'dictionary';

export interface KeyActionTelemetry {
  readonly modifiers: string;
  readonly key: string;
  readonly mouse: string;
  readonly lastActionDisplay: string;
}

export interface CommandCandidate {
  readonly id: string;
  readonly description: string;
  readonly kind: 'action' | 'status';
  readonly usageHint: string;
}

export interface PanelListState {
  readonly panel: ThinkListPanelId;
  readonly projectId: string;
  readonly projectDoc: OpenThinkDoc | null;
  readonly projectTargetIds: readonly string[];
  readonly projectReferenceIds: readonly string[];
  readonly projectFilterLine: string;
  readonly population: readonly ThinkListItem[];
  readonly filteredThinks: readonly ThinkListItem[];
  readonly treeRows: readonly ThinkTreeRowMeta[] | null;
  readonly columns: readonly ListColumnConfig[];
  readonly sortField: SortField;
  readonly sortOrder: SortDir;
  readonly visibleFields: FilterFieldVisibility;
  readonly contentTypes: readonly string[];
  readonly isCheckedOnly: boolean;
  readonly titleText: string;
  readonly contentText: string;
  readonly createdDate: string;
  readonly createdRange: string;
  readonly updatedDate: string;
  readonly updatedRange: string;
  readonly titleHistory: readonly string[];
  readonly cursorPos: number;
  readonly cursorPosId: string;
  readonly activeIconGroup: 'menu' | 'contentType' | null;
  readonly activeIconIndex: number;
}

interface PersistedPaneEntry {
  id: string;
  kind: PaneKind;
  displayMode?: PaneDisplayMode;
  thinkid: string | null;
  htmlSource: HtmlPaneSourceKind;
  htmlPath: string | null;
}

interface InternalPane {
  id: string;
  kind: PaneKind;
  displayMode: PaneDisplayMode;
  doc: OpenThinkDoc | null;
  htmlSource: HtmlPaneSourceKind;
  htmlPath: string | null;
  htmlRaw: string;
  htmlPrepared: PreparedHtmlResult | null;
  fileHistory: string[];
  fileHistoryPos: number;
  caretPos: number;
  selectionEnd: number;
  selectionVersion: number;
  showMetadata: boolean;
  rawMetadataText: string | null;
  foldedLines: Set<number>;
  findWidgetMode: 'none' | 'find' | 'replace';
  undoState: EditorUndoState;
}

interface PendingThinkDropPayload {
  readonly thinkid: string;
  readonly targetPaneId?: string;
  readonly placement?: 'replace' | 'left' | 'right' | 'top' | 'bottom';
  readonly strategy?: 'replace' | 'split' | 'add';
  readonly insertOffset?: number;
}

interface PendingExternalDropPayload {
  readonly target: string;
  readonly title?: string;
  readonly targetPaneId?: string;
  readonly insertOffset?: number;
}

export interface AiCliRuntimeStatus {
  readonly cliId: AiCliId;
  readonly provider: AiProviderName;
  readonly label: string;
  readonly exe: string;
  readonly installed: boolean;
  readonly runnable: boolean;
  readonly login: AiCliLoginState;
  readonly checkedOnce: boolean;
}

export interface AiChatTurn {
  readonly id: string;
  readonly role: 'user' | 'assistant';
  readonly text: string;
  readonly provider?: string;
  readonly timestamp: string;
  readonly error?: boolean;
}

export interface AiChatSessionState {
  readonly messages: readonly AiChatTurn[];
  readonly running: boolean;
  readonly activeJobId: number | null;
  readonly activeCliId: AiCliId | null;
  readonly streamingText: string;
  readonly lastError: string | null;
  readonly savedThinkId: string | null;
  readonly selectedIndex: number;
}

export interface CursorMenuOption {
  readonly id: string;
  readonly shortcutKey: string;
  readonly label: string;
  readonly actionType: 'cursorAct' | 'insertTag';
  readonly expression?: string;
  readonly tagId?: string;
}

export interface CursorMenuState {
  readonly paneId: string;
  readonly title: string;
  readonly mode: 'element' | 'insertTag';
  readonly targetRange: { readonly start: number; readonly end: number };
  readonly targetText: string;
  readonly items: readonly CursorMenuOption[];
}

export interface PsccSnapshot {
  readonly initialized: boolean;
  readonly isLoadingThinks: boolean;
  readonly hostKind: 'webview2' | 'memory';
  readonly hello: PsccHostHello | null;
  readonly vault: PsccVaultInfo | null;
  readonly thinks: readonly ThinkListItem[];
  readonly filteredThinks: readonly ThinkListItem[];
  readonly panelLists: Readonly<Record<ThinkListPanelId, PanelListState>>;
  readonly bundleNames: Readonly<Record<string, string>>;
  readonly openThinkIds: readonly string[];
  readonly seedsIncludedIds: readonly string[];
  readonly htmlFiles: readonly PsccHtmlFileItem[];
  readonly filterQuery: string;
  /** Focused editor doc (or first editor pane's doc for Stage 1 compatibility). */
  readonly editorDoc: OpenThinkDoc | null;
  /** First reference pane's doc (for Stage 1 compatibility). */
  readonly referenceDoc: OpenThinkDoc | null;
  /** Whether any reference pane is currently open (for Stage 1 compatibility). */
  readonly showReferencePane: boolean;
  readonly panes: readonly PsccPaneInfo[];
  readonly workingTabs: readonly WorkingThinkTabItem[];
  readonly workingTabCursorId: string;
  readonly layout: PaneGroupNode;
  readonly focusedPaneId: string;
  readonly focusedPane: PsccPaneInfo | null;
  readonly maxPanes: number;
  readonly pendingClosePaneId: string | null;
  readonly paneMenuOpenForId: string | null;
  readonly historyMenuOpenForId: string | null;
  readonly activeSubComponentIndex: number;
  readonly focusVersion: number;
  /** Incremented ONLY on programmatic/keyboard focus changes so mouse clicks never lose focus mid-click. */
  readonly domFocusVersion: number;
  readonly lastCopiedTag: string | null;
  readonly focus: KeyFocusState;
  readonly exMode: string;
  readonly exModeModKey: string;
  readonly panelDisplayMode: string;
  readonly zoom: number;
  readonly isThinktankPanelOpen: boolean;
  readonly panels: Readonly<Record<CollapsiblePanelId, PanelAreaState>>;
  readonly toolBarMode: string;
  readonly toolBarStatusText: string;
  readonly toolBarCommandText: string;
  readonly toolBarSearchText: string;
  readonly toolBarSearchSiteId: string;
  readonly toolBarReminderText: string;
  readonly highlighterText: string;
  readonly highlighterHistory: readonly string[];
  readonly highlighterOptions: {
    readonly isCaseSensitive: boolean;
    readonly isRegex: boolean;
    readonly isWidthSensitive: boolean;
  };
  readonly searchMenuOpen: boolean;
  readonly searchSites: readonly SearchTagEntry[];
  readonly keyActionState: KeyActionTelemetry;
  readonly configSectionFocus: Readonly<Record<string, number>>;
  readonly configSectionOpen: Readonly<Record<string, boolean>>;
  readonly panelColorPresetId: PanelColorPresetId;
  readonly dynamicThemeCss: string;
  readonly styleVersion: number;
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
  /** Actionable/feedback toast notice (excludes routine silent '実行: ...' logs). */
  readonly toastNotice: OperationNotice | null;
  readonly cliStatuses: Readonly<Record<AiCliId, AiCliRuntimeStatus>>;
  readonly aiChats: Readonly<Record<CollapsiblePanelId, AiChatSessionState>>;
  readonly projectEditors: Readonly<
    Record<
      ThinkListPanelId,
      {
        readonly caretPos: number;
        readonly selectionEnd: number;
        readonly selectionVersion: number;
        readonly showMetadata: boolean;
        readonly rawMetadataText: string | null;
      }
    >
  >;
  readonly cursorMenu: CursorMenuState | null;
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

const THINKTANK_RIBBON_ICON_COUNT = 7;
const SEEDS_RIBBON_ICON_COUNT = 6;

function listStatusPrefix(panel: ThinkListPanelId): 'ThinktankPanel' | 'SeedsPanel' {
  return panel === 'Seeds' ? 'SeedsPanel' : 'ThinktankPanel';
}

function getAllowedModesForPane(pane: InternalPane | null): readonly PaneDisplayMode[] {
  if (!pane || !pane.doc) {
    return getAllowedPaneModesForCategory(null, { hasDoc: false });
  }
  return getAllowedPaneModesForCategory(pane.doc.category, { hasDoc: true });
}

function paneUiComponent(paneOrKind: InternalPane | PaneKind): 'TextEditor' | 'MarkdownViewer' | 'Html' | 'DataGrid' | 'AIChatTextBox' {
  if (typeof paneOrKind === 'string') {
    if (paneOrKind === 'reference') return 'MarkdownViewer';
    if (paneOrKind === 'html') return 'Html';
    return 'TextEditor';
  }
  return paneUiComponentFromDisplayMode(paneOrKind.displayMode);
}

function formatPaneDisplayTitle(pane: InternalPane): string {
  if (pane.displayMode === 'Datagrid') {
    return pane.doc ? `テーブル: ${pane.doc.title}` : 'テーブルペイン';
  }
  if (pane.displayMode === 'Chat') {
    return pane.doc ? `チャット: ${pane.doc.title}` : 'チャットペイン';
  }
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
 * ThinktankPSCC application controller (Stage 1 / 2 / A / B).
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
  private projectCache = new Map<string, ParsedProjectContent>();
  private projectDocs: Record<ThinkListPanelId, OpenThinkDoc | null> = {
    Thinktank: null,
    Seeds: null,
  };
  private projectEditorState: Record<
    ThinkListPanelId,
    {
      caretPos: number;
      selectionEnd: number;
      selectionVersion: number;
      showMetadata: boolean;
      rawMetadataText: string | null;
      foldedLines: Set<number>;
      undoState: EditorUndoState;
    }
  > = {
    Thinktank: {
      caretPos: 0,
      selectionEnd: 0,
      selectionVersion: 0,
      showMetadata: false,
      rawMetadataText: null,
      foldedLines: new Set(),
      undoState: createEmptyUndoState(),
    },
    Seeds: {
      caretPos: 0,
      selectionEnd: 0,
      selectionVersion: 0,
      showMetadata: false,
      rawMetadataText: null,
      foldedLines: new Set(),
      undoState: createEmptyUndoState(),
    },
  };
  private bodySearchHitsByPanel: Record<ThinkListPanelId, Set<string> | null> = {
    Thinktank: null,
    Seeds: null,
  };
  private collapsedTreeKeysByPanel: Record<ThinkListPanelId, Set<string>> = {
    Thinktank: new Set(),
    Seeds: new Set(),
  };
  private activeIconByPanel: Record<
    ThinkListPanelId,
    { group: 'menu' | 'contentType' | null; index: number }
  > = {
    Thinktank: { group: null, index: 0 },
    Seeds: { group: null, index: 0 },
  };
  private filterQuery = '';
  private isLoadingThinks = false;

  private nextPaneSeq = 1;
  private panes = new Map<string, InternalPane>();
  private workingTabIds: string[] = [];
  private workingTabCursorId = '';
  private pendingCloseTabThinkId: string | null = null;
  private editorBridges = new Map<string, MonacoEditorBridge>();
  private layout: PaneGroupNode;
  private focusedPaneId: string;
  private pendingClosePaneId: string | null = null;
  private paneMenuOpenForId: string | null = null;
  private historyMenuOpenForId: string | null = null;
  private pendingThinkDrop: PendingThinkDropPayload | null = null;
  private pendingExternalDrop: PendingExternalDropPayload | null = null;
  private activeSubComponentIndex = 0;
  private focusVersion = 0;
  private domFocusVersion = 0;
  private suppressDomFocusBump = false;
  private lastCopiedTag: string | null = null;
  private exModeModKey = '';
  private exModeEntryKey: string | null = null;

  private readonly defaultKeyBindingsText: string;
  private bindings: KeyBinding[] = [];
  private bindingErrors: KeyBindingError[] = [];
  private searchTags: SearchTagEntry[] = [...DEFAULT_SEARCH_TAGS];
  private dictionaryEntries: string[] = [];
  private highlighterHistory: string[] = [];
  private searchMenuOpen = false;
  private lastNonToolBarPanel = 'Working';
  private keyActionState: KeyActionTelemetry = {
    modifiers: '-',
    key: '-',
    mouse: '-',
    lastActionDisplay: '-',
  };
  private configSectionRegistry = new Map<string, string[]>();
  private configSectionFocus: Record<string, number> = {};
  private configSectionOpen: Record<string, boolean> = {};
  private panelColorPresetId: PanelColorPresetId = 'default';
  private userPanelColors: Record<string, string> = getDefaultPanelColors();
  private styleVersion = 0;

  // Performance batching, debounce, and derived-snapshot caches
  private batchDepth = 0;
  private pendingEmit = false;
  private persistTimers = new Map<StatusScope, ReturnType<typeof setTimeout>>();
  private dirtyPersistScopes = new Set<StatusScope>();
  private bodySearchTimers: Record<ThinkListPanelId, ReturnType<typeof setTimeout> | null> = {
    Thinktank: null,
    Seeds: null,
  };
  private bodySearchSeqByPanel: Record<ThinkListPanelId, number> = {
    Thinktank: 0,
    Seeds: 0,
  };
  private projectMtimeCache = new Map<string, number>();
  private thinksVersion = 0;
  private projectCacheVersion = 0;
  private collapsedVersion = 0;
  private bodySearchVersion = 0;
  private bindingsVersion = 0;
  private cachedStyleVersion = -1;
  private cachedDynamicThemeCss = '';
  private cachedBindingsVersion = -1;
  private cachedImplementedBindingsCount = 0;
  private cachedBundleKey = '';
  private cachedBundleMap = new Map<string, string>();
  private cachedBundleNamesObj: Record<string, string> = {};
  private cachedPanelList: Record<ThinkListPanelId, { key: string; state: PanelListState } | null> = {
    Thinktank: null,
    Seeds: null,
  };
  private cachedPanelDisplayRows: Record<
    ThinkListPanelId,
    {
      key: string;
      population: ThinkListItem[];
      items: ThinkListItem[];
      treeRows: ThinkTreeRowMeta[] | null;
    } | null
  > = {
    Thinktank: null,
    Seeds: null,
  };
  private cachedHighlighterOptions: {
    readonly isCaseSensitive: boolean;
    readonly isRegex: boolean;
    readonly isWidthSensitive: boolean;
  } = {
    isCaseSensitive: false,
    isRegex: false,
    isWidthSensitive: false,
  };
  private cachedSeedsPopRef: readonly ThinkListItem[] | null = null;
  private cachedSeedsIncludedIds: readonly string[] = [];
  private initPromise: Promise<void> | null = null;

  private lastNotice: OperationNotice | null = null;
  private toastNotice: OperationNotice | null = null;
  private isRestoringPersistence = false;
  private isSyncingPaneStatuses = false;
  private persistenceLoaded = false;
  private cliStatuses: Record<AiCliId, AiCliRuntimeStatus> = {
    claude: { cliId: 'claude', provider: 'Claude', label: 'Claude Code', exe: 'claude', installed: false, runnable: false, login: 'unknown', checkedOnce: false },
    codex: { cliId: 'codex', provider: 'OpenAI', label: 'Codex', exe: 'codex', installed: false, runnable: false, login: 'unknown', checkedOnce: false },
    antigravity: { cliId: 'antigravity', provider: 'Gemini', label: 'Antigravity', exe: 'agy', installed: false, runnable: false, login: 'unknown', checkedOnce: false },
    geminiNotebook: { cliId: 'geminiNotebook', provider: 'GNB', label: 'Gemini Notebook', exe: 'nlm', installed: false, runnable: false, login: 'unknown', checkedOnce: false },
  };
  private aiChats: Record<CollapsiblePanelId, AiChatSessionState> = {
    Thinktank: { messages: [], running: false, activeJobId: null, activeCliId: null, streamingText: '', lastError: null, savedThinkId: null, selectedIndex: -1 },
    Seeds: { messages: [], running: false, activeJobId: null, activeCliId: null, streamingText: '', lastError: null, savedThinkId: null, selectedIndex: -1 },
    WorkingSetting: { messages: [], running: false, activeJobId: null, activeCliId: null, streamingText: '', lastError: null, savedThinkId: null, selectedIndex: -1 },
    Harvest: { messages: [], running: false, activeJobId: null, activeCliId: null, streamingText: '', lastError: null, savedThinkId: null, selectedIndex: -1 },
  };
  private activeCliJobs = new Map<
    number,
    { panel: CollapsiblePanelId; cliId: AiCliId; provider: AiProviderName; stdout: string; stderr: string }
  >();
  private aiTurnSeq = 1;
  private readonly disposeCliEvent: () => void;
  private activeDateEdit: {
    paneId: string;
    originalText: string;
    originalStartOffset: number;
    originalLength: number;
    currentDate: Date;
    baseFormat: DateBaseFormat;
    weekTimeSuffix: DateWeekTimeSuffix;
  } | null = null;
  private cursorMenu: CursorMenuState | null = null;
  readonly autoSaveDelayMs: number;
  private paneAutoSaveTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private linkTargetCache = new Map<string, string>();

  constructor(
    host: PsccHost,
    defaultKeyBindingsText = '',
    options?: { readonly autoSaveDelayMs?: number },
  ) {
    this.host = host;
    this.defaultKeyBindingsText = defaultKeyBindingsText;
    this.autoSaveDelayMs =
      typeof options?.autoSaveDelayMs === 'number' && options.autoSaveDelayMs >= 0
        ? options.autoSaveDelayMs
        : 10_000;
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
        return p ? paneUiComponent(p) : 'TextEditor';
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
      isPanelOpen: (panel) => (isCollapsiblePanel(panel) ? this.isPanelOpen(panel) : true),
    });
    this.focusMemory = hooks.focusMemory;

    // Cycle WorkingPanel.FocusedPane.Mode strictly through the focused Think's allowed display modes
    const disposeModeCycle = this.store.registerCycleHook(
      'WorkingPanel.FocusedPane.Mode',
      ({ currentValue, direction }) => {
        const pane = this.getFocusedPaneInternal();
        const allowed = getAllowedModesForPane(pane);
        const cur = normalizePaneDisplayMode(String(currentValue)) ?? allowed[0];
        const idx = allowed.indexOf(cur);
        const base = idx >= 0 ? idx : 0;
        const delta = direction === 'next' ? 1 : -1;
        return allowed[(base + delta + allowed.length) % allowed.length];
      },
    );

    // Apply hook for WorkingPanel.FocusedPane.Mode -> validate against Think file type and convert safely
    const disposeModeApply = this.store.registerApplyHook(
      'WorkingPanel.FocusedPane.Mode',
      ({ previousValue, nextValue, source }) => {
        if (source === 'internal' || source === 'restore' || this.isSyncingPaneStatuses) return;
        const pane = this.getFocusedPaneInternal();
        if (!pane) return previousValue;

        const targetMode = normalizePaneDisplayMode(String(nextValue));
        if (!targetMode) {
          this.setNotice({
            kind: 'info',
            message: `表示モード「${String(nextValue)}」はこの環境では選択できません。`,
            expression: `set WorkingPanel.FocusedPane.Mode ${String(nextValue)}`,
          });
          return previousValue;
        }

        const allowed = getAllowedModesForPane(pane);
        if (!allowed.includes(targetMode)) {
          const cat = pane.doc?.category ?? 'memo';
          this.setNotice({
            kind: 'info',
            message: `種別「${cat}」では表示モード「${targetMode}」は利用できません（利用可能: ${allowed.join(' / ')}）。`,
          });
          return previousValue;
        }

        const converted = this.tryConvertPaneDisplayMode(pane, targetMode);
        if (!converted.ok) {
          this.setNotice({
            kind: 'info',
            message: converted.reason,
          });
          return previousValue;
        }
        return pane.displayMode;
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

    // Apply hook for Seeds/Harvest IsOpen: if toggled while hidden in Edit mode, switch to Think mode and open cleanly
    const makeThinkOnlyOpenHook = (panel: 'Seeds' | 'Harvest') =>
      this.store.registerApplyHook(`${panel}Panel.Area.IsOpen`, ({ previousValue, nextValue, source }) => {
        if (source !== 'toggle' && source !== 'set') return;
        const displayMode = this.store.getString('Application.PanelDisplay.Mode');
        if (displayMode === 'Edit') {
          if (source === 'toggle' && previousValue === true) {
            this.store.set('Application.PanelDisplay.Mode', 'Think');
            return true;
          }
          if (nextValue === true) {
            this.store.set('Application.PanelDisplay.Mode', 'Think');
            return true;
          }
        }
        return undefined;
      });
    const disposeSeedsOpenHook = makeThinkOnlyOpenHook('Seeds');
    const disposeHarvestOpenHook = makeThinkOnlyOpenHook('Harvest');

    this.disposeHooks = () => {
      hooks.dispose();
      disposeModeCycle();
      disposeModeApply();
      disposeLayoutApply();
      disposeSeedsOpenHook();
      disposeHarvestOpenHook();
    };

    this.bindHandlers();

    if (defaultKeyBindingsText) {
      this.loadKeyBindingsTable(defaultKeyBindingsText);
    }

    // Persist any `persist: true` Status automatically when changed (debounced to avoid host IPC stalls)
    this.disposeStoreSub = this.store.subscribe((event) => {
      const def = this.registry.getStatus(event.statusId);
      if (
        def?.persist &&
        this.persistenceLoaded &&
        !this.isRestoringPersistence &&
        event.source !== 'internal' &&
        event.source !== 'restore'
      ) {
        this.schedulePersistedScope(def.scope);
      }

      if (def?.type === 'style') {
        this.styleVersion += 1;
      }

      if (event.statusId === 'TextEditor.Bullet.Marks') {
        this.store.setInternal('TextEditor.Bullet.StyleNum', parseMarksCsv(String(event.nextValue)).length);
      } else if (event.statusId === 'TextEditor.Comment.Marks') {
        this.store.setInternal('TextEditor.Comment.StyleNum', parseMarksCsv(String(event.nextValue)).length);
      }

      if (event.statusId === 'Application.Status.ExMode' && event.nextValue === 'None') {
        this.exModeModKey = '';
        this.exModeEntryKey = null;
        this.activeDateEdit = null;
      }

      // Canonical panel open/close focus behavior:
      // - Closing a focused panel preserves its FocusMemory and keeps focus on that panel column
      //   (subPanel='None', DOM focus moves to its VerticalTabBar toggle button so [ExApp] Q can immediately reopen it).
      // - Reopening a panel restores its remembered FocusMemory subPanel/uiComponent.
      const toggledPanel = OPEN_STATUS_TO_PANEL[event.statusId];
      if (toggledPanel && event.nextValue === false) {
        const cur = this.focusMemory.getCurrentFocus();
        if (cur.panel === toggledPanel) {
          if (cur.subPanel !== 'None' || cur.uiComponent !== 'None') {
            this.store.setInternal(`${toggledPanel}.FocusMemory.SubPanel`, cur.subPanel);
            this.store.setInternal(`${toggledPanel}.FocusMemory.UIComponent`, cur.uiComponent);
          }
          this.store.setInternal('Thinktank.KeyFocused.SubPanel', 'None');
          this.store.setInternal('Thinktank.KeyFocused.UIComponent', 'None');
          this.activeSubComponentIndex = 0;
          this.focusVersion += 1;
          if (!this.suppressDomFocusBump) this.domFocusVersion += 1;
        }
      } else if (
        toggledPanel &&
        event.nextValue === true &&
        event.previousValue === false &&
        event.source !== 'restore' &&
        event.source !== 'internal' &&
        this.isPanelVisibleInCurrentMode(toggledPanel)
      ) {
        const restored = this.focusMemory.focusPanel(toggledPanel);
        this.activeSubComponentIndex = 0;
        this.focusVersion += 1;
        if (!this.suppressDomFocusBump) this.domFocusVersion += 1;
        if (restored.panel === 'Working' && this.panes.has(restored.subPanel)) {
          this.focusedPaneId = restored.subPanel;
          this.syncFocusedPaneStatuses();
        }
      }

      // Auto-redirect focus to Working when Edit mode hides Seeds/Harvest while focused
      if (event.statusId === 'Application.PanelDisplay.Mode' && event.nextValue === 'Edit') {
        const curPanel = this.store.getString('Thinktank.KeyFocused.Panel');
        if (curPanel === 'Seeds' || curPanel === 'Harvest') {
          this.redirectFocusToWorking();
        }
      }

      // Sync loaded project document when Project.ID Status changes
      if (event.statusId === 'ThinktankPanel.Project.ID') {
        void this.syncLoadedProjectDoc('Thinktank', String(event.nextValue));
      } else if (event.statusId === 'SeedsPanel.Project.ID') {
        void this.syncLoadedProjectDoc('Seeds', String(event.nextValue));
      }

      // Sync body search hits when ContentText Status changes (debounced to prevent host search storm)
      if (event.statusId === 'ThinktankPanel.Filter.ContentText') {
        this.filterQuery = String(event.nextValue);
        this.schedulePanelBodySearch('Thinktank', String(event.nextValue));
      } else if (event.statusId === 'SeedsPanel.Filter.ContentText') {
        this.schedulePanelBodySearch('Seeds', String(event.nextValue));
      }

      // Sync ToolBar subPanel when ToolBar.Mode.Name changes
      if (event.statusId === 'ToolBar.Mode.Name') {
        if (event.nextValue !== 'Search') {
          this.searchMenuOpen = false;
        }
        if (this.store.getString('Thinktank.KeyFocused.Panel') === 'ToolBar') {
          this.focusMemory.setFocus({
            panel: 'ToolBar',
            subPanel: String(event.nextValue),
            uiComponent: 'None',
          });
          this.focusVersion += 1;
          if (!this.suppressDomFocusBump) this.domFocusVersion += 1;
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
          if (!this.suppressDomFocusBump) this.domFocusVersion += 1;
        }
      }

      if (event.statusId === 'Thinktank.KeyFocused.Panel' || event.statusId === 'Thinktank.KeyFocused.SubPanel') {
        const panel = this.store.getString('Thinktank.KeyFocused.Panel');
        const sub = this.store.getString('Thinktank.KeyFocused.SubPanel');
        if (panel !== 'ToolBar' && panel !== 'None') {
          this.lastNonToolBarPanel = panel;
        }
        this.activeSubComponentIndex = 0;
        this.focusVersion += 1;
        if (!this.suppressDomFocusBump) this.domFocusVersion += 1;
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
          this.historyMenuOpenForId = null;
          if (targetId && targetId !== pane.doc?.thinkid) {
            void this.openThinkInPane(pane.id, targetId, { pushHistory: false });
          }
        }
      }

      // High-frequency internal cursor position updates don't need full UI re-render unless Status mode is active
      if (
        event.statusId === 'TextEditor.CurrentEditor.CursorPos' &&
        event.source === 'internal' &&
        this.store.getString('ToolBar.Mode.Name') !== 'Status'
      ) {
        return;
      }

      this.emit();
    });

    this.disposeBeforeClose = this.host.onBeforeClose(() => {
      void this.handleBeforeClose();
    });

    this.disposeCliEvent = this.host.onCliEvent
      ? this.host.onCliEvent((ev) => {
          this.handleCliEvent(ev);
        })
      : () => {};

    this.runBatched(() => {
      this.store.setInternal('WorkingPanel.Panes.Count', this.panes.size);
      this.syncFocusedPaneStatuses();
      this.focusMemory.setFocus({ panel: 'Thinktank', subPanel: 'Filer', uiComponent: 'ThinkFiler' });
    });
  }

  dispose(): void {
    for (const timer of this.persistTimers.values()) {
      clearTimeout(timer);
    }
    this.persistTimers.clear();
    for (const timer of this.paneAutoSaveTimers.values()) {
      clearTimeout(timer);
    }
    this.paneAutoSaveTimers.clear();
    for (const panel of ['Thinktank', 'Seeds'] as const) {
      if (this.bodySearchTimers[panel]) {
        clearTimeout(this.bodySearchTimers[panel]!);
        this.bodySearchTimers[panel] = null;
      }
    }
    this.disposeStoreSub();
    this.disposeBeforeClose();
    this.disposeCliEvent();
    this.disposeHooks();
    this.editorBridges.clear();
    this.listeners.clear();
  }

  subscribe(listener: PsccStateListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private runBatched<T>(fn: () => T): T {
    this.batchDepth += 1;
    try {
      return fn();
    } finally {
      this.batchDepth -= 1;
      if (this.batchDepth === 0 && this.pendingEmit) {
        this.pendingEmit = false;
        this.emit();
      }
    }
  }

  private emit(): void {
    if (this.batchDepth > 0) {
      this.pendingEmit = true;
      return;
    }
    if (this.listeners.size === 0) return;
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  private setNotice(notice: Omit<OperationNotice, 'timestamp'>, opts?: { silentToast?: boolean }): void {
    const full: OperationNotice = { ...notice, timestamp: Date.now() };
    this.lastNotice = full;
    if (!opts?.silentToast) {
      this.toastNotice = full;
    }
    this.emit();
  }

  /** Clear the currently displayed overlay toast without disturbing `lastNotice` history. */
  dismissToast(): void {
    if (!this.toastNotice) return;
    this.toastNotice = null;
    this.emit();
  }

  /** Minimal immediate feedback for UI controls whose backend feature is not yet connected. */
  notifyUnimplemented(label: string, detail?: string): void {
    const message = detail ? `${label}: ${detail}` : `${label}は未実装です。`;
    this.keyActionState = {
      ...this.keyActionState,
      lastActionDisplay: `[未実装] ${label}`,
    };
    this.setNotice({
      kind: 'unimplemented',
      message,
      actionId: label,
    });
  }

  private createEmptyInternalPane(
    kind: PaneKind,
    explicitId?: string,
    explicitDisplayMode?: PaneDisplayMode,
  ): InternalPane {
    const id = explicitId ?? `Pane${this.nextPaneSeq++}`;
    const displayMode = explicitDisplayMode ?? defaultDisplayModeForPaneKind(kind);
    return {
      id,
      kind,
      displayMode,
      doc: null,
      htmlSource: 'file',
      htmlPath: null,
      htmlRaw: '',
      htmlPrepared: null,
      fileHistory: [],
      fileHistoryPos: 0,
      caretPos: 0,
      selectionEnd: 0,
      selectionVersion: 0,
      showMetadata: false,
      rawMetadataText: null,
      foldedLines: new Set(),
      findWidgetMode: 'none',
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
        displayMode: p.displayMode,
        thinkid: p.doc?.thinkid ?? null,
        htmlSource: p.htmlSource,
        htmlPath: p.htmlPath,
      }));
    return JSON.stringify(entries);
  }

  private syncFocusedPaneStatuses(): void {
    this.runBatched(() => {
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
        this.store.setInternal('WorkingPanel.FocusedPane.Mode', pane.displayMode);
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
    });
  }

  private syncAllPaneStatuses(opts: { persistToStore?: boolean } = {}): void {
    this.runBatched(() => {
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
    });
  }

  private tryConvertPaneDisplayMode(
    pane: InternalPane,
    targetMode: PaneDisplayMode,
  ): { ok: true } | { ok: false; reason: string } {
    const targetKind = paneKindFromDisplayMode(targetMode);
    if (pane.displayMode === targetMode && pane.kind === targetKind) return { ok: true };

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
    pane.displayMode = targetMode;
    if (targetMode !== 'Texteditor') {
      pane.showMetadata = false;
      pane.rawMetadataText = null;
    }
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
        uiComponent: paneUiComponent(pane),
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
    this.bindingsVersion += 1;
    this.emit();
    return parsed;
  }

  /** Accurate per-expression implementation check (including arg-level partial support). */
  isExpressionImplemented(expr: OperationExpression): boolean {
    if (expr.kind === 'status') return true;
    if (!this.handlers.isImplemented(expr.actionId)) return false;

    if (expr.actionId === 'FocusedPanel.List.Move' || expr.actionId === 'FocusedPanel.List.Act') {
      return expr.args.list === 'filter' || expr.args.list === 'aichat';
    }
    return true;
  }

  isStatusImplemented(statusId: string): boolean {
    return this.registry.hasStatus(statusId);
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

  /**
   * Canonical panel focus order matching TTWebCC261207NoHarness (`applicationSpecs.ts`):
   * - Edit mode:  Thinktank -> WorkingSetting -> Working
   * - Think mode: Thinktank -> Seeds -> WorkingSetting -> Working -> Harvest
   * Closed collapsible panels remain focusable so `[ExApp] A / D / Shift+A` can reach them
   * and `[ExApp] Q / Shift+Q / W / S` can open or switch them.
   */
  private getFocusablePanelOrder(): string[] {
    if (this.store.getString('Application.PanelDisplay.Mode') === 'Think') {
      return ['Thinktank', 'Seeds', 'WorkingSetting', 'Working', 'Harvest'];
    }
    return ['Thinktank', 'WorkingSetting', 'Working'];
  }

  private redirectFocusToWorking(): void {
    this.runBatched(() => {
      const restored = this.focusMemory.focusPanel('Working');
      if (this.panes.has(restored.subPanel)) {
        this.focusedPaneId = restored.subPanel;
        this.syncFocusedPaneStatuses();
      }
      this.activeSubComponentIndex = 0;
      this.focusVersion += 1;
      if (!this.suppressDomFocusBump) this.domFocusVersion += 1;
    });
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
      if (panel === 'ToolBar') {
        return this.store.cycle('ToolBar.Mode.Name', dir);
      }
      // Canonical behavior (`focusedPanelAreaActions.ts`): both Working and WorkingSetting cycle WorkingSettingPanel.Mode.Name
      // (`[ExApp] M / Shift+M` cycles WorkingPanel.FocusedPane.Mode).
      const targetPanel = resolveTargetCollapsiblePanel(panel);
      if (!targetPanel || !this.isPanelVisibleInCurrentMode(targetPanel)) {
        return null;
      }
      const keys = PANEL_STATUS_KEYS[targetPanel];
      const modes = PANEL_UI_MODES[targetPanel];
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
      this.domFocusVersion += 1;
      if (cur.panel === 'Working') {
        const pane = this.getFocusedPaneInternal();
        if (!pane) return cur;
        return this.focusMemory.setFocus({
          panel: 'Working',
          subPanel: pane.id,
          uiComponent: paneUiComponent(pane),
        });
      }
      if (isCollapsiblePanel(cur.panel)) {
        if (!this.isPanelOpen(cur.panel)) {
          this.emit();
          return cur;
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
      this.domFocusVersion += 1;
      this.emit();
      return { panel: cur.panel, subPanel: cur.subPanel, componentIndex: this.activeSubComponentIndex };
    });

    this.handlers.bind('FocusedPanel.List.Move', ({ args }) => {
      if (args.list === 'aichat') {
        const panel = this.resolveFocusedAiPanel();
        const session = this.aiChats[panel];
        if (session.messages.length === 0) return -1;
        const nextIdx =
          session.selectedIndex < 0
            ? args.dir === 'prev'
              ? session.messages.length - 1
              : 0
            : args.dir === 'prev'
              ? Math.max(0, session.selectedIndex - 1)
              : Math.min(session.messages.length - 1, session.selectedIndex + 1);
        this.aiChats[panel] = { ...session, selectedIndex: nextIdx };
        this.emit();
        return nextIdx;
      }
      if (args.list !== 'filter') {
        throw new NotImplementedActionError('FocusedPanel.List.Move', args);
      }
      const focusedPanel = this.store.getString('Thinktank.KeyFocused.Panel');
      if (focusedPanel === 'WorkingSetting') {
        return this.moveWorkingTabCursor(args.dir === 'prev' ? 'prev' : 'next');
      }
      const panel: ThinkListPanelId = focusedPanel === 'Seeds' ? 'Seeds' : 'Thinktank';
      const list = this.getPanelDisplayRows(panel).items;
      if (list.length === 0) return null;
      const prefix = listStatusPrefix(panel);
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
      if (args.list === 'aichat') {
        const panel = this.resolveFocusedAiPanel();
        const session = this.aiChats[panel];
        const msg =
          session.selectedIndex >= 0 && session.selectedIndex < session.messages.length
            ? session.messages[session.selectedIndex]
            : session.messages[session.messages.length - 1];
        if (!msg) {
          this.setNotice({ kind: 'info', message: `${panel} AIChat にメッセージがありません` });
          return null;
        }
        if (session.savedThinkId && this.thinks.some((t) => t.thinkid === session.savedThinkId)) {
          void this.openThinkInFocusedOrEditorPane(session.savedThinkId);
          return session.savedThinkId;
        }
        this.lastCopiedTag = msg.text;
        if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
          void navigator.clipboard.writeText(msg.text).catch(() => {});
        }
        this.setNotice({
          kind: 'ok',
          message: `選択中の AI相談メッセージ（${msg.role === 'user' ? 'あなた' : msg.provider ?? 'AI'}）をコピーしました`,
        });
        return msg.id;
      }
      if (args.list !== 'filter') {
        throw new NotImplementedActionError('FocusedPanel.List.Act', args);
      }
      const focusedPanel = this.store.getString('Thinktank.KeyFocused.Panel');
      if (focusedPanel === 'WorkingSetting') {
        if (args.action === 'open') {
          return this.activateWorkingTabAtCursor();
        }
        return null;
      }
      const panel: ThinkListPanelId = focusedPanel === 'Seeds' ? 'Seeds' : 'Thinktank';
      const prefix = listStatusPrefix(panel);
      const id =
        this.store.getString(`${prefix}.Filter.CursorPosID`) ||
        this.store.getString('ThinktankPanel.Filter.CursorPosID');
      if (!id) return null;
      if (args.action === 'open') {
        void this.openThinkInFocusedOrEditorPane(id);
        return id;
      }
      if (args.action === 'toggleCheck') {
        return this.toggleCheckById(id);
      }
      return null;
    });

    this.handlers.bind('FocusedPanel.List.IconMove', ({ args }) => {
      const focusedPanel = this.store.getString('Thinktank.KeyFocused.Panel');
      const panel: ThinkListPanelId = focusedPanel === 'Seeds' ? 'Seeds' : 'Thinktank';
      const group = args.group as 'menu' | 'contentType';
      const count =
        group === 'contentType'
          ? ALL_CONTENT_TYPES.length + 1
          : panel === 'Seeds'
            ? SEEDS_RIBBON_ICON_COUNT
            : THINKTANK_RIBBON_ICON_COUNT;
      const cur = this.activeIconByPanel[panel];
      const delta = args.dir === 'prev' ? -1 : 1;
      const nextIndex = cur.group === group ? (cur.index + delta + count) % count : 0;
      this.activeIconByPanel[panel] = { group, index: nextIndex };
      this.emit();
      return { panel, group, index: nextIndex };
    });

    this.handlers.bind('FocusedPanel.List.IconAct', () => {
      const focusedPanel = this.store.getString('Thinktank.KeyFocused.Panel');
      const panel: ThinkListPanelId = focusedPanel === 'Seeds' ? 'Seeds' : 'Thinktank';
      const cur = this.activeIconByPanel[panel];
      if (!cur.group) return null;
      if (cur.group === 'contentType') {
        if (cur.index < ALL_CONTENT_TYPES.length) {
          this.toggleListContentType(panel, ALL_CONTENT_TYPES[cur.index]);
          return { panel, toggledType: ALL_CONTENT_TYPES[cur.index] };
        }
        const prefix = listStatusPrefix(panel);
        const enabled = parseContentTypesCsv(this.store.getString(`${prefix}.Filter.ContentTypes`));
        this.setAllListContentTypes(panel, enabled.size < ALL_CONTENT_TYPES.length);
        return { panel, toggledAllTypes: true };
      }
      // group === 'menu': 0=refresh, 1=checkAll/clear, 2=checkedOnly
      if (cur.index === 0) {
        void this.refreshThinkList();
        return { panel, menuAction: 'refresh' };
      }
      if (cur.index === 1) {
        const visible = this.getPanelDisplayRows(panel).items.map((t) => t.thinkid);
        const checked = new Set(this.getCheckedIds());
        const allChecked = visible.length > 0 && visible.every((id) => checked.has(id));
        if (allChecked) this.clearAllChecks();
        else this.checkAllVisible(panel);
        return { panel, menuAction: 'toggleAllCheck' };
      }
      if (cur.index === 2) {
        this.store.toggle(`${listStatusPrefix(panel)}.Filter.IsCheckedOnly`);
        return { panel, menuAction: 'toggleCheckedOnly' };
      }
      return { panel, menuIndex: cur.index };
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
        uiComponent: paneUiComponent(targetPane),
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
        uiComponent: paneUiComponent(pane),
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
      this.paneMenuOpenForId = null;
      if (!tag) {
        this.setNotice({ kind: 'info', message: 'コピー対象のThinkがありません。' });
        return null;
      }
      this.lastCopiedTag = tag;
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(tag).catch(() => {});
      }
      this.setNotice({ kind: 'ok', message: `参照タグをコピーしました: ${tag}` });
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

    this.handlers.bind('WorkingPanel.DroppedFile.Act', ({ args }) => {
      const payload = this.pendingThinkDrop;
      const thinkid = payload?.thinkid || this.store.getString('WorkingPanel.DroppedFile.ID');
      this.pendingThinkDrop = null;
      if (!thinkid) return null;
      this.store.setInternal('WorkingPanel.DroppedFile.ID', thinkid);

      const meta = this.thinks.find((t) => t.thinkid === thinkid);
      const tag = formatThinkReferenceTag({
        thinkid,
        category: meta?.category,
        title: meta?.title,
      });

      if (args.mode === 'insert') {
        const targetPane =
          (payload?.targetPaneId ? this.panes.get(payload.targetPaneId) : null) ??
          this.getFocusedEditorOrFirstEditor();
        if (!targetPane || targetPane.kind !== 'editor' || !targetPane.doc || this.vault?.isReadOnly) {
          return null;
        }
        const offset = payload?.insertOffset ?? targetPane.caretPos;
        if (meta?.category === 'links') {
          void this.insertExistingLinkThinkTag(targetPane.id, thinkid, offset);
          return { mode: 'insert', paneId: targetPane.id, thinkid, tag, pendingLinkTag: true };
        }
        const res = insertTextAtRange(targetPane.doc.body, offset, offset, tag);
        this.applyEditorBodyMutation(targetPane, res.text, res.caret);
        return { mode: 'insert', paneId: targetPane.id, thinkid, tag };
      }

      // mode === 'load'
      const placement = payload?.placement ?? 'replace';
      const strategy =
        payload?.strategy ?? (placement === 'replace' ? 'replace' : 'split');
      const anchorPaneId = payload?.targetPaneId ?? this.focusedPaneId;
      if (strategy === 'replace' || placement === 'replace') {
        const targetPane = this.panes.get(anchorPaneId) ?? this.getFocusedPaneInternal();
        if (!targetPane) return null;
        void this.openThinkInPane(targetPane.id, thinkid, { focusPane: true });
        return { mode: 'load', paneId: targetPane.id, thinkid, placement: 'replace', strategy: 'replace' };
      }

      const maxPanes = this.store.getNumber('WorkingPanel.Panes.MaxCount');
      if (this.panes.size >= maxPanes) {
        this.setNotice({
          kind: 'info',
          message: `ペイン数の上限（${maxPanes}枚）に達しているため、既存ペインに開きました。`,
        });
        const targetPane = this.panes.get(anchorPaneId) ?? this.getFocusedPaneInternal();
        if (targetPane) void this.openThinkInPane(targetPane.id, thinkid, { focusPane: true });
        return { mode: 'load', paneId: targetPane?.id ?? null, thinkid, placement: 'replace', strategy: 'replace' };
      }

      const initialDisplayMode: PaneDisplayMode =
        meta?.category === 'page'
          ? 'Html'
          : meta?.category === 'table'
            ? 'Datagrid'
            : meta?.category === 'chat'
              ? 'Chat'
              : 'Texteditor';
      const initialKind = paneKindFromDisplayMode(initialDisplayMode);
      const newPane = this.createEmptyInternalPane(initialKind, undefined, initialDisplayMode);
      this.panes.set(newPane.id, newPane);
      if (strategy === 'add') {
        this.layout = insertPaneAtEdge(this.layout, newPane.id, placement);
      } else {
        this.layout = insertPaneRelative(this.layout, anchorPaneId, newPane.id, placement);
      }
      this.focusedPaneId = newPane.id;
      this.focusMemory.setFocus({
        panel: 'Working',
        subPanel: newPane.id,
        uiComponent: paneUiComponentFromDisplayMode(newPane.displayMode),
      });
      this.syncAllPaneStatuses({ persistToStore: true });
      this.emit();
      void this.openThinkInPane(newPane.id, thinkid, { focusPane: true });
      return { mode: 'load', paneId: newPane.id, thinkid, placement, strategy };
    });

    // ── FocusedPanel Config Sections ──
    this.handlers.bind('FocusedPanel.Config.SectionMove', ({ args }) => {
      const subPanel = this.store.getString('Thinktank.KeyFocused.SubPanel');
      const sections = this.getSectionsForConfigSubPanel(subPanel);
      if (sections.length === 0) return { allowFallthrough: true };
      const curIdx = this.configSectionFocus[subPanel] ?? 0;
      const delta = args.dir === 'prev' ? -1 : 1;
      const nextIdx = (curIdx + delta + sections.length) % sections.length;
      this.configSectionFocus[subPanel] = nextIdx;
      this.emit();
      return { subPanel, index: nextIdx, sectionId: sections[nextIdx] };
    });

    this.handlers.bind('FocusedPanel.Config.SectionToggle', () => {
      const subPanel = this.store.getString('Thinktank.KeyFocused.SubPanel');
      const sections = this.getSectionsForConfigSubPanel(subPanel);
      if (sections.length === 0) return { allowFallthrough: true };
      const idx = Math.max(0, Math.min(sections.length - 1, this.configSectionFocus[subPanel] ?? 0));
      const sectionId = sections[idx];
      const nextOpen = this.toggleConfigSection(subPanel, sectionId);
      return { subPanel, sectionId, open: nextOpen };
    });

    // ── ToolBar (All 9 Actions implemented in Stage C) ──
    const toolBarTextStatusForMode = (modeRaw: string): string | null => {
      const m = modeRaw.toLowerCase();
      if (m === 'highlighter') return 'ToolBar.HighlighterMode.Text';
      if (m === 'search') return 'ToolBar.SearchMode.Text';
      if (m === 'command') return 'ToolBar.CommandMode.Text';
      if (m === 'reminder') return 'ToolBar.ReminderMode.Text';
      if (m === 'status') return 'ToolBar.StatusMode.Text';
      return null;
    };

    this.handlers.bind('ToolBar.Text.Focus', ({ args }) => {
      if (args.mode === 'command') {
        return false;
      }
      const modeMap: Record<string, string> = {
        search: 'Search',
        highlighter: 'Highlighter',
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
      const returnPanel =
        this.lastNonToolBarPanel && this.lastNonToolBarPanel !== 'ToolBar'
          ? this.lastNonToolBarPanel
          : 'Working';
      return this.focusPanelByName(returnPanel);
    });

    this.handlers.bind('ToolBar.Text.Clear', ({ args }) => {
      const mode = args.mode === 'current' ? this.store.getString('ToolBar.Mode.Name') : args.mode;
      const statusId = toolBarTextStatusForMode(mode);
      if (!statusId) return '';
      return this.store.set(statusId, '');
    });

    this.handlers.bind('ToolBar.Text.SetAndFocus', ({ args }) => {
      if (args.mode !== 'search') return null;
      const pane = this.getFocusedEditorPane();
      let selected = '';
      if (pane?.doc) {
        const a = Math.min(pane.caretPos, pane.selectionEnd);
        const b = Math.max(pane.caretPos, pane.selectionEnd);
        selected = pane.doc.body.slice(a, b).replace(/\s*\r?\n\s*/g, ' ').trim();
      }
      if (selected) {
        this.store.set('ToolBar.SearchMode.Text', selected);
      }
      this.store.set('ToolBar.Mode.Name', 'Search');
      this.focusMemory.setFocus({
        panel: 'ToolBar',
        subPanel: 'Search',
        uiComponent: 'None',
      });
      this.focusVersion += 1;
      this.emit();
      return { mode: 'Search', text: this.store.getString('ToolBar.SearchMode.Text') };
    });

    this.handlers.bind('ToolBar.Text.ShowMenu', ({ args }) => {
      if (args.mode !== 'search') return null;
      this.store.set('ToolBar.Mode.Name', 'Search');
      this.searchMenuOpen = !this.searchMenuOpen;
      this.emit();
      return { mode: 'Search', open: this.searchMenuOpen, sites: getWebSearchSites(this.searchTags).length };
    });

    this.handlers.bind('ToolBar.Text.Search', ({ args }) => {
      if (args.mode !== 'search') return null;
      const keyword = this.store.getString('ToolBar.SearchMode.Text').trim();
      const searchId = this.store.getString('ToolBar.SearchMode.Text.SearchID');
      const built = buildKeywordSearchUrl(this.searchTags, searchId, keyword);
      if (!built.ok) {
        this.setNotice({ kind: 'info', message: built.error, expression: 'ToolBar.Text.Search mode=search' });
        return { ok: false, error: built.error };
      }
      this.searchMenuOpen = false;
      void this.openExternalLink(built.url);
      return { ok: true, siteId: built.site.id, url: built.url };
    });

    this.handlers.bind('ToolBar.Text.AddSelected', ({ args }) => {
      if (args.mode !== 'highlighter') return '';
      const pane = this.getFocusedEditorPane();
      if (!pane?.doc) return '';
      const a = Math.min(pane.caretPos, pane.selectionEnd);
      const b = Math.max(pane.caretPos, pane.selectionEnd);
      const selected = pane.doc.body.slice(a, b).trim();
      if (!selected) return this.store.getString('ToolBar.HighlighterMode.Text');
      const existing = this.store.getString('ToolBar.HighlighterMode.Text').trim();
      const next = existing ? `${existing} ${selected}` : selected;
      this.store.set('ToolBar.HighlighterMode.Text', next);
      this.addHighlighterHistory(next);
      return next;
    });

    this.handlers.bind('ToolBar.Text.Copy', () => {
      const mode = this.store.getString('ToolBar.Mode.Name');
      const statusId = toolBarTextStatusForMode(mode);
      if (!statusId) return '';
      const val = this.store.getString(statusId);
      this.lastCopiedTag = val;
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(val).catch(() => {});
      }
      this.setNotice({ kind: 'ok', message: `ToolBar(${mode}) の入力をコピーしました` });
      return val;
    });

    this.handlers.bind('ToolBar.Text.Paste', () => {
      const mode = this.store.getString('ToolBar.Mode.Name');
      const statusId = toolBarTextStatusForMode(mode);
      if (!statusId) return '';
      if (typeof navigator !== 'undefined' && navigator.clipboard?.readText) {
        void navigator.clipboard
          .readText()
          .then((clip) => {
            this.store.set(statusId, clip);
            this.setNotice({ kind: 'ok', message: `ToolBar(${mode}) へ貼り付けました` });
          })
          .catch(() => {});
        return { mode, statusId, pending: true };
      }
      if (this.lastCopiedTag !== null) {
        this.store.set(statusId, this.lastCopiedTag);
        return this.lastCopiedTag;
      }
      return '';
    });

    // ── TextEditor (Stage B: Monaco-backed cursor, heading, folding, style, find/replace, highlighter, links) ──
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
      this.editorBridges.get(editorPane.id)?.focus();
      return res;
    });

    this.handlers.bind('TextEditor.CurrentEditor.ActDefault', () => {
      return { passThrough: true };
    });

    this.handlers.bind('TextEditor.DropInsert', ({ args }) => {
      const payload = this.pendingExternalDrop;
      this.pendingExternalDrop = null;
      if (!payload?.target) return null;
      const pane =
        (payload.targetPaneId ? this.resolveEditorPaneById(payload.targetPaneId) : null) ??
        this.getFocusedEditorOrFirstEditor();
      if (!pane || pane.kind !== 'editor' || !pane.doc || this.vault?.isReadOnly) return null;
      const dropStart =
        payload.insertOffset !== undefined
          ? clampPos(pane.doc.body, payload.insertOffset)
          : Math.min(pane.caretPos, pane.selectionEnd);
      const dropEnd =
        payload.insertOffset !== undefined ? dropStart : Math.max(pane.caretPos, pane.selectionEnd);

      if (args.mode === 'menu') {
        this.pendingExternalDrop = {
          ...payload,
          targetPaneId: pane.id,
          insertOffset: dropStart,
        };
        this.cursorMenu = {
          paneId: pane.id,
          title: `LINK.D&D: ${payload.target.slice(0, 44)}`,
          mode: 'element',
          targetRange: { start: dropStart, end: dropEnd },
          targetText: payload.target,
          items: [
            {
              id: 'drop:link',
              shortcutKey: 'L',
              label: 'Linkをそのまま挿入',
              actionType: 'cursorAct',
              expression: 'TextEditor.DropInsert mode=link',
            },
            {
              id: 'drop:tag',
              shortcutKey: 'T',
              label: 'タグを挿入',
              actionType: 'cursorAct',
              expression: 'TextEditor.DropInsert mode=tag',
            },
          ],
        };
        this.emit();
        return { paneId: pane.id, mode: 'menu', menu: this.cursorMenu };
      }

      if (args.mode === 'tag') {
        void this.insertExternalDropAsLinkTag(pane.id, { ...payload, insertOffset: dropStart });
        return { paneId: pane.id, mode: 'tag', pendingLinkTag: true };
      }

      // Canonical DDInsert:Link: quote local file/dir paths, insert URLs verbatim
      const cleanTarget = isLocalPathTarget(payload.target)
        ? fileUriToPath(payload.target)
        : payload.target.trim();
      const insertion = isLocalPathTarget(cleanTarget)
        ? `"${cleanTarget.replace(/"/g, '""')}"`
        : cleanTarget;
      const res = insertTextAtRange(pane.doc.body, dropStart, dropEnd, insertion);
      this.applyEditorBodyMutation(pane, res.text, res.caret);
      return { paneId: pane.id, mode: args.mode, insertion };
    });

    this.handlers.bind('TextEditor.Cursor.Move', ({ args }) => {
      const pane = this.getFocusedEditorPane();
      if (!pane || !pane.doc) return 0;
      if (args.unit === 'highlighter') {
        const hlText = this.store.getString('ToolBar.HighlighterMode.Text');
        const matches = findHighlighterMatchesInText(pane.doc.body, hlText, this.getHighlighterOptions());
        const nextOffset = pickHighlighterMatchOffset(
          matches,
          pane.caretPos,
          args.dir as 'next' | 'prev',
        );
        if (nextOffset === null) return pane.caretPos;
        this.updatePaneCaret(pane, nextOffset, nextOffset, true);
        return nextOffset;
      }

      const unit = args.unit as 'char' | 'word' | 'line';
      const dir = args.dir as 'next' | 'prev';
      const bridge = this.editorBridges.get(pane.id);

      if (unit === 'line') {
        const lc = offsetToLineColumn(pane.doc.body, pane.caretPos);
        const totalLines = pane.doc.body.split('\n').length;
        if (dir === 'prev' && lc.line <= 1) {
          this.updatePaneCaret(pane, 0, 0, true);
          return 0;
        }
        if (dir === 'next' && lc.line >= totalLines) {
          const end = pane.doc.body.length;
          this.updatePaneCaret(pane, end, end, true);
          return end;
        }
        if (bridge?.runCursorCommand) {
          const moved = bridge.runCursorCommand(dir === 'prev' ? 'cursorUp' : 'cursorDown');
          if (moved !== null) {
            this.updatePaneCaret(pane, moved, moved, true, true);
            return moved;
          }
        }
      } else if (unit === 'char' && bridge?.runCursorCommand) {
        const moved = bridge.runCursorCommand(dir === 'prev' ? 'cursorLeft' : 'cursorRight');
        if (moved !== null) {
          this.updatePaneCaret(pane, moved, moved, true, true);
          return moved;
        }
      }

      const next = moveCursor(pane.doc.body, pane.caretPos, unit, dir, pane.foldedLines);
      this.updatePaneCaret(pane, next, next, true);
      return next;
    });

    this.handlers.bind('TextEditor.Cursor.MoveTo', ({ args }) => {
      const pane = this.getFocusedEditorPane();
      if (!pane || !pane.doc) return 0;
      if (args.target === 'highlighterFirst' || args.target === 'highlighterLast') {
        const hlText = this.store.getString('ToolBar.HighlighterMode.Text');
        const matches = findHighlighterMatchesInText(pane.doc.body, hlText, this.getHighlighterOptions());
        const nextOffset = pickHighlighterMatchOffset(
          matches,
          pane.caretPos,
          args.target === 'highlighterFirst' ? 'first' : 'last',
        );
        if (nextOffset === null) return pane.caretPos;
        this.updatePaneCaret(pane, nextOffset, nextOffset, true);
        return nextOffset;
      }
      const res = moveCursorToRange(
        pane.doc.body,
        pane.caretPos,
        args.target as 'lineStart' | 'lineEnd',
      );
      if (res.unfoldLastLine) {
        const totalLines = pane.doc.body.split('\n').length;
        this.editorBridges.get(pane.id)?.unfoldLine?.(totalLines);
      }
      const isSelectAll = res.caretPos !== res.selectionEnd;
      this.updatePaneCaret(pane, res.caretPos, res.selectionEnd, true, isSelectAll);
      return res.caretPos;
    });

    this.handlers.bind('TextEditor.Heading.Level.Step', ({ args }) => {
      const pane = this.getFocusedEditorPane();
      if (!pane || !pane.doc || this.vault?.isReadOnly) return null;
      const res = stepHeadingLevelInText(
        pane.doc.body,
        pane.caretPos,
        pane.selectionEnd,
        args.dir as 'inc' | 'dec',
      );
      if (!res.changed) {
        if (res.caret !== pane.caretPos) {
          this.updatePaneCaret(pane, res.caret, res.caret, true);
        }
        return { changed: false, caret: res.caret };
      }
      this.applyEditorBodyMutation(pane, res.text, res.caret);
      return { changed: true, caret: res.caret };
    });

    this.handlers.bind('TextEditor.Style.Cycle', ({ args }) => {
      const pane = this.getFocusedEditorPane();
      if (!pane || !pane.doc || this.vault?.isReadOnly) return null;
      const isBullet = args.target === 'bullet';
      const marksCsv = this.store.getString(
        isBullet ? 'TextEditor.Bullet.Marks' : 'TextEditor.Comment.Marks',
      );
      const res = cycleLinePrefixStyle(
        pane.doc.body,
        pane.caretPos,
        pane.selectionEnd,
        parseMarksCsv(marksCsv),
        args.dir as 'next' | 'prev',
        isBullet,
      );
      if (!res.changed) return { changed: false };
      this.applyEditorBodyMutation(pane, res.text, res.caret);
      return { changed: true, caret: res.caret };
    });

    this.handlers.bind('TextEditor.Heading.Move', ({ args }) => {
      const pane = this.getFocusedEditorPane();
      if (!pane || !pane.doc) return null;
      const targetEntry = resolveHeadingMove(
        pane.doc.body,
        pane.caretPos,
        pane.foldedLines,
        args.target as HeadingMoveTarget,
      );
      if (!targetEntry) return null;
      this.updatePaneCaret(pane, targetEntry.offset, targetEntry.offset, true);
      return { line: targetEntry.line, headingNumber: targetEntry.headingNumber, offset: targetEntry.offset };
    });

    this.handlers.bind('TextEditor.Heading.Step', ({ args }) => {
      const pane = this.getFocusedEditorPane();
      if (!pane || !pane.doc) return null;
      const res = stepHeadingFoldState(
        pane.doc.body,
        pane.caretPos,
        pane.foldedLines,
        args.dir as 'open' | 'close',
      );
      pane.foldedLines = res.folded;
      if (res.nextCaretOffset !== undefined) {
        this.updatePaneCaret(pane, res.nextCaretOffset, res.nextCaretOffset, false);
        this.editorBridges.get(pane.id)?.revealOffset(res.nextCaretOffset);
      }
      this.editorBridges.get(pane.id)?.setFoldedLines(pane.foldedLines);
      this.emit();
      return { dir: args.dir, foldedLines: [...pane.foldedLines], changedLines: res.changedLines };
    });

    this.handlers.bind('TextEditor.Folding.SetLevel', ({ args }) => {
      const pane = this.getFocusedEditorPane();
      if (!pane || !pane.doc) return null;
      const level = args.level as '1' | '2' | 'all' | 'none';
      const bridge = this.editorBridges.get(pane.id);
      const res = computeFoldingLevelState(pane.doc.body, pane.caretPos, level);
      pane.foldedLines = res.folded;
      if (res.nextCaretOffset !== undefined) {
        this.updatePaneCaret(pane, res.nextCaretOffset, res.nextCaretOffset, false);
      }
      if (level === 'all' && bridge?.unfoldAll) {
        bridge.unfoldAll();
      } else if (level === 'none' && bridge?.foldAll) {
        bridge.foldAll();
      } else {
        bridge?.setFoldedLines(pane.foldedLines);
      }
      this.emit();
      return { level, foldedLines: [...pane.foldedLines] };
    });

    this.handlers.bind('TextEditor.CurrentEditor.ShowFind', () => {
      const pane = this.getFocusedEditorPane();
      if (!pane) return null;
      pane.findWidgetMode = pane.findWidgetMode === 'find' ? 'none' : 'find';
      this.editorBridges.get(pane.id)?.showFind();
      this.emit();
      return { paneId: pane.id, mode: pane.findWidgetMode };
    });

    this.handlers.bind('TextEditor.CurrentEditor.ShowReplace', () => {
      const pane = this.getFocusedEditorPane();
      if (!pane) return null;
      pane.findWidgetMode = pane.findWidgetMode === 'replace' ? 'none' : 'replace';
      this.editorBridges.get(pane.id)?.showReplace();
      this.emit();
      return { paneId: pane.id, mode: pane.findWidgetMode };
    });

    const actAtCaret = () => {
      const pane = this.getFocusedEditorPane();
      if (!pane || !pane.doc) return null;
      // Canonical ActOnCaret: when text is selected, open the Tag Insert menu to wrap selection
      if (pane.caretPos !== pane.selectionEnd) {
        return this.openCursorMenuForCaret();
      }
      const el = detectRichCaretElement(pane.doc.body, pane.caretPos);
      if (el.kind === 'none') return { kind: 'none' };
      return this.executeCursorElementAction(el.kind, 'open');
    };

    this.handlers.bind('TextEditor.CurrentEditor.ActOnCaret', actAtCaret);
    this.handlers.bind('TextEditor.CurrentEditor.ActOnCursor', actAtCaret);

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
      // Original app: editor.trigger('keyboard', 'undo') — Monaco groups typing, restores caret & keeps folding.
      const bridge = this.editorBridges.get(pane.id);
      if (bridge?.undo) {
        bridge.undo();
        return true;
      }
      const stack = pane.undoState.undoStack;
      if (stack.length === 0) return false;
      const prev = stack[stack.length - 1];
      pane.undoState = {
        undoStack: stack.slice(0, -1),
        redoStack: [...pane.undoState.redoStack, { body: pane.doc.body, caretPos: pane.caretPos }],
      };
      pane.doc = { ...pane.doc, body: prev.body, dirty: true };
      this.updatePaneCaret(pane, prev.caretPos, prev.caretPos, false);
      this.schedulePaneAutoSave(pane.id);
      this.emit();
      return true;
    });

    this.handlers.bind('TextEditor.EditText.Redo', () => {
      const pane = this.getFocusedEditorPane();
      if (!pane || !pane.doc || this.vault?.isReadOnly) return false;
      const bridge = this.editorBridges.get(pane.id);
      if (bridge?.redo) {
        bridge.redo();
        return true;
      }
      const stack = pane.undoState.redoStack;
      if (stack.length === 0) return false;
      const next = stack[stack.length - 1];
      pane.undoState = {
        undoStack: [...pane.undoState.undoStack, { body: pane.doc.body, caretPos: pane.caretPos }],
        redoStack: stack.slice(0, -1),
      };
      pane.doc = { ...pane.doc, body: next.body, dirty: true };
      this.updatePaneCaret(pane, next.caretPos, next.caretPos, false);
      this.schedulePaneAutoSave(pane.id);
      this.emit();
      return true;
    });

    this.handlers.bind('TextEditor.EditText.Paste', ({ args }) => {
      const format: 'plain' | 'markdown' = args.format === 'markdown' ? 'markdown' : 'plain';
      if (typeof navigator !== 'undefined' && navigator.clipboard?.readText) {
        void navigator.clipboard
          .readText()
          .then((clip) => {
            if (!clip) {
              this.setNotice({ kind: 'info', message: 'クリップボードが空です。' });
              return;
            }
            this.pasteTextIntoFocusedEditor(clip, format);
          })
          .catch((err) => {
            const msg = err instanceof Error ? err.message : String(err);
            this.setNotice({ kind: 'error', message: `クリップボード読取エラー: ${msg}` });
          });
        return { format, pending: true };
      }
      if (this.lastCopiedTag !== null) {
        return this.pasteTextIntoFocusedEditor(this.lastCopiedTag, format);
      }
      this.setNotice({ kind: 'info', message: 'クリップボードが空です。' });
      return null;
    });

    this.handlers.bind('TextEditor.Cursor.Act', ({ args }) => {
      const kind = String(args.kind ?? 'menu');
      const verb = String(args.verb ?? 'menu');
      if (kind === 'menu' || verb === 'menu') {
        return this.openCursorMenuForCaret();
      }
      return this.executeCursorElementAction(kind, verb);
    });

    // ── TextEditor.EditDate.* (`Alt+T` & `[ExDate]` mode) ──

    const modifyActiveDate = (
      updateFn: (state: NonNullable<PsccController['activeDateEdit']>) => void,
    ): string | null => {
      const pane = this.getFocusedEditorPane();
      if (!pane || !pane.doc || this.vault?.isReadOnly) return null;
      if (!this.activeDateEdit || this.activeDateEdit.paneId !== pane.id) {
        const match = findDateAtOffset(pane.doc.body, pane.caretPos);
        if (!match) {
          this.setNotice({ kind: 'info', message: 'カーソル位置に編集可能な日付がありません。' });
          return null;
        }
        const suffix = `${match.hasWeek ? 'W' : ''}${match.hasTime ? 'T' : ''}` as DateWeekTimeSuffix;
        this.activeDateEdit = {
          paneId: pane.id,
          originalText: match.value,
          originalStartOffset: match.startOffset,
          originalLength: match.value.length,
          currentDate: match.date,
          baseFormat: match.key,
          weekTimeSuffix: suffix,
        };
      }
      const match = findDateAtOffset(pane.doc.body, pane.caretPos);
      if (!match) {
        this.setNotice({ kind: 'info', message: 'カーソル位置の日付が見つかりません。' });
        return null;
      }
      updateFn(this.activeDateEdit);
      const nextText = formatEditDate(
        this.activeDateEdit.currentDate,
        this.activeDateEdit.baseFormat,
        this.activeDateEdit.weekTimeSuffix,
      );
      const nextBody =
        pane.doc.body.slice(0, match.startOffset) + nextText + pane.doc.body.slice(match.endOffset);
      this.applyEditorBodyMutation(pane, nextBody, match.startOffset);
      this.setNotice({ kind: 'ok', message: `[ExDate] ${nextText}` });
      return nextText;
    };

    this.handlers.bind('TextEditor.EditDate.Insert', () => {
      const pane = this.getFocusedEditorPane();
      if (!pane || !pane.doc || this.vault?.isReadOnly) return null;
      const match = findDateAtOffset(pane.doc.body, pane.caretPos);
      if (match) {
        const suffix = `${match.hasWeek ? 'W' : ''}${match.hasTime ? 'T' : ''}` as DateWeekTimeSuffix;
        this.activeDateEdit = {
          paneId: pane.id,
          originalText: match.value,
          originalStartOffset: match.startOffset,
          originalLength: match.value.length,
          currentDate: match.date,
          baseFormat: match.key,
          weekTimeSuffix: suffix,
        };
        this.updatePaneCaret(pane, match.startOffset, match.startOffset, false);
        this.store.set('Application.Status.ExMode', 'ExDate');
        this.setNotice({ kind: 'info', message: `[ExDate] 編集開始: ${match.value}` });
        return match.value;
      }
      const now = new Date();
      const initialText = formatEditDate(now, 'JDate', 'W');
      // Canonical InsertExDate inserts at active caret position without replacing selected text
      const insertPos = clampPos(pane.doc.body, pane.caretPos);
      const nextBody = pane.doc.body.slice(0, insertPos) + initialText + pane.doc.body.slice(insertPos);
      this.applyEditorBodyMutation(pane, nextBody, insertPos);
      this.activeDateEdit = {
        paneId: pane.id,
        originalText: initialText,
        originalStartOffset: insertPos,
        originalLength: initialText.length,
        currentDate: now,
        baseFormat: 'JDate',
        weekTimeSuffix: 'W',
      };
      this.store.set('Application.Status.ExMode', 'ExDate');
      this.setNotice({ kind: 'ok', message: `[ExDate] 新規挿入: ${initialText}` });
      return initialText;
    });

    this.handlers.bind('TextEditor.EditDate.Format.Cycle', ({ args }) => {
      const dir = args.dir === 'prev' ? 'prev' : 'next';
      return modifyActiveDate((state) => {
        state.baseFormat = cycleDateBaseFormat(state.baseFormat, dir);
      });
    });

    this.handlers.bind('TextEditor.EditDate.Weekday.Toggle', () => {
      return modifyActiveDate((state) => {
        const next = toggleDateWeekday(state.baseFormat, state.weekTimeSuffix);
        state.baseFormat = next.baseFormat;
        state.weekTimeSuffix = next.suffix;
      });
    });

    this.handlers.bind('TextEditor.EditDate.Time.Toggle', () => {
      return modifyActiveDate((state) => {
        const next = toggleDateTime(state.baseFormat, state.weekTimeSuffix);
        state.baseFormat = next.baseFormat;
        state.weekTimeSuffix = next.suffix;
      });
    });

    this.handlers.bind('TextEditor.EditDate.Step', ({ args }) => {
      const unit = (args.unit as DateStepUnit) || 'day';
      const delta = args.dir === 'dec' ? -1 : 1;
      return modifyActiveDate((state) => {
        state.currentDate = shiftEditDate(state.currentDate, unit, delta);
      });
    });

    this.handlers.bind('TextEditor.EditDate.Now.Apply', () => {
      return modifyActiveDate((state) => {
        state.currentDate = new Date();
      });
    });

    this.handlers.bind('TextEditor.EditDate.Reset', () => {
      const pane = this.getFocusedEditorPane();
      const state = this.activeDateEdit;
      if (!pane || !pane.doc || !state || state.paneId !== pane.id) {
        this.activeDateEdit = null;
        this.store.set('Application.Status.ExMode', 'None');
        return null;
      }
      const match = findDateAtOffset(pane.doc.body, pane.caretPos);
      const start = match ? match.startOffset : clampPos(pane.doc.body, state.originalStartOffset);
      const end = match
        ? match.endOffset
        : clampPos(pane.doc.body, state.originalStartOffset + state.originalLength);
      const nextBody =
        pane.doc.body.slice(0, start) + state.originalText + pane.doc.body.slice(end);
      this.applyEditorBodyMutation(pane, nextBody, start);
      this.activeDateEdit = null;
      this.store.set('Application.Status.ExMode', 'None');
      this.setNotice({ kind: 'info', message: '[ExDate] 日付を元に戻しました' });
      return state.originalText;
    });

    this.handlers.bind('TextEditor.Config.Load', ({ args }) => {
      return this.loadConfigMemo(args.target as ConfigTarget);
    });

    this.handlers.bind('TextEditor.Config.Reset', ({ args }) => {
      return this.resetConfigTarget(args.target as ConfigTarget);
    });

    this.handlers.bind('TextEditor.Config.Save', ({ args }) => {
      return this.saveConfigMemo(args.target as ConfigTarget);
    });
  }

  private getHighlighterOptions() {
    const isCaseSensitive = this.store.getBoolean('ToolBar.HighlighterMode.IsCaseSensitive');
    const isRegex = this.store.getBoolean('ToolBar.HighlighterMode.IsRegex');
    const isWidthSensitive = this.store.getBoolean('ToolBar.HighlighterMode.IsWidthSensitive');
    if (
      this.cachedHighlighterOptions.isCaseSensitive !== isCaseSensitive ||
      this.cachedHighlighterOptions.isRegex !== isRegex ||
      this.cachedHighlighterOptions.isWidthSensitive !== isWidthSensitive
    ) {
      this.cachedHighlighterOptions = { isCaseSensitive, isRegex, isWidthSensitive };
    }
    return this.cachedHighlighterOptions;
  }

  private projectVirtualPanes: Partial<Record<ThinkListPanelId, InternalPane>> = {};

  private getProjectVirtualPane(panel: ThinkListPanelId): InternalPane {
    let vp = this.projectVirtualPanes[panel];
    if (!vp) {
      const self = this;
      let findWidgetMode: 'none' | 'find' | 'replace' = 'none';
      vp = {
        id: `Project:${panel}`,
        kind: 'editor',
        displayMode: 'Texteditor',
        get doc() {
          return self.projectDocs[panel];
        },
        set doc(val: OpenThinkDoc | null) {
          self.projectDocs[panel] = val;
          if (val) {
            self.projectCache.set(val.thinkid, parseProjectBody(val.body));
            self.projectCacheVersion += 1;
          }
        },
        htmlSource: 'file',
        htmlPath: null,
        htmlRaw: '',
        htmlPrepared: null,
        fileHistory: [],
        fileHistoryPos: 0,
        get caretPos() {
          return self.projectEditorState[panel].caretPos;
        },
        set caretPos(v: number) {
          self.projectEditorState[panel].caretPos = v;
        },
        get selectionEnd() {
          return self.projectEditorState[panel].selectionEnd;
        },
        set selectionEnd(v: number) {
          self.projectEditorState[panel].selectionEnd = v;
        },
        get selectionVersion() {
          return self.projectEditorState[panel].selectionVersion;
        },
        set selectionVersion(v: number) {
          self.projectEditorState[panel].selectionVersion = v;
        },
        showMetadata: false,
        rawMetadataText: null,
        get foldedLines() {
          return self.projectEditorState[panel].foldedLines;
        },
        set foldedLines(v: Set<number>) {
          self.projectEditorState[panel].foldedLines = v;
        },
        get findWidgetMode() {
          return findWidgetMode;
        },
        set findWidgetMode(v: 'none' | 'find' | 'replace') {
          findWidgetMode = v;
        },
        get undoState() {
          return self.projectEditorState[panel].undoState;
        },
        set undoState(v: EditorUndoState) {
          self.projectEditorState[panel].undoState = v;
        },
      };
      this.projectVirtualPanes[panel] = vp;
    }
    return vp;
  }

  private resolveEditorPaneById(paneId: string): InternalPane | null {
    const direct = this.panes.get(paneId);
    if (direct) return direct;
    if (paneId === 'Project:Thinktank') return this.getProjectVirtualPane('Thinktank');
    if (paneId === 'Project:Seeds') return this.getProjectVirtualPane('Seeds');
    return null;
  }

  private updatePaneCaret(
    pane: InternalPane,
    caretPos: number,
    selectionEnd: number,
    emitNow: boolean,
    skipBridgeReveal = false,
  ): void {
    if (!pane.doc) return;
    pane.caretPos = clampPos(pane.doc.body, caretPos);
    pane.selectionEnd = clampPos(pane.doc.body, selectionEnd);
    pane.selectionVersion += 1;
    const focus = this.focusMemory.getCurrentFocus();
    const isActiveEditor =
      pane.id === this.focusedPaneId ||
      (pane.id === 'Project:Thinktank' && focus.panel === 'Thinktank' && focus.subPanel === 'Project') ||
      (pane.id === 'Project:Seeds' && focus.panel === 'Seeds' && focus.subPanel === 'Project');
    if (isActiveEditor) {
      this.store.setInternal('TextEditor.CurrentEditor.CursorPos', pane.caretPos);
      const outline = buildHeadingOutline(pane.doc.body, pane.foldedLines);
      const curHeading = findCurrentHeadingEntry(outline, pane.caretPos);
      this.store.setInternal('TextEditor.CurrentFolding.HeadingOffset', curHeading?.offset ?? 0);
      this.store.setInternal('TextEditor.CurrentFolding.HeadingNumber', curHeading?.headingNumber ?? 'None');
    }
    if (!skipBridgeReveal) {
      this.editorBridges.get(pane.id)?.revealOffset(pane.caretPos);
    }
    if (emitNow) this.emit();
  }

  private applyEditorBodyMutation(pane: InternalPane, nextBody: string, nextCaret: number): void {
    if (!pane.doc) return;
    pane.undoState = pushUndoEntry(pane.undoState, {
      body: pane.doc.body,
      caretPos: pane.caretPos,
    });
    pane.doc = { ...pane.doc, body: nextBody, dirty: true };
    // Let MonacoEditorView apply `value` and `caretPos` atomically on the new text
    this.updatePaneCaret(pane, nextCaret, nextCaret, false, true);
    this.schedulePaneAutoSave(pane.id);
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
    const focus = this.focusMemory.getCurrentFocus();
    if (
      (focus.panel === 'Thinktank' || focus.panel === 'Seeds') &&
      focus.subPanel === 'Project' &&
      focus.uiComponent === 'TextEditor'
    ) {
      const vp = this.getProjectVirtualPane(focus.panel);
      if (vp.doc) return vp;
    }
    const p = this.getFocusedPaneInternal();
    return p?.kind === 'editor' ? p : null;
  }

  private getFocusedEditorOrFirstEditor(): InternalPane | null {
    return this.getFocusedEditorPane() ?? this.getFirstEditorPane();
  }

  private performClosePane(paneId: string): { closed: string | null } {
    const closingPane = this.panes.get(paneId);
    if (!closingPane) return { closed: null };

    this.cancelPaneAutoSave(paneId);

    if (this.panes.size <= 1) {
      closingPane.doc = null;
      closingPane.htmlPath = null;
      closingPane.htmlRaw = '';
      closingPane.fileHistory = [];
      closingPane.fileHistoryPos = 0;
      closingPane.kind = 'editor';
      closingPane.displayMode = 'Texteditor';
      this.workingTabIds = [];
      this.workingTabCursorId = '';
      if (this.pendingClosePaneId === paneId) this.pendingClosePaneId = null;
      if (this.paneMenuOpenForId === paneId) this.paneMenuOpenForId = null;
      if (this.historyMenuOpenForId === paneId) this.historyMenuOpenForId = null;
      this.syncAllPaneStatuses({ persistToStore: true });
      this.emit();
      return { closed: paneId };
    }

    const closingThinkId = closingPane.doc?.thinkid ?? null;
    const order = this.getOrderedPaneIds();
    const closingIdx = order.indexOf(paneId);

    this.panes.delete(paneId);
    if (closingThinkId) {
      const stillOpen = [...this.panes.values()].some((p) => p.doc?.thinkid === closingThinkId);
      if (!stillOpen) {
        this.workingTabIds = this.workingTabIds.filter((id) => id !== closingThinkId);
        if (this.workingTabCursorId === closingThinkId) {
          this.workingTabCursorId = this.workingTabIds[0] ?? '';
        }
      }
    }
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
          uiComponent: paneUiComponent(nextPane),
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
    const tabThinkId = this.pendingCloseTabThinkId;
    if (!paneId) return false;
    const pane = this.panes.get(paneId);
    if (!pane) {
      this.pendingClosePaneId = null;
      this.pendingCloseTabThinkId = null;
      this.emit();
      return false;
    }

    if (choice === 'save') {
      const ok = await this.savePane(paneId);
      if (!ok) return false;
    } else if (pane.doc) {
      pane.doc = { ...pane.doc, dirty: false };
    }

    this.pendingClosePaneId = null;
    this.pendingCloseTabThinkId = null;

    if (tabThinkId) {
      await this.finishCloseWorkingTab(tabThinkId);
      this.setNotice({
        kind: 'ok',
        message:
          choice === 'save'
            ? `タブ「${tabThinkId}」を保存して閉じました。`
            : `タブ「${tabThinkId}」の未保存変更を破棄して閉じました。`,
      });
      return true;
    }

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
    this.pendingCloseTabThinkId = null;
    this.setNotice({ kind: 'info', message: `ペイン ${id} を閉じる操作をキャンセルしました。` });
  }

  // ── Working>Think一覧 Vertical Tabs (replaces Working top horizontal tabs) ──

  private ensureWorkingTab(thinkid: string): void {
    if (!thinkid) return;
    if (!this.workingTabIds.includes(thinkid)) {
      this.workingTabIds.push(thinkid);
    }
    this.workingTabCursorId = thinkid;
  }

  private buildWorkingTabItems(paneInfos: readonly PsccPaneInfo[], focusedPane: PsccPaneInfo | null): WorkingThinkTabItem[] {
    const activeThinkId = focusedPane?.doc?.thinkid ?? null;
    const existingSet = new Set(this.thinks.map((t) => t.thinkid));
    const orderedIds: string[] = [];
    for (const id of this.workingTabIds) {
      if (existingSet.has(id) || paneInfos.some((p) => p.thinkid === id)) {
        if (!orderedIds.includes(id)) orderedIds.push(id);
      }
    }
    for (const p of paneInfos) {
      if (p.thinkid && !orderedIds.includes(p.thinkid)) {
        orderedIds.push(p.thinkid);
      }
    }

    const metaById = new Map(this.thinks.map((t) => [t.thinkid, t]));
    return orderedIds.map((thinkid) => {
      const openPanes = paneInfos.filter((p) => p.thinkid === thinkid);
      const openDoc = openPanes.find((p) => p.doc)?.doc ?? null;
      const meta = metaById.get(thinkid);
      return {
        thinkid,
        title: openDoc?.title ?? meta?.title ?? thinkid,
        category: openDoc?.category ?? meta?.category ?? 'memo',
        dirty: openPanes.some((p) => Boolean(p.doc?.dirty)),
        isActive: activeThinkId === thinkid,
        openPaneIds: openPanes.map((p) => p.id),
      };
    });
  }

  /** Activate a vertical tab in `Working>Think一覧` (same behavior as clicking a horizontal tab). */
  async activateWorkingTab(thinkid: string): Promise<void> {
    if (!thinkid) return;
    this.ensureWorkingTab(thinkid);
    const existingPane = [...this.panes.values()].find((p) => p.doc?.thinkid === thinkid);
    if (existingPane) {
      this.focusPaneById(existingPane.id);
      return;
    }
    await this.openThinkInFocusedOrEditorPane(thinkid);
  }

  /** Close a vertical tab in `Working>Think一覧` (with unsaved-edit guard matching horizontal tabs). */
  async closeWorkingTab(thinkid: string): Promise<boolean> {
    if (!thinkid) return false;
    const dirtyPane = [...this.panes.values()].find(
      (p) => p.kind === 'editor' && p.doc?.thinkid === thinkid && p.doc.dirty,
    );
    if (dirtyPane) {
      this.pendingClosePaneId = dirtyPane.id;
      this.pendingCloseTabThinkId = thinkid;
      this.setNotice({
        kind: 'info',
        message: `タブ「${dirtyPane.doc?.title ?? thinkid}」に未保存の変更があります。保存または破棄を選択してください。`,
      });
      return false;
    }
    await this.finishCloseWorkingTab(thinkid);
    return true;
  }

  private async finishCloseWorkingTab(thinkid: string): Promise<void> {
    const prevIdx = this.workingTabIds.indexOf(thinkid);
    this.workingTabIds = this.workingTabIds.filter((id) => id !== thinkid);
    const fallbackTabId =
      this.workingTabIds.length > 0
        ? this.workingTabIds[Math.max(0, Math.min(this.workingTabIds.length - 1, prevIdx > 0 ? prevIdx - 1 : 0))]
        : null;

    if (this.workingTabCursorId === thinkid) {
      this.workingTabCursorId = fallbackTabId ?? '';
    }

    const matchingPanes = this.getOrderedPaneIds()
      .map((id) => this.panes.get(id))
      .filter((p): p is InternalPane => Boolean(p && p.doc?.thinkid === thinkid));

    for (const pane of matchingPanes) {
      if (this.panes.size > 1) {
        this.performClosePane(pane.id);
      } else if (fallbackTabId) {
        await this.openThinkInPane(pane.id, fallbackTabId, { pushHistory: false, focusPane: false });
      } else {
        pane.doc = null;
        pane.caretPos = 0;
        pane.selectionEnd = 0;
        pane.selectionVersion += 1;
        pane.undoState = createEmptyUndoState();
        this.syncAllPaneStatuses({ persistToStore: true });
      }
    }

    this.emit();
  }

  /** Move keyboard cursor within `Working>Think一覧` vertical tab list. */
  moveWorkingTabCursor(dir: 'next' | 'prev'): string | null {
    const ids = this.workingTabIds.length > 0
      ? this.workingTabIds
      : [...new Set([...this.panes.values()].map((p) => p.doc?.thinkid).filter((id): id is string => Boolean(id)))];
    if (ids.length === 0) return null;
    const curIdx = ids.indexOf(this.workingTabCursorId || this.getFocusedPaneInternal()?.doc?.thinkid || '');
    const nextIdx =
      curIdx < 0
        ? 0
        : (curIdx + (dir === 'next' ? 1 : -1) + ids.length) % ids.length;
    this.workingTabCursorId = ids[nextIdx];
    this.emit();
    return this.workingTabCursorId;
  }

  /** Open/activate the currently selected tab in `Working>Think一覧`. */
  activateWorkingTabAtCursor(): string | null {
    const id = this.workingTabCursorId || this.workingTabIds[0] || '';
    if (!id) return null;
    void this.activateWorkingTab(id);
    return id;
  }

  /** Close any open pane/history/search popovers immediately. */
  closeOpenMenus(): void {
    if (!this.paneMenuOpenForId && !this.historyMenuOpenForId && !this.searchMenuOpen) return;
    this.paneMenuOpenForId = null;
    this.historyMenuOpenForId = null;
    this.searchMenuOpen = false;
    this.emit();
  }

  /** Focus a specific Working pane by ID, updating FocusMemory and Statuses. */
  focusPaneById(paneId: string, opts?: { syncDomFocus?: boolean }): void {
    const pane = this.panes.get(paneId);
    if (!pane) return;
    const syncDom = opts?.syncDomFocus !== false;
    const cur = this.focusMemory.getCurrentFocus();
    if (
      !syncDom &&
      this.focusedPaneId === pane.id &&
      cur.panel === 'Working' &&
      cur.subPanel === pane.id &&
      cur.uiComponent === paneUiComponent(pane)
    ) {
      return;
    }
    this.runBatched(() => {
      const prevSuppress = this.suppressDomFocusBump;
      if (!syncDom) this.suppressDomFocusBump = true;
      try {
        this.focusedPaneId = pane.id;
        if (pane.doc?.thinkid) {
          this.workingTabCursorId = pane.doc.thinkid;
        }
        this.focusMemory.setFocus({
          panel: 'Working',
          subPanel: pane.id,
          uiComponent: paneUiComponent(pane),
        });
        this.syncFocusedPaneStatuses();
      } finally {
        this.suppressDomFocusBump = prevSuppress;
      }
      this.emit();
    });
  }

  /** Adjust adjacent pane ratios via `set WorkingPanel.Panes.Layout <json>` (persisted to pc scope). */
  resizePaneSplitter(groupId: string, splitterIndex: number, deltaPercent: number): void {
    const nextLayout = resizeAdjacentChildren(this.layout, groupId, splitterIndex, deltaPercent);
    const json = serializePaneLayout(nextLayout);
    this.executeExpression(`set WorkingPanel.Panes.Layout ${JSON.stringify(json)}`);
  }

  /** Sync caret/selection from Monaco editor into the pane state without triggering full UI re-render. */
  setPaneSelection(paneId: string, caretPos: number, selectionEnd = caretPos): void {
    const pane = this.resolveEditorPaneById(paneId);
    if (!pane || !pane.doc) return;
    const nextCaret = clampPos(pane.doc.body, caretPos);
    const nextSelEnd = clampPos(pane.doc.body, selectionEnd);
    if (pane.caretPos === nextCaret && pane.selectionEnd === nextSelEnd) return;
    pane.caretPos = nextCaret;
    pane.selectionEnd = nextSelEnd;
    const focus = this.focusMemory.getCurrentFocus();
    const isActive =
      pane.id === this.focusedPaneId ||
      (pane.id === 'Project:Thinktank' && focus.panel === 'Thinktank' && focus.subPanel === 'Project') ||
      (pane.id === 'Project:Seeds' && focus.panel === 'Seeds' && focus.subPanel === 'Project');
    if (isActive) {
      this.store.setInternal('TextEditor.CurrentEditor.CursorPos', pane.caretPos);
    }
  }

  /** Execute any PSCC operation expression (Status mutation or Action) with explicit unimplemented notice. */
  executeExpression(
    rawExpression: string,
    meta?: { key?: string },
  ): { ok: true; result: ExecutionResult } | { ok: false; unimplemented: boolean; error: string } {
    return this.runBatched(() => {
      try {
        const parsed = parseOperationExpression(rawExpression, this.registry);
        const noticeBefore = this.lastNotice;
        const result = this.dispatcher.execute(parsed);
        this.keyActionState = {
          ...this.keyActionState,
          lastActionDisplay: parsed.raw,
        };
        if (this.lastNotice === noticeBefore) {
          // Record in lastNotice for tests & KeyAction telemetry without showing a noisy toast banner
          this.setNotice(
            {
              kind: 'ok',
              message: `実行: ${parsed.raw}`,
              expression: parsed.raw,
              key: meta?.key,
            },
            { silentToast: true },
          );
        } else {
          this.emit();
        }
        return { ok: true as const, result };
      } catch (err) {
        if (err instanceof NotImplementedActionError) {
          const msg = `未実装: ${err.actionId}（式: ${rawExpression}）`;
          this.keyActionState = {
            ...this.keyActionState,
            lastActionDisplay: `[未実装] ${err.actionId}`,
          };
          this.setNotice({
            kind: 'unimplemented',
            message: msg,
            expression: rawExpression,
            actionId: err.actionId,
            key: meta?.key,
          });
          return { ok: false as const, unimplemented: true, error: msg };
        }
        const msg = err instanceof Error ? err.message : String(err);
        this.keyActionState = {
          ...this.keyActionState,
          lastActionDisplay: `[エラー] ${rawExpression}`,
        };
        this.setNotice({
          kind: 'error',
          message: `エラー: ${msg}`,
          expression: rawExpression,
          key: meta?.key,
        });
        return { ok: false as const, unimplemented: false, error: msg };
      }
    });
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
    return this.runBatched(() => {
      const modsStr =
        [
          input.ctrlKey && 'Ctrl',
          input.altKey && 'Alt',
          input.shiftKey && 'Shift',
          input.metaKey && 'Meta',
        ]
          .filter(Boolean)
          .join('+') || '-';
      const normalized = normalizeKeyInput(input);
      this.keyActionState = {
        ...this.keyActionState,
        modifiers: modsStr,
        key: normalized || input.key || '-',
      };
      if (!normalized) return { handled: false, passThrough: false };

      const focus = this.focusMemory.getCurrentFocus();
      const exMode = this.store.getString('Application.Status.ExMode');

      // Suppress OS key-repeat of the entry key right after entering ExMode (e.g. holding Alt+A)
      if (exMode !== 'None' && input.repeat && normalized === this.exModeEntryKey) {
        return { handled: true, passThrough: false };
      }

      // Escape exits any active ExMode, or closes open pane/toolbar/cursor menus
      if (normalized === 'escape') {
        if (this.cursorMenu) {
          this.cursorMenu = null;
          this.pendingExternalDrop = null;
          this.emit();
          return { handled: true, passThrough: false };
        }
        if (exMode !== 'None') {
          this.executeExpression('set Application.Status.ExMode None', { key: 'Escape' });
          return { handled: true, passThrough: false };
        }
        if (this.paneMenuOpenForId || this.historyMenuOpenForId || this.searchMenuOpen) {
          this.paneMenuOpenForId = null;
          this.historyMenuOpenForId = null;
          this.searchMenuOpen = false;
          this.emit();
          return { handled: true, passThrough: false };
        }
      }

      // When cursor action / tag insert menu is open, single-letter shortcuts select immediately
      if (this.cursorMenu && !input.ctrlKey && !input.altKey && !input.metaKey) {
        const plainKey = normalized.toUpperCase();
        const found = this.cursorMenu.items.find((it) => it.shortcutKey.toUpperCase() === plainKey);
        if (found) {
          this.runCursorMenuOption(found.id);
          return { handled: true, passThrough: false };
        }
      }

      const candidates = matchKeyBindings(
        this.bindings,
        focus,
        exMode,
        normalized,
        this.exModeModKey || 'alt',
      );
      if (candidates.length === 0) {
        // While in ExMode, consume unbound keys so they don't leak accidentally into the textarea
        if (exMode !== 'None' && !input.ctrlKey && !input.metaKey) {
          this.setNotice({
            kind: 'info',
            message: `[${exMode}] 未割当キー: ${normalized}（修飾キーを離すか Esc で解除）`,
            key: normalized,
          });
          return { handled: true, passThrough: false };
        }
        if (this.store.getString('ToolBar.Mode.Name') === 'KeyAction') {
          this.emit();
        }
        return { handled: false, passThrough: false };
      }

      // Canonical TTShortcutManager rule: if any matching candidate is ActDefault, pass through to Editor
      const defaultCandidate = candidates.find(
        (b) =>
          b.expression.kind === 'action' &&
          b.expression.actionId === 'TextEditor.CurrentEditor.ActDefault',
      );
      if (defaultCandidate) {
        this.keyActionState = {
          ...this.keyActionState,
          lastActionDisplay: `${defaultCandidate.expression.raw}: 既定動作`,
        };
        return { handled: false, passThrough: true, binding: defaultCandidate };
      }

      let matched = candidates[0];
      let outcome = this.executeExpression(matched.expression.raw, { key: matched.keySpec.raw });

      // Canonical Allow-fallthrough: if a more specific handler (e.g. Config.SectionMove on a sectionless panel)
      // explicitly yields via `{ allowFallthrough: true }`, continue to the next matching binding.
      for (let i = 1; i < candidates.length; i++) {
        const yielded =
          outcome.ok &&
          outcome.result.kind === 'action' &&
          typeof outcome.result.result === 'object' &&
          outcome.result.result !== null &&
          (outcome.result.result as { allowFallthrough?: boolean }).allowFallthrough === true;
        if (!yielded) break;
        matched = candidates[i];
        outcome = this.executeExpression(matched.expression.raw, { key: matched.keySpec.raw });
      }

      const nextMode = this.store.getString('Application.Status.ExMode');
      const enteredExMode =
        outcome.ok &&
        nextMode !== 'None' &&
        (exMode === 'None' ||
          (matched.expression.kind === 'status' &&
            matched.expression.statusId === 'Application.Status.ExMode'));

      if (enteredExMode) {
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

      return {
        handled: true,
        passThrough: false,
        binding: matched,
        unimplemented: !outcome.ok && outcome.unimplemented,
      };
    });
  }

  /** Return true if a mouse event (`click` / `dblclick` / `contextmenu`) has an active non-default binding. */
  willHandleMouseInput(
    type: 'click' | 'dblclick' | 'contextmenu',
    mods: ModifierInputLike = {},
    focusOverride?: KeyFocusState,
  ): boolean {
    const normalized = normalizeMouseInput(type, mods);
    const focus = focusOverride ?? this.focusMemory.getCurrentFocus();
    const exMode = this.store.getString('Application.Status.ExMode');
    const candidates = matchKeyBindings(
      this.bindings,
      focus,
      exMode,
      normalized,
      this.exModeModKey || 'alt',
    );
    if (candidates.length === 0) return false;
    return !candidates.some(
      (b) =>
        b.expression.kind === 'action' &&
        b.expression.actionId === 'TextEditor.CurrentEditor.ActDefault',
    );
  }

  /**
   * Dispatch a mouse binding (`LEFT1` / `LEFT2` / `RIGHT1` with modifiers) through the KeyBindings table,
   * matching canonical `TTShortcutManager.handleMouseEvent`.
   */
  handleMouseInput(
    type: 'click' | 'dblclick' | 'contextmenu',
    mods: ModifierInputLike = {},
    opts: { isEditableTarget?: boolean; focusOverride?: KeyFocusState } = {},
  ): {
    handled: boolean;
    passThrough: boolean;
    binding?: KeyBinding;
    unimplemented?: boolean;
  } {
    return this.runBatched(() => {
      const normalized = normalizeMouseInput(type, mods);
      const focus = opts.focusOverride ?? this.focusMemory.getCurrentFocus();
      const exMode = this.store.getString('Application.Status.ExMode');
      let candidates = matchKeyBindings(
        this.bindings,
        focus,
        exMode,
        normalized,
        this.exModeModKey || 'alt',
      );
      if (opts.isEditableTarget && exMode === 'None') {
        candidates = candidates.filter(
          (b) =>
            b.focus.panel !== '*' ||
            b.focus.subPanel !== '*' ||
            b.focus.uiComponent !== '*' ||
            b.expression.raw.startsWith('TextEditor.'),
        );
      }
      if (candidates.length === 0) {
        return { handled: false, passThrough: false };
      }

      const defaultCandidate = candidates.find(
        (b) =>
          b.expression.kind === 'action' &&
          b.expression.actionId === 'TextEditor.CurrentEditor.ActDefault',
      );
      if (defaultCandidate) {
        return { handled: false, passThrough: true, binding: defaultCandidate };
      }

      let matched = candidates[0];
      let outcome = this.executeExpression(matched.expression.raw, { key: matched.keySpec.raw });
      for (let i = 1; i < candidates.length; i++) {
        const yielded =
          outcome.ok &&
          outcome.result.kind === 'action' &&
          typeof outcome.result.result === 'object' &&
          outcome.result.result !== null &&
          (outcome.result.result as { allowFallthrough?: boolean }).allowFallthrough === true;
        if (!yielded) break;
        matched = candidates[i];
        outcome = this.executeExpression(matched.expression.raw, { key: matched.keySpec.raw });
      }

      return {
        handled: true,
        passThrough: false,
        binding: matched,
        unimplemented: !outcome.ok && outcome.unimplemented,
      };
    });
  }

  /**
   * Release ExMode automatically when all modifier keys are released (original TTWebCC behavior).
   * Only clears ExMode that was entered with modifier keys (`exModeModKey !== ''`).
   */
  handleKeyUp(input: KeyInputLike): boolean {
    const modsStr =
      [
        input.ctrlKey && 'Ctrl',
        input.altKey && 'Alt',
        input.shiftKey && 'Shift',
        input.metaKey && 'Meta',
      ]
        .filter(Boolean)
        .join('+') || '-';
    this.keyActionState = {
      ...this.keyActionState,
      modifiers: modsStr,
    };
    const exMode = this.store.getString('Application.Status.ExMode');
    if (exMode === 'None' || !this.exModeModKey) {
      if (this.store.getString('ToolBar.Mode.Name') === 'KeyAction') {
        this.emit();
      }
      return false;
    }
    const anyModHeld = Boolean(input.ctrlKey || input.altKey || input.metaKey || input.shiftKey);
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
  setFocus(target: KeyFocusState, opts?: { syncDomFocus?: boolean }): void {
    const syncDom = opts?.syncDomFocus !== false;
    if (isCollapsiblePanel(target.panel) && !this.isPanelVisibleInCurrentMode(target.panel)) {
      this.redirectFocusToWorking();
      this.emit();
      return;
    }
    const effectiveTarget: KeyFocusState =
      isCollapsiblePanel(target.panel) && !this.isPanelOpen(target.panel)
        ? { panel: target.panel, subPanel: 'None', uiComponent: 'None' }
        : target;
    const cur = this.focusMemory.getCurrentFocus();
    if (
      !syncDom &&
      cur.panel === effectiveTarget.panel &&
      cur.subPanel === effectiveTarget.subPanel &&
      cur.uiComponent === effectiveTarget.uiComponent
    ) {
      return;
    }
    this.runBatched(() => {
      const prevSuppress = this.suppressDomFocusBump;
      if (!syncDom) this.suppressDomFocusBump = true;
      try {
        this.focusMemory.setFocus(effectiveTarget);
        this.activeSubComponentIndex = 0;
        this.focusVersion += 1;
        if (syncDom) this.domFocusVersion += 1;
        if (effectiveTarget.panel === 'Working' && this.panes.has(effectiveTarget.subPanel)) {
          this.focusedPaneId = effectiveTarget.subPanel;
          this.syncFocusedPaneStatuses();
        }
      } finally {
        this.suppressDomFocusBump = prevSuppress;
      }
      this.emit();
    });
  }

  /** Focus a panel by name, restoring its FocusMemory (closed visible panels focus their VerticalTabBar column). */
  focusPanelByName(panel: string): KeyFocusState {
    return this.runBatched(() => {
      if (isCollapsiblePanel(panel) && !this.isPanelVisibleInCurrentMode(panel)) {
        this.redirectFocusToWorking();
        this.emit();
        return this.focusMemory.getCurrentFocus();
      }
      const restored = this.focusMemory.focusPanel(panel);
      this.activeSubComponentIndex = 0;
      this.focusVersion += 1;
      this.domFocusVersion += 1;
      if (restored.panel === 'Working' && this.panes.has(restored.subPanel)) {
        this.focusedPaneId = restored.subPanel;
        this.syncFocusedPaneStatuses();
      }
      this.emit();
      return restored;
    });
  }

  /** Toggle a collapsible panel's Area open/close; restores FocusMemory when opening, redirects to Working when closing. */
  togglePanelArea(panel: CollapsiblePanelId): void {
    if (!this.isPanelVisibleInCurrentMode(panel)) return;
    this.runBatched(() => {
      const keys = PANEL_STATUS_KEYS[panel];
      const wasOpen = this.store.getBoolean(keys.isOpen);
      this.executeExpression(`toggle ${keys.isOpen}`);
      if (!wasOpen && this.store.getBoolean(keys.isOpen)) {
        this.focusPanelByName(panel);
      }
    });
  }

  /** Ctrl+Shift+Click chevron on a specific collapsible panel: step-open THAT panel via FocusedPanel.Area.StepOpen. */
  stepOpenPanelArea(panel: CollapsiblePanelId): void {
    if (!this.isPanelVisibleInCurrentMode(panel)) return;
    this.runBatched(() => {
      const keys = PANEL_STATUS_KEYS[panel];
      const target = panelModeToFocusTarget(panel, this.store.getString(keys.modeName));
      this.setFocus({ panel, subPanel: target.subPanel, uiComponent: target.uiComponent }, { syncDomFocus: false });
      this.executeExpression('FocusedPanel.Area.StepOpen');
    });
  }

  /** Shift+Click chevron on a specific collapsible panel: step-open or step-close THAT panel cleanly. */
  stepTogglePanelArea(panel: CollapsiblePanelId): void {
    if (!this.isPanelVisibleInCurrentMode(panel)) return;
    this.runBatched(() => {
      const keys = PANEL_STATUS_KEYS[panel];
      const isOpen = this.store.getBoolean(keys.isOpen);
      if (!isOpen) {
        this.executeExpression(`set ${keys.isOpen} true`);
        this.focusPanelByName(panel);
        return;
      }
      const target = panelModeToFocusTarget(panel, this.store.getString(keys.modeName));
      this.setFocus({ panel, subPanel: target.subPanel, uiComponent: target.uiComponent }, { syncDomFocus: false });
      this.executeExpression('FocusedPanel.Area.StepClose');
    });
  }

  /** VerticalTabBar tab rule: closed -> open in mode; open & same mode -> close; open & other mode -> switch mode. */
  selectPanelMode(panel: CollapsiblePanelId, mode: string): void {
    if (!this.isPanelVisibleInCurrentMode(panel)) return;
    this.runBatched(() => {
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
    });
  }

  /** Resize a collapsible panel's Area via Splitter drag (persisted to pc scope via Status expressions). */
  resizePanelArea(panel: CollapsiblePanelId, widthPx: number): void {
    this.runBatched(() => {
      const clamped = clampAreaWidth(widthPx);
      const keys = PANEL_STATUS_KEYS[panel];
      this.store.set(keys.userWidth, clamped);
      if (this.store.getString(keys.openWidth) !== 'user') {
        this.store.set(keys.openWidth, 'user');
      }
    });
  }

  // ── Persistence (`persist: true` separated by scope: app / pc / vault) ──

  private schedulePersistedScope(scope: StatusScope): void {
    if (scope === 'vault' && (!this.vault || this.vault.isReadOnly)) return;
    this.dirtyPersistScopes.add(scope);
    const existing = this.persistTimers.get(scope);
    if (existing) clearTimeout(existing);
    const timer = setTimeout(() => {
      this.persistTimers.delete(scope);
      if (this.dirtyPersistScopes.delete(scope)) {
        void this.savePersistedScope(scope);
      }
    }, 250);
    this.persistTimers.set(scope, timer);
  }

  async loadPersistedScope(scope: StatusScope): Promise<{ restored: string[]; skipped: { id: string; reason: string }[] }> {
    const raw = await this.host.loadPersistedStatus(scope);
    if (!raw) return { restored: [], skipped: [] };
    try {
      const data = JSON.parse(raw) as Record<string, unknown>;
      this.isRestoringPersistence = true;
      const summary = this.runBatched(() => {
        const res = this.store.importPersisted(data, scope);
        this.emit();
        return res;
      });
      return summary;
    } catch {
      return { restored: [], skipped: [{ id: '*', reason: 'invalid JSON' }] };
    } finally {
      this.isRestoringPersistence = false;
    }
  }

  async savePersistedScope(scope: StatusScope): Promise<void> {
    const pending = this.persistTimers.get(scope);
    if (pending) {
      clearTimeout(pending);
      this.persistTimers.delete(scope);
    }
    this.dirtyPersistScopes.delete(scope);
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
    if (this.initialized) return;
    if (this.initPromise) return this.initPromise;
    this.initPromise = this.runInitialize().catch((err) => {
      this.initPromise = null;
      throw err;
    });
    return this.initPromise;
  }

  private async runInitialize(): Promise<void> {
    this.hello = await this.host.hello();
    await this.loadPersistedScope('app');
    await this.loadPersistedScope('pc');
    this.syncPanelColorPresetFromStore();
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
    void this.refreshCliStatus({ checkLogin: false });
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
    this.linkTargetCache.clear();
    this.workingTabIds = [];
    this.workingTabCursorId = '';
    this.pendingCloseTabThinkId = null;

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

    // On WebView2, scan Vault HTML files asynchronously so initial Think list & panes never wait for subfolder traversal
    if (this.host.kind === 'memory') {
      await this.refreshHtmlFileList();
    } else {
      void this.refreshHtmlFileList();
    }

    await this.syncLoadedProjectDoc('Thinktank', this.store.getString('ThinktankPanel.Project.ID'));
    await this.syncLoadedProjectDoc('Seeds', this.store.getString('SeedsPanel.Project.ID'));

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
      message: `Vaultを開きました: ${info.root} (${this.thinks.length}件${info.isReadOnly ? '・閲覧専用' : ''}${this.htmlFiles.length > 0 ? ` / HTML ${this.htmlFiles.length}件` : ''})`,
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
      const restoredDisplayMode =
        typeof e.displayMode === 'string' ? normalizePaneDisplayMode(e.displayMode) : null;
      const thinkid = typeof e.thinkid === 'string' && e.thinkid ? e.thinkid : null;
      const htmlSource: HtmlPaneSourceKind = e.htmlSource === 'think' ? 'think' : 'file';
      const htmlPath = typeof e.htmlPath === 'string' && e.htmlPath ? e.htmlPath : null;

      const pane = this.createEmptyInternalPane(kind, id, restoredDisplayMode ?? undefined);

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
            pane.displayMode = 'Html';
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
          pane.displayMode = 'Html';
          const extracted = extractHtmlFromThinkBody(loaded.body);
          pane.htmlRaw = extracted.html;
          pane.htmlPrepared = prepareSafeHtmlDocument(extracted.html, { title: loaded.title });
          this.ensureWorkingTab(thinkid);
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
        const allowed = getAllowedModesForPane(pane);
        if (!allowed.includes(pane.displayMode)) {
          pane.displayMode =
            pane.kind === 'reference'
              ? (allowed.find((m) => m !== 'Texteditor') ?? allowed[0])
              : allowed[0];
          pane.kind = paneKindFromDisplayMode(pane.displayMode);
        }
        pane.fileHistory = [thinkid];
        pane.fileHistoryPos = 1;
        this.ensureWorkingTab(thinkid);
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
      projectIds: parsed.projectIds ?? '',
      parentId: parsed.parentId ?? '',
      createdAt: parsed.createdAt || fallbackIso,
      updatedAt: parsed.updatedAt || fallbackIso,
      body: parsed.body.replace(/\r\n/g, '\n'),
      mtimeMs: raw.mtimeMs,
      dirty: false,
    };
  }

  /** Incrementally update or insert a single Think in memory without full Vault rescanning. */
  private upsertThinkInList(doc: OpenThinkDoc, sizeBytes?: number): void {
    const size = sizeBytes ?? new TextEncoder().encode(doc.body).byteLength;
    const item: ThinkListItem = {
      thinkid: doc.thinkid,
      title: doc.title || doc.thinkid,
      category: doc.category,
      keywords: doc.keywords,
      relatedIds: doc.relatedIds,
      projectIds: doc.projectIds ?? '',
      parentId: doc.parentId ?? '',
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
      mtimeMs: doc.mtimeMs,
      size,
    };
    const next = this.thinks.filter((t) => t.thinkid !== doc.thinkid);
    next.push(item);
    next.sort((a, b) =>
      a.updatedAt !== b.updatedAt
        ? a.updatedAt < b.updatedAt
          ? 1
          : -1
        : a.thinkid < b.thinkid
          ? 1
          : a.thinkid > b.thinkid
            ? -1
            : 0,
    );
    this.thinks = next;
    this.thinksVersion += 1;

    if (doc.category === 'project') {
      this.projectCache.set(doc.thinkid, parseProjectBody(doc.body));
      this.projectMtimeCache.set(doc.thinkid, doc.mtimeMs);
      this.projectCacheVersion += 1;
    } else if (this.projectCache.has(doc.thinkid)) {
      this.projectCache.delete(doc.thinkid);
      this.projectMtimeCache.delete(doc.thinkid);
      this.projectCacheVersion += 1;
    }
  }

  async refreshThinkList(): Promise<ThinkListItem[]> {
    if (!this.vault) return [];
    this.isLoadingThinks = true;
    this.emit();
    let heads: Awaited<ReturnType<PsccHost['listThinks']>>;
    try {
      heads = await this.host.listThinks();
    } finally {
      this.isLoadingThinks = false;
    }
    const list: ThinkListItem[] = [];
    for (const h of heads) {
      const parsed = parseMdRecord(h.head, h.id);
      if (parsed.isDeleted) continue;
      const fallbackIso = new Date(h.mtimeMs).toISOString();
      list.push({
        thinkid: h.id,
        title: parsed.title || h.id,
        category: parsed.category,
        keywords: parsed.keywords ?? '',
        relatedIds: parsed.relatedIds ?? '',
        projectIds: parsed.projectIds ?? '',
        parentId: parsed.parentId ?? '',
        createdAt: parsed.createdAt || fallbackIso,
        updatedAt: parsed.updatedAt || fallbackIso,
        mtimeMs: h.mtimeMs,
        size: h.size,
      });
    }
    list.sort((a, b) =>
      a.updatedAt !== b.updatedAt
        ? a.updatedAt < b.updatedAt
          ? 1
          : -1
        : a.thinkid < b.thinkid
          ? 1
          : a.thinkid > b.thinkid
            ? -1
            : 0,
    );
    this.thinks = list;
    this.thinksVersion += 1;

    // Emit Think list immediately so UI renders rows right away before reading project bodies
    this.runBatched(() => {
      if (list.length > 0 && !this.store.getString('ThinktankPanel.Filter.CursorPosID')) {
        this.store.setInternal('ThinktankPanel.Filter.CursorPos', 1);
        this.store.setInternal('ThinktankPanel.Filter.CursorPosID', list[0].thinkid);
        this.store.setInternal('ThinktankPanel.CurrentItem.ID', list[0].thinkid);
      }
      this.emit();
    });

    // Cache parsed project contents using a single batched readThinks IPC call when available,
    // reusing unchanged projects by mtimeMs
    const projectItems = list.filter((item) => item.category === 'project');
    const nextProjects = new Map<string, ParsedProjectContent>();
    const nextMtimes = new Map<string, number>();
    const toRead: ThinkListItem[] = [];
    for (const item of projectItems) {
      const prevMtime = this.projectMtimeCache.get(item.thinkid);
      const prevParsed = this.projectCache.get(item.thinkid);
      if (prevParsed && prevMtime === item.mtimeMs) {
        nextProjects.set(item.thinkid, prevParsed);
        nextMtimes.set(item.thinkid, item.mtimeMs);
      } else {
        toRead.push(item);
      }
    }
    if (toRead.length > 0) {
      if (this.host.readThinks) {
        const batch = await this.host.readThinks(toRead.map((item) => item.thinkid));
        for (const item of toRead) {
          const raw = batch[item.thinkid];
          if (!raw) continue;
          const parsed = parseMdRecord(raw.md, item.thinkid);
          nextProjects.set(item.thinkid, parseProjectBody(parsed.body));
          nextMtimes.set(item.thinkid, item.mtimeMs);
        }
      } else {
        const loadedProjects = await Promise.all(
          toRead.map(async (item) => {
            const raw = await this.host.readThink(item.thinkid);
            return raw ? { item, raw } : null;
          }),
        );
        for (const entry of loadedProjects) {
          if (!entry) continue;
          const parsed = parseMdRecord(entry.raw.md, entry.item.thinkid);
          nextProjects.set(entry.item.thinkid, parseProjectBody(parsed.body));
          nextMtimes.set(entry.item.thinkid, entry.item.mtimeMs);
        }
      }
    }
    const projectsChanged =
      toRead.length > 0 || nextProjects.size !== this.projectCache.size;
    this.projectCache = nextProjects;
    this.projectMtimeCache = nextMtimes;
    if (projectsChanged) {
      this.projectCacheVersion += 1;
    }

    // Refresh loaded project docs if they still exist and are not dirty
    let projectDocUpdated = false;
    for (const panel of ['Thinktank', 'Seeds'] as const) {
      const curDoc = this.projectDocs[panel];
      const pid = this.store.getString(`${listStatusPrefix(panel)}.Project.ID`);
      if (pid && pid !== 'none') {
        if (!list.some((t) => t.thinkid === pid)) {
          if (curDoc !== null) {
            this.projectDocs[panel] = null;
            projectDocUpdated = true;
          }
        } else if (!curDoc?.dirty) {
          this.projectDocs[panel] = await this.readParsedThink(pid);
          projectDocUpdated = true;
        }
      } else if (curDoc !== null) {
        this.projectDocs[panel] = null;
        projectDocUpdated = true;
      }
    }

    if (projectsChanged || projectDocUpdated) {
      this.emit();
    }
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

  private schedulePanelBodySearch(panel: ThinkListPanelId, query: string): void {
    const existing = this.bodySearchTimers[panel];
    if (existing) {
      clearTimeout(existing);
      this.bodySearchTimers[panel] = null;
    }
    const trimmed = query.trim();
    if (!trimmed || !this.vault) {
      this.bodySearchSeqByPanel[panel] += 1;
      if (this.bodySearchHitsByPanel[panel] !== null) {
        this.bodySearchHitsByPanel[panel] = null;
        this.bodySearchVersion += 1;
        this.emit();
      }
      return;
    }
    this.bodySearchTimers[panel] = setTimeout(() => {
      this.bodySearchTimers[panel] = null;
      void this.runPanelBodySearch(panel, query);
    }, 250);
  }

  private async runPanelBodySearch(panel: ThinkListPanelId, query: string): Promise<void> {
    const existing = this.bodySearchTimers[panel];
    if (existing) {
      clearTimeout(existing);
      this.bodySearchTimers[panel] = null;
    }
    const seq = ++this.bodySearchSeqByPanel[panel];
    const trimmed = query.trim();
    if (!trimmed || !this.vault) {
      this.bodySearchHitsByPanel[panel] = null;
      this.bodySearchVersion += 1;
      this.emit();
      return;
    }
    const terms = trimmed.split(/\s+/).filter(Boolean);
    const hits = await this.host.searchBodies(terms);
    if (seq !== this.bodySearchSeqByPanel[panel]) return;
    const allMatch = new Set<string>();
    for (const [id, idxs] of Object.entries(hits)) {
      if (idxs.length >= terms.length) allMatch.add(id);
    }
    this.bodySearchHitsByPanel[panel] = allMatch;
    this.bodySearchVersion += 1;
    this.emit();
  }

  /** Stage 1/2 compatible filter query setter (updates ThinktankPanel.Filter.ContentText via StatusStore). */
  async setFilterQuery(query: string): Promise<void> {
    this.filterQuery = query;
    this.store.set('ThinktankPanel.Filter.ContentText', query);
    await this.runPanelBodySearch('Thinktank', query);
  }

  private buildBundleNameMap(): Map<string, string> {
    const key = `${this.thinksVersion}:${this.projectCacheVersion}`;
    if (key === this.cachedBundleKey) {
      return this.cachedBundleMap;
    }
    const map = new Map<string, string>();
    const titleById = new Map(this.thinks.map((t) => [t.thinkid, t.title]));
    for (const [projId, parsed] of this.projectCache.entries()) {
      const projTitle = titleById.get(projId) ?? projId;
      for (const memberId of parsed.targetIds) {
        if (!map.has(memberId)) map.set(memberId, projTitle);
      }
    }
    const obj: Record<string, string> = {};
    for (const [k, v] of map.entries()) obj[k] = v;
    this.cachedBundleKey = key;
    this.cachedBundleMap = map;
    this.cachedBundleNamesObj = obj;
    return map;
  }

  private getPanelPopulation(panel: ThinkListPanelId): ThinkListItem[] {
    const prefix = listStatusPrefix(panel);
    const projectId = this.store.getString(`${prefix}.Project.ID`);
    if (!projectId || projectId === 'none') {
      return panel === 'Seeds' ? [] : this.thinks;
    }
    const parsed = this.projectCache.get(projectId);
    if (!parsed) {
      return panel === 'Seeds' ? [] : this.thinks;
    }
    const memberSet = new Set<string>([...parsed.targetIds, ...parsed.referenceIds]);
    return this.thinks.filter((item) => memberSet.has(item.thinkid));
  }

  private getPanelDisplayRows(panel: ThinkListPanelId): {
    population: ThinkListItem[];
    items: ThinkListItem[];
    treeRows: ThinkTreeRowMeta[] | null;
  } {
    const prefix = listStatusPrefix(panel);
    const projectId = this.store.getString(`${prefix}.Project.ID`);
    const contentTypesCsv = this.store.getString(`${prefix}.Filter.ContentTypes`);
    const titleText = this.store.getString(`${prefix}.Filter.TitleText`);
    const contentText = this.store.getString(`${prefix}.Filter.ContentText`);
    const createdDate = this.store.getString(`${prefix}.Filter.CreatedDate`);
    const createdRange = this.store.getString(`${prefix}.Filter.CreatedRange`);
    const updatedDate = this.store.getString(`${prefix}.Filter.UpdatedDate`);
    const updatedRange = this.store.getString(`${prefix}.Filter.UpdatedRange`);
    const isCheckedOnly = this.store.getBoolean(`${prefix}.Filter.IsCheckedOnly`);
    const checkedCsv = isCheckedOnly ? this.store.getString('Application.CheckedItem.IDs') : '';
    const sortField = this.store.getString(`${prefix}.Filter.SortField`) as SortField;
    const sortOrder = this.store.getString(`${prefix}.Filter.SortOrder`) as SortDir;

    const displayKey = [
      this.thinksVersion,
      this.projectCacheVersion,
      this.collapsedVersion,
      this.bodySearchVersion,
      projectId,
      contentTypesCsv,
      titleText,
      contentText,
      createdDate,
      createdRange,
      updatedDate,
      updatedRange,
      isCheckedOnly ? '1' : '0',
      checkedCsv,
      sortField,
      sortOrder,
    ].join('\u001f');

    const cached = this.cachedPanelDisplayRows[panel];
    if (cached && cached.key === displayKey) {
      return cached;
    }

    const population = this.getPanelPopulation(panel);
    const contentTypes = parseContentTypesCsv(contentTypesCsv);
    const checkedIds = isCheckedOnly ? new Set(this.getCheckedIds()) : new Set<string>();
    const bundleNames = sortField === 'Bundle' ? this.buildBundleNameMap() : undefined;

    const filtered = filterAndSortThinks(population, {
      titleText,
      contentText,
      createdDate,
      createdRange,
      updatedDate,
      updatedRange,
      contentTypes,
      isCheckedOnly,
      checkedIds,
      bodySearchHits: this.bodySearchHitsByPanel[panel],
      sortField,
      sortOrder,
      bundleNames,
    });

    // Enable project tree display when filtering exclusively to `project` category (matching TTWebCC)
    const isProjectOnlyView = contentTypes.size === 1 && contentTypes.has('project');
    if (!isProjectOnlyView) {
      const result = { key: displayKey, population, items: filtered, treeRows: null };
      this.cachedPanelDisplayRows[panel] = result;
      return result;
    }

    const byId = new Map(this.thinks.map((t) => [t.thinkid, t]));
    const childrenOf = (projId: string): ThinkListItem[] => {
      const parsed = this.projectCache.get(projId);
      if (!parsed) return [];
      const out: ThinkListItem[] = [];
      for (const childId of parsed.targetIds) {
        if (childId === projId) continue;
        const child = byId.get(childId);
        if (child && child.category === 'project') out.push(child);
      }
      return out;
    };

    const childSet = new Set<string>();
    const filteredIds = new Set(filtered.map((t) => t.thinkid));
    for (const proj of filtered) {
      for (const ch of childrenOf(proj.thinkid)) {
        if (filteredIds.has(ch.thinkid)) childSet.add(ch.thinkid);
      }
    }
    const roots = filtered.filter((t) => !childSet.has(t.thinkid));
    const effectiveRoots = roots.length > 0 ? roots : filtered;
    const flat = flattenThinkTree(effectiveRoots, childrenOf, this.collapsedTreeKeysByPanel[panel]);
    const result = {
      key: displayKey,
      population,
      items: [...flat.items],
      treeRows: [...flat.rows],
    };
    this.cachedPanelDisplayRows[panel] = result;
    return result;
  }

  getFilteredThinks(panel: ThinkListPanelId = 'Thinktank'): ThinkListItem[] {
    return this.getPanelDisplayRows(panel).items;
  }

  getCheckedIds(): string[] {
    const csv = this.store.getString('Application.CheckedItem.IDs');
    return csv ? csv.split(',').filter(Boolean) : [];
  }

  setCheckedIds(ids: readonly string[]): string {
    const unique = [...new Set(ids.filter(Boolean))];
    const csv = unique.join(',');
    this.store.setInternal('Application.CheckedItem.IDs', csv);
    return csv;
  }

  toggleCheckById(thinkid: string): string {
    const set = new Set(this.getCheckedIds());
    if (set.has(thinkid)) set.delete(thinkid);
    else set.add(thinkid);
    return this.setCheckedIds([...set]);
  }

  checkAllVisible(panel: ThinkListPanelId): string {
    const visible = this.getPanelDisplayRows(panel).items.map((t) => t.thinkid);
    const merged = new Set([...this.getCheckedIds(), ...visible]);
    return this.setCheckedIds([...merged]);
  }

  clearAllChecks(): string {
    return this.setCheckedIds([]);
  }

  toggleCheckRange(panel: ThinkListPanelId, fromIdx: number, toIdx: number, forceValue: boolean): string {
    const items = this.getPanelDisplayRows(panel).items;
    const start = Math.max(0, Math.min(fromIdx, toIdx));
    const end = Math.min(items.length - 1, Math.max(fromIdx, toIdx));
    const set = new Set(this.getCheckedIds());
    for (let i = start; i <= end; i++) {
      if (forceValue) set.add(items[i].thinkid);
      else set.delete(items[i].thinkid);
    }
    return this.setCheckedIds([...set]);
  }

  setPanelCursor(panel: ThinkListPanelId, thinkid: string, rowIndex: number): void {
    this.runBatched(() => {
      const prefix = listStatusPrefix(panel);
      this.store.setInternal(`${prefix}.Filter.CursorPos`, rowIndex + 1);
      this.store.setInternal(`${prefix}.Filter.CursorPosID`, thinkid);
      this.store.setInternal(`${prefix}.CurrentItem.ID`, thinkid);
    });
  }

  toggleTreeNodeCollapsed(panel: ThinkListPanelId, key: string): void {
    const set = new Set(this.collapsedTreeKeysByPanel[panel]);
    if (set.has(key)) set.delete(key);
    else set.add(key);
    this.collapsedTreeKeysByPanel[panel] = set;
    this.collapsedVersion += 1;
    this.emit();
  }

  // ── Status-backed List Filter & Column/Sort Controls (Q10) ──

  setListFilterText(
    panel: ThinkListPanelId,
    field: 'TitleText' | 'ContentText' | 'CreatedDate' | 'CreatedRange' | 'UpdatedDate' | 'UpdatedRange',
    value: string,
  ): void {
    const statusId = `${listStatusPrefix(panel)}.Filter.${field}`;
    this.executeExpression(`set ${statusId} ${JSON.stringify(value)}`);
  }

  commitTitleHistory(panel: ThinkListPanelId, query: string): void {
    const trimmed = query.trim();
    if (!trimmed) return;
    this.runBatched(() => {
      const statusId = `${listStatusPrefix(panel)}.Filter.TitleHistory`;
      const cur = parseTitleHistory(this.store.getString(statusId));
      const next = appendTitleHistory(cur, trimmed);
      this.store.set(statusId, JSON.stringify(next));
      if (this.store.getBoolean('ToolBar.HighlighterMode.Text.AddTitleSearchKeywordFlag')) {
        this.appendKeywordToHighlighter(trimmed);
      }
    });
  }

  commitContentSearchKeyword(query: string): void {
    const trimmed = query.trim();
    if (!trimmed) return;
    if (this.store.getBoolean('ToolBar.HighlighterMode.Text.AddContentSearchKeywordFlag')) {
      this.appendKeywordToHighlighter(trimmed);
    }
  }

  private appendKeywordToHighlighter(keyword: string): void {
    const trimmed = keyword.trim();
    if (!trimmed) return;
    const current = this.store.getString('ToolBar.HighlighterMode.Text');
    const groups = current
      .split(',')
      .map((g) => g.trim())
      .filter((g) => g.length > 0);
    if (groups.includes(trimmed)) return;
    groups.push(trimmed);
    this.store.set('ToolBar.HighlighterMode.Text', groups.join(','));
  }

  toggleListContentType(panel: ThinkListPanelId, category: string): void {
    const statusId = `${listStatusPrefix(panel)}.Filter.ContentTypes`;
    const cur = parseContentTypesCsv(this.store.getString(statusId));
    if (cur.has(category)) cur.delete(category);
    else cur.add(category);
    this.executeExpression(`set ${statusId} ${JSON.stringify(serializeContentTypesCsv(cur))}`);
  }

  invertOtherListContentTypes(panel: ThinkListPanelId, keepCategory: string): void {
    const statusId = `${listStatusPrefix(panel)}.Filter.ContentTypes`;
    const cur = parseContentTypesCsv(this.store.getString(statusId));
    const next = new Set<string>();
    for (const type of ALL_CONTENT_TYPES) {
      if (type === keepCategory) {
        if (cur.has(type)) next.add(type);
      } else if (!cur.has(type)) {
        next.add(type);
      }
    }
    this.executeExpression(`set ${statusId} ${JSON.stringify(serializeContentTypesCsv(next))}`);
  }

  setAllListContentTypes(panel: ThinkListPanelId, selectAll: boolean): void {
    const statusId = `${listStatusPrefix(panel)}.Filter.ContentTypes`;
    const next = selectAll ? ALL_CONTENT_TYPES.join(',') : '';
    this.executeExpression(`set ${statusId} ${JSON.stringify(next)}`);
  }

  setListColumns(panel: ThinkListPanelId, columns: readonly ListColumnConfig[]): void {
    const statusId = `${listStatusPrefix(panel)}.Filter.Columns`;
    this.executeExpression(`set ${statusId} ${JSON.stringify(serializeListColumns(columns))}`);
  }

  setListSort(panel: ThinkListPanelId, field: SortField, dir: SortDir): void {
    this.runBatched(() => {
      const prefix = listStatusPrefix(panel);
      this.executeExpression(`set ${prefix}.Filter.SortField ${field}`);
      this.executeExpression(`set ${prefix}.Filter.SortOrder ${dir}`);
    });
  }

  setListFilterVisibility(panel: ThinkListPanelId, vis: FilterFieldVisibility): void {
    const statusId = `${listStatusPrefix(panel)}.Filter.VisibleFields`;
    this.executeExpression(`set ${statusId} ${JSON.stringify(serializeFilterVisibility(vis))}`);
  }

  toggleListCheckedOnly(panel: ThinkListPanelId): void {
    const statusId = `${listStatusPrefix(panel)}.Filter.IsCheckedOnly`;
    this.executeExpression(`toggle ${statusId}`);
  }

  // ── Project / Bundle (AbstractView & Seeds) Operations ──

  /** Find which non-root project owns `thinkid` in its `# 対象` section (single ownership rule). */
  findOwnerProjectId(thinkid: string): string | undefined {
    for (const [projId, parsed] of this.projectCache.entries()) {
      if (parsed.targetIds.includes(thinkid)) {
        return projId;
      }
    }
    return undefined;
  }

  private async syncLoadedProjectDoc(panel: ThinkListPanelId, projectId: string): Promise<void> {
    if (!projectId || projectId === 'none' || !this.vault) {
      this.projectDocs[panel] = null;
      this.emit();
      return;
    }
    const otherPanel: ThinkListPanelId = panel === 'Thinktank' ? 'Seeds' : 'Thinktank';
    const cachedOther = this.projectDocs[otherPanel];
    const loaded =
      cachedOther && cachedOther.thinkid === projectId && !cachedOther.dirty
        ? { ...cachedOther }
        : await this.readParsedThink(projectId);
    if (loaded && loaded.category === 'project') {
      this.projectCache.set(projectId, parseProjectBody(loaded.body));
      this.projectMtimeCache.set(projectId, loaded.mtimeMs);
      this.projectCacheVersion += 1;
    }
    this.projectDocs[panel] = loaded;
    this.projectEditorState[panel] = {
      caretPos: 0,
      selectionEnd: 0,
      selectionVersion: 0,
      showMetadata: false,
      rawMetadataText: null,
      foldedLines: new Set(),
      undoState: createEmptyUndoState(),
    };
    this.emit();
  }

  async loadProject(panel: ThinkListPanelId, projectId: string | null): Promise<OpenThinkDoc | null> {
    const cur = this.projectDocs[panel];
    if (cur?.dirty) {
      await this.saveProjectDoc(panel);
    }
    const nextId = !projectId || projectId === 'none' ? 'none' : projectId;
    const statusId = `${listStatusPrefix(panel)}.Project.ID`;
    this.executeExpression(`set ${statusId} ${JSON.stringify(nextId)}`);
    await this.syncLoadedProjectDoc(panel, nextId);
    return this.projectDocs[panel];
  }

  async createProject(
    panel: ThinkListPanelId,
    opts: { title?: string; fromChecked?: boolean } = {},
  ): Promise<OpenThinkDoc | null> {
    if (!this.vault || this.vault.isReadOnly) {
      this.setNotice({ kind: 'error', message: '書き込み可能なVaultが開かれていません。' });
      return null;
    }
    const now = new Date();
    const nowIso = now.toISOString();
    let thinkid = generateThinkId(now);
    const existingIds = new Set(this.thinks.map((t) => t.thinkid));
    let seq = 1;
    while (existingIds.has(thinkid)) {
      thinkid = `${generateThinkId(now)}-${seq++}`;
    }

    const title = opts.title?.trim() || `新規プロジェクト ${thinkid.slice(0, 10)}`;
    const targets = opts.fromChecked
      ? this.getCheckedIds()
          .map((id) => this.thinks.find((t) => t.thinkid === id))
          .filter((t): t is ThinkListItem => Boolean(t))
      : [];
    const body = createProjectTemplateBody({ title, targets });

    const md = serializeMdRecord({
      thinkid,
      category: 'project',
      title,
      keywords: null,
      relatedIds: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      body,
    });
    const saved = await this.host.writeThink(thinkid, md, false);
    const createdDoc: OpenThinkDoc = {
      thinkid,
      title,
      category: 'project',
      keywords: '',
      relatedIds: '',
      createdAt: nowIso,
      updatedAt: nowIso,
      body,
      mtimeMs: saved.mtimeMs,
      dirty: false,
    };
    this.upsertThinkInList(createdDoc, new TextEncoder().encode(md).byteLength);
    const cur = this.projectDocs[panel];
    if (cur?.dirty) {
      await this.saveProjectDoc(panel);
    }
    const statusId = `${listStatusPrefix(panel)}.Project.ID`;
    this.executeExpression(`set ${statusId} ${JSON.stringify(thinkid)}`);
    this.projectCache.set(thinkid, parseProjectBody(body));
    this.projectMtimeCache.set(thinkid, saved.mtimeMs);
    this.projectCacheVersion += 1;
    this.projectDocs[panel] = createdDoc;
    this.projectEditorState[panel] = {
      caretPos: 0,
      selectionEnd: 0,
      selectionVersion: 0,
      showMetadata: false,
      rawMetadataText: null,
      foldedLines: new Set(),
      undoState: createEmptyUndoState(),
    };
    this.setNotice({ kind: 'ok', message: `プロジェクトを作成しました: ${title} (${thinkid})` });
    this.emit();
    return createdDoc;
  }

  setProjectMetadataMode(panel: ThinkListPanelId, enabled: boolean): boolean {
    const doc = this.projectDocs[panel];
    if (!doc) return false;
    const edState = this.projectEditorState[panel];
    if (enabled) {
      edState.showMetadata = true;
      edState.rawMetadataText = serializeMdRecord({
        thinkid: doc.thinkid,
        category: doc.category || 'project',
        title: doc.title,
        keywords: doc.keywords || null,
        relatedIds: doc.relatedIds || null,
        projectIds: doc.projectIds || null,
        parentId: doc.parentId || null,
        createdAt: doc.createdAt,
        updatedAt: doc.updatedAt,
        body: doc.body,
      });
    } else {
      edState.showMetadata = false;
      edState.rawMetadataText = null;
    }
    edState.caretPos = 0;
    edState.selectionEnd = 0;
    edState.selectionVersion += 1;
    this.emit();
    return true;
  }

  toggleProjectMetadataMode(panel: ThinkListPanelId): boolean {
    const doc = this.projectDocs[panel];
    if (!doc) return false;
    return this.setProjectMetadataMode(panel, !this.projectEditorState[panel].showMetadata);
  }

  editProjectRawMetadata(
    panel: ThinkListPanelId,
    rawText: string,
    caretPos?: number,
    selectionEnd?: number,
  ): void {
    const doc = this.projectDocs[panel];
    if (!doc || this.vault?.isReadOnly) return;
    const edState = this.projectEditorState[panel];
    edState.rawMetadataText = rawText;
    const parsed = parseMdRecord(rawText, doc.thinkid);
    const nextDoc: OpenThinkDoc = parsed.hasFrontmatter
      ? {
          ...doc,
          category: parsed.category || 'project',
          title: parsed.title,
          keywords: parsed.keywords ?? '',
          relatedIds: parsed.relatedIds ?? '',
          projectIds: parsed.projectIds ?? '',
          parentId: parsed.parentId ?? '',
          createdAt: parsed.createdAt || doc.createdAt,
          updatedAt: parsed.updatedAt || doc.updatedAt,
          body: parsed.body.replace(/\r\n/g, '\n'),
          dirty: true,
        }
      : {
          ...doc,
          body: rawText.replace(/\r\n/g, '\n'),
          dirty: true,
        };
    this.projectDocs[panel] = nextDoc;
    if (caretPos !== undefined) {
      edState.caretPos = clampPos(rawText, caretPos);
      edState.selectionEnd = clampPos(rawText, selectionEnd ?? caretPos);
    }
    this.projectCache.set(nextDoc.thinkid, parseProjectBody(nextDoc.body));
    this.projectCacheVersion += 1;
    this.emit();
  }

  editProjectDoc(
    panel: ThinkListPanelId,
    patch: { title?: string; body?: string; caretPos?: number; selectionEnd?: number },
  ): void {
    const doc = this.projectDocs[panel];
    if (!doc || this.vault?.isReadOnly) return;
    const edState = this.projectEditorState[panel];
    if (patch.body !== undefined && patch.body !== doc.body) {
      edState.undoState = pushUndoEntry(edState.undoState, { body: doc.body, caretPos: edState.caretPos });
    }
    const nextDoc: OpenThinkDoc = {
      ...doc,
      ...(patch.title !== undefined ? { title: patch.title } : {}),
      ...(patch.body !== undefined ? { body: patch.body } : {}),
      dirty: true,
    };
    this.projectDocs[panel] = nextDoc;
    if (patch.caretPos !== undefined) {
      edState.caretPos = clampPos(nextDoc.body, patch.caretPos);
      edState.selectionEnd = clampPos(nextDoc.body, patch.selectionEnd ?? patch.caretPos);
    }
    this.projectCache.set(nextDoc.thinkid, parseProjectBody(nextDoc.body));
    this.projectCacheVersion += 1;
    this.emit();
  }

  /** Update the loaded project's title (frontmatter + line 1 heading) and save (used by SeedsSettingsView). */
  async updateProjectTitle(panel: ThinkListPanelId, rawTitle: string): Promise<boolean> {
    const doc = this.projectDocs[panel];
    const nextTitle = rawTitle.trim().slice(0, 100);
    if (!doc || !nextTitle || !this.vault || this.vault.isReadOnly) return false;
    const lines = doc.body.split(/\r?\n/);
    const prefix = lines[0]?.match(/^#+\s*/)?.[0] ?? '';
    lines[0] = `${prefix}${nextTitle}`;
    this.editProjectDoc(panel, { title: nextTitle, body: lines.join('\n') });
    return this.saveProjectDoc(panel);
  }

  async saveProjectDoc(panel: ThinkListPanelId): Promise<boolean> {
    const doc = this.projectDocs[panel];
    if (!doc || !this.vault || this.vault.isReadOnly) return false;

    const nowIso = new Date().toISOString();
    const firstLineTitle = doc.body.split(/\r?\n/)[0]?.trim();
    const title = doc.title.trim() || firstLineTitle || doc.thinkid;
    const md = serializeMdRecord({
      thinkid: doc.thinkid,
      category: doc.category || 'project',
      title,
      keywords: doc.keywords || null,
      relatedIds: doc.relatedIds || null,
      projectIds: doc.projectIds || null,
      parentId: doc.parentId || null,
      createdAt: doc.createdAt || nowIso,
      updatedAt: nowIso,
      body: doc.body,
    });
    const saved = await this.host.writeThink(doc.thinkid, md, true);
    const cleanDoc: OpenThinkDoc = {
      ...doc,
      title,
      updatedAt: nowIso,
      mtimeMs: saved.mtimeMs,
      dirty: false,
    };
    this.projectDocs[panel] = cleanDoc;
    // Keep the other panel's projectDoc synced if showing the same project
    const otherPanel: ThinkListPanelId = panel === 'Thinktank' ? 'Seeds' : 'Thinktank';
    if (this.projectDocs[otherPanel]?.thinkid === cleanDoc.thinkid) {
      this.projectDocs[otherPanel] = { ...cleanDoc };
    }
    this.upsertThinkInList(cleanDoc, new TextEncoder().encode(md).byteLength);

    // Sync any open Working panes showing this project
    for (const pane of this.panes.values()) {
      if (pane.doc?.thinkid === cleanDoc.thinkid) {
        pane.doc = { ...cleanDoc, dirty: false };
      }
    }

    this.setNotice({ kind: 'ok', message: `プロジェクトを保存しました: ${title}` });
    return true;
  }

  /**
   * Add Thinks to the loaded project/Bundle (`# 対象` or `# 参照` based on ownership or explicit `forceSection`).
   */
  async addFilesToProject(
    panel: ThinkListPanelId,
    thinkIds: readonly string[],
    opts: { forceSection?: 'auto' | 'target' | 'reference' } = {},
  ): Promise<{ ok: boolean; addedTargets: string[]; addedReferences: string[] }> {
    const doc = this.projectDocs[panel];
    if (!doc || !this.vault || this.vault.isReadOnly) {
      return { ok: false, addedTargets: [], addedReferences: [] };
    }
    const items = thinkIds
      .filter((id) => id !== doc.thinkid)
      .map((id) => {
        const meta = this.thinks.find((t) => t.thinkid === id);
        return { thinkid: id, category: meta?.category ?? 'memo', title: meta?.title };
      });
    const res = addFilesToProjectBody(doc.body, doc.thinkid, items, {
      ownerOf: (tid) => this.findOwnerProjectId(tid),
      forceSection: opts.forceSection ?? 'auto',
    });
    if (res.body === doc.body) {
      return { ok: false, addedTargets: [], addedReferences: [] };
    }
    this.editProjectDoc(panel, { body: res.body });
    const saved = await this.saveProjectDoc(panel);
    if (saved) {
      const parts: string[] = [];
      if (res.addedTargets.length > 0) parts.push(`#対象 +${res.addedTargets.length}件`);
      if (res.addedReferences.length > 0) parts.push(`#参照 +${res.addedReferences.length}件`);
      this.setNotice({
        kind: 'ok',
        message: `Project「${doc.title}」へ追加しました (${parts.join(' / ')})`,
      });
    }
    return { ok: saved, addedTargets: res.addedTargets, addedReferences: res.addedReferences };
  }

  async addTargetsToProject(panel: ThinkListPanelId, thinkIds: readonly string[]): Promise<boolean> {
    const res = await this.addFilesToProject(panel, thinkIds, { forceSection: 'auto' });
    return res.ok;
  }

  async excludeIdsFromProject(panel: ThinkListPanelId, ids: readonly string[]): Promise<boolean> {
    const doc = this.projectDocs[panel];
    const removeSet = new Set(ids.filter(Boolean));
    if (!doc || removeSet.size === 0 || !this.vault || this.vault.isReadOnly) return false;
    const nextBody = removeProjectTargetIds(doc.body, removeSet);
    if (nextBody === doc.body) return false;
    this.editProjectDoc(panel, { body: nextBody });
    const ok = await this.saveProjectDoc(panel);
    if (ok) {
      this.setNotice({ kind: 'ok', message: `${removeSet.size}件をProjectから除外しました。` });
    }
    return ok;
  }

  async excludeCheckedFromProject(panel: ThinkListPanelId): Promise<boolean> {
    const checked = this.getCheckedIds();
    const ok = await this.excludeIdsFromProject(panel, checked);
    if (ok) {
      this.clearAllChecks();
    }
    return ok;
  }

  async deleteCheckedThinks(): Promise<number> {
    if (!this.vault || this.vault.isReadOnly) return 0;
    const ids = this.getCheckedIds();
    if (ids.length === 0) return 0;
    let deleted = 0;
    for (const id of ids) {
      const raw = await this.host.readThink(id);
      if (!raw) continue;
      await this.host.stashThink(id, 'deleted');
      const parsed = parseMdRecord(raw.md, id);
      const md = serializeMdRecord({
        thinkid: id,
        category: parsed.category,
        title: parsed.title,
        keywords: parsed.keywords,
        relatedIds: parsed.relatedIds,
        projectIds: parsed.projectIds,
        parentId: parsed.parentId,
        createdAt: parsed.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        isDeleted: true,
        body: parsed.body,
      });
      await this.host.writeThink(id, md, false);
      deleted += 1;
    }
    this.clearAllChecks();
    await this.refreshThinkList();
    this.setNotice({ kind: 'ok', message: `${deleted}件のThinkを退避・削除しました（trash/にバックアップ済み）。` });
    return deleted;
  }

  // ── Drag & Drop & External Links & Monaco Bridge ──

  registerEditorBridge(targetId: string, bridge: MonacoEditorBridge | null): void {
    if (bridge) this.editorBridges.set(targetId, bridge);
    else this.editorBridges.delete(targetId);
  }

  /** Programmatically focus the mounted Monaco editor for a pane/project bridge if available. */
  focusEditorBridge(targetId: string): boolean {
    const bridge = this.editorBridges.get(targetId);
    if (!bridge) return false;
    bridge.focus();
    return true;
  }

  setPaneFoldedLines(paneId: string, lines: ReadonlySet<number>): void {
    const pane = this.resolveEditorPaneById(paneId);
    if (!pane) return;
    pane.foldedLines = new Set(lines);
    this.emit();
  }

  /**
   * Called by MonacoEditorView whenever Monaco's folding model changes (gutter click, edits, Heading.Step).
   * Keeps `pane.foldedLines` identical to what Monaco actually shows, without forcing a re-render.
   */
  syncPaneFoldedLinesFromEditor(paneId: string, lines: ReadonlySet<number>): void {
    const pane = this.resolveEditorPaneById(paneId);
    if (!pane) return;
    pane.foldedLines = new Set(lines);
  }

  /** Current folded heading lines for a pane (used by MonacoEditorView on mount). */
  getPaneFoldedLines(paneId: string): ReadonlySet<number> {
    return this.resolveEditorPaneById(paneId)?.foldedLines ?? new Set();
  }

  setPaneFindWidgetMode(paneId: string, mode: 'none' | 'find' | 'replace'): void {
    const pane = this.panes.get(paneId);
    if (!pane) return;
    pane.findWidgetMode = mode;
    this.emit();
  }

  /** Reorder / move a Working pane relative to another pane (`swap` | `left` | `right` | `top` | `bottom`). */
  movePane(sourcePaneId: string, targetPaneId: string, placement: PaneDropPlacement): boolean {
    if (sourcePaneId === targetPaneId) return false;
    if (!this.panes.has(sourcePaneId) || !this.panes.has(targetPaneId)) return false;
    const nextLayout = movePaneInLayout(this.layout, sourcePaneId, targetPaneId, placement);
    const json = serializePaneLayout(nextLayout);
    this.executeExpression(`set WorkingPanel.Panes.Layout ${JSON.stringify(json)}`);
    this.focusPaneById(sourcePaneId);
    return true;
  }

  /** Move an existing Working pane to the outer edge (`left` | `right` | `top` | `bottom`) of the root layout. */
  movePaneToEdge(sourcePaneId: string, dir: PaneEdgeDirection): boolean {
    if (!this.panes.has(sourcePaneId) || this.panes.size <= 1) return false;
    const nextLayout = movePaneToEdgeInLayout(this.layout, sourcePaneId, dir);
    const json = serializePaneLayout(nextLayout);
    this.executeExpression(`set WorkingPanel.Panes.Layout ${JSON.stringify(json)}`);
    this.focusPaneById(sourcePaneId);
    return true;
  }

  private hasOpenPaneContent(): boolean {
    return [...this.panes.values()].some((p) => Boolean(p.doc) || Boolean(p.htmlPath));
  }

  /** WorkingSetting Pane action: split focused pane in any of the 4 directions (`left`/`right`/`top`/`bottom`). */
  splitFocusedPane(dir: PaneEdgeDirection, kind?: PaneKind): string | null {
    if (!this.hasOpenPaneContent()) {
      this.setNotice({
        kind: 'info',
        message: '表示中のペインがないため分割できません。',
      });
      return null;
    }
    const maxPanes = this.store.getNumber('WorkingPanel.Panes.MaxCount');
    if (this.panes.size >= maxPanes) {
      this.setNotice({
        kind: 'info',
        message: `ペイン数の上限（${maxPanes}枚）に達しています。`,
      });
      return null;
    }
    const anchor = this.getFocusedPaneInternal();
    const resolvedKind = kind ?? (this.store.getString('Vault.DefaultPane.Kind') as PaneKind);
    const newPane = this.createEmptyInternalPane(resolvedKind);
    this.panes.set(newPane.id, newPane);
    this.layout = anchor
      ? insertPaneRelative(this.layout, anchor.id, newPane.id, dir)
      : createSinglePaneLayout(newPane.id);
    this.populateDefaultContentForNewPane(newPane, anchor);
    this.focusedPaneId = newPane.id;
    this.focusMemory.setFocus({
      panel: 'Working',
      subPanel: newPane.id,
      uiComponent: paneUiComponent(newPane.kind),
    });
    this.syncAllPaneStatuses({ persistToStore: true });
    this.emit();
    return newPane.id;
  }

  /** WorkingSetting Pane action: add a new pane at the outer edge (`left`/`right`/`top`/`bottom`) of the root layout. */
  addPaneAtEdge(dir: PaneEdgeDirection, kind?: PaneKind): string | null {
    if (!this.hasOpenPaneContent()) {
      this.setNotice({
        kind: 'info',
        message: '表示中のペインがないため追加できません。',
      });
      return null;
    }
    const maxPanes = this.store.getNumber('WorkingPanel.Panes.MaxCount');
    if (this.panes.size >= maxPanes) {
      this.setNotice({
        kind: 'info',
        message: `ペイン数の上限（${maxPanes}枚）に達しています。`,
      });
      return null;
    }
    const anchor = this.getFocusedPaneInternal();
    const resolvedKind = kind ?? (this.store.getString('Vault.DefaultPane.Kind') as PaneKind);
    const newPane = this.createEmptyInternalPane(resolvedKind);
    this.panes.set(newPane.id, newPane);
    this.layout = insertPaneAtEdge(this.layout, newPane.id, dir);
    this.populateDefaultContentForNewPane(newPane, anchor);
    this.focusedPaneId = newPane.id;
    this.focusMemory.setFocus({
      panel: 'Working',
      subPanel: newPane.id,
      uiComponent: paneUiComponent(newPane.kind),
    });
    this.syncAllPaneStatuses({ persistToStore: true });
    this.emit();
    return newPane.id;
  }

  private populateDefaultContentForNewPane(newPane: InternalPane, anchor: InternalPane | null): void {
    if (newPane.kind === 'reference') {
      const refSource = anchor?.doc ?? this.getFirstEditorPane()?.doc ?? null;
      if (refSource) {
        newPane.doc = { ...refSource, dirty: false };
        newPane.fileHistory = [refSource.thinkid];
        newPane.fileHistoryPos = 1;
      }
      return;
    }
    if (newPane.kind === 'html') {
      if (this.htmlFiles.length > 0) {
        newPane.htmlSource = 'file';
        newPane.htmlPath = this.htmlFiles[0].path;
        void this.loadHtmlFileIntoPane(newPane.id, this.htmlFiles[0].path);
      } else {
        newPane.htmlSource = 'think';
        newPane.htmlPrepared = prepareSafeHtmlDocument(extractHtmlFromThinkBody('').html, { title: 'HTML' });
      }
      return;
    }

    // Editor pane: prefer an open Working tab not currently shown in any Pane;
    // otherwise reuse a Think already shown in a Pane.
    const shownThinkIds = new Set<string>();
    for (const p of this.panes.values()) {
      if (p.id !== newPane.id && p.doc?.thinkid) {
        shownThinkIds.add(p.doc.thinkid);
      }
    }
    const hiddenWorkingThinkId = this.workingTabIds.find((tid) => !shownThinkIds.has(tid));
    if (hiddenWorkingThinkId) {
      void this.openThinkInPane(newPane.id, hiddenWorkingThinkId);
      return;
    }
    const fallbackDoc =
      anchor?.doc ??
      [...this.panes.values()].find((p) => p.id !== newPane.id && p.doc)?.doc ??
      null;
    if (fallbackDoc) {
      newPane.kind = 'reference';
      newPane.doc = { ...fallbackDoc, dirty: false };
      newPane.fileHistory = [fallbackDoc.thinkid];
      newPane.fileHistoryPos = 1;
    }
  }

  /** WorkingSetting Pane action: exclude all panes and clear open Working tabs (skipping if dirty). */
  clearAllPanes(): boolean {
    const dirtyPane = [...this.panes.values()].find((p) => p.kind === 'editor' && p.doc?.dirty);
    if (dirtyPane) {
      this.pendingClosePaneId = dirtyPane.id;
      this.setNotice({
        kind: 'info',
        message: `未保存のペイン（${dirtyPane.id}）があるため全除外できません。先に保存または破棄してください。`,
      });
      return false;
    }
    this.panes.clear();
    const fresh = this.createEmptyInternalPane('editor', 'Pane1');
    this.nextPaneSeq = 2;
    this.panes.set(fresh.id, fresh);
    this.layout = createSinglePaneLayout(fresh.id);
    this.focusedPaneId = fresh.id;
    this.workingTabIds = [];
    this.workingTabCursorId = '';
    this.paneMenuOpenForId = null;
    this.historyMenuOpenForId = null;
    this.focusMemory.setFocus({ panel: 'Working', subPanel: fresh.id, uiComponent: 'TextEditor' });
    this.syncAllPaneStatuses({ persistToStore: true });
    this.setNotice({ kind: 'ok', message: 'すべてのペインを除外しました。' });
    return true;
  }

  /** WorkingSetting Pane action: exclude all panes and Working tabs whose Think is not in the currently loaded Seeds Project. */
  closePanesNotInSeedsBundle(): number {
    const seedsId = this.store.getString('SeedsPanel.Project.ID');
    if (!seedsId || seedsId === 'none') {
      this.setNotice({ kind: 'info', message: 'SeedsにProjectが選択されていません。' });
      return 0;
    }
    const allowed = new Set(this.getPanelPopulation('Seeds').map((t) => t.thinkid));
    allowed.add(seedsId);
    const candidates = this.getOrderedPaneIds().filter((id) => {
      const p = this.panes.get(id);
      if (!p) return false;
      if (p.kind === 'editor' && p.doc?.dirty) return false;
      const tid = p.doc?.thinkid;
      if (this.panes.size <= 1 && !tid && !p.htmlPath) return false;
      return !tid || !allowed.has(tid);
    });
    let closed = 0;
    for (const id of candidates) {
      const res = this.performClosePane(id);
      if (res.closed) closed += 1;
    }
    const prevTabCount = this.workingTabIds.length;
    this.workingTabIds = this.workingTabIds.filter((tid) => allowed.has(tid));
    if (this.workingTabCursorId && !allowed.has(this.workingTabCursorId)) {
      this.workingTabCursorId = this.workingTabIds[0] ?? '';
    }
    if (this.workingTabIds.length !== prevTabCount) {
      this.emit();
    }
    this.setNotice({
      kind: 'ok',
      message: `Project外のファイルを ${closed} 件除外しました。`,
    });
    return closed;
  }

  /** WorkingSetting Pane action: equalize horizontal (`width`) or vertical (`height`) pane ratios. */
  equalizePanes(axis: 'width' | 'height'): void {
    const orientation = axis === 'width' ? 'horizontal' : 'vertical';
    const nextLayout = equalizePaneLayout(this.layout, orientation);
    const json = serializePaneLayout(nextLayout);
    this.executeExpression(`set WorkingPanel.Panes.Layout ${JSON.stringify(json)}`);
  }

  // ── StyleSpec Status Updater (WorkingSetting Pane/TextEditor Colors) ──

  updateStyleStatus(
    statusId: string,
    patch: {
      foreground?: string | null;
      background?: string | null;
      setAttr?: { attr: StyleAttribute; enabled: boolean };
    },
  ): void {
    const current = this.store.get(statusId) as StyleSpec;
    const fg =
      patch.foreground === undefined
        ? current.foreground
        : patch.foreground === null
          ? undefined
          : patch.foreground;
    const bg =
      patch.background === undefined
        ? current.background
        : patch.background === null
          ? undefined
          : patch.background;
    const attrs = new Set<StyleAttribute>(current.attributes);
    if (patch.setAttr) {
      if (patch.setAttr.enabled) attrs.add(patch.setAttr.attr);
      else attrs.delete(patch.setAttr.attr);
    }
    const nextSpec = createStyleSpec({
      foreground: fg,
      background: bg,
      attributes: [...attrs],
    });
    const formatted = formatStyleSpec(nextSpec);
    this.executeExpression(`set ${statusId} ${JSON.stringify(formatted)}`);
  }

  // ── TextEditor Config Memo Load / Reset / Save (`TextEditor.Config.*`) ──

  private configMemoTitle(target: ConfigTarget): string {
    switch (target) {
      case 'keyBinding':
        return 'ThinktankKeyBinding';
      case 'colorBinding':
        return 'ThinktankColorBinding';
      case 'searchTag':
        return 'ThinktankSearchTag';
      case 'dictionary':
        return 'ThinktankDictionary';
    }
  }

  private configTargetLabel(target: ConfigTarget): string {
    switch (target) {
      case 'keyBinding':
        return 'キー設定';
      case 'colorBinding':
        return '色設定';
      case 'searchTag':
        return 'タグ設定';
      case 'dictionary':
        return '辞書';
    }
  }

  private async upsertNamedMemo(title: string, body: string): Promise<{ thinkid: string; created: boolean }> {
    const existing = this.thinks.find((t) => t.title.trim().toLowerCase() === title.toLowerCase());
    const now = new Date();
    const nowIso = now.toISOString();
    if (existing) {
      const prev = await this.readParsedThink(existing.thinkid);
      const md = serializeMdRecord({
        thinkid: existing.thinkid,
        category: prev?.category || 'memo',
        title: prev?.title || title,
        keywords: prev?.keywords || null,
        relatedIds: prev?.relatedIds || null,
        createdAt: prev?.createdAt || existing.createdAt || nowIso,
        updatedAt: nowIso,
        body,
      });
      const saved = await this.host.writeThink(existing.thinkid, md, true);
      this.upsertThinkInList(
        {
          thinkid: existing.thinkid,
          category: prev?.category || 'memo',
          title: prev?.title || title,
          keywords: prev?.keywords || '',
          relatedIds: prev?.relatedIds || '',
          createdAt: prev?.createdAt || existing.createdAt || nowIso,
          updatedAt: nowIso,
          body,
          mtimeMs: saved.mtimeMs,
          dirty: false,
        },
        new TextEncoder().encode(md).byteLength,
      );
      return { thinkid: existing.thinkid, created: false };
    }

    let thinkid = generateThinkId(now);
    const existingIds = new Set(this.thinks.map((t) => t.thinkid));
    let seq = 1;
    while (existingIds.has(thinkid)) {
      thinkid = `${generateThinkId(now)}-${seq++}`;
    }
    const md = serializeMdRecord({
      thinkid,
      category: 'memo',
      title,
      keywords: 'config',
      relatedIds: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      body,
    });
    const saved = await this.host.writeThink(thinkid, md, false);
    this.upsertThinkInList(
      {
        thinkid,
        category: 'memo',
        title,
        keywords: 'config',
        relatedIds: '',
        createdAt: nowIso,
        updatedAt: nowIso,
        body,
        mtimeMs: saved.mtimeMs,
        dirty: false,
      },
      new TextEncoder().encode(md).byteLength,
    );
    return { thinkid, created: true };
  }

  resetConfigTarget(target: ConfigTarget): { ok: true; target: ConfigTarget } {
    const label = this.configTargetLabel(target);
    this.runBatched(() => {
      if (target === 'keyBinding') {
        if (this.defaultKeyBindingsText) {
          this.loadKeyBindingsTable(this.defaultKeyBindingsText);
        } else {
          this.bindings = [];
          this.bindingErrors = [];
          this.bindingsVersion += 1;
        }
      } else if (target === 'colorBinding') {
        const styleDefs = [...COLOR_STYLE_STATUS_DEFINITIONS, ...BORDER_SCROLLBAR_STATUS_DEFINITIONS];
        for (const def of styleDefs) {
          this.store.set(def.id, def.default);
        }
      } else if (target === 'searchTag') {
        this.searchTags = [...DEFAULT_SEARCH_TAGS];
      } else if (target === 'dictionary') {
        this.dictionaryEntries = [];
      }
      this.setNotice({
        kind: 'ok',
        message: `${label}を既定値に戻しました。`,
        expression: `TextEditor.Config.Reset target=${target}`,
      });
    });
    return { ok: true, target };
  }

  async loadConfigMemo(target: ConfigTarget): Promise<{ ok: boolean; message: string; appliedCount: number }> {
    const memoTitle = this.configMemoTitle(target);
    const label = this.configTargetLabel(target);
    const found = this.thinks.find((t) => t.title.trim().toLowerCase() === memoTitle.toLowerCase());
    if (!found) {
      const msg = `[未検出] 「${memoTitle}」という名前のメモが見つかりません`;
      this.setNotice({ kind: 'info', message: msg, expression: `TextEditor.Config.Load target=${target}` });
      return { ok: false, message: msg, appliedCount: 0 };
    }
    const doc = await this.readParsedThink(found.thinkid);
    if (!doc) {
      const msg = `[読込失敗] 「${memoTitle}」を読み込めませんでした`;
      this.setNotice({ kind: 'error', message: msg, expression: `TextEditor.Config.Load target=${target}` });
      return { ok: false, message: msg, appliedCount: 0 };
    }

    if (target === 'keyBinding') {
      const baseBindings = this.defaultKeyBindingsText
        ? [...parseKeyBindingsTable(this.defaultKeyBindingsText, this.registry).bindings]
        : [];
      const custom = parseKeyBindingsTable(doc.body, this.registry);
      // Merge: custom rows override same focus+mode+key or append cleanly
      const keyOf = (b: KeyBinding) =>
        `${b.focus.panel}|${b.focus.subPanel}|${b.focus.uiComponent}|${b.keySpec.mode}|${b.keySpec.key}`;
      const mergedMap = new Map<string, KeyBinding>();
      for (const b of baseBindings) mergedMap.set(keyOf(b), b);
      for (const b of custom.bindings) mergedMap.set(keyOf(b), b);
      this.bindings = [...mergedMap.values()];
      this.bindingErrors = [...custom.errors];
      this.bindingsVersion += 1;
      const msg =
        custom.errors.length > 0
          ? `${label}を「${memoTitle}」から読み込みました（${custom.bindings.length}件適用 / ${custom.errors.length}件エラー）`
          : `${label}を「${memoTitle}」から読み込みました（${custom.bindings.length}件適用）`;
      this.setNotice({ kind: custom.errors.length > 0 ? 'info' : 'ok', message: msg });
      return { ok: true, message: msg, appliedCount: custom.bindings.length };
    }

    if (target === 'colorBinding') {
      // Reset to defaults first so removed entries revert cleanly
      for (const def of COLOR_STYLE_STATUS_DEFINITIONS) {
        this.store.set(def.id, def.default);
      }
      const hasNewHeader = doc.body
        .split(/\r?\n/)
        .some((l) => l.trim().startsWith('>'));
      let applied = 0;
      if (hasNewHeader) {
        const parsed = parseColorBindingTable(doc.body);
        for (const entry of parsed.entries) {
          const def = this.registry.getStatus(entry.statusId);
          if (def?.type === 'style') {
            this.store.set(entry.statusId, entry.style);
            applied += 1;
          }
        }
      } else {
        const legacy = convertLegacyColorCsv(doc.body);
        for (const entry of legacy.entries) {
          const def = this.registry.getStatus(entry.psccStatusId);
          if (def?.type === 'style') {
            this.store.set(entry.psccStatusId, entry.style);
            applied += 1;
          }
        }
      }
      const msg = `${label}を「${memoTitle}」から読み込みました（${applied}件適用）`;
      this.setNotice({ kind: 'ok', message: msg });
      return { ok: true, message: msg, appliedCount: applied };
    }

    if (target === 'searchTag') {
      const rows = parseSearchTagContent(doc.body);
      const map = new Map<string, SearchTagEntry>(DEFAULT_SEARCH_TAGS.map((e) => [e.id.toLowerCase(), e]));
      for (const row of rows) {
        map.set(row.id.toLowerCase(), row);
      }
      this.searchTags = [...map.values()];
      const msg = `${label}を「${memoTitle}」から読み込みました（${rows.length}件適用）`;
      this.setNotice({ kind: 'ok', message: msg });
      return { ok: true, message: msg, appliedCount: rows.length };
    }

    // dictionary
    const words = doc.body
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#') && !l.startsWith(';'));
    this.dictionaryEntries = words;
    const msg = `${label}を「${memoTitle}」から読み込みました（${words.length}語）`;
    this.setNotice({ kind: 'ok', message: msg });
    return { ok: true, message: msg, appliedCount: words.length };
  }

  async saveConfigMemo(target: ConfigTarget): Promise<{ ok: boolean; thinkid?: string; created?: boolean; message: string }> {
    if (!this.vault || this.vault.isReadOnly) {
      const msg = '書き込み可能なVaultが開かれていません。';
      this.setNotice({ kind: 'error', message: msg });
      return { ok: false, message: msg };
    }
    const memoTitle = this.configMemoTitle(target);
    const label = this.configTargetLabel(target);
    let body: string;
    if (target === 'keyBinding') {
      body = serializeKeyBindingsTable(this.bindings);
    } else if (target === 'colorBinding') {
      const entries: StyleBindingEntry[] = COLOR_STYLE_STATUS_DEFINITIONS.map((def) => ({
        statusId: def.id,
        style: this.store.get(def.id) as StyleSpec,
      }));
      body = serializeColorBindingTable(entries);
    } else if (target === 'searchTag') {
      body = serializeSearchTagContent(this.searchTags);
    } else {
      body = ['# ThinktankDictionary', ...this.dictionaryEntries, ''].join('\n');
    }
    const saved = await this.upsertNamedMemo(memoTitle, body);
    const msg = saved.created
      ? `${label}を新規メモ「${memoTitle}」へ書き出しました (${saved.thinkid})`
      : `${label}をメモ「${memoTitle}」へ書き戻しました (${saved.thinkid})`;
    this.setNotice({ kind: 'ok', message: msg });
    return { ok: true, thinkid: saved.thinkid, created: saved.created, message: msg };
  }

  // ── Config Section Focus / Toggle Helpers (`FocusedPanel.Config.*`) ──

  registerConfigSections(subPanel: string, sectionIds: readonly string[]): void {
    this.configSectionRegistry.set(subPanel, [...sectionIds]);
  }

  private getSectionsForConfigSubPanel(subPanel: string): string[] {
    const registered = this.configSectionRegistry.get(subPanel);
    if (registered && registered.length > 0) return registered;
    if (subPanel === 'PanesConfig') return ['actions'];
    if (subPanel === 'TextEditorConfig') {
      return ['configMemo', 'display', 'baseColors', 'commentColors', 'bulletColors', 'headingColors', 'indentColors', 'highlightColors'];
    }
    if (subPanel === 'SeedsConfig') return ['basic', 'members', 'meta'];
    if (subPanel === 'ThinktankConfig') return ['vault', 'cli', 'panelAi', 'display'];
    return [];
  }

  getConfigSectionState(subPanel: string, sectionId: string, defaultOpen = true): boolean {
    const key = `${subPanel}:${sectionId}`;
    return this.configSectionOpen[key] ?? defaultOpen;
  }

  toggleConfigSection(
    subPanel: string,
    sectionId: string,
    defaultOpen = true,
    options?: { all?: boolean },
  ): boolean {
    const key = `${subPanel}:${sectionId}`;
    const cur = this.configSectionOpen[key] ?? defaultOpen;
    const next = !cur;
    if (options?.all) {
      const sections = new Set(this.getSectionsForConfigSubPanel(subPanel));
      sections.add(sectionId);
      const updated: Record<string, boolean> = { ...this.configSectionOpen };
      for (const id of sections) {
        updated[`${subPanel}:${id}`] = next;
      }
      this.configSectionOpen = updated;
    } else {
      this.configSectionOpen = { ...this.configSectionOpen, [key]: next };
    }
    this.emit();
    return next;
  }

  // ── Panel Color Preset Helpers (`Thinktank>設定>パネル表示>パネル色`) ──

  private getCurrentPanelColorsFromStore(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const row of PANEL_COLOR_ROWS) {
      const spec = this.store.get(row.statusId) as StyleSpec | undefined;
      out[row.statusId] = colorToHexInput(spec?.foreground, PANEL_COLOR_PRESETS[0].colors[row.statusId] ?? '#1d618f');
    }
    return out;
  }

  private persistPanelColorStateToLocalStorage(): void {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem('pscc:panelColorPresetId', this.panelColorPresetId);
      localStorage.setItem('pscc:panelColorUserColors', JSON.stringify(this.userPanelColors));
    } catch {
      // ignore storage errors in restricted environments
    }
  }

  private syncPanelColorPresetFromStore(): void {
    const current = this.getCurrentPanelColorsFromStore();
    let storedPreset: PanelColorPresetId | null = null;
    try {
      if (typeof localStorage !== 'undefined') {
        const rawUser = localStorage.getItem('pscc:panelColorUserColors');
        if (rawUser) {
          const parsed = JSON.parse(rawUser) as Record<string, unknown>;
          const merged = getDefaultPanelColors();
          for (const row of PANEL_COLOR_ROWS) {
            const val = parsed[row.statusId];
            if (typeof val === 'string' && /^#[0-9a-f]{6}$/i.test(val)) {
              merged[row.statusId] = val.toLowerCase();
            }
          }
          this.userPanelColors = merged;
        }
        const rawPreset = localStorage.getItem('pscc:panelColorPresetId');
        if (
          rawPreset === 'default' ||
          rawPreset === 'ocean' ||
          rawPreset === 'forest' ||
          rawPreset === 'warm' ||
          rawPreset === 'user'
        ) {
          storedPreset = rawPreset;
        }
      }
    } catch {
      // ignore storage errors
    }

    const matched = matchPanelColorPresetId(current);
    if (matched === USER_PANEL_COLOR_PRESET_ID) {
      this.panelColorPresetId = USER_PANEL_COLOR_PRESET_ID;
      this.userPanelColors = { ...current };
    } else if (storedPreset === USER_PANEL_COLOR_PRESET_ID) {
      this.panelColorPresetId = USER_PANEL_COLOR_PRESET_ID;
    } else {
      this.panelColorPresetId = matched;
    }
  }

  selectPanelColorPreset(presetId: PanelColorPresetId): void {
    this.panelColorPresetId = presetId;
    const colors =
      presetId === USER_PANEL_COLOR_PRESET_ID
        ? this.userPanelColors
        : (PANEL_COLOR_PRESETS.find((p) => p.id === presetId)?.colors ?? PANEL_COLOR_PRESETS[0].colors);
    this.runBatched(() => {
      for (const row of PANEL_COLOR_ROWS) {
        const hex = colors[row.statusId];
        if (hex) {
          this.updateStyleStatus(row.statusId, { foreground: hex });
        }
      }
    });
    this.persistPanelColorStateToLocalStorage();
    this.emit();
  }

  updateUserPanelColor(statusId: string, hex: string): boolean {
    if (this.panelColorPresetId !== USER_PANEL_COLOR_PRESET_ID) {
      return false;
    }
    this.userPanelColors = { ...this.userPanelColors, [statusId]: hex };
    this.updateStyleStatus(statusId, { foreground: hex });
    this.persistPanelColorStateToLocalStorage();
    return true;
  }

  // ── ToolBar 7-Mode Helpers (Command, Status, Search, Highlighter, KeyAction) ──

  listCommandCandidates(query: string): CommandCandidate[] {
    const q = query.trim().toLowerCase();
    const out: CommandCandidate[] = [];

    for (const action of this.registry.listActions()) {
      const argHint = action.args
        ? Object.entries(action.args)
            .map(([k, spec]) =>
              spec.candidates ? `${k}=${spec.candidates.join('|')}` : `${k}=<value>`,
            )
            .join(' ')
        : '';
      const hay = `${action.id} ${action.title} ${action.description}`.toLowerCase();
      if (!q || hay.includes(q)) {
        out.push({
          id: action.id,
          description: `${action.title} — ${action.description}`,
          kind: 'action',
          usageHint: argHint ? `${action.id} ${argHint}` : action.id,
        });
      }
    }

    for (const status of this.registry.listStatuses()) {
      if (!status.writable) continue;
      const verbs: string[] = [];
      if (status.type === 'boolean') verbs.push(`toggle ${status.id}`);
      else if (status.type === 'enum') verbs.push(`cycle ${status.id} next`, `set ${status.id}`);
      else if (status.type === 'number') verbs.push(`step ${status.id} +1`, `set ${status.id}`);
      else verbs.push(`set ${status.id}`);

      const primary = verbs[0];
      const hay = `${primary} ${status.id} ${status.title}`.toLowerCase();
      if (!q || hay.includes(q)) {
        out.push({
          id: primary,
          description: `${status.title} (${status.type})`,
          kind: 'status',
          usageHint: verbs.join(' / '),
        });
      }
    }

    return out.slice(0, 40);
  }

  executeToolBarCommand(rawText?: string) {
    const text = (rawText ?? this.store.getString('ToolBar.CommandMode.Text')).trim();
    if (!text) {
      return { ok: false as const, unimplemented: false, error: 'コマンドが空です。' };
    }
    if (rawText !== undefined) {
      this.store.set('ToolBar.CommandMode.Text', text);
    }
    return this.executeExpression(text, { key: 'Command' });
  }

  addHighlighterHistory(text: string): void {
    const trimmed = text.trim();
    if (!trimmed) return;
    this.highlighterHistory = [trimmed, ...this.highlighterHistory.filter((h) => h !== trimmed)].slice(0, 20);
    this.emit();
  }

  selectSearchSite(siteId: string, runSearchIfText = false): void {
    this.executeExpression(`set ToolBar.SearchMode.Text.SearchID ${JSON.stringify(siteId)}`);
    this.searchMenuOpen = false;
    if (runSearchIfText && this.store.getString('ToolBar.SearchMode.Text').trim()) {
      this.executeExpression('ToolBar.Text.Search mode=search');
    } else {
      this.emit();
    }
  }

  setSearchMenuOpen(open: boolean): void {
    if (this.searchMenuOpen === open) return;
    this.searchMenuOpen = open;
    this.emit();
  }

  getStatusDisplayLine(csv?: string): string {
    const raw = csv ?? this.store.getString('ToolBar.StatusMode.Text');
    const keys = raw
      .split(',')
      .map((k) => k.trim())
      .filter(Boolean);
    if (keys.length === 0) return 'No status items configured';
    return keys
      .map((key) => {
        if (!this.registry.hasStatus(key)) return `${key}:[未定義]`;
        return `${key}:[${formatStatusDisplayValue(this.store.get(key))}]`;
      })
      .join(' ');
  }

  recordMouseTelemetry(label: string): void {
    this.keyActionState = { ...this.keyActionState, mouse: label };
    if (this.store.getString('ToolBar.Mode.Name') === 'KeyAction') {
      this.emit();
    }
  }

  /** Drop a Think row onto a Working pane or outer Working area (routes through `WorkingPanel.DroppedFile.Act`). */
  dropThinkOnPane(
    thinkid: string,
    targetPaneId?: string,
    opts: {
      mode?: 'load' | 'insert';
      placement?: 'replace' | 'left' | 'right' | 'top' | 'bottom';
      strategy?: 'replace' | 'split' | 'add';
      insertOffset?: number;
    } = {},
  ): void {
    this.pendingThinkDrop = {
      thinkid,
      targetPaneId,
      placement: opts.placement ?? 'replace',
      strategy: opts.strategy,
      insertOffset: opts.insertOffset,
    };
    const mode = opts.mode ?? 'load';
    this.executeExpression(`WorkingPanel.DroppedFile.Act mode=${mode}`);
  }

  /** Drop a Think row onto a FilterPanel / SearchBar field (`title` | `createdDate` | `updatedDate` | `content`). */
  dropThinkOnFilterField(panel: ThinkListPanelId, field: ThinkDropField, thinkid: string): string {
    const item = this.thinks.find((t) => t.thinkid === thinkid);
    if (!item) return '';
    const value = thinkDropValueForField(field, {
      thinkid: item.thinkid,
      title: item.title,
      updatedAt: item.updatedAt,
      category: item.category,
    });
    if (!value) return '';
    const fieldMap: Record<ThinkDropField, 'TitleText' | 'CreatedDate' | 'UpdatedDate' | 'ContentText'> = {
      title: 'TitleText',
      createdDate: 'CreatedDate',
      updatedDate: 'UpdatedDate',
      content: 'ContentText',
    };
    this.setListFilterText(panel, fieldMap[field], value);
    if (field === 'title') this.commitTitleHistory(panel, value);
    if (field === 'createdDate' && this.store.getString(`${listStatusPrefix(panel)}.Filter.CreatedRange`).startsWith('@')) {
      this.setListFilterText(panel, 'CreatedRange', '');
    }
    if (field === 'updatedDate' && this.store.getString(`${listStatusPrefix(panel)}.Filter.UpdatedRange`).startsWith('@')) {
      this.setListFilterText(panel, 'UpdatedRange', '');
    }
    return value;
  }

  /**
   * Drop a Think row onto Thinktank/Seeds project area (matching original `SeedsPanel.tsx`):
   * - Single project drop (not part of a multi-check drag) -> loads that project as active Bundle.
   * - Multi-check drag OR non-project drop -> adds to loaded project (`# 対象` if unowned, `# 参照` if owned by another project, or forced via `forceSection`).
   */
  async dropThinkOnProjectPanel(
    panel: ThinkListPanelId,
    thinkid: string,
    opts: { forceSection?: 'auto' | 'target' | 'reference' } = {},
  ): Promise<boolean> {
    const item = this.thinks.find((t) => t.thinkid === thinkid);
    if (!item) return false;

    const checkedIds = this.getCheckedIds();
    const isMultipleDrag = checkedIds.length > 0 && checkedIds.includes(thinkid);

    if (!isMultipleDrag && item.category === 'project' && opts.forceSection !== 'reference') {
      const loaded = await this.loadProject(panel, thinkid);
      return Boolean(loaded);
    }

    const idsToAdd = isMultipleDrag ? checkedIds : [thinkid];
    const res = await this.addFilesToProject(panel, idsToAdd, {
      forceSection: opts.forceSection ?? 'auto',
    });
    return res.ok;
  }

  /** Drop an external URL / file path into an editor pane (routes through `TextEditor.DropInsert`). */
  dropExternalLinkInPane(
    targetPaneId: string,
    target: string,
    opts: { title?: string; mode?: 'link' | 'tag' | 'menu'; insertOffset?: number } = {},
  ): void {
    this.pendingExternalDrop = {
      target,
      title: opts.title,
      targetPaneId,
      insertOffset: opts.insertOffset,
    };
    this.executeExpression(`TextEditor.DropInsert mode=${opts.mode ?? 'link'}`);
  }

  /**
   * Resolve an external URL / OS local file drop against `LocalFileDrag` / `Alt+LocalFileDrag`
   * in the KeyBindings table (matching canonical `TTShortcutManager.resolveDragAction('LocalFileDrag', e)`).
   */
  handleExternalDropInPane(
    targetPaneId: string,
    targets: readonly string[],
    mods: ModifierInputLike = {},
    opts: { insertOffset?: number; title?: string } = {},
  ): boolean {
    const cleanTargets = targets.map((t) => t.trim()).filter(Boolean);
    if (cleanTargets.length === 0) return false;
    if (targetPaneId.startsWith('Project:')) {
      const panel = targetPaneId === 'Project:Seeds' ? 'Seeds' : 'Thinktank';
      this.focusMemory.setFocus({ panel, subPanel: 'Project', uiComponent: 'TextEditor' });
    } else if (this.panes.has(targetPaneId)) {
      this.focusPaneById(targetPaneId, { syncDomFocus: false });
    }
    const focus = this.focusMemory.getCurrentFocus();
    const exMode = this.store.getString('Application.Status.ExMode');
    const dragKey = normalizeDragInput('LocalFileDrag', mods);
    const candidates = matchKeyBindings(
      this.bindings,
      focus,
      exMode,
      dragKey,
      this.exModeModKey || 'alt',
    );
    const expr = candidates[0]?.expression.raw ?? (mods.altKey ? 'TextEditor.DropInsert mode=tag' : 'TextEditor.DropInsert mode=menu');
    this.pendingExternalDrop = {
      target: cleanTargets[0],
      title: opts.title,
      targetPaneId,
      insertOffset: opts.insertOffset,
    };
    const res = this.executeExpression(expr, { key: candidates[0]?.keySpec.raw ?? dragKey });
    return res.ok;
  }

  /** Open any external URL in the user's external browser (never inside an in-app preview). */
  async openExternalLink(url: string): Promise<void> {
    const trimmed = url.trim();
    if (!trimmed) return;
    try {
      await this.host.openExternal(trimmed);
      this.setNotice({ kind: 'info', message: `外部ブラウザで開きました: ${trimmed}` });
    } catch (err) {
      this.setNotice({
        kind: 'error',
        message: `外部リンクを開けませんでした: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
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

    this.runBatched(() => {
      // Conflict guard: if this pane is an editor and another editor pane already has this Think open,
      // demote this pane to reference (read-only) so the canonical .md cannot be corrupted.
      let conflictDemoted = false;
      if (pane.kind === 'editor') {
        const conflict = this.findOtherEditorPaneForThink(thinkid, pane.id);
        if (conflict) {
          conflictDemoted = true;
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
      pane.selectionVersion += 1;
      pane.showMetadata = false;
      pane.rawMetadataText = null;
      pane.foldedLines = new Set();
      pane.undoState = createEmptyUndoState();
      this.paneMenuOpenForId = null;
      this.historyMenuOpenForId = null;

      // Enforce canonical per-ContentType allowed display modes (e.g. project -> Texteditor only,
      // html -> Texteditor/Html, table -> Texteditor/Datagrid, chat -> Texteditor/Chat, memo -> Texteditor/Markdown).
      const allowed = getAllowedModesForPane(pane);
      if (conflictDemoted) {
        const readOnlyMode = allowed.find((m) => m !== 'Texteditor');
        if (readOnlyMode) {
          pane.displayMode = readOnlyMode;
          pane.kind = paneKindFromDisplayMode(readOnlyMode);
        } else {
          // e.g. project only allows Texteditor, keep reference kind to prevent dual edits
          pane.displayMode = allowed[0];
        }
      } else if (!allowed.includes(pane.displayMode)) {
        const nextMode =
          pane.kind === 'reference'
            ? (allowed.find((m) => m !== 'Texteditor') ?? allowed[0])
            : allowed[0];
        pane.displayMode = nextMode;
        pane.kind = paneKindFromDisplayMode(nextMode);
      }

      if (pane.kind === 'html') {
        pane.htmlSource = 'think';
        const extracted = extractHtmlFromThinkBody(loaded.body);
        pane.htmlRaw = extracted.html;
        pane.htmlPrepared = prepareSafeHtmlDocument(extracted.html, { title: loaded.title });
      }

      this.ensureWorkingTab(thinkid);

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
          uiComponent: paneUiComponent(pane),
        });
      }

      this.syncAllPaneStatuses({ persistToStore: true });
      this.emit();
    });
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
      this.runBatched(() => {
        pane.kind = 'html';
        pane.displayMode = 'Html';
        pane.htmlSource = 'file';
        pane.htmlPath = raw.path;
        pane.htmlRaw = raw.html;
        pane.htmlPrepared = prepareSafeHtmlDocument(raw.html, { title: raw.path });
        this.paneMenuOpenForId = null;
        this.historyMenuOpenForId = null;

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
      });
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

    this.runBatched(() => {
      pane.kind = 'html';
      pane.displayMode = 'Html';
      pane.htmlSource = 'think';
      pane.doc = loaded;
      const extracted = extractHtmlFromThinkBody(loaded.body);
      pane.htmlRaw = extracted.html;
      pane.htmlPrepared = prepareSafeHtmlDocument(extracted.html, { title: loaded.title });
      this.ensureWorkingTab(thinkid);
      this.paneMenuOpenForId = null;
      this.historyMenuOpenForId = null;

      if (this.focusMemory.getCurrentFocus().panel === 'Working' && this.focusedPaneId === pane.id) {
        this.focusMemory.setFocus({ panel: 'Working', subPanel: pane.id, uiComponent: 'Html' });
      }
      this.syncAllPaneStatuses({ persistToStore: true });
      this.emit();
    });
    return pane.htmlPrepared;
  }

  /**
   * Resolve the category for a new Think created from a ThinkList panel:
   * 1. If the panel's ContentType filter has exactly 1 type selected -> that type.
   * 2. Else if a file is focused (list cursor item first, otherwise focused Working pane) -> that file's category.
   * 3. Otherwise -> `'memo'`.
   */
  resolveNewThinkCategoryForList(panel: ThinkListPanelId): string {
    const prefix = listStatusPrefix(panel);
    const contentTypes = parseContentTypesCsv(this.store.getString(`${prefix}.Filter.ContentTypes`));
    if (contentTypes.size === 1) {
      const [onlyType] = contentTypes;
      if (onlyType) return onlyType;
    }
    const cursorId = this.store.getString(`${prefix}.Filter.CursorPosID`);
    if (cursorId) {
      const cursorItem = this.thinks.find((t) => t.thinkid === cursorId);
      if (cursorItem?.category) return cursorItem.category;
    }
    const focusedPaneCat = this.getFocusedPaneInternal()?.doc?.category;
    if (focusedPaneCat) return focusedPaneCat;
    return 'memo';
  }

  async createNewThinkForList(panel: ThinkListPanelId, initialTitle?: string): Promise<OpenThinkDoc | null> {
    const category = this.resolveNewThinkCategoryForList(panel);
    return this.createNewThink(initialTitle, { category });
  }

  async createNewThink(
    initialTitle = '新しいThink',
    opts: { category?: string } = {},
  ): Promise<OpenThinkDoc | null> {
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

    const category = normalizeCategory(opts.category?.trim().toLowerCase() || 'memo');
    const body =
      category === 'project'
        ? createProjectTemplateBody({ title: initialTitle })
        : category === 'tool'
          ? `${initialTitle}\n\n# Name\n${initialTitle}\n\n# 手順\n`
          : category === 'links'
            ? `${initialTitle}\n\n# Link\n\n# メモ\n`
            : category === 'table'
              ? `${initialTitle}\n> 列1, 列2\n`
              : category === 'page'
                ? `${initialTitle}\n\n\`\`\`html\n<section>\n  <h1>${initialTitle}</h1>\n</section>\n\`\`\`\n`
                : category === 'chat'
                  ? `${initialTitle}\n\n## \n`
                  : `${initialTitle}\n\n`;
    const md = serializeMdRecord({
      thinkid,
      category,
      title: initialTitle,
      keywords: null,
      relatedIds: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      body,
    });

    const saved = await this.host.writeThink(thinkid, md, false);
    this.upsertThinkInList(
      {
        thinkid,
        category,
        title: initialTitle,
        keywords: '',
        relatedIds: '',
        createdAt: nowIso,
        updatedAt: nowIso,
        body,
        mtimeMs: saved.mtimeMs,
        dirty: false,
      },
      new TextEncoder().encode(md).byteLength,
    );
    const doc = await this.openThinkInEditor(thinkid);
    this.setNotice({ kind: 'ok', message: `新規Think(${category})を作成しました: ${thinkid}` });
    return doc;
  }

  /** Edit a specific editor pane's Think document. */
  setPaneMetadataMode(paneId: string, enabled: boolean): boolean {
    const pane = this.panes.get(paneId);
    if (!pane || !pane.doc) return false;
    this.focusPaneById(paneId, { syncDomFocus: false });
    if (pane.displayMode !== 'Texteditor') {
      const conv = this.tryConvertPaneDisplayMode(pane, 'Texteditor');
      if (!conv.ok) {
        this.setNotice({ kind: 'error', message: conv.reason });
        return false;
      }
      this.syncAllPaneStatuses({ persistToStore: true });
    }
    if (enabled) {
      pane.showMetadata = true;
      pane.rawMetadataText = serializeMdRecord({
        thinkid: pane.doc.thinkid,
        category: pane.doc.category,
        title: pane.doc.title,
        keywords: pane.doc.keywords || null,
        relatedIds: pane.doc.relatedIds || null,
        projectIds: pane.doc.projectIds || null,
        parentId: pane.doc.parentId || null,
        createdAt: pane.doc.createdAt,
        updatedAt: pane.doc.updatedAt,
        body: pane.doc.body,
      });
    } else {
      pane.showMetadata = false;
      pane.rawMetadataText = null;
    }
    pane.caretPos = 0;
    pane.selectionEnd = 0;
    pane.selectionVersion += 1;
    this.emit();
    return true;
  }

  togglePaneMetadataMode(paneId: string): boolean {
    const pane = this.panes.get(paneId);
    if (!pane || !pane.doc) return false;
    const nextEnabled = pane.displayMode !== 'Texteditor' ? true : !pane.showMetadata;
    return this.setPaneMetadataMode(paneId, nextEnabled);
  }

  editPaneRawMetadata(
    paneId: string,
    rawText: string,
    caretPos?: number,
    selectionEnd?: number,
  ): void {
    const pane = this.panes.get(paneId);
    if (!pane || pane.kind !== 'editor' || !pane.doc || this.vault?.isReadOnly) return;
    pane.rawMetadataText = rawText;
    const parsed = parseMdRecord(rawText, pane.doc.thinkid);
    if (parsed.hasFrontmatter) {
      pane.doc = {
        ...pane.doc,
        category: parsed.category,
        title: parsed.title,
        keywords: parsed.keywords ?? '',
        relatedIds: parsed.relatedIds ?? '',
        projectIds: parsed.projectIds ?? '',
        parentId: parsed.parentId ?? '',
        createdAt: parsed.createdAt || pane.doc.createdAt,
        updatedAt: parsed.updatedAt || pane.doc.updatedAt,
        body: parsed.body.replace(/\r\n/g, '\n'),
        dirty: true,
      };
    } else {
      pane.doc = {
        ...pane.doc,
        body: rawText.replace(/\r\n/g, '\n'),
        dirty: true,
      };
    }
    if (caretPos !== undefined) {
      pane.caretPos = clampPos(rawText, caretPos);
      pane.selectionEnd = clampPos(rawText, selectionEnd ?? caretPos);
      if (pane.id === this.focusedPaneId) {
        this.store.setInternal('TextEditor.CurrentEditor.CursorPos', pane.caretPos);
      }
    }
    this.schedulePaneAutoSave(paneId);
    this.emit();
  }

  editPaneThink(
    paneId: string,
    patch: { title?: string; body?: string; keywords?: string; category?: string; caretPos?: number; selectionEnd?: number },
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
    if (patch.caretPos !== undefined) {
      pane.caretPos = clampPos(pane.doc.body, patch.caretPos);
      pane.selectionEnd = clampPos(pane.doc.body, patch.selectionEnd ?? patch.caretPos);
      if (pane.id === this.focusedPaneId) {
        this.store.setInternal('TextEditor.CurrentEditor.CursorPos', pane.caretPos);
      }
    }
    this.schedulePaneAutoSave(paneId);
    this.emit();
  }

  private cancelPaneAutoSave(paneId: string): void {
    const existing = this.paneAutoSaveTimers.get(paneId);
    if (existing) {
      clearTimeout(existing);
      this.paneAutoSaveTimers.delete(paneId);
    }
  }

  private schedulePaneAutoSave(paneId: string): void {
    this.cancelPaneAutoSave(paneId);
    if (!this.vault || this.vault.isReadOnly) return;
    const timer = setTimeout(() => {
      this.paneAutoSaveTimers.delete(paneId);
      if (!this.vault || this.vault.isReadOnly) return;
      if (paneId === 'Project:Thinktank' || paneId === 'Project:Seeds') {
        const panel: ThinkListPanelId = paneId === 'Project:Seeds' ? 'Seeds' : 'Thinktank';
        if (this.projectDocs[panel]?.dirty) {
          void this.saveProjectDoc(panel);
        }
        return;
      }
      const pane = this.panes.get(paneId);
      if (!pane || pane.kind !== 'editor' || !pane.doc?.dirty) return;
      void this.savePane(paneId, { autoSave: true });
    }, this.autoSaveDelayMs);
    this.paneAutoSaveTimers.set(paneId, timer);
  }

  /** Stage 1 compatible helper: edit the focused editor pane (or first editor pane). */
  editCurrentThink(patch: { title?: string; body?: string; keywords?: string; category?: string }): void {
    const pane = this.getFocusedEditorOrFirstEditor();
    if (!pane) return;
    this.editPaneThink(pane.id, patch);
  }

  /** Resolve the `# メモ` 50-char tooltip snippet for a `links` Think by ID (cached). */
  async getLinkMemoTooltip(thinkid: string): Promise<string | null> {
    const meta = this.thinks.find((t) => t.thinkid === thinkid);
    if (!meta || meta.category !== 'links') return null;
    const parsed = await this.readParsedThink(thinkid);
    if (!parsed) return null;
    return extractLinkMemoSnippet(parsed.body, 50);
  }

  /** Save a specific editor pane's Think to local `.md` (creating pre-overwrite backup in `trash/`). */
  async savePane(paneId: string, opts: { autoSave?: boolean } = {}): Promise<boolean> {
    this.cancelPaneAutoSave(paneId);
    const pane = this.panes.get(paneId);
    if (!pane || pane.kind !== 'editor' || !pane.doc || !this.vault) return false;
    if (this.vault.isReadOnly) {
      this.setNotice({ kind: 'error', message: '閲覧専用Vaultは保存できません。' });
      return false;
    }

    const savingThinkId = pane.doc.thinkid;
    const savingTitle = pane.doc.title;
    const savingBody = pane.doc.body;
    const savingKeywords = pane.doc.keywords;
    const savingCategory = pane.doc.category;

    const nowIso = new Date().toISOString();
    const md = serializeMdRecord({
      thinkid: savingThinkId,
      category: savingCategory,
      title: savingTitle,
      keywords: savingKeywords || null,
      relatedIds: pane.doc.relatedIds || null,
      projectIds: pane.doc.projectIds || null,
      parentId: pane.doc.parentId || null,
      createdAt: pane.doc.createdAt || nowIso,
      updatedAt: nowIso,
      body: savingBody,
    });

    const saved = await this.host.writeThink(savingThinkId, md, true);
    this.runBatched(() => {
      if (!pane.doc || pane.doc.thinkid !== savingThinkId) return;
      const editedDuringSave =
        pane.doc.body !== savingBody ||
        pane.doc.title !== savingTitle ||
        pane.doc.keywords !== savingKeywords ||
        pane.doc.category !== savingCategory;

      pane.doc = {
        ...pane.doc,
        updatedAt: nowIso,
        mtimeMs: saved.mtimeMs,
        dirty: editedDuringSave,
      };
      if (editedDuringSave) {
        this.schedulePaneAutoSave(paneId);
      }

      // Sync any reference or Think-HTML panes displaying the same Think
      for (const other of this.panes.values()) {
        if (other.id === pane.id) continue;
        if (other.doc?.thinkid === savingThinkId) {
          other.doc = {
            ...pane.doc,
            title: savingTitle,
            body: savingBody,
            keywords: savingKeywords,
            category: savingCategory,
            dirty: false,
          };
          if (other.kind === 'html' && other.htmlSource === 'think') {
            const extracted = extractHtmlFromThinkBody(savingBody);
            other.htmlRaw = extracted.html;
            other.htmlPrepared = prepareSafeHtmlDocument(extracted.html, { title: savingTitle });
          }
        }
      }

      if (savingCategory === 'links') {
        const target = linkTargetOfLinkContent(savingBody);
        if (target) {
          this.linkTargetCache.set(savingThinkId, linkTargetKey(target));
        } else {
          this.linkTargetCache.delete(savingThinkId);
        }
      }

      if (savingCategory === 'project') {
        this.projectCache.set(savingThinkId, parseProjectBody(savingBody));
        this.projectMtimeCache.set(savingThinkId, saved.mtimeMs);
        this.projectCacheVersion += 1;
        for (const panelId of ['Thinktank', 'Seeds'] as const) {
          if (this.projectDocs[panelId]?.thinkid === savingThinkId) {
            this.projectDocs[panelId] = {
              ...pane.doc,
              title: savingTitle,
              body: savingBody,
              keywords: savingKeywords,
              category: savingCategory,
              dirty: false,
            };
          }
        }
      }

      this.upsertThinkInList(
        {
          ...pane.doc,
          title: savingTitle,
          body: savingBody,
          keywords: savingKeywords,
          category: savingCategory,
          dirty: false,
        },
        new TextEncoder().encode(md).byteLength,
      );
      this.setNotice({
        kind: 'ok',
        message: opts.autoSave
          ? `自動保存しました: ${savingThinkId}.md`
          : `保存しました: ${savingThinkId}.md${saved.backupFile ? `（直前版を退避: ${saved.backupFile}）` : ''}`,
      });
    });
    return true;
  }

  /** Save the currently focused editor pane (or focused AbstractView project doc). */
  async saveCurrentThink(): Promise<boolean> {
    const curFocus = this.focusMemory.getCurrentFocus();
    if ((curFocus.panel === 'Thinktank' || curFocus.panel === 'Seeds') && curFocus.subPanel === 'Project') {
      if (this.projectDocs[curFocus.panel]) {
        return this.saveProjectDoc(curFocus.panel);
      }
    }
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
    for (const panel of ['Thinktank', 'Seeds'] as const) {
      if (this.projectDocs[panel]?.dirty) {
        await this.saveProjectDoc(panel);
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

  private buildPanelListState(panel: ThinkListPanelId): PanelListState {
    const prefix = listStatusPrefix(panel);
    const icon = this.activeIconByPanel[panel];
    const projectId = this.store.getString(`${prefix}.Project.ID`);
    const rawProjectDoc = this.projectDocs[panel];
    const columnsCsv = this.store.getString(`${prefix}.Filter.Columns`);
    const sortField = this.store.getString(`${prefix}.Filter.SortField`) as SortField;
    const sortOrder = this.store.getString(`${prefix}.Filter.SortOrder`) as SortDir;
    const visibleFieldsCsv = this.store.getString(`${prefix}.Filter.VisibleFields`);
    const contentTypesCsv = this.store.getString(`${prefix}.Filter.ContentTypes`);
    const isCheckedOnly = this.store.getBoolean(`${prefix}.Filter.IsCheckedOnly`);
    const titleText = this.store.getString(`${prefix}.Filter.TitleText`);
    const contentText = this.store.getString(`${prefix}.Filter.ContentText`);
    const createdDate = this.store.getString(`${prefix}.Filter.CreatedDate`);
    const createdRange = this.store.getString(`${prefix}.Filter.CreatedRange`);
    const updatedDate = this.store.getString(`${prefix}.Filter.UpdatedDate`);
    const updatedRange = this.store.getString(`${prefix}.Filter.UpdatedRange`);
    const titleHistoryRaw = this.store.getString(`${prefix}.Filter.TitleHistory`);
    const cursorPos = this.store.getNumber(`${prefix}.Filter.CursorPos`);
    const cursorPosId = this.store.getString(`${prefix}.Filter.CursorPosID`);
    const checkedCsv = this.store.getString('Application.CheckedItem.IDs');

    const cacheKey = [
      this.thinksVersion,
      this.projectCacheVersion,
      this.collapsedVersion,
      this.bodySearchVersion,
      projectId,
      rawProjectDoc ? `${rawProjectDoc.thinkid}:${rawProjectDoc.updatedAt}:${rawProjectDoc.dirty ? 1 : 0}:${rawProjectDoc.title.length}:${rawProjectDoc.body.length}` : '',
      columnsCsv,
      sortField,
      sortOrder,
      visibleFieldsCsv,
      contentTypesCsv,
      isCheckedOnly ? '1' : '0',
      titleText,
      contentText,
      createdDate,
      createdRange,
      updatedDate,
      updatedRange,
      titleHistoryRaw,
      cursorPos,
      cursorPosId,
      checkedCsv,
      icon.group,
      icon.index,
    ].join('\u001f');

    const cached = this.cachedPanelList[panel];
    if (cached && cached.key === cacheKey) {
      return cached.state;
    }

    const display = this.getPanelDisplayRows(panel);
    const projectDoc = rawProjectDoc ? { ...rawProjectDoc } : null;
    const parsedProj =
      projectDoc
        ? parseProjectBody(projectDoc.body)
        : projectId && projectId !== 'none'
          ? this.projectCache.get(projectId)
          : undefined;
    const state: PanelListState = {
      panel,
      projectId,
      projectDoc,
      projectTargetIds: parsedProj ? [...parsedProj.targetIds] : [],
      projectReferenceIds: parsedProj ? [...parsedProj.referenceIds] : [],
      projectFilterLine: projectDoc ? extractProjectFilterLine(projectDoc.body) : '',
      population: display.population,
      filteredThinks: display.items,
      treeRows: display.treeRows,
      columns: parseListColumns(columnsCsv),
      sortField,
      sortOrder,
      visibleFields: parseFilterVisibility(visibleFieldsCsv),
      contentTypes: [...parseContentTypesCsv(contentTypesCsv)],
      isCheckedOnly,
      titleText,
      contentText,
      createdDate,
      createdRange,
      updatedDate,
      updatedRange,
      titleHistory: parseTitleHistory(titleHistoryRaw),
      cursorPos,
      cursorPosId,
      activeIconGroup: icon.group,
      activeIconIndex: icon.index,
    };
    this.cachedPanelList[panel] = { key: cacheKey, state };
    return state;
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
        displayMode: p.displayMode,
        allowedModes: getAllowedModesForPane(p),
        thinkid: p.doc?.thinkid ?? null,
        doc: p.doc ? { ...p.doc } : null,
        htmlSource: p.htmlSource,
        htmlPath: p.htmlPath,
        htmlPrepared: p.htmlPrepared,
        fileHistory: [...p.fileHistory],
        fileHistoryPos: p.fileHistoryPos,
        caretPos: p.caretPos,
        selectionEnd: p.selectionEnd,
        selectionVersion: p.selectionVersion,
        showMetadata: p.showMetadata,
        rawMetadataText: p.rawMetadataText,
        foldedLines: [...p.foldedLines].sort((a, b) => a - b),
        findWidgetMode: p.findWidgetMode,
        isFocused: p.id === this.focusedPaneId,
      });
    }

    const focusedPane = paneInfos.find((p) => p.id === this.focusedPaneId) ?? paneInfos[0] ?? null;
    const workingTabs = this.buildWorkingTabItems(paneInfos, focusedPane);
    const primaryEditor =
      (focusedPane?.kind === 'editor' ? focusedPane : paneInfos.find((p) => p.kind === 'editor')) ?? null;
    const firstReference = paneInfos.find((p) => p.kind === 'reference') ?? null;

    if (this.cachedBindingsVersion !== this.bindingsVersion) {
      this.cachedImplementedBindingsCount = this.bindings.filter((b) =>
        this.isExpressionImplemented(b.expression),
      ).length;
      this.cachedBindingsVersion = this.bindingsVersion;
    }
    const implementedBindingsCount = this.cachedImplementedBindingsCount;

    if (this.cachedStyleVersion !== this.styleVersion) {
      this.cachedDynamicThemeCss = buildDynamicThemeCss(this.store);
      this.cachedStyleVersion = this.styleVersion;
    }
    const dynamicThemeCss = this.cachedDynamicThemeCss;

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

    const panelLists: Record<ThinkListPanelId, PanelListState> = {
      Thinktank: this.buildPanelListState('Thinktank'),
      Seeds: this.buildPanelListState('Seeds'),
    };

    this.buildBundleNameMap();
    const bundleNames = this.cachedBundleNamesObj;

    const openThinkIds = [
      ...new Set(paneInfos.map((p) => p.thinkid).filter((id): id is string => Boolean(id))),
    ];
    if (this.cachedSeedsPopRef !== panelLists.Seeds.population) {
      this.cachedSeedsPopRef = panelLists.Seeds.population;
      this.cachedSeedsIncludedIds = panelLists.Seeds.population.map((t) => t.thinkid);
    }
    const seedsIncludedIds = this.cachedSeedsIncludedIds;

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
      'ThinktankPanel.Project.ID': this.store.get('ThinktankPanel.Project.ID'),
      'SeedsPanel.Area.IsOpen': this.store.get('SeedsPanel.Area.IsOpen'),
      'SeedsPanel.Area.OpenWidth': this.store.get('SeedsPanel.Area.OpenWidth'),
      'SeedsPanel.Area.UserWidth': this.store.get('SeedsPanel.Area.UserWidth'),
      'SeedsPanel.Project.ID': this.store.get('SeedsPanel.Project.ID'),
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
      'Table.CellContent.Display': this.store.get('Table.CellContent.Display'),
      'Table.CellContent.Position': this.store.get('Table.CellContent.Position'),
      'ToolBar.Mode.Name': this.store.get('ToolBar.Mode.Name'),
      'ToolBar.StatusMode.Text': this.store.get('ToolBar.StatusMode.Text'),
      'ToolBar.HighlighterMode.Text': this.store.get('ToolBar.HighlighterMode.Text'),
      'ToolBar.CommandMode.Text': this.store.get('ToolBar.CommandMode.Text'),
      'ToolBar.SearchMode.Text': this.store.get('ToolBar.SearchMode.Text'),
      'ToolBar.SearchMode.Text.SearchID': this.store.get('ToolBar.SearchMode.Text.SearchID'),
      'ToolBar.ReminderMode.Text': this.store.get('ToolBar.ReminderMode.Text'),
      'HarvestPanel.AIChat.ModelName': this.store.get('HarvestPanel.AIChat.ModelName'),
      'ThinktankPanel.AIChat.ModelName': this.store.get('ThinktankPanel.AIChat.ModelName'),
      'SeedsPanel.AIChat.ModelName': this.store.get('SeedsPanel.AIChat.ModelName'),
      'WorkingSettingPanel.AIChat.ModelName': this.store.get('WorkingSettingPanel.AIChat.ModelName'),
      'Inbox.PendingItem.Count': this.store.get('Inbox.PendingItem.Count'),
      'Sync.LocalPC.State': this.store.get('Sync.LocalPC.State'),
    };

    return {
      initialized: this.initialized,
      isLoadingThinks: this.isLoadingThinks,
      hostKind: this.host.kind,
      hello: this.hello,
      vault: this.vault,
      thinks: this.thinks,
      filteredThinks: panelLists.Thinktank.filteredThinks,
      panelLists,
      bundleNames,
      openThinkIds,
      seedsIncludedIds,
      htmlFiles: this.htmlFiles,
      filterQuery: this.filterQuery,
      editorDoc: primaryEditor?.doc ?? null,
      referenceDoc: firstReference?.doc ?? null,
      showReferencePane: paneInfos.some((p) => p.kind === 'reference'),
      panes: paneInfos,
      workingTabs,
      workingTabCursorId: this.workingTabCursorId || focusedPane?.doc?.thinkid || workingTabs[0]?.thinkid || '',
      layout: this.layout,
      focusedPaneId: this.focusedPaneId,
      focusedPane,
      maxPanes: this.store.getNumber('WorkingPanel.Panes.MaxCount'),
      pendingClosePaneId: this.pendingClosePaneId,
      paneMenuOpenForId: this.paneMenuOpenForId,
      historyMenuOpenForId: this.historyMenuOpenForId,
      activeSubComponentIndex: this.activeSubComponentIndex,
      focusVersion: this.focusVersion,
      domFocusVersion: this.domFocusVersion,
      lastCopiedTag: this.lastCopiedTag,
      focus: this.focusMemory.getCurrentFocus(),
      exMode: this.store.getString('Application.Status.ExMode'),
      exModeModKey: this.exModeModKey,
      panelDisplayMode: this.store.getString('Application.PanelDisplay.Mode'),
      zoom: this.store.getNumber('Application.Display.Zoom'),
      isThinktankPanelOpen: panels.Thinktank.isOpen,
      panels,
      toolBarMode: this.store.getString('ToolBar.Mode.Name'),
      toolBarStatusText: this.store.getString('ToolBar.StatusMode.Text'),
      toolBarCommandText: this.store.getString('ToolBar.CommandMode.Text'),
      toolBarSearchText: this.store.getString('ToolBar.SearchMode.Text'),
      toolBarSearchSiteId: this.store.getString('ToolBar.SearchMode.Text.SearchID'),
      toolBarReminderText: this.store.getString('ToolBar.ReminderMode.Text'),
      highlighterText: this.store.getString('ToolBar.HighlighterMode.Text'),
      highlighterHistory: [...this.highlighterHistory],
      highlighterOptions: this.getHighlighterOptions(),
      searchMenuOpen: this.searchMenuOpen,
      searchSites: getWebSearchSites(this.searchTags),
      keyActionState: { ...this.keyActionState },
      configSectionFocus: { ...this.configSectionFocus },
      configSectionOpen: { ...this.configSectionOpen },
      panelColorPresetId: this.panelColorPresetId,
      dynamicThemeCss,
      styleVersion: this.styleVersion,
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
      toastNotice: this.toastNotice,
      cliStatuses: {
        claude: { ...this.cliStatuses.claude },
        codex: { ...this.cliStatuses.codex },
        antigravity: { ...this.cliStatuses.antigravity },
        geminiNotebook: { ...this.cliStatuses.geminiNotebook },
      },
      aiChats: {
        Thinktank: { ...this.aiChats.Thinktank },
        Seeds: { ...this.aiChats.Seeds },
        WorkingSetting: { ...this.aiChats.WorkingSetting },
        Harvest: { ...this.aiChats.Harvest },
      },
      projectEditors: {
        Thinktank: {
          caretPos: this.projectEditorState.Thinktank.caretPos,
          selectionEnd: this.projectEditorState.Thinktank.selectionEnd,
          selectionVersion: this.projectEditorState.Thinktank.selectionVersion,
          showMetadata: this.projectEditorState.Thinktank.showMetadata,
          rawMetadataText: this.projectEditorState.Thinktank.rawMetadataText,
        },
        Seeds: {
          caretPos: this.projectEditorState.Seeds.caretPos,
          selectionEnd: this.projectEditorState.Seeds.selectionEnd,
          selectionVersion: this.projectEditorState.Seeds.selectionVersion,
          showMetadata: this.projectEditorState.Seeds.showMetadata,
          rawMetadataText: this.projectEditorState.Seeds.rawMetadataText,
        },
      },
      cursorMenu: this.cursorMenu,
      statusSnapshot,
    };
  }

  // ── Stage D: Local AI CLI Status & Single-Turn AIChat ──

  async refreshCliStatus(opts: { checkLogin?: boolean; forceLogin?: boolean } = {}): Promise<void> {
    if (!this.host.getCliStatus) return;
    try {
      const items = await this.host.getCliStatus();
      for (const meta of AI_CLI_PROVIDERS) {
        const found = items.find((it) => it.id === meta.cliId);
        const prev = this.cliStatuses[meta.cliId];
        const installed = Boolean(found?.installed);
        this.cliStatuses[meta.cliId] = {
          ...prev,
          installed,
          runnable: Boolean(found?.runnable && meta.supportsRun),
          login: installed ? prev.login : 'unknown',
          checkedOnce: true,
        };
      }
      this.emit();
      if (opts.checkLogin) {
        const installedIds = AI_CLI_PROVIDERS.filter((m) => this.cliStatuses[m.cliId].installed).map(
          (m) => m.cliId,
        );
        await Promise.all(installedIds.map((id) => this.checkCliLogin(id, Boolean(opts.forceLogin))));
      }
    } catch {
      // Non-fatal: keep UI responsive even if host status check fails
    }
  }

  async checkCliLogin(providerOrCliId: string, force = false): Promise<AiCliLoginState> {
    const cliId = providerToCliId(providerOrCliId);
    const cur = this.cliStatuses[cliId];
    if (!this.host.cliLoginCheck) return cur.login;

    // Ensure installation presence is checked at least once
    if (!cur.checkedOnce && this.host.getCliStatus) {
      await this.refreshCliStatus({ checkLogin: false });
    }
    if (!this.cliStatuses[cliId].installed) {
      this.cliStatuses[cliId] = { ...this.cliStatuses[cliId], login: 'unknown' };
      this.emit();
      return 'unknown';
    }

    this.cliStatuses[cliId] = { ...this.cliStatuses[cliId], login: 'checking' };
    this.emit();
    try {
      const res = await this.host.cliLoginCheck(cliId, force);
      const login: AiCliLoginState =
        res?.login === 'logged-in' || res?.login === 'logged-out' ? res.login : 'unknown';
      this.cliStatuses[cliId] = { ...this.cliStatuses[cliId], login };
      this.emit();
      return login;
    } catch {
      this.cliStatuses[cliId] = { ...this.cliStatuses[cliId], login: 'unknown' };
      this.emit();
      return 'unknown';
    }
  }

  private getAiModelStatusIdForPanel(panel: CollapsiblePanelId): string {
    switch (panel) {
      case 'Thinktank':
        return 'ThinktankPanel.AIChat.ModelName';
      case 'Seeds':
        return 'SeedsPanel.AIChat.ModelName';
      case 'WorkingSetting':
        return 'WorkingSettingPanel.AIChat.ModelName';
      case 'Harvest':
        return 'HarvestPanel.AIChat.ModelName';
    }
  }

  private buildBundleContextForPanel(panel: CollapsiblePanelId): BundlePromptContext | null {
    const listPanel: ThinkListPanelId = panel === 'Thinktank' ? 'Thinktank' : 'Seeds';
    const projectDoc = this.projectDocs[listPanel];
    if (!projectDoc) return null;
    const parsed = parseProjectBody(projectDoc.body);
    const titleById = new Map(this.thinks.map((t) => [t.thinkid, t.title]));
    const targetTitles = parsed.targetIds.map((id) => titleById.get(id) ?? id);
    const referenceTitles = parsed.referenceIds.map((id) => titleById.get(id) ?? id);
    return {
      projectTitle: projectDoc.title,
      projectId: projectDoc.thinkid,
      projectBody: projectDoc.body,
      targetTitles,
      referenceTitles,
    };
  }

  async sendAiChatMessage(
    panel: CollapsiblePanelId,
    userText: string,
    opts: { includeBundle?: boolean } = {},
  ): Promise<{ ok: boolean; jobId?: number; error?: string }> {
    const trimmed = userText.trim();
    if (!trimmed) return { ok: false, error: '送信するメッセージを入力してください。' };

    const session = this.aiChats[panel];
    if (session.running) {
      return { ok: false, error: '現在このパネルで AI CLI が実行中です。完了または中断をお待ちください。' };
    }

    const providerName = this.store.getString(this.getAiModelStatusIdForPanel(panel));
    const meta = getAiCliMetaByProvider(providerName);
    if (!meta.supportsRun) {
      const msg = `${meta.label} (${meta.provider}) は状態確認専用のため単発相談を実行できません。Claude / OpenAI / Gemini を選択してください。`;
      this.aiChats[panel] = { ...session, lastError: msg };
      this.setNotice({ kind: 'info', message: msg });
      return { ok: false, error: msg };
    }

    if (!this.host.cliRun) {
      const msg = 'このホストはローカル AI CLI 実行に対応していません。';
      this.aiChats[panel] = { ...session, lastError: msg };
      this.setNotice({ kind: 'error', message: msg });
      return { ok: false, error: msg };
    }

    const bundleCtx = opts.includeBundle !== false ? this.buildBundleContextForPanel(panel) : null;
    const fullPrompt = buildAiChatPrompt(trimmed, bundleCtx);
    const nowIso = new Date().toISOString();
    const userTurn: AiChatTurn = {
      id: `turn-${this.aiTurnSeq++}`,
      role: 'user',
      text: trimmed,
      timestamp: nowIso,
    };

    this.aiChats[panel] = {
      ...session,
      messages: [...session.messages, userTurn],
      running: true,
      activeJobId: null,
      activeCliId: meta.cliId,
      streamingText: '',
      lastError: null,
    };
    this.emit();

    try {
      const res = await this.host.cliRun(meta.cliId, fullPrompt);
      this.activeCliJobs.set(res.jobId, {
        panel,
        cliId: meta.cliId,
        provider: meta.provider,
        stdout: '',
        stderr: '',
      });
      this.aiChats[panel] = {
        ...this.aiChats[panel],
        activeJobId: res.jobId,
      };
      this.emit();
      return { ok: true, jobId: res.jobId };
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      this.aiChats[panel] = {
        ...this.aiChats[panel],
        running: false,
        activeJobId: null,
        activeCliId: null,
        streamingText: '',
        lastError: errMsg,
      };
      this.setNotice({ kind: 'error', message: `AI CLI 起動エラー (${meta.label}): ${errMsg}` });
      return { ok: false, error: errMsg };
    }
  }

  async cancelAiChat(panel: CollapsiblePanelId): Promise<boolean> {
    const session = this.aiChats[panel];
    if (!session.running || session.activeJobId === null || !this.host.cliCancel) return false;
    try {
      return await this.host.cliCancel(session.activeJobId);
    } catch {
      return false;
    }
  }

  resetAiChat(panel: CollapsiblePanelId): void {
    const session = this.aiChats[panel];
    if (session.running && session.activeJobId !== null) {
      void this.cancelAiChat(panel);
      this.activeCliJobs.delete(session.activeJobId);
    }
    this.aiChats[panel] = {
      messages: [],
      running: false,
      activeJobId: null,
      activeCliId: null,
      streamingText: '',
      lastError: null,
      savedThinkId: null,
      selectedIndex: -1,
    };
    this.emit();
  }

  async saveAiChatAsThink(
    panel: CollapsiblePanelId,
    opts: { openInPane?: boolean } = {},
  ): Promise<string | null> {
    if (!this.vault || this.vault.isReadOnly) {
      this.setNotice({ kind: 'error', message: '書き込み可能な Vault が開かれていません。' });
      return null;
    }
    const session = this.aiChats[panel];
    const validMessages = session.messages.filter((m) => !m.error);
    if (validMessages.length === 0) {
      this.setNotice({ kind: 'info', message: '保存する相談メッセージがありません。' });
      return null;
    }

    const firstUser = validMessages.find((m) => m.role === 'user')?.text ?? 'AI相談';
    const shortTopic = firstUser.replace(/\s+/g, ' ').trim().slice(0, 28);
    const bundleCtx = this.buildBundleContextForPanel(panel);
    const title = bundleCtx ? `AI相談: ${bundleCtx.projectTitle} - ${shortTopic}` : `AI相談: ${shortTopic}`;
    const body = serializeAiChatMessagesToThinkBody(title, validMessages);
    const nowIso = new Date().toISOString();

    let thinkid = session.savedThinkId;
    if (thinkid && this.thinks.some((t) => t.thinkid === thinkid)) {
      const existing = await this.readParsedThink(thinkid);
      const md = serializeMdRecord({
        thinkid,
        category: 'chat',
        title: existing?.title || title,
        keywords: existing?.keywords || 'aichat',
        relatedIds: existing?.relatedIds || (bundleCtx?.projectId ?? ''),
        createdAt: existing?.createdAt || nowIso,
        updatedAt: nowIso,
        body,
      });
      const wr = await this.host.writeThink(thinkid, md, true);
      const nextTitle = existing?.title || title;
      const nextKeywords = existing?.keywords || 'aichat';
      const nextRelatedIds = existing?.relatedIds || (bundleCtx?.projectId ?? '');
      const nextCreatedAt = existing?.createdAt || nowIso;
      this.upsertThinkInList(
        {
          thinkid,
          title: nextTitle,
          category: 'chat',
          keywords: nextKeywords,
          relatedIds: nextRelatedIds,
          createdAt: nextCreatedAt,
          updatedAt: nowIso,
          body,
          mtimeMs: wr.mtimeMs,
          dirty: false,
        },
        new TextEncoder().encode(md).byteLength,
      );
    } else {
      thinkid = generateThinkId();
      while (this.thinks.some((t) => t.thinkid === thinkid)) {
        thinkid = `${thinkid}_${Math.floor(Math.random() * 90 + 10)}`;
      }
      const relatedIds = bundleCtx?.projectId ?? '';
      const md = serializeMdRecord({
        thinkid,
        category: 'chat',
        title,
        keywords: 'aichat',
        relatedIds,
        createdAt: nowIso,
        updatedAt: nowIso,
        body,
      });
      const wr = await this.host.writeThink(thinkid, md, false);
      this.upsertThinkInList(
        {
          thinkid,
          title,
          category: 'chat',
          keywords: 'aichat',
          relatedIds,
          createdAt: nowIso,
          updatedAt: nowIso,
          body,
          mtimeMs: wr.mtimeMs,
          dirty: false,
        },
        new TextEncoder().encode(md).byteLength,
      );
      this.aiChats[panel] = { ...this.aiChats[panel], savedThinkId: thinkid };
    }

    this.setNotice({ kind: 'ok', message: `AI相談を chat Think（${thinkid}）へ保存しました。` });
    if (opts.openInPane) {
      await this.openThinkInFocusedOrEditorPane(thinkid);
    }
    this.emit();
    return thinkid;
  }

  private handleCliEvent(ev: PsccCliEvent): void {
    const job = this.activeCliJobs.get(ev.jobId);
    if (!job) return;
    const session = this.aiChats[job.panel];
    if (!session || session.activeJobId !== ev.jobId) return;

    if (ev.event === 'cliOutput') {
      if (ev.stream === 'stdout') {
        job.stdout += ev.text;
        const formatted = formatCliOutput(job.cliId, job.stdout, false);
        if (formatted.text !== session.streamingText) {
          this.aiChats[job.panel] = {
            ...session,
            streamingText: formatted.text,
          };
          this.emit();
        }
      } else {
        job.stderr += ev.text;
      }
      return;
    }

    // cliDone
    this.activeCliJobs.delete(ev.jobId);

    if (ev.canceled) {
      this.aiChats[job.panel] = {
        ...session,
        running: false,
        activeJobId: null,
        activeCliId: null,
        streamingText: '',
        lastError: '実行を中断しました。',
      };
      this.emit();
      return;
    }

    if (ev.timedOut) {
      this.aiChats[job.panel] = {
        ...session,
        running: false,
        activeJobId: null,
        activeCliId: null,
        streamingText: '',
        lastError: 'AI CLI がタイムアウトしました。',
      };
      this.emit();
      return;
    }

    if (ev.error) {
      this.aiChats[job.panel] = {
        ...session,
        running: false,
        activeJobId: null,
        activeCliId: null,
        streamingText: '',
        lastError: ev.error,
      };
      this.emit();
      return;
    }

    const formatted = formatCliOutput(job.cliId, job.stdout, true);
    if (formatted.error) {
      this.aiChats[job.panel] = {
        ...session,
        running: false,
        activeJobId: null,
        activeCliId: null,
        streamingText: '',
        lastError: formatted.error,
      };
      this.emit();
      return;
    }

    if (ev.exitCode !== null && ev.exitCode !== 0 && !formatted.text.trim()) {
      const detail = job.stderr.trim() || `終了コード ${ev.exitCode}`;
      this.aiChats[job.panel] = {
        ...session,
        running: false,
        activeJobId: null,
        activeCliId: null,
        streamingText: '',
        lastError: `AI CLI がエラーで終了しました: ${detail.slice(0, 300)}`,
      };
      this.emit();
      return;
    }

    const finalText = formatted.text.trim() || '(応答が空でした)';
    const assistantTurn: AiChatTurn = {
      id: `turn-${this.aiTurnSeq++}`,
      role: 'assistant',
      text: finalText,
      provider: job.provider,
      timestamp: new Date().toISOString(),
    };
    this.aiChats[job.panel] = {
      ...session,
      messages: [...session.messages, assistantTurn],
      running: false,
      activeJobId: null,
      activeCliId: null,
      streamingText: '',
      lastError: null,
    };
    this.emit();
  }

  // ── Complete Keybinding Helpers (AIChat List / Markdown Paste / Cursor Menu) ──

  private resolveFocusedAiPanel(): CollapsiblePanelId {
    const focused = this.store.getString('Thinktank.KeyFocused.Panel');
    if (
      focused === 'Thinktank' ||
      focused === 'Seeds' ||
      focused === 'WorkingSetting' ||
      focused === 'Harvest'
    ) {
      return focused;
    }
    return 'Harvest';
  }

  pasteTextIntoFocusedEditor(
    rawText: string,
    format: 'plain' | 'markdown' = 'plain',
  ): { format: 'plain' | 'markdown'; insertedLength: number } | null {
    const pane = this.getFocusedEditorPane();
    if (!pane || !pane.doc || this.vault?.isReadOnly) return null;
    const start = Math.min(pane.caretPos, pane.selectionEnd);
    const end = Math.max(pane.caretPos, pane.selectionEnd);
    const textToInsert =
      format === 'markdown'
        ? reparentPastedHeadings(rawText, parentHeadingLevelAtOffset(pane.doc.body, start))
        : rawText;
    const nextBody = pane.doc.body.slice(0, start) + textToInsert + pane.doc.body.slice(end);
    const nextCaret = start + textToInsert.length;
    this.applyEditorBodyMutation(pane, nextBody, nextCaret);
    this.setNotice({
      kind: 'ok',
      message:
        format === 'markdown'
          ? 'Markdown 見出しレベルを調整して貼り付けました'
          : 'クリップボードから貼り付けました',
    });
    return { format, insertedLength: textToInsert.length };
  }

  closeCursorMenu(): void {
    if (!this.cursorMenu) return;
    this.cursorMenu = null;
    this.pendingExternalDrop = null;
    this.emit();
  }

  private buildTagInsertOptions(): CursorMenuOption[] {
    const defs: readonly [string, string, string][] = [
      ['J', 'Google検索J [Google:]', 'Google'],
      ['E', 'Google検索E [GoogleE:]', 'GoogleE'],
      ['W', 'Wikipedia [Wikipedia:]', 'Wikipedia'],
      ['M', 'Googleマップ [GoogleMap:]', 'GoogleMap'],
      ['R', 'Googleルート [GoogleRoute:]', 'GoogleRoute'],
      ['Y', 'Yahoo乗換案内 [YahooTransfer:]', 'YahooTransfer'],
      ['V', 'YouTube [Youtube:]', 'Youtube'],
      ['P', 'PubMed [Pubmed:]', 'Pubmed'],
      ['A', 'Jump [:>]', 'Jump'],
      ['F', '参照先 [:]', 'Reference'],
      ['I', 'QueryID [ThinkID:]', 'ThinkID'],
      ['T', 'QueryTitle [ThinkTitle:]', 'ThinkTitle'],
      ['K', 'QueryContent [ThinkContents:]', 'ThinkContents'],
      ['C', 'ChatTitle検索 [ChatTitle:]', 'ChatTitle'],
      ['H', 'ChatContent検索 [ChatContents:]', 'ChatContents'],
    ];
    return defs.map(([shortcutKey, label, tagId]) => ({
      id: `tag:${tagId}`,
      shortcutKey,
      label,
      actionType: 'insertTag',
      tagId,
    }));
  }

  openCursorMenuForCaret(forceTagInsert?: { start: number; end: number; text: string }): CursorMenuState | null {
    const pane = this.getFocusedEditorPane();
    if (!pane || !pane.doc) return null;

    if (forceTagInsert) {
      this.cursorMenu = {
        paneId: pane.id,
        title: 'タグを選びなおす',
        mode: 'insertTag',
        targetRange: { start: forceTagInsert.start, end: forceTagInsert.end },
        targetText: forceTagInsert.text,
        items: this.buildTagInsertOptions(),
      };
      this.emit();
      return this.cursorMenu;
    }

    const selStart = Math.min(pane.caretPos, pane.selectionEnd);
    const selEnd = Math.max(pane.caretPos, pane.selectionEnd);
    const hasSelection = selEnd > selStart;

    if (hasSelection) {
      const selectedText = pane.doc.body.slice(selStart, selEnd);
      this.cursorMenu = {
        paneId: pane.id,
        title: `タグ挿入: 「${selectedText.slice(0, 24)}」`,
        mode: 'insertTag',
        targetRange: { start: selStart, end: selEnd },
        targetText: selectedText,
        items: this.buildTagInsertOptions(),
      };
      this.emit();
      return this.cursorMenu;
    }

    const el = detectRichCaretElement(pane.doc.body, pane.caretPos);
    if (el.kind === 'none') {
      this.cursorMenu = {
        paneId: pane.id,
        title: 'タグ挿入',
        mode: 'insertTag',
        targetRange: { start: pane.caretPos, end: pane.caretPos },
        targetText: '',
        items: this.buildTagInsertOptions(),
      };
      this.emit();
      return this.cursorMenu;
    }

    const items: CursorMenuOption[] = [];
    if (el.kind === 'url') {
      items.push(
        { id: 'url:open', shortcutKey: 'O', label: 'ブラウザで開く', actionType: 'cursorAct', expression: 'TextEditor.Cursor.Act kind=url verb=open' },
        { id: 'url:toTag', shortcutKey: 'T', label: 'タグ化する', actionType: 'cursorAct', expression: 'TextEditor.Cursor.Act kind=url verb=toTag' },
      );
    } else if (el.kind === 'file') {
      items.push(
        { id: 'file:open', shortcutKey: 'O', label: '既定のアプリで開く', actionType: 'cursorAct', expression: 'TextEditor.Cursor.Act kind=file verb=open' },
        { id: 'file:toTag', shortcutKey: 'T', label: 'タグ化する', actionType: 'cursorAct', expression: 'TextEditor.Cursor.Act kind=file verb=toTag' },
      );
    } else if (el.kind === 'link') {
      items.push(
        { id: 'link:open', shortcutKey: 'O', label: 'リンク先を開く', actionType: 'cursorAct', expression: 'TextEditor.Cursor.Act kind=link verb=open' },
        { id: 'linkfile:open', shortcutKey: 'L', label: 'linkファイルを開く', actionType: 'cursorAct', expression: 'TextEditor.Cursor.Act kind=linkfile verb=open' },
        { id: 'link:fromTag', shortcutKey: 'U', label: 'リンク先（URL・パス）に置き換える', actionType: 'cursorAct', expression: 'TextEditor.Cursor.Act kind=link verb=fromTag' },
        { id: 'tag:deTag', shortcutKey: 'D', label: 'タグを除く', actionType: 'cursorAct', expression: 'TextEditor.Cursor.Act kind=tag verb=deTag' },
      );
    } else if (el.kind === 'think') {
      items.push(
        { id: 'think:open', shortcutKey: 'O', label: 'Thinkを開く・検索', actionType: 'cursorAct', expression: 'TextEditor.Cursor.Act kind=think verb=open' },
        { id: 'tag:deTag', shortcutKey: 'D', label: 'タグを除く', actionType: 'cursorAct', expression: 'TextEditor.Cursor.Act kind=tag verb=deTag' },
        { id: 'tag:reTag', shortcutKey: 'R', label: 'タグを選びなおす', actionType: 'cursorAct', expression: 'TextEditor.Cursor.Act kind=tag verb=reTag' },
      );
    } else if (el.kind === 'anchor') {
      items.push(
        { id: 'anchor:open', shortcutKey: 'O', label: 'アンカーへ移動・Highlighter設定', actionType: 'cursorAct', expression: 'TextEditor.Cursor.Act kind=anchor verb=open' },
      );
    } else {
      const openKind =
        el.kind === 'googleroute'
          ? 'googleroute'
          : el.kind === 'yahootransfer'
            ? 'yahootransfer'
            : el.kind === 'chat'
              ? 'chat'
              : el.kind === 'ai'
                ? 'ai'
                : 'websearch';
      items.push(
        { id: `${openKind}:open`, shortcutKey: 'O', label: '対象を開く・検索', actionType: 'cursorAct', expression: `TextEditor.Cursor.Act kind=${openKind} verb=open` },
        { id: 'tag:deTag', shortcutKey: 'D', label: 'タグを除く', actionType: 'cursorAct', expression: 'TextEditor.Cursor.Act kind=tag verb=deTag' },
        { id: 'tag:reTag', shortcutKey: 'R', label: 'タグを選びなおす', actionType: 'cursorAct', expression: 'TextEditor.Cursor.Act kind=tag verb=reTag' },
      );
    }

    this.cursorMenu = {
      paneId: pane.id,
      title: `${el.kind}: ${el.raw.slice(0, 36)}`,
      mode: 'element',
      targetRange: { start: el.startOffset, end: el.endOffset },
      targetText: el.raw,
      items,
    };
    this.emit();
    return this.cursorMenu;
  }

  runCursorMenuOption(optionId: string): unknown {
    const menu = this.cursorMenu;
    if (!menu) return null;
    const opt = menu.items.find((it) => it.id === optionId);
    this.cursorMenu = null;
    this.emit();
    if (!opt) return null;

    if (opt.actionType === 'cursorAct' && opt.expression) {
      return this.executeExpression(opt.expression);
    }

    if (opt.actionType === 'insertTag' && opt.tagId) {
      const pane = this.panes.get(menu.paneId) ?? this.getFocusedEditorPane();
      if (!pane || !pane.doc || this.vault?.isReadOnly) return null;
      const tagTemplate =
        opt.tagId === 'Jump' ? '[:>]' : opt.tagId === 'Reference' ? '[:]' : `[${opt.tagId}:]`;
      const caretInsertPos = tagTemplate.length - 1;
      const replacement =
        tagTemplate.slice(0, caretInsertPos) + menu.targetText + tagTemplate.slice(caretInsertPos);
      const start = clampPos(pane.doc.body, menu.targetRange.start);
      const end = clampPos(pane.doc.body, menu.targetRange.end);
      const nextBody = pane.doc.body.slice(0, start) + replacement + pane.doc.body.slice(end);
      const nextCaret = start + caretInsertPos + menu.targetText.length;
      this.applyEditorBodyMutation(pane, nextBody, nextCaret);
      this.setNotice({ kind: 'ok', message: `タグ ${tagTemplate} を挿入しました` });
      return replacement;
    }
    return null;
  }

  private executeCursorElementAction(kind: string, verb: string): unknown {
    const pane = this.getFocusedEditorPane();
    if (!pane || !pane.doc) return null;
    const el: RichCaretElement = detectRichCaretElement(pane.doc.body, pane.caretPos);

    if (verb === 'deTag') {
      if (el.kind === 'none' || !el.raw.startsWith('[')) return null;
      if (this.vault?.isReadOnly) return null;
      const nextBody =
        pane.doc.body.slice(0, el.startOffset) + el.value + pane.doc.body.slice(el.endOffset);
      this.applyEditorBodyMutation(pane, nextBody, el.startOffset);
      this.setNotice({ kind: 'ok', message: `タグを解除しました: ${el.value}` });
      return el.value;
    }

    if (verb === 'reTag') {
      if (el.kind === 'none' || !el.raw.startsWith('[')) return null;
      return this.openCursorMenuForCaret({
        start: el.startOffset,
        end: el.endOffset,
        text: el.value,
      });
    }

    if (verb === 'toTag' && (kind === 'url' || kind === 'file')) {
      if (this.vault?.isReadOnly || (el.kind !== 'url' && el.kind !== 'file')) return null;
      void this.convertCaretTargetToLinkTag(pane.id, el);
      return { pending: true, kind: el.kind, target: el.value };
    }

    if (verb === 'fromTag' && kind === 'link') {
      if (this.vault?.isReadOnly || el.kind !== 'link' || !el.thinkid) return null;
      void this.expandLinkTagToTarget(pane.id, el);
      return { pending: true, thinkid: el.thinkid };
    }

    if (kind === 'url' || (kind === 'file' && verb === 'open')) {
      const target = el.value || (el.kind === 'url' ? el.raw : '');
      if (!target) return null;
      void this.openExternalLink(target);
      return target;
    }

    if (kind === 'link' && verb === 'open') {
      if (el.thinkid) {
        void this.openLinkTagTarget(el.thinkid);
        return { pending: true, thinkid: el.thinkid };
      }
      if (el.value.startsWith('http://') || el.value.startsWith('https://')) {
        void this.openExternalLink(el.value);
        return el.value;
      }
      return null;
    }

    if (kind === 'linkfile' && verb === 'open') {
      if (!el.thinkid) return null;
      void this.openThinkInPane(pane.id, el.thinkid);
      return el.thinkid;
    }

    if (kind === 'think') {
      if (el.thinkid) {
        if (el.keyword) {
          this.store.set('ToolBar.HighlighterMode.Text', el.keyword);
        }
        void this.openThinkInPane(pane.id, el.thinkid);
        return el.thinkid;
      }
      if (el.value.startsWith('>')) {
        const keywords = el.value.slice(1).trim();
        this.store.set('ThinktankPanel.Filter.Contents', keywords);
        this.setNotice({ kind: 'info', message: `コンテンツ絞込: ${keywords}` });
        return keywords;
      }
      if (el.value) {
        this.store.set('ThinktankPanel.Filter.Title', el.value);
        this.setNotice({ kind: 'info', message: `Think一覧で検索: ${el.value}` });
        return el.value;
      }
      return null;
    }

    if (kind === 'anchor') {
      const anchorText = el.value.replace(/^>/, '').trim();
      if (!anchorText) return null;
      if (el.value.startsWith('>')) {
        const targetNeedle = `[:${anchorText}]`;
        const idx = pane.doc.body.indexOf(targetNeedle);
        if (idx >= 0) {
          this.updatePaneCaret(pane, idx, idx, false);
          this.editorBridges.get(pane.id)?.revealOffset(idx);
          this.setNotice({ kind: 'ok', message: `アンカーへ移動: ${anchorText}` });
          return idx;
        }
      }
      this.store.set('ToolBar.HighlighterMode.Text', anchorText);
      this.setNotice({ kind: 'info', message: `Highlighter に設定: ${anchorText}` });
      return anchorText;
    }

    if (kind === 'chat') {
      if (el.value) {
        this.store.set('ThinktankPanel.Filter.Title', el.value);
        this.setNotice({ kind: 'info', message: `Chat検索: ${el.value}` });
        return el.value;
      }
      return null;
    }

    if (kind === 'ai') {
      this.store.set('HarvestPanel.Mode.Name', 'Aichat');
      this.store.set('HarvestPanel.Area.IsOpen', true);
      this.setNotice({ kind: 'info', message: 'Harvest AIChat を開きました' });
      return 'Aichat';
    }

    if (kind === 'websearch' || kind === 'googleroute' || kind === 'yahootransfer') {
      const siteId =
        kind === 'googleroute'
          ? 'GoogleRoute'
          : kind === 'yahootransfer'
            ? 'YahooTransfer'
            : el.tagName || 'Google';
      const built = buildKeywordSearchUrl(this.searchTags, siteId, el.value);
      if (built.ok) {
        void this.openExternalLink(built.url);
        return built.url;
      }
      this.setNotice({ kind: 'info', message: built.error });
      return null;
    }

    return null;
  }

  // ── Canonical Link File (`links` Think) Creation, Reuse, Open, and Expansion ──

  /**
   * Find an existing `links` Think matching `target` (using canonical `linkTargetKey` comparison)
   * or create a new canonical `links` Think file (`# Caption` / `# Link` / `# Affiliation` / `# Abstract`),
   * returning its ThinkID, parsed LinkFile, canonical tag name (`gmail`/`gdrive`/`gphoto`/`gnb`/`file`/`dir`/`link`),
   * and formatted reference tag with caption.
   */
  async getOrCreateLinkThink(source: LinkSource): Promise<{
    readonly thinkid: string;
    readonly file: LinkFile;
    readonly tag: LinkTagName;
    readonly formattedTag: string;
    readonly reused: boolean;
  } | null> {
    if (!this.vault) return null;
    const cleanTarget = isLocalPathTarget(source.target)
      ? fileUriToPath(source.target)
      : source.target.trim();
    if (!cleanTarget) return null;

    const wantedKey = linkTargetKey(cleanTarget);
    const linkThinks = this.thinks.filter((t) => t.category === 'links');

    // Batch-populate linkTargetCache for any uncached `links` Thinks
    const uncachedIds = linkThinks
      .map((t) => t.thinkid)
      .filter((id) => !this.linkTargetCache.has(id));
    if (uncachedIds.length > 0) {
      const batch: Record<string, { md: string; mtimeMs: number }> = this.host.readThinks
        ? await this.host.readThinks(uncachedIds)
        : Object.fromEntries(
            (
              await Promise.all(
                uncachedIds.map(async (id) => [id, await this.host.readThink(id)] as const),
              )
            ).filter((e): e is readonly [string, { md: string; mtimeMs: number }] => Boolean(e[1])),
          );
      for (const id of uncachedIds) {
        const raw = batch[id];
        if (!raw) {
          this.linkTargetCache.set(id, '');
          continue;
        }
        const parsed = parseMdRecord(raw.md, id);
        const t = linkTargetOfLinkContent(parsed.body);
        this.linkTargetCache.set(id, t ? linkTargetKey(t) : '');
      }
    }

    // Confirm match against actual file `# Link` (canonical stale-cache guard)
    for (const item of linkThinks) {
      if (this.linkTargetCache.get(item.thinkid) !== wantedKey) continue;
      const doc = await this.readParsedThink(item.thinkid);
      if (!doc) continue;
      const parsedFile = parseLinkFile(doc.body);
      if (!parsedFile) continue;
      if (linkTargetKey(parsedFile.link) !== wantedKey) {
        this.linkTargetCache.set(item.thinkid, linkTargetKey(parsedFile.link));
        continue;
      }
      const tag = linkTagOfFile(parsedFile);
      const formattedTag = formatLinkTagWithCaption(tag, item.thinkid, captionOfLinkFile(parsedFile));
      return { thinkid: item.thinkid, file: parsedFile, tag, formattedTag, reused: true };
    }

    if (this.vault.isReadOnly) {
      this.setNotice({ kind: 'error', message: '閲覧専用Vaultではlinkファイルを作成できません。' });
      return null;
    }

    const pcName = this.hello?.machineName || 'unknown';
    const file = createLinkFile({ ...source, target: cleanTarget }, pcName);
    const body = serializeLinkFile(file);
    const now = new Date();
    const nowIso = now.toISOString();
    const existingIds = new Set(this.thinks.map((t) => t.thinkid));
    let thinkid = generateThinkId(now);
    let seq = 1;
    while (existingIds.has(thinkid)) {
      thinkid = `${generateThinkId(now)}-${seq++}`;
    }

    const md = serializeMdRecord({
      thinkid,
      category: 'links',
      title: file.title,
      keywords: null,
      relatedIds: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      body,
    });
    const saved = await this.host.writeThink(thinkid, md, false);
    this.linkTargetCache.set(thinkid, wantedKey);
    this.upsertThinkInList(
      {
        thinkid,
        category: 'links',
        title: file.title,
        keywords: '',
        relatedIds: '',
        createdAt: nowIso,
        updatedAt: nowIso,
        body,
        mtimeMs: saved.mtimeMs,
        dirty: false,
      },
      new TextEncoder().encode(md).byteLength,
    );

    const tag = linkTagOfFile(file);
    const formattedTag = formatLinkTagWithCaption(tag, thinkid, captionOfLinkFile(file));
    return { thinkid, file, tag, formattedTag, reused: false };
  }

  private async convertCaretTargetToLinkTag(paneId: string, el: RichCaretElement): Promise<string | null> {
    const cleanTarget =
      el.kind === 'file' ? fileUriToPath(el.value) : el.value.trim();
    const source: LinkSource =
      el.kind === 'file'
        ? {
            target: cleanTarget,
            title: baseNameOf(cleanTarget),
            isDirectory: /[\\/]$/.test(cleanTarget),
          }
        : {
            target: cleanTarget,
            title: inferUrlTitle(cleanTarget),
          };
    const created = await this.getOrCreateLinkThink(source);
    if (!created) return null;

    const pane = this.panes.get(paneId);
    if (!pane || pane.kind !== 'editor' || !pane.doc || this.vault?.isReadOnly) return null;
    const body = pane.doc.body;
    const start = clampPos(body, el.startOffset);
    const end = clampPos(body, el.endOffset);
    if (body.slice(start, end) !== el.raw) return null;

    const nextBody = body.slice(0, start) + created.formattedTag + body.slice(end);
    const nextCaret = start + created.formattedTag.length;
    this.applyEditorBodyMutation(pane, nextBody, nextCaret);
    this.setNotice({
      kind: 'ok',
      message: `タグ化: ${created.formattedTag}${created.reused ? '（既存linkファイル再利用）' : '（linkファイル作成）'}`,
    });
    return created.formattedTag;
  }

  private async openLinkTagTarget(thinkid: string): Promise<string | null> {
    const doc = await this.readParsedThink(thinkid);
    if (!doc) {
      this.setNotice({ kind: 'error', message: `linkファイル [${thinkid}] が見つかりません。` });
      return null;
    }
    const file = parseLinkFile(doc.body);
    if (!file || !file.link) {
      this.setNotice({ kind: 'error', message: `linkファイル [${thinkid}] にリンク先が記載されていません。` });
      return null;
    }
    const target = file.link;
    if (isLocalPathTarget(target) || /^https?:\/\//i.test(target)) {
      await this.openExternalLink(target);
      return target;
    }
    this.setNotice({ kind: 'error', message: `リンク先 [${target}] は開けない形式です。` });
    return null;
  }

  private async expandLinkTagToTarget(paneId: string, el: RichCaretElement): Promise<string | null> {
    if (!el.thinkid) return null;
    const doc = await this.readParsedThink(el.thinkid);
    if (!doc) {
      this.setNotice({ kind: 'error', message: `linkファイル [${el.thinkid}] が見つかりません。` });
      return null;
    }
    const file = parseLinkFile(doc.body);
    if (!file || !file.link) {
      this.setNotice({ kind: 'error', message: `linkファイル [${el.thinkid}] にリンク先がありません。` });
      return null;
    }
    const pane = this.panes.get(paneId);
    if (!pane || pane.kind !== 'editor' || !pane.doc || this.vault?.isReadOnly) return null;

    const body = pane.doc.body;
    const start = clampPos(body, el.startOffset);
    let end = clampPos(body, el.endOffset);
    if (body.slice(start, end) !== el.raw) return null;

    // Also remove trailing ` <caption>` if it immediately follows the Link tag (canonical Link:FromTag)
    const tag = linkTagOfFile(file);
    const rawCaption = captionOfLinkFile(file);
    const displayCaption =
      tag === 'file' || tag === 'dir'
        ? rawCaption.replace(/^(?:File|Folder)\s*:\s*/i, '').trim()
        : rawCaption.trim();
    const after = body.slice(end);
    for (const candidate of [displayCaption, rawCaption.trim()]) {
      if (candidate && after.startsWith(` ${candidate}`)) {
        end += 1 + candidate.length;
        break;
      }
    }

    const replacement = isLocalPathTarget(file.link)
      ? `"${file.link.replace(/"/g, '""')}"`
      : file.link;
    const nextBody = body.slice(0, start) + replacement + body.slice(end);
    const nextCaret = start + replacement.length;
    this.applyEditorBodyMutation(pane, nextBody, nextCaret);
    this.setNotice({ kind: 'ok', message: `リンク先に置換: ${replacement}` });
    return replacement;
  }

  private async insertExternalDropAsLinkTag(
    paneId: string,
    payload: PendingExternalDropPayload,
  ): Promise<string | null> {
    const cleanTarget = isLocalPathTarget(payload.target)
      ? fileUriToPath(payload.target)
      : payload.target.trim();
    const source: LinkSource = isLocalPathTarget(cleanTarget)
      ? {
          target: cleanTarget,
          title: payload.title?.trim() || baseNameOf(cleanTarget),
          isDirectory: /[\\/]$/.test(cleanTarget),
        }
      : {
          target: cleanTarget,
          title: inferUrlTitle(cleanTarget),
          pageTitle: payload.title?.trim() || undefined,
        };
    const created = await this.getOrCreateLinkThink(source);
    if (!created) return null;

    const pane = this.resolveEditorPaneById(paneId);
    if (!pane || pane.kind !== 'editor' || !pane.doc || this.vault?.isReadOnly) return null;
    const dropStart =
      payload.insertOffset !== undefined
        ? clampPos(pane.doc.body, payload.insertOffset)
        : pane.caretPos;
    const dropEnd =
      payload.insertOffset !== undefined
        ? dropStart
        : pane.selectionEnd;
    const res = insertTextAtRange(pane.doc.body, dropStart, dropEnd, created.formattedTag);
    this.applyEditorBodyMutation(pane, res.text, res.caret);
    this.setNotice({
      kind: 'ok',
      message: `linkタグ挿入: ${created.formattedTag}${created.reused ? '（既存再利用）' : '（linkファイル作成）'}`,
    });
    return created.formattedTag;
  }

  private async insertExistingLinkThinkTag(
    paneId: string,
    thinkid: string,
    offset: number,
  ): Promise<string | null> {
    const doc = await this.readParsedThink(thinkid);
    const file = doc ? parseLinkFile(doc.body) : null;
    const tagText = file
      ? formatLinkTagWithCaption(linkTagOfFile(file), thinkid, captionOfLinkFile(file))
      : formatThinkReferenceTag({ thinkid, category: 'links', title: doc?.title });
    const pane = this.panes.get(paneId);
    if (!pane || pane.kind !== 'editor' || !pane.doc || this.vault?.isReadOnly) return null;
    const safeOffset = clampPos(pane.doc.body, offset);
    const res = insertTextAtRange(pane.doc.body, safeOffset, safeOffset, tagText);
    this.applyEditorBodyMutation(pane, res.text, res.caret);
    return tagText;
  }
}
