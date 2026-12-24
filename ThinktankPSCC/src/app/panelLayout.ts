/**
 * 4-panel layout constants, width mode resolution, and mode-to-focus mapping
 * ported from TTWebCC261207NoHarness (`src/utils/panelAreaWidth.ts` & panel models).
 */

export type CollapsiblePanelId = 'Thinktank' | 'Seeds' | 'WorkingSetting' | 'Harvest';

export type AreaWidthMode = 'init' | 'user' | 'foredit';

export interface PanelStatusKeys {
  readonly isOpen: string;
  readonly openWidth: string;
  readonly userWidth: string;
  readonly modeName: string;
}

export interface PanelAreaState {
  readonly panel: CollapsiblePanelId;
  readonly isOpen: boolean;
  readonly openWidth: AreaWidthMode;
  readonly userWidth: number;
  readonly mode: string;
}

export const COLLAPSIBLE_PANELS: readonly CollapsiblePanelId[] = [
  'Thinktank',
  'Seeds',
  'WorkingSetting',
  'Harvest',
];

export const INIT_AREA_WIDTH: Readonly<Record<CollapsiblePanelId, number>> = {
  Thinktank: 280,
  Seeds: 280,
  WorkingSetting: 280,
  Harvest: 320,
};

export const MIN_AREA_WIDTH = 120;
export const MAX_AREA_WIDTH = 720;
export const PANEL_TAB_WIDTH = 40;
export const PANEL_SPLITTER_WIDTH = 3;
/** VerticalTabBar (40px) + Splitter (3px) */
export const PANEL_CHROME_WIDTH = PANEL_TAB_WIDTH + PANEL_SPLITTER_WIDTH;
export const FOR_EDIT_RATIO = 0.3;
export const STEP_WIDTH_DELTA = 60;
/** Minimum usable Working pane area width preserved on narrow viewports */
export const MIN_WORKING_WIDTH = 460;
/** Minimum comfortable side-panel width before auto-collapsing lower-priority panels */
export const AUTO_COLLAPSE_MIN_PANEL_WIDTH = 220;
/** Default wide desktop viewport width used when window is unavailable (SSR/tests) */
export const DEFAULT_DESKTOP_VIEWPORT_WIDTH = 1600;

export const PANEL_STATUS_KEYS: Readonly<Record<CollapsiblePanelId, PanelStatusKeys>> = {
  Thinktank: {
    isOpen: 'ThinktankPanel.Area.IsOpen',
    openWidth: 'ThinktankPanel.Area.OpenWidth',
    userWidth: 'ThinktankPanel.Area.UserWidth',
    modeName: 'ThinktankPanel.Mode.Name',
  },
  Seeds: {
    isOpen: 'SeedsPanel.Area.IsOpen',
    openWidth: 'SeedsPanel.Area.OpenWidth',
    userWidth: 'SeedsPanel.Area.UserWidth',
    modeName: 'SeedsPanel.Mode.Name',
  },
  WorkingSetting: {
    isOpen: 'WorkingSettingPanel.Area.IsOpen',
    openWidth: 'WorkingSettingPanel.Area.OpenWidth',
    userWidth: 'WorkingSettingPanel.Area.UserWidth',
    modeName: 'WorkingSettingPanel.Mode.Name',
  },
  Harvest: {
    isOpen: 'HarvestPanel.Area.IsOpen',
    openWidth: 'HarvestPanel.Area.OpenWidth',
    userWidth: 'HarvestPanel.Area.UserWidth',
    modeName: 'HarvestPanel.Mode.Name',
  },
};

/** Selectable UI modes per panel (Card/Graph omitted; legacy duplicate 'Chat' excluded). */
export const PANEL_UI_MODES: Readonly<Record<CollapsiblePanelId, readonly string[]>> = {
  Thinktank: ['Filter', 'Project', 'Aiview', 'Aichat', 'Settings'],
  Seeds: ['Filter', 'Project', 'Aiview', 'Aichat', 'Settings'],
  WorkingSetting: [
    'Filter',
    'Panes',
    'Aiview',
    'Aichat',
    'Texteditor',
    'Chatsetting',
    'Skillsetting',
    'Markdown',
    'Datagrid',
    'Html',
  ],
  Harvest: ['Aiview', 'Aichat', 'Settings'],
};

