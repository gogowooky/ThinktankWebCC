import type { CycleDirection, StatusStore } from './statusStore.ts';

export type FocusMemoryPanel =
  | 'Thinktank'
  | 'Seeds'
  | 'WorkingSetting'
  | 'Working'
  | 'Harvest'
  | 'ToolBar';

export interface KeyFocusState {
  readonly panel: string;
  readonly subPanel: string;
  readonly uiComponent: string;
}

export interface FocusMemoryIds {
  readonly subKey: string;
  readonly uiKey: string;
}

export const FOCUS_MEMORY_MAP: Readonly<Record<FocusMemoryPanel, FocusMemoryIds>> = {
  Thinktank: {
    subKey: 'Thinktank.FocusMemory.SubPanel',
    uiKey: 'Thinktank.FocusMemory.UIComponent',
  },
  Seeds: {
    subKey: 'Seeds.FocusMemory.SubPanel',
    uiKey: 'Seeds.FocusMemory.UIComponent',
  },
  WorkingSetting: {
    subKey: 'WorkingSetting.FocusMemory.SubPanel',
    uiKey: 'WorkingSetting.FocusMemory.UIComponent',
  },
  Working: {
    subKey: 'Working.FocusMemory.PaneTitle',
    uiKey: 'Working.FocusMemory.UIComponent',
  },
  Harvest: {
    subKey: 'Harvest.FocusMemory.SubPanel',
    uiKey: 'Harvest.FocusMemory.UIComponent',
  },
  ToolBar: {
    subKey: 'ToolBar.FocusMemory.SubPanel',
    uiKey: 'ToolBar.FocusMemory.UIComponent',
  },
};

export interface FocusEnvironment {
  /** Panels eligible when cycling `Thinktank.KeyFocused.Panel`. */
  getPanelOrder?: () => readonly string[];
  /** Currently open Working pane titles in display order (for FocusMemory fallback and SubPanel cycling). */
  getOpenWorkingPanes?: () => readonly string[];
  /** Resolve the UIComponent corresponding to a Working pane title (used on fallback & restoration). */
  getUiComponentForWorkingPane?: (paneTitle: string) => string;
  /** SubPanels available in a non-Working panel (for `cycle Thinktank.KeyFocused.SubPanel`). */
  getSubPanelsForPanel?: (panel: string) => readonly string[];
  /** Optional default (subPanel, uiComponent) for a panel that has not been visited yet. */
  getDefaultTargetForPanel?: (panel: string) => { subPanel: string; uiComponent: string } | null;
  /** Optional check for whether a collapsible panel's area is currently open. */
  isPanelOpen?: (panel: string) => boolean;
}

function isMemoryPanel(panel: string): panel is FocusMemoryPanel {
  return Object.prototype.hasOwnProperty.call(FOCUS_MEMORY_MAP, panel);
}

/**
 * Manages `Thinktank.KeyFocused.*` and `*.FocusMemory.*`:
 * - Automatically records the departing panel's SubPanel (or PaneTitle for Working) and UIComponent
 *   at the moment focus leaves that panel.
 * - Restores the remembered target when refocusing that panel.
 * - For `Working`, if the remembered PaneTitle is no longer open, falls back to the first open pane
 *   (or `'None'` when no panes are open).
 * - Session-only (`persist: false`, `writable: false`).
 */
export class FocusMemoryManager {
  private readonly store: StatusStore;
  private readonly env: FocusEnvironment;

  constructor(store: StatusStore, env: FocusEnvironment = {}) {
    this.store = store;
    this.env = env;
  }

  getCurrentFocus(): KeyFocusState {
    return {
      panel: this.store.getString('Thinktank.KeyFocused.Panel'),
      subPanel: this.store.getString('Thinktank.KeyFocused.SubPanel'),
      uiComponent: this.store.getString('Thinktank.KeyFocused.UIComponent'),
    };
  }

  getRemembered(panel: FocusMemoryPanel): { subPanel: string; uiComponent: string } {
    const keys = FOCUS_MEMORY_MAP[panel];
    return {
      subPanel: this.store.getString(keys.subKey),
      uiComponent: this.store.getString(keys.uiKey),
    };
  }

  private recordDeparture(panel: string, subPanel: string, uiComponent: string): void {
    if (!isMemoryPanel(panel)) return;
    // Do not overwrite remembered subPanel/uiComponent when departing a closed panel (None/None).
    if (subPanel === 'None' && uiComponent === 'None') return;
    const keys = FOCUS_MEMORY_MAP[panel];
    this.store.setInternal(keys.subKey, subPanel);
    this.store.setInternal(keys.uiKey, uiComponent);
  }

