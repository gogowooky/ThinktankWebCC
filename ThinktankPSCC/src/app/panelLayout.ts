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
/** VerticalTabBar (40px) + Splitter (3px) */
export const PANEL_CHROME_WIDTH = 43;
export const FOR_EDIT_RATIO = 0.3;
export const STEP_WIDTH_DELTA = 60;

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