export function clampAreaWidth(widthPx: number): number {
  if (!Number.isFinite(widthPx)) return MIN_AREA_WIDTH;
  return Math.max(MIN_AREA_WIDTH, Math.min(MAX_AREA_WIDTH, Math.round(widthPx)));
}

export function forEditAreaWidth(viewportWidth: number): number {
  if (!Number.isFinite(viewportWidth) || viewportWidth <= 0) {
    return INIT_AREA_WIDTH.Thinktank;
  }
  const panelWidth = Math.round(viewportWidth * FOR_EDIT_RATIO);
  return Math.max(MIN_AREA_WIDTH, panelWidth - PANEL_CHROME_WIDTH);
}

export function resolveAreaWidth(
  panel: CollapsiblePanelId,
  mode: AreaWidthMode,
  userWidth: number,
  viewportWidth: number,
): number {
  if (mode === 'foredit') {
    return viewportWidth > 0 ? forEditAreaWidth(viewportWidth) : clampAreaWidth(userWidth);
  }
  if (mode === 'user') {
    return clampAreaWidth(userWidth);
  }
  return INIT_AREA_WIDTH[panel];
}

export interface ResolvedPanelLayoutEntry {
  readonly panel: CollapsiblePanelId;
  readonly visible: boolean;
  /** Effective open state after responsive auto-collapse. */
  readonly isOpen: boolean;
  /** True when the panel is open in StatusStore but temporarily collapsed due to narrow viewport. */
  readonly autoCollapsed: boolean;
  /** Canonical desired width before narrow-viewport adjustment. */
  readonly desiredWidth: number;
  /** Effective rendered width (px) when open (0 when closed or auto-collapsed). */
  readonly width: number;
}

export interface ResponsivePanelLayoutInput {
  readonly panels: Readonly<Record<CollapsiblePanelId, PanelAreaState>>;
  readonly panelDisplayMode: string;
  readonly viewportWidth: number;
  readonly focusedPanel?: string;
  readonly preferredPanel?: CollapsiblePanelId | null;
}

export interface ResponsivePanelLayoutResult {
  readonly viewportWidth: number;
  readonly workingWidth: number;
  readonly isNarrowAdjusted: boolean;
  readonly panels: Readonly<Record<CollapsiblePanelId, ResolvedPanelLayoutEntry>>;
}

/** First-to-collapse -> last-to-collapse priority order on narrow viewports. */
const AUTO_COLLAPSE_ORDER: readonly CollapsiblePanelId[] = [
  'Harvest',
  'Seeds',
  'WorkingSetting',
  'Thinktank',
];

/**
 * Compute effective open/width state for all 4 collapsible panels given the current viewport width.
 * - On wide viewports (Working >= MIN_WORKING_WIDTH with all open panels at canonical widths),
 *   exact canonical defaults (Thinktank 280 + Seeds 280 + Harvest 320 + 4×40 tabs) are preserved unchanged.
 * - On narrow viewports (e.g. 1280px), automatically collapses lower-priority side panels and/or
 *   adjusts widths down to comfortable minimums so Working always retains usable width.
 * - Never mutates persisted StatusStore values; widening the window restores canonical widths automatically.
 */
