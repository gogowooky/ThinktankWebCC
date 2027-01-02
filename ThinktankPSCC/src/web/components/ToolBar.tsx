import React, { useEffect, useRef } from 'react';
import { formatCopyrightBarText } from '../../app/buildInfo.ts';
import type { PsccController, PsccSnapshot } from '../../app/psccController.ts';

export type ToolBarModeName =
  | 'Highlighter'
  | 'KeyAction'
  | 'Search'
  | 'Reminder'
  | 'Copyright';

interface ModeMeta {
  readonly id: ToolBarModeName;
  readonly label: string;
  readonly placeholder: string;
  readonly icon: React.ReactNode;
}

const TOOLBAR_MODES: readonly ModeMeta[] = [
  {
    id: 'Highlighter',
    label: 'Highlighter',
    placeholder: '例: 語1 語2, グループ2...',
    icon: (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="m9 11-6 6v3h9l3-3" />
        <path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4" />
      </svg>
    ),
  },
  {
    id: 'KeyAction',
    label: 'KeyAction',
    placeholder: 'KeyAction',
    icon: (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="2" y="4" width="20" height="16" rx="2" />
        <path d="M6 8h.001M10 8h.001M14 8h.001M18 8h.001M8 12h.001M12 12h.001M16 12h.001M7 16h10" />
      </svg>
    ),
  },
  {
    id: 'Search',
    label: 'Search',
    placeholder: '外部検索キーワード... (Enterで検索 / Alt+Enterでサイト選択)',
    icon: (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="11" cy="11" r="8" />
        <line x1="21" y1="21" x2="16.65" y2="16.65" />
      </svg>
    ),
  },
  {
    id: 'Reminder',
    label: 'Reminder',
    placeholder: 'リマインダーメモ...',
    icon: (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
        <path d="M13.73 21a2 2 0 0 1-3.46 0" />
      </svg>
    ),
  },
  {
    id: 'Copyright',
    label: 'Copyright',
    placeholder: 'Copyright',
    icon: (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="12" r="10" />
        <path d="M14.83 14.83a4 4 0 1 1 0-5.66" />
      </svg>
    ),
  },
];

const COPYRIGHT_TEXT = formatCopyrightBarText();

function vaultDisplayName(root?: string | null): string {
  if (!root) return '未選択';
  const parts = root.replace(/\\/g, '/').split('/').filter(Boolean);
  return parts[parts.length - 1] || root;
}

export interface ToolBarProps {
  readonly snap: PsccSnapshot;
  readonly controller: PsccController;
  readonly showBindingsDrawer: boolean;
  readonly onToggleBindingsDrawer: () => void;
  readonly showStatusesDrawer: boolean;
  readonly onToggleStatusesDrawer: () => void;
  readonly onOpenVaultClick: () => void;
}

/**
 * 5-mode bottom ToolBar (28px, always visible; Command and Status modes omitted).
 * Modes: Highlighter / KeyAction / Search / Reminder / Copyright.
 * Includes DisplayMode toggle, Vault chip, ExMode badge, KeyBindings drawer, and Statuses drawer.
 */