  private resolveRestoredTarget(panel: string): { subPanel: string; uiComponent: string } {
    if (!isMemoryPanel(panel)) {
      const subPanels = this.env.getSubPanelsForPanel?.(panel) ?? [];
      return { subPanel: subPanels[0] ?? 'None', uiComponent: 'None' };
    }
    if (panel !== 'Working' && panel !== 'ToolBar' && this.env.isPanelOpen && !this.env.isPanelOpen(panel)) {
      return { subPanel: 'None', uiComponent: 'None' };
    }
    const remembered = this.getRemembered(panel);

    if (panel === 'Working') {
      const openPanes = this.env.getOpenWorkingPanes?.() ?? [];
      if (remembered.subPanel !== 'None' && openPanes.includes(remembered.subPanel)) {
        const ui =
          remembered.uiComponent !== 'None'
            ? remembered.uiComponent
            : (this.env.getUiComponentForWorkingPane?.(remembered.subPanel) ?? 'None');
        return { subPanel: remembered.subPanel, uiComponent: ui };
      }
      // Fallback to first open pane if the remembered pane was closed (or nothing remembered yet).
      const fallbackPane = openPanes[0] ?? 'None';
      const fallbackUi =
        openPanes.length > 0
          ? (this.env.getUiComponentForWorkingPane?.(fallbackPane) ?? remembered.uiComponent)
          : 'None';
      return { subPanel: fallbackPane, uiComponent: fallbackUi };
    }

    if (remembered.subPanel === 'None' && remembered.uiComponent === 'None') {
      const def = this.env.getDefaultTargetForPanel?.(panel);
      if (def) return def;
    }

    return remembered;
  }

  /**
   * Move focus to an explicit `(panel, subPanel, uiComponent)`.
   * Automatically records the departing panel's focus into FocusMemory when switching panels.
   */
  setFocus(target: KeyFocusState): KeyFocusState {
    const prev = this.getCurrentFocus();
    if (prev.panel !== target.panel) {
      this.recordDeparture(prev.panel, prev.subPanel, prev.uiComponent);
    }
    this.store.setInternal('Thinktank.KeyFocused.Panel', target.panel);
    this.store.setInternal('Thinktank.KeyFocused.SubPanel', target.subPanel);
    this.store.setInternal('Thinktank.KeyFocused.UIComponent', target.uiComponent);
    return this.getCurrentFocus();
  }

  /**
   * Focus a panel and restore its FocusMemory target (falling back to the first pane
   * if the remembered Working pane has been closed).
   */
  focusPanel(panel: string): KeyFocusState {
    const prev = this.getCurrentFocus();
    if (prev.panel !== panel) {
      this.recordDeparture(prev.panel, prev.subPanel, prev.uiComponent);
    }
    const restored = this.resolveRestoredTarget(panel);
    this.store.setInternal('Thinktank.KeyFocused.Panel', panel);
    this.store.setInternal('Thinktank.KeyFocused.SubPanel', restored.subPanel);
    this.store.setInternal('Thinktank.KeyFocused.UIComponent', restored.uiComponent);
    return this.getCurrentFocus();
  }

  /**
   * Register the `cycle` apply hooks on `Thinktank.KeyFocused.Panel` and `Thinktank.KeyFocused.SubPanel`
   * so `cycle Thinktank.KeyFocused.Panel next|prev` and `cycle Thinktank.KeyFocused.SubPanel next|prev`
   * move focus and honor FocusMemory.
   */
  installCycleHooks(): () => void {
    const uninstallPanel = this.store.registerCycleHook(
      'Thinktank.KeyFocused.Panel',
      ({ currentValue, direction }) => this.handleCyclePanel(String(currentValue), direction),
    );
    const uninstallSubPanel = this.store.registerCycleHook(
      'Thinktank.KeyFocused.SubPanel',
      ({ currentValue, direction }) => this.handleCycleSubPanel(String(currentValue), direction),
    );
    return () => {
      uninstallPanel();
      uninstallSubPanel();
    };
  }

  private handleCyclePanel(currentPanel: string, direction: CycleDirection): string {
    const order = this.env.getPanelOrder?.() ?? ['Thinktank', 'Seeds', 'WorkingSetting', 'Working', 'Harvest'];
    if (order.length === 0) return currentPanel;

    const idx = order.indexOf(currentPanel);
    const nextIdx =
      idx < 0
        ? 0
        : (idx + (direction === 'next' ? 1 : -1) + order.length) % order.length;
    const nextPanel = order[nextIdx];

    if (currentPanel !== nextPanel) {
      const prev = this.getCurrentFocus();
      this.recordDeparture(prev.panel, prev.subPanel, prev.uiComponent);
    }
    const restored = this.resolveRestoredTarget(nextPanel);
    this.store.setInternal('Thinktank.KeyFocused.SubPanel', restored.subPanel);
    this.store.setInternal('Thinktank.KeyFocused.UIComponent', restored.uiComponent);
    return nextPanel;
  }

  private handleCycleSubPanel(currentSubPanel: string, direction: CycleDirection): string {
    const panel = this.store.getString('Thinktank.KeyFocused.Panel');
    const items =
      panel === 'Working'
        ? (this.env.getOpenWorkingPanes?.() ?? [])
        : (this.env.getSubPanelsForPanel?.(panel) ?? []);
    if (items.length === 0) return currentSubPanel;

    const idx = items.indexOf(currentSubPanel);
    const nextIdx =
      idx < 0
        ? 0
        : (idx + (direction === 'next' ? 1 : -1) + items.length) % items.length;
    return items[nextIdx];
  }
}