export function resolveResponsivePanelLayout(
  input: ResponsivePanelLayoutInput,
): ResponsivePanelLayoutResult {
  const { panels, panelDisplayMode, viewportWidth, focusedPanel, preferredPanel } = input;
  const isThinkMode = panelDisplayMode === 'Think';
  const visiblePanels: readonly CollapsiblePanelId[] = isThinkMode
    ? ['Thinktank', 'Seeds', 'WorkingSetting', 'Harvest']
    : ['Thinktank', 'WorkingSetting'];
  const visibleSet = new Set<CollapsiblePanelId>(visiblePanels);
  const tabChrome = visiblePanels.length * PANEL_TAB_WIDTH;

  const desired: Record<CollapsiblePanelId, number> = {
    Thinktank: resolveAreaWidth('Thinktank', panels.Thinktank.openWidth, panels.Thinktank.userWidth, viewportWidth),
    Seeds: resolveAreaWidth('Seeds', panels.Seeds.openWidth, panels.Seeds.userWidth, viewportWidth),
    WorkingSetting: resolveAreaWidth(
      'WorkingSetting',
      panels.WorkingSetting.openWidth,
      panels.WorkingSetting.userWidth,
      viewportWidth,
    ),
    Harvest: resolveAreaWidth('Harvest', panels.Harvest.openWidth, panels.Harvest.userWidth, viewportWidth),
  };

  const openVisible = visiblePanels.filter((p) => panels[p].isOpen);

  const buildEntries = (
    openSet: ReadonlySet<CollapsiblePanelId>,
    widths: Readonly<Record<CollapsiblePanelId, number>>,
  ): Record<CollapsiblePanelId, ResolvedPanelLayoutEntry> => {
    const out = {} as Record<CollapsiblePanelId, ResolvedPanelLayoutEntry>;
    for (const panel of COLLAPSIBLE_PANELS) {
      const visible = visibleSet.has(panel);
      const storeOpen = visible && panels[panel].isOpen;
      const effectiveOpen = storeOpen && openSet.has(panel);
      out[panel] = {
        panel,
        visible,
        isOpen: effectiveOpen,
        autoCollapsed: storeOpen && !effectiveOpen,
        desiredWidth: desired[panel],
        width: effectiveOpen ? widths[panel] : 0,
      };
    }
    return out;
  };

  if (!Number.isFinite(viewportWidth) || viewportWidth <= 0) {
    const openSet = new Set(openVisible);
    return {
      viewportWidth: 0,
      workingWidth: 0,
      isNarrowAdjusted: false,
      panels: buildEntries(openSet, desired),
    };
  }

  const availableForAreas = Math.max(0, viewportWidth - tabChrome - MIN_WORKING_WIDTH);
  const totalDesired = openVisible.reduce((sum, p) => sum + desired[p] + PANEL_SPLITTER_WIDTH, 0);

  // Wide viewport fast path: preserve exact canonical/user widths with zero adjustment
  if (totalDesired <= availableForAreas) {
    const openSet = new Set(openVisible);
    return {
      viewportWidth,
      workingWidth: Math.max(0, viewportWidth - tabChrome - totalDesired),
      isNarrowAdjusted: false,
      panels: buildEntries(openSet, desired),
    };
  }

  // Build collapse order (first to collapse -> last to collapse), protecting focused & user-preferred panels
  const collapseQueue = AUTO_COLLAPSE_ORDER.filter((p) => openVisible.includes(p));
  const deprioritizeCollapse = (target: CollapsiblePanelId | null | undefined) => {
    if (!target) return;
    const idx = collapseQueue.indexOf(target);
    if (idx >= 0) {
      collapseQueue.splice(idx, 1);
      collapseQueue.push(target);
    }
  };
  if (focusedPanel && isCollapsiblePanel(focusedPanel)) {
    deprioritizeCollapse(focusedPanel);
  }
  deprioritizeCollapse(preferredPanel);

  const floorWidthFor = (panel: CollapsiblePanelId, openCount: number): number =>
    Math.min(desired[panel], openCount > 1 ? AUTO_COLLAPSE_MIN_PANEL_WIDTH : MIN_AREA_WIDTH);

  const kept = [...openVisible];
  let collapseCursor = 0;

  while (kept.length > 0) {
    const minRequired = kept.reduce(
      (sum, p) => sum + floorWidthFor(p, kept.length) + PANEL_SPLITTER_WIDTH,
      0,
    );
    if (minRequired <= availableForAreas) break;

    let victim: CollapsiblePanelId | undefined;
    while (collapseCursor < collapseQueue.length) {
      const candidate = collapseQueue[collapseCursor++];
      if (kept.includes(candidate)) {
        victim = candidate;
        break;
      }
    }
    if (!victim) break;
    kept.splice(kept.indexOf(victim), 1);
  }

  const effectiveWidths: Record<CollapsiblePanelId, number> = { ...desired };
  const keptSet = new Set(kept);

  if (kept.length > 0) {
    const areaBudget = Math.max(0, availableForAreas - kept.length * PANEL_SPLITTER_WIDTH);
    const sumDesired = kept.reduce((sum, p) => sum + desired[p], 0);
    if (sumDesired > areaBudget) {
      const minMap: Partial<Record<CollapsiblePanelId, number>> = {};
      let sumMin = 0;
      let desiredExcess = 0;
      for (const p of kept) {
        const floorW = floorWidthFor(p, kept.length);
        minMap[p] = floorW;
        sumMin += floorW;
        desiredExcess += Math.max(0, desired[p] - floorW);
      }
      const excess = Math.max(0, areaBudget - sumMin);
      let allocated = 0;
      for (const p of kept) {
        const floorW = minMap[p] ?? MIN_AREA_WIDTH;
        const share =
          desiredExcess > 0 ? Math.floor(((desired[p] - floorW) * excess) / desiredExcess) : 0;
        const w = Math.min(desired[p], floorW + share);
        effectiveWidths[p] = w;
        allocated += w;
      }
      let remainder = areaBudget - allocated;
      for (const p of kept) {
        if (remainder <= 0) break;
        if (effectiveWidths[p] < desired[p]) {
          effectiveWidths[p] += 1;
          remainder -= 1;
        }
      }
    }
  }

  const usedByOpen = kept.reduce((sum, p) => sum + effectiveWidths[p] + PANEL_SPLITTER_WIDTH, 0);

  return {
    viewportWidth,
    workingWidth: Math.max(0, viewportWidth - tabChrome - usedByOpen),
    isNarrowAdjusted: true,
    panels: buildEntries(keptSet, effectiveWidths),
  };
}