export const ToolBar = React.memo(function ToolBar({
  snap,
  controller,
  showBindingsDrawer,
  onToggleBindingsDrawer,
  showStatusesDrawer,
  onToggleStatusesDrawer,
  onOpenVaultClick,
}: ToolBarProps) {
  const rawMode = snap.toolBarMode as string;
  const mode: ToolBarModeName = TOOLBAR_MODES.some((m) => m.id === rawMode)
    ? (rawMode as ToolBarModeName)
    : 'Copyright';
  const isThinkMode = snap.panelDisplayMode === 'Think';
  const inputRef = useRef<HTMLInputElement | null>(null);

  const statusCount = controller.registry.listStatuses().length;

  // Focus text input when ToolBar is programmatically focused via keyboard / mode switch
  useEffect(() => {
    if (snap.focus.panel === 'ToolBar') {
      if (mode === 'Highlighter' || mode === 'Search' || mode === 'Reminder') {
        inputRef.current?.focus({ preventScroll: true });
      }
    }
  }, [snap.focus.panel, snap.focus.subPanel, snap.domFocusVersion, mode]);

  const currentMeta = TOOLBAR_MODES.find((m) => m.id === mode) ?? TOOLBAR_MODES[TOOLBAR_MODES.length - 1];

  const activeInputValue =
    mode === 'Highlighter'
      ? snap.highlighterText
      : mode === 'Search'
        ? snap.toolBarSearchText
        : mode === 'Reminder'
          ? snap.toolBarReminderText
          : '';

  const tipHandlers = (label: string) => ({
    'data-tb-tip': label,
  });

  const handleModeSelect = (nextMode: ToolBarModeName) => {
    controller.executeExpression(`set ToolBar.Mode.Name ${nextMode}`);
    controller.setFocus({ panel: 'ToolBar', subPanel: nextMode, uiComponent: 'None' });
  };

  const handleTextChange = (val: string) => {
    if (mode === 'Highlighter') {
      controller.store.set('ToolBar.HighlighterMode.Text', val);
    } else if (mode === 'Search') {
      controller.store.set('ToolBar.SearchMode.Text', val);
    } else if (mode === 'Reminder') {
      controller.store.set('ToolBar.ReminderMode.Text', val);
    }
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      if (mode === 'Highlighter' && snap.highlighterText.trim()) {
        e.preventDefault();
        controller.addHighlighterHistory(snap.highlighterText);
      } else if (mode === 'Search') {
        e.preventDefault();
        controller.executeExpression('ToolBar.Text.Search mode=search');
      }
    }
  };

  const renderCenter = () => {
    if (mode === 'KeyAction') {
      const ka = snap.keyActionState;
      const focusDisplay = `${snap.focus.panel}.${snap.focus.subPanel}.${snap.focus.uiComponent}`;
      return (
        <div className="pscc-tb-keyaction" data-toolbar-panel="KeyAction" data-focus-primary="true" tabIndex={-1}>
          <span className="pscc-ka-pair">
            <span className="pscc-ka-label">FOCUS</span>
            <span className="pscc-ka-val focus">{focusDisplay}</span>
          </span>
          <span className="pscc-ka-sep">|</span>
          <span className="pscc-ka-pair">
            <span className="pscc-ka-label">mod</span>
            <span className="pscc-ka-val">{ka.modifiers}</span>
          </span>
          <span className="pscc-ka-pair">
            <span className="pscc-ka-label">key</span>
            <span className="pscc-ka-val">{ka.key}</span>
          </span>
          <span className="pscc-ka-pair">
            <span className="pscc-ka-label">mouse</span>
            <span className="pscc-ka-val">{ka.mouse}</span>
          </span>
          <span className="pscc-ka-sep">|</span>
          <span className="pscc-ka-pair">
            <span className="pscc-ka-label">exmode</span>
            <span className={`pscc-ka-val${snap.exMode !== 'None' ? ' exmode' : ''}`}>
              {snap.exMode}
              {snap.exModeModKey ? `(${snap.exModeModKey})` : ''}
            </span>
          </span>
          <span className="pscc-ka-sep">|</span>
          <span className="pscc-ka-pair action">
            <span className="pscc-ka-label">action</span>
            <span className="pscc-ka-val action">{ka.lastActionDisplay}</span>
          </span>
        </div>
      );
    }

    if (mode === 'Copyright') {
      return (
        <div
          className="pscc-tb-copyright"
          data-toolbar-panel="Copyright"
          data-focus-primary="true"
          tabIndex={-1}
          {...tipHandlers(COPYRIGHT_TEXT)}
        >
          <span>{COPYRIGHT_TEXT}</span>
        </div>
      );
    }

    // Input-based modes: Highlighter, Search, Reminder
    return (
      <div className="pscc-tb-input-wrap" data-toolbar-panel={mode}>
        {mode === 'Highlighter' && (
          <div className="pscc-tb-hl-opts" role="group" aria-label="ハイライト検索オプション">
            <button
              type="button"
              className={`pscc-hl-opt-btn${snap.highlighterOptions.isCaseSensitive ? ' active' : ''}`}
              aria-pressed={snap.highlighterOptions.isCaseSensitive}
              {...tipHandlers('大文字・小文字を区別 (ToolBar.HighlighterMode.IsCaseSensitive)')}
              onClick={() => controller.executeExpression('toggle ToolBar.HighlighterMode.IsCaseSensitive')}
            >
              aA
            </button>
            <button
              type="button"
              className={`pscc-hl-opt-btn${snap.highlighterOptions.isRegex ? ' active' : ''}`}
              aria-pressed={snap.highlighterOptions.isRegex}
              {...tipHandlers('正規表現 (ToolBar.HighlighterMode.IsRegex)')}
              onClick={() => controller.executeExpression('toggle ToolBar.HighlighterMode.IsRegex')}
            >
              .*
            </button>
            <button
              type="button"
              className={`pscc-hl-opt-btn${snap.highlighterOptions.isWidthSensitive ? ' active' : ''}`}
              aria-pressed={snap.highlighterOptions.isWidthSensitive}
              {...tipHandlers('全角・半角を区別 (ToolBar.HighlighterMode.IsWidthSensitive)')}
              onClick={() => controller.executeExpression('toggle ToolBar.HighlighterMode.IsWidthSensitive')}
            >
              全半
            </button>
          </div>
        )}

        {mode === 'Search' && (
          <button
            type="button"
            className={`pscc-btn mini pscc-tb-search-site${snap.searchMenuOpen ? ' active' : ''}`}
            {...tipHandlers('検索サイトを選択 (Alt+Enter / ToolBar.Text.ShowMenu mode=search)')}
            onClick={() => controller.executeExpression('ToolBar.Text.ShowMenu mode=search')}
          >
            {snap.toolBarSearchSiteId} ▾
          </button>
        )}

        <input
          ref={inputRef}
          id="StatusBarTextInput"
          className="pscc-tb-input"
          data-focus-primary="true"
          type="text"
          aria-label={`ToolBar ${mode} 入力`}
          value={activeInputValue}
          placeholder={currentMeta.placeholder}
          list={mode === 'Highlighter' ? 'pscc-hl-history' : undefined}
          onChange={(e) => handleTextChange(e.target.value)}
          onFocus={() => {
            if (snap.focus.panel !== 'ToolBar' || snap.focus.subPanel !== mode) {
              controller.setFocus(
                { panel: 'ToolBar', subPanel: mode, uiComponent: 'None' },
                { syncDomFocus: false },
              );
            }
          }}
          onBlur={() => {
            if (mode === 'Highlighter' && snap.highlighterText.trim()) {
              controller.addHighlighterHistory(snap.highlighterText);
            }
          }}
          onKeyDown={handleInputKeyDown}
          spellCheck={false}
          autoComplete="off"
        />

        {mode === 'Highlighter' && snap.highlighterHistory.length > 0 && (
          <datalist id="pscc-hl-history">
            {snap.highlighterHistory.map((h) => (
              <option key={h} value={h} />
            ))}
          </datalist>
        )}

        {activeInputValue && (
          <button
            type="button"
            className="pscc-tb-icon-btn"
            aria-label="入力をクリア"
            {...tipHandlers('クリア (Alt+C)')}
            onClick={() => controller.executeExpression('ToolBar.Text.Clear mode=current')}
          >
            ×
          </button>
        )}

        {mode === 'Search' && (
          <button
            type="button"
            className="pscc-btn mini primary"
            {...tipHandlers('外部ブラウザで検索 (Enter)')}
            onClick={() => controller.executeExpression('ToolBar.Text.Search mode=search')}
          >
            検索
          </button>
        )}

        {/* Search Site Picker Popup */}
        {mode === 'Search' && snap.searchMenuOpen && (
          <div className="pscc-tb-popup pscc-search-popup" role="menu" aria-label="検索サイト選択">
            <div className="pscc-popover-title">検索サイト選択（外部ブラウザで開きます）</div>
            {snap.searchSites.map((site) => (
              <button
                type="button"
                key={site.id}
                role="menuitem"
                className={`pscc-menu-item${site.id.toLowerCase() === snap.toolBarSearchSiteId.toLowerCase() ? ' active' : ''}`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  controller.selectSearchSite(site.id, true);
                }}
              >
                <strong>{site.id}</strong> · {site.description}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <footer
      className={`pscc-statusbar${snap.focus.panel === 'ToolBar' ? ' focused' : ''}`}
      data-key-panel="ToolBar"
      data-key-subpanel={mode}
      data-toolbar-mode={mode}
      tabIndex={-1}
      onMouseDown={() =>
        controller.setFocus(
          { panel: 'ToolBar', subPanel: mode, uiComponent: 'None' },
          { syncDomFocus: false },
        )
      }
    >
      {/* Left: ExecutionMode indicator | DisplayMode toggle | Vault | ExMode */}
      <div className="pscc-statusbar-left">
        <span
          className="pscc-tb-indicator"
          {...tipHandlers(
            `実行モード: ${snap.hostKind === 'webview2' ? 'PC (WebView2)' : 'Memory'} · Sync: ${snap.syncState}`,
          )}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
            <rect x="2" y="3" width="20" height="14" rx="2" />
            <line x1="8" y1="21" x2="16" y2="21" />
            <line x1="12" y1="17" x2="12" y2="21" />
          </svg>
        </span>
        <span className="pscc-tb-divider" />
        <button
          type="button"
          className={`pscc-tb-icon-btn${isThinkMode ? ' active' : ''}`}
          aria-label={isThinkMode ? 'Thinkモード（Editモードへ切替）' : 'Editモード（Thinkモードへ切替）'}
          {...tipHandlers(
            isThinkMode ? 'Thinkモード（クリックでEditモードへ切替）' : 'Editモード（クリックでThinkモードへ切替）',
          )}
          onClick={(e) => {
            e.stopPropagation();
            controller.executeExpression(
              `set Application.PanelDisplay.Mode ${isThinkMode ? 'Edit' : 'Think'}`,
            );
          }}
        >
          {isThinkMode ? (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
              <rect x="3" y="3" width="18" height="18" rx="2" />
              <line x1="8" y1="3" x2="8" y2="21" />
              <line x1="13" y1="3" x2="13" y2="21" />
              <line x1="18" y1="3" x2="18" y2="21" />
            </svg>
          ) : (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
              <rect x="3" y="3" width="18" height="18" rx="2" />
              <line x1="9" y1="3" x2="9" y2="21" />
            </svg>
          )}
        </button>
        <span className="pscc-tb-divider" />
        <button
          type="button"
          className="pscc-vault-chip"
          {...tipHandlers(`Vault: ${snap.vault?.root ?? '未選択'}（クリックで切替）`)}
          onClick={(e) => {
            e.stopPropagation();
            onOpenVaultClick();
          }}
        >
          {vaultDisplayName(snap.vault?.root)}
        </button>
        {snap.exMode !== 'None' && (
          <span className="pscc-badge exmode" {...tipHandlers('拡張ショートカットモード')}>
            {snap.exMode}
            {snap.exModeModKey ? ` (${snap.exModeModKey})` : ''}
          </span>
        )}
      </div>

      {/* Center: Mode-specific ToolBar Content */}
      <div className="pscc-statusbar-center pscc-tb-center">{renderCenter()}</div>

      {/* Right: 6 Mode Switch Icons + KeyBindings & Statuses Drawer Toggles */}
      <div className="pscc-statusbar-right">
        <div className="pscc-tb-modes" role="tablist" aria-label="ToolBarモード切替 (Alt+A → Z/Shift+Z)">
          {TOOLBAR_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={mode === m.id}
              aria-label={m.label}
              className={`pscc-tb-mode-btn${mode === m.id ? ' active' : ''}`}
              data-toolbar-mode-btn={m.id}
              {...tipHandlers(`${m.label} モード (Alt+A → Z/Shift+Z)`)}
              onClick={(e) => {
                e.stopPropagation();
                handleModeSelect(m.id);
              }}
            >
              {m.icon}
            </button>
          ))}
        </div>

        <span className="pscc-tb-divider" />

        <button
          type="button"
          className={`pscc-btn mini ${showBindingsDrawer ? 'active' : ''}`}
          data-toolbar-drawer-btn="keybindings"
          {...tipHandlers('キーバインディング一覧')}
          onClick={(e) => {
            e.stopPropagation();
            onToggleBindingsDrawer();
          }}
        >
          キー ({snap.implementedBindingsCount}/{snap.bindingsCount})
        </button>

        <button
          type="button"
          className={`pscc-btn mini ${showStatusesDrawer ? 'active' : ''}`}
          data-toolbar-drawer-btn="statuses"
          {...tipHandlers('ステータス一覧')}
          onClick={(e) => {
            e.stopPropagation();
            onToggleStatusesDrawer();
          }}
        >
          ステータス ({statusCount})
        </button>
      </div>
    </footer>
  );
});
