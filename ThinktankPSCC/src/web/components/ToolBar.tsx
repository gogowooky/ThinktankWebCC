import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { PsccController, PsccSnapshot } from '../../app/psccController.ts';

export type ToolBarModeName =
  | 'Status'
  | 'Highlighter'
  | 'KeyAction'
  | 'Command'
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
    id: 'Status',
    label: 'Status',
    placeholder: 'Status IDs (CSV)...',
    icon: (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
      </svg>
    ),
  },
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
    id: 'Command',
    label: 'Command',
    placeholder: 'Action ID / set|toggle|cycle|step 式...',
    icon: (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <polyline points="4 17 10 11 4 5" />
        <line x1="12" y1="19" x2="20" y2="19" />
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

const COPYRIGHT_TEXT = 'ThinktankPSCC · Local-first Knowledge Workspace · © Thinktank';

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
  readonly onOpenVaultClick: () => void;
}

/**
 * 7-mode bottom ToolBar (28px, always visible) ported from TTWebCC `ApplicationStatusBarArea.tsx`.
 * Modes: Status / Highlighter / KeyAction / Command / Search / Reminder / Copyright.
 * Also keeps DisplayMode toggle, compact Vault chip, ExMode badge, and PSCC KeyBindings drawer button.
 */
export const ToolBar = React.memo(function ToolBar({
  snap,
  controller,
  showBindingsDrawer,
  onToggleBindingsDrawer,
  onOpenVaultClick,
}: ToolBarProps) {
  const mode = (snap.toolBarMode as ToolBarModeName) || 'Copyright';
  const isThinkMode = snap.panelDisplayMode === 'Think';
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [statusEditing, setStatusEditing] = useState(false);
  const [statusDraft, setStatusDraft] = useState(snap.toolBarStatusText);
  const [cmdSelectedIdx, setCmdSelectedIdx] = useState(0);
  const [cmdFocused, setCmdFocused] = useState(false);
  const [copyrightCompact, setCopyrightCompact] = useState(false);

  useEffect(() => {
    if (!statusEditing) setStatusDraft(snap.toolBarStatusText);
  }, [snap.toolBarStatusText, statusEditing]);

  useEffect(() => {
    setCmdSelectedIdx(0);
  }, [snap.toolBarCommandText, mode]);

  // Focus text input when ToolBar is programmatically focused via keyboard / mode switch
  useEffect(() => {
    if (snap.focus.panel === 'ToolBar') {
      if (mode === 'Highlighter' || mode === 'Command' || mode === 'Search' || mode === 'Reminder') {
        inputRef.current?.focus({ preventScroll: true });
      }
    }
  }, [snap.focus.panel, snap.focus.subPanel, snap.domFocusVersion, mode]);

  const commandCandidates = useMemo(
    () => (mode === 'Command' ? controller.listCommandCandidates(snap.toolBarCommandText) : []),
    [controller, mode, snap.toolBarCommandText],
  );

  const statusDisplayLine = useMemo(
    () => (mode === 'Status' ? controller.getStatusDisplayLine(snap.toolBarStatusText) : ''),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [controller, mode, snap.toolBarStatusText, snap.statusSnapshot, snap.focus, snap.panes.length],
  );

  const currentMeta = TOOLBAR_MODES.find((m) => m.id === mode) ?? TOOLBAR_MODES[6];

  const activeInputValue =
    mode === 'Highlighter'
      ? snap.highlighterText
      : mode === 'Command'
        ? snap.toolBarCommandText
        : mode === 'Search'
          ? snap.toolBarSearchText
          : mode === 'Reminder'
            ? snap.toolBarReminderText
            : '';

  const handleModeSelect = (nextMode: ToolBarModeName) => {
    controller.executeExpression(`set ToolBar.Mode.Name ${nextMode}`);
    controller.setFocus({ panel: 'ToolBar', subPanel: nextMode, uiComponent: 'None' });
  };

  const handleTextChange = (val: string) => {
    if (mode === 'Highlighter') {
      controller.store.set('ToolBar.HighlighterMode.Text', val);
    } else if (mode === 'Command') {
      controller.store.set('ToolBar.CommandMode.Text', val);
    } else if (mode === 'Search') {
      controller.store.set('ToolBar.SearchMode.Text', val);
    } else if (mode === 'Reminder') {
      controller.store.set('ToolBar.ReminderMode.Text', val);
    }
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (mode === 'Command') {
      if (e.key === 'ArrowDown' && commandCandidates.length > 0) {
        e.preventDefault();
        setCmdSelectedIdx((i) => (i + 1) % commandCandidates.length);
        return;
      }
      if (e.key === 'ArrowUp' && commandCandidates.length > 0) {
        e.preventDefault();
        setCmdSelectedIdx((i) => (i - 1 + commandCandidates.length) % commandCandidates.length);
        return;
      }
      if (e.key === 'Tab' && commandCandidates.length > 0) {
        e.preventDefault();
        const chosen = commandCandidates[Math.min(cmdSelectedIdx, commandCandidates.length - 1)];
        if (chosen) handleTextChange(chosen.id);
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        const trimmed = snap.toolBarCommandText.trim();
        if (!trimmed && commandCandidates.length > 0) {
          handleTextChange(commandCandidates[0].id);
          return;
        }
        const exactAction = controller.registry.hasAction(trimmed);
        const looksLikeCompleteExpr =
          exactAction ||
          trimmed.includes(' ') ||
          /^(set|toggle|cycle|step)\s+/i.test(trimmed);
        if (!looksLikeCompleteExpr && commandCandidates.length > 0) {
          const chosen = commandCandidates[Math.min(cmdSelectedIdx, commandCandidates.length - 1)];
          if (chosen && chosen.id !== trimmed) {
            handleTextChange(chosen.id);
            return;
          }
        }
        controller.executeToolBarCommand(trimmed);
        return;
      }
    }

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
    if (mode === 'Status') {
      if (statusEditing) {
        return (
          <div className="pscc-tb-input-wrap" data-toolbar-panel="Status">
            <input
              className="pscc-tb-input"
              aria-label="Statusモード表示項目"
              value={statusDraft}
              autoFocus
              placeholder="Status IDs (カンマ区切り)"
              onChange={(e) => setStatusDraft(e.target.value)}
              onBlur={() => {
                setStatusEditing(false);
                controller.executeExpression(`set ToolBar.StatusMode.Text ${JSON.stringify(statusDraft)}`);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  setStatusEditing(false);
                  controller.executeExpression(`set ToolBar.StatusMode.Text ${JSON.stringify(statusDraft)}`);
                } else if (e.key === 'Escape') {
                  setStatusEditing(false);
                  setStatusDraft(snap.toolBarStatusText);
                }
              }}
            />
          </div>
        );
      }
      return (
        <div
          className="pscc-tb-status-view"
          data-toolbar-panel="Status"
          data-focus-primary="true"
          tabIndex={0}
          title="クリックまたはフォーカスで表示するStatus ID(CSV)を編集"
          onClick={() => setStatusEditing(true)}
          onFocus={() => setStatusEditing(true)}
        >
          <span>{statusDisplayLine}</span>
        </div>
      );
    }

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
          title="クリックで表示切替"
          onClick={() => setCopyrightCompact((v) => !v)}
        >
          <span>
            {copyrightCompact
              ? `ThinktankPSCC · Panes:${snap.panes.length} · Zoom:${snap.zoom}% · Inbox:${snap.inboxPendingCount} · Sync:${snap.syncState}`
              : COPYRIGHT_TEXT}
          </span>
        </div>
      );
    }

    // Input-based modes: Highlighter, Command, Search, Reminder
    return (
      <div className="pscc-tb-input-wrap" data-toolbar-panel={mode}>
        {mode === 'Highlighter' && (
          <div className="pscc-tb-hl-opts" role="group" aria-label="ハイライト検索オプション">
            <button
              type="button"
              className={`pscc-hl-opt-btn${snap.highlighterOptions.isCaseSensitive ? ' active' : ''}`}
              aria-pressed={snap.highlighterOptions.isCaseSensitive}
              title="大文字・小文字を区別 (ToolBar.HighlighterMode.IsCaseSensitive)"
              onClick={() => controller.executeExpression('toggle ToolBar.HighlighterMode.IsCaseSensitive')}
            >
              aA
            </button>
            <button
              type="button"
              className={`pscc-hl-opt-btn${snap.highlighterOptions.isRegex ? ' active' : ''}`}
              aria-pressed={snap.highlighterOptions.isRegex}
              title="正規表現 (ToolBar.HighlighterMode.IsRegex)"
              onClick={() => controller.executeExpression('toggle ToolBar.HighlighterMode.IsRegex')}
            >
              .*
            </button>
            <button
              type="button"
              className={`pscc-hl-opt-btn${snap.highlighterOptions.isWidthSensitive ? ' active' : ''}`}
              aria-pressed={snap.highlighterOptions.isWidthSensitive}
              title="全角・半角を区別 (ToolBar.HighlighterMode.IsWidthSensitive)"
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
            title="検索サイトを選択 (Alt+Enter / ToolBar.Text.ShowMenu mode=search)"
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
            if (mode === 'Command') setCmdFocused(true);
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
            if (mode === 'Command') {
              setTimeout(() => setCmdFocused(false), 120);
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
            title="クリア (Alt+C)"
            aria-label="入力をクリア"
            onClick={() => controller.executeExpression('ToolBar.Text.Clear mode=current')}
          >
            ×
          </button>
        )}

        {mode === 'Command' && (
          <button
            type="button"
            className="pscc-btn mini primary"
            title="コマンドを実行 (Enter)"
            onClick={() => controller.executeToolBarCommand()}
          >
            実行
          </button>
        )}

        {mode === 'Search' && (
          <button
            type="button"
            className="pscc-btn mini primary"
            title="外部ブラウザで検索 (Enter)"
            onClick={() => controller.executeExpression('ToolBar.Text.Search mode=search')}
          >
            検索
          </button>
        )}

        {/* Command Incremental Search Popup */}
        {mode === 'Command' && (cmdFocused || snap.toolBarCommandText.trim().length > 0) && commandCandidates.length > 0 && (
          <div className="pscc-tb-popup pscc-cmd-popup" role="listbox" aria-label="コマンド候補">
            {commandCandidates.map((c, idx) => {
              const active = idx === Math.min(cmdSelectedIdx, commandCandidates.length - 1);
              return (
                <button
                  type="button"
                  key={`${c.kind}-${c.id}`}
                  role="option"
                  aria-selected={active}
                  className={`pscc-cmd-row${active ? ' active' : ''}`}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handleTextChange(c.id);
                    inputRef.current?.focus();
                  }}
                >
                  <code className="pscc-cmd-id">{c.id}</code>
                  <span className="pscc-cmd-desc">{c.description}</span>
                </button>
              );
            })}
          </div>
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
          title={`実行モード: ${snap.hostKind === 'webview2' ? 'PC (WebView2)' : 'Memory'} · Sync: ${snap.syncState}`}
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
          title={isThinkMode ? 'Thinkモード（クリックでEditモードへ切替）' : 'Editモード（クリックでThinkモードへ切替）'}
          aria-label={isThinkMode ? 'Thinkモード（Editモードへ切替）' : 'Editモード（Thinkモードへ切替）'}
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
          title={`Vault: ${snap.vault?.root ?? '未選択'}（クリックで切替）`}
          onClick={(e) => {
            e.stopPropagation();
            onOpenVaultClick();
          }}
        >
          {vaultDisplayName(snap.vault?.root)}
        </button>
        {snap.exMode !== 'None' && (
          <span className="pscc-badge exmode" title="拡張ショートカットモード">
            {snap.exMode}
            {snap.exModeModKey ? ` (${snap.exModeModKey})` : ''}
          </span>
        )}
      </div>

      {/* Center: Mode-specific ToolBar Content */}
      <div className="pscc-statusbar-center pscc-tb-center">{renderCenter()}</div>

      {/* Right: 7 Mode Switch Icons + KeyBindings Drawer Toggle */}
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
              title={`${m.label} モード (Alt+A → Z/Shift+Z)`}
              data-toolbar-mode-btn={m.id}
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
          title="キーバインディング一覧"
          onClick={(e) => {
            e.stopPropagation();
            onToggleBindingsDrawer();
          }}
        >
          キー ({snap.implementedBindingsCount}/{snap.bindingsCount})
        </button>
      </div>
    </footer>
  );
});