export function isCollapsiblePanel(panel: string): panel is CollapsiblePanelId {
  return (COLLAPSIBLE_PANELS as readonly string[]).includes(panel);
}

/** Resolve which collapsible panel area a FocusedPanel.Area.* action targets. */
export function resolveTargetCollapsiblePanel(focusedPanel: string): CollapsiblePanelId | null {
  if (focusedPanel === 'Working') return 'WorkingSetting';
  if (isCollapsiblePanel(focusedPanel)) return focusedPanel;
  return null;
}

/** Map a collapsible panel's Mode.Name to canonical `(subPanel, uiComponent)` focus names. */
export function panelModeToFocusTarget(
  panel: CollapsiblePanelId,
  mode: string,
): { subPanel: string; uiComponent: string } {
  if (panel === 'Thinktank' || panel === 'Seeds') {
    switch (mode) {
      case 'Filter':
        return { subPanel: 'Filer', uiComponent: 'ThinkFiler' };
      case 'Project':
        return { subPanel: 'Project', uiComponent: 'TextEditor' };
      case 'Aiview':
        return { subPanel: 'AIView', uiComponent: 'MarkdownViewer' };
      case 'Aichat':
      case 'Chat':
        return { subPanel: 'AIChat', uiComponent: 'AIChatTextBox' };
      case 'Settings':
        return { subPanel: `${panel}Config`, uiComponent: 'None' };
      default:
        return { subPanel: 'Filer', uiComponent: 'ThinkFiler' };
    }
  }

  if (panel === 'WorkingSetting') {
    switch (mode) {
      case 'Filter':
        return { subPanel: 'Filer', uiComponent: 'ThinkFiler' };
      case 'Panes':
        return { subPanel: 'PanesConfig', uiComponent: 'None' };
      case 'Aiview':
        return { subPanel: 'AIView', uiComponent: 'MarkdownViewer' };
      case 'Aichat':
      case 'Chat':
        return { subPanel: 'AIChat', uiComponent: 'AIChatTextBox' };
      case 'Texteditor':
        return { subPanel: 'TextEditorConfig', uiComponent: 'None' };
      case 'Chatsetting':
        return { subPanel: 'ChatConfig', uiComponent: 'None' };
      case 'Skillsetting':
        return { subPanel: 'SkillConfig', uiComponent: 'None' };
      case 'Markdown':
        return { subPanel: 'MarkdownConfig', uiComponent: 'None' };
      case 'Datagrid':
        return { subPanel: 'DataGridConfig', uiComponent: 'None' };
      case 'Html':
        return { subPanel: 'HtmlConfig', uiComponent: 'None' };
      default:
        return { subPanel: 'PanesConfig', uiComponent: 'None' };
    }
  }

  // Harvest
  switch (mode) {
    case 'Aichat':
    case 'Chat':
      return { subPanel: 'AIChat', uiComponent: 'AIChatTextBox' };
    case 'Settings':
      return { subPanel: 'HarvestConfig', uiComponent: 'None' };
    case 'Aiview':
    default:
      return { subPanel: 'AIView', uiComponent: 'MarkdownViewer' };
  }
}
