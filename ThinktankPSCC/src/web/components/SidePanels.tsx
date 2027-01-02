import React, { useState } from 'react';
import {
  PANEL_COLOR_PRESETS,
  PANEL_COLOR_ROWS,
  USER_PANEL_COLOR_PRESET_ID,
  USER_PANEL_COLOR_PRESET_LABEL,
  type PanelColorPresetId,
} from '../../app/panelColorPresets.ts';
import {
  panelModeToFocusTarget,
  type CollapsiblePanelId,
  type ResolvedPanelLayoutEntry,
} from '../../app/panelLayout.ts';
import type { PsccController, PsccSnapshot } from '../../app/psccController.ts';
import { colorToHexInput } from '../../app/styleCss.ts';
import { THINK_DRAG_MIME } from '../../app/thinkListUtils.ts';
import type { StyleSpec } from '../../registry/types.ts';
import { AbstractProjectView } from './AbstractProjectView.tsx';
import { AiPanelShell, CliStatusSection } from './AiPanelShell.tsx';
import {
  IconAiChat,
  IconAiView,
  IconChat,
  IconEditor,
  IconList,
  IconMarkdown,
  IconPanes,
  IconProject,
  IconSettings,
  IconTable,
  PanelArea,
  PanelSplitter,
  VerticalTabBar,
  type VerticalTabItem,
} from './PanelChrome.tsx';
import { SeedsSettingsView } from './SeedsSettingsView.tsx';
import { ThinkListPanel } from './ThinkListPanel.tsx';
import {
  WorkingChatSettings,
  WorkingDataGridSettings,
  WorkingMarkdownSettings,
  WorkingPaneSettings,
  WorkingTextEditorSettings,
} from './WorkingSettingsView.tsx';
import { WorkingThinkTabsView } from './WorkingThinkTabsView.tsx';

const THINKTANK_TABS: readonly VerticalTabItem[] = [
  { mode: 'Filter', label: 'Think一覧', id: 'ThinktankThinkList', icon: <IconList /> },
  { mode: 'Project', label: 'プロジェクト', id: 'ThinktankProject', icon: <IconProject /> },
  { mode: 'Aiview', label: 'AIView', id: 'ThinktankAIView', icon: <IconAiView /> },
  { mode: 'Aichat', label: 'AIChat', id: 'ThinktankAIChat', icon: <IconAiChat /> },
  { mode: 'Settings', label: '設定', id: 'ThinktankSetting', icon: <IconSettings /> },
];

const SEEDS_TABS: readonly VerticalTabItem[] = [
  { mode: 'Filter', label: 'Think一覧', id: 'SeedsThinkList', icon: <IconList /> },
  { mode: 'Project', label: 'プロジェクト', id: 'SeedsProject', icon: <IconProject /> },
  { mode: 'Aiview', label: 'AIView', id: 'SeedsAIView', icon: <IconAiView /> },
  { mode: 'Aichat', label: 'AIChat', id: 'SeedsAIChat', icon: <IconAiChat /> },
  { mode: 'Settings', label: '設定', id: 'SeedsSetting', icon: <IconSettings /> },
];

/** WorkingSetting tabs (Filter/Think一覧 placed above Panes/Pane設定; Card / Graph excluded per Q2 decision). */
const WORKING_SETTING_TABS: readonly VerticalTabItem[] = [
  { mode: 'Filter', label: 'Think一覧', id: 'WorkingThinkList', icon: <IconList /> },
  { mode: 'Panes', label: 'Pane設定', id: 'WorkingPanes', icon: <IconPanes /> },
  { mode: 'Aiview', label: 'AIView', id: 'WorkingAIView', icon: <IconAiView /> },
  { mode: 'Aichat', label: 'AIChat', id: 'WorkingAIChat', icon: <IconAiChat /> },
  {
    mode: 'Texteditor',
    label: 'TextEditor設定',
    id: 'WorkingTextEditor',
    icon: <IconEditor />,
    dividerBefore: true,
  },
  { mode: 'Chatsetting', label: 'Chat設定', id: 'WorkingChatSetting', icon: <IconChat /> },
  { mode: 'Markdown', label: 'Markdown設定', id: 'WorkingMarkdown', icon: <IconMarkdown /> },
  { mode: 'Datagrid', label: 'DataGrid設定', id: 'WorkingDataGrid', icon: <IconTable /> },
];

const HARVEST_TABS: readonly VerticalTabItem[] = [
  { mode: 'Aiview', label: 'AIView', id: 'HarvestAIView', icon: <IconAiView /> },
  { mode: 'Aichat', label: 'AIChat', id: 'HarvestAIChat', icon: <IconAiChat /> },
  { mode: 'Settings', label: '設定', id: 'HarvestSetting', icon: <IconSettings /> },
];

const AI_PROVIDERS = ['Claude', 'OpenAI', 'Gemini', 'GNB'] as const;

function vaultBaseName(root?: string | null): string {
  if (!root) return 'Thinktank';
  const parts = root.replace(/\\/g, '/').split('/').filter(Boolean);
  return parts[parts.length - 1] || root;
}

function PanelColorPresetControls({
  snap,
  controller,
}: {
  snap: PsccSnapshot;
  controller: PsccController;
}) {
  const activePresetId = snap.panelColorPresetId;
  const isUserPreset = activePresetId === USER_PANEL_COLOR_PRESET_ID;

  const currentPanelColors: Record<string, string> = {};
  for (const row of PANEL_COLOR_ROWS) {
    const spec = controller.store.get(row.statusId) as StyleSpec | undefined;
    currentPanelColors[row.statusId] = colorToHexInput(spec?.foreground, '#1d618f');
  }

  return (
    <>
      <div className="pscc-settings-row" style={{ justifyContent: 'space-between' }}>
        <span className="pscc-settings-label">パネル色</span>
        <select
          className="pscc-select"
          aria-label="パネル色セット"
          value={activePresetId}
          onChange={(e) => controller.selectPanelColorPreset(e.target.value as PanelColorPresetId)}
        >
          {PANEL_COLOR_PRESETS.map((preset) => (
            <option key={preset.id} value={preset.id}>
              {preset.label}
            </option>
          ))}
          <option value={USER_PANEL_COLOR_PRESET_ID}>{USER_PANEL_COLOR_PRESET_LABEL}</option>
        </select>
      </div>
      <div className="pscc-panel-color-swatches" role="group" aria-label="パネル色見本">
        {PANEL_COLOR_ROWS.map(({ statusId, label }) => (
          <span
            key={statusId}
            className={`pscc-panel-color-swatch-wrap${isUserPreset ? ' editable' : ' readonly'}`}
            data-panel-color-swatch={statusId}
            data-swatch-tip={label}
            data-swatch-editable={isUserPreset ? 'true' : 'false'}
          >
            <input
              type="color"
              className="pscc-color-picker pscc-panel-color-swatch"
              aria-label={label}
              disabled={!isUserPreset}
              value={currentPanelColors[statusId]}
              onChange={(e) => controller.updateUserPanelColor(statusId, e.target.value)}
            />
          </span>
        ))}
      </div>
    </>
  );
}

interface CommonPanelProps {
  snap: PsccSnapshot;
  controller: PsccController;
  layoutEntry: ResolvedPanelLayoutEntry;
  isDraggingPanel: boolean;
  onDragStateChange: (dragging: boolean) => void;
  onTogglePanel: (panel: CollapsiblePanelId) => void;
  onStepTogglePanel: (panel: CollapsiblePanelId) => void;
  onStepOpenPanel: (panel: CollapsiblePanelId) => void;
  onSelectPanelMode: (panel: CollapsiblePanelId, mode: string) => void;
  onResizePanel: (panel: CollapsiblePanelId, widthPx: number) => void;
  onOpenVaultClick: () => void;
}

/* ── 1. ThinktankPanel (leftmost, always visible) ─────────────────────────── */

export function ThinktankPanelView({
  snap,
  controller,
  layoutEntry,
  isDraggingPanel,
  onDragStateChange,
  onTogglePanel,
  onStepTogglePanel,
  onStepOpenPanel,
  onSelectPanelMode,
  onResizePanel,
  onOpenVaultClick,
}: CommonPanelProps) {
  const state = snap.panels.Thinktank;
  const isOpen = layoutEntry.isOpen;
  const width = isOpen ? layoutEntry.width : layoutEntry.desiredWidth;
  const isFocused = snap.focus.panel === 'Thinktank';
  const focusTarget = panelModeToFocusTarget('Thinktank', state.mode);

  const handleFocusArea = () => {
    if (!isOpen) return;
    controller.setFocus(
      {
        panel: 'Thinktank',
        subPanel: focusTarget.subPanel,
        uiComponent: focusTarget.uiComponent,
      },
      { syncDomFocus: false },
    );
  };

  const tabLabel = THINKTANK_TABS.find((t) => t.mode === state.mode)?.label ?? state.mode;
  const thinktankProjectList = snap.panelLists.Thinktank;
  const thinktankBottomLabel =
    thinktankProjectList.projectDoc?.title ||
    (thinktankProjectList.projectId && thinktankProjectList.projectId !== 'none'
      ? thinktankProjectList.projectId
      : undefined) ||
    vaultBaseName(snap.vault?.root);

  return (
    <div
      className={`pscc-app-panel pscc-app-panel--thinktank${isFocused ? ' focused' : ''}`}
      data-key-panel="Thinktank"
      data-key-subpanel={isOpen ? focusTarget.subPanel : 'None'}
      data-panel-width={layoutEntry.width}
      data-auto-collapsed={layoutEntry.autoCollapsed ? 'true' : undefined}
    >
      <VerticalTabBar
        panelId="thinktank"
        side="left"
        isOpen={isOpen}
        activeMode={state.mode}
        tabs={THINKTANK_TABS}
        onToggle={() => onTogglePanel('Thinktank')}
        onStepToggle={() => onStepTogglePanel('Thinktank')}
        onStepOpen={() => onStepOpenPanel('Thinktank')}
        onSelectMode={(mode) => onSelectPanelMode('Thinktank', mode)}
        bottomLabel={thinktankBottomLabel}
        isFocused={isFocused}
      />
      <PanelArea panelId="thinktank" isOpen={isOpen} width={width} isDragging={isDraggingPanel}>
        <aside className={`pscc-panel-body${isFocused ? ' focused' : ''}`} onMouseDown={handleFocusArea}>
          <div className="pscc-panel-titlebar">
            <span className="pscc-panel-title">Thinktank&gt;{tabLabel}</span>
          </div>

          {state.mode === 'Filter' && (
            <>
              <ThinkListPanel
                panel="Thinktank"
                snap={snap}
                controller={controller}
                onFocusArea={handleFocusArea}
                onOpenVaultClick={onOpenVaultClick}
              />

              {snap.htmlFiles.length > 0 && (
                <>
                  <div className="pscc-sub-header">
                    <span>Vault内 HTML ({snap.htmlFiles.length})</span>
                  </div>
                  <ul className="pscc-html-list">
                    {snap.htmlFiles.map((f) => (
                      <li
                        key={f.path}
                        className="pscc-list-item"
                        onClick={() => {
                          const focused = snap.focusedPane;
                          if (focused?.kind === 'html') {
                            void controller.loadHtmlFileIntoPane(focused.id, f.path);
                          } else {
                            const res = controller.executeExpression('WorkingPanel.Pane.Add kind=html dir=right');
                            if (res.ok) {
                              void controller.loadHtmlFileIntoPane(controller.getSnapshot().focusedPaneId, f.path);
                            }
                          }
                        }}
                      >
                        <div className="pscc-list-item-main">
                          <div className="pscc-list-title">{f.name}</div>
                          <div className="pscc-list-meta">{f.path}</div>
                        </div>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </>
          )}

          {state.mode === 'Project' && (
            <AbstractProjectView
              panel="Thinktank"
              snap={snap}
              controller={controller}
              onFocusArea={handleFocusArea}
            />
          )}

          {state.mode === 'Settings' && (() => {
            const subPanel = 'ThinktankConfig';
            const focusedSectionIdx = snap.configSectionFocus[subPanel] ?? -1;
            const vaultOpen = controller.getConfigSectionState(subPanel, 'vault', true);
            const panelAiOpen = controller.getConfigSectionState(subPanel, 'panelAi', true);
            const displayOpen = controller.getConfigSectionState(subPanel, 'display', true);
            return (
              <div className="pscc-settings-body" tabIndex={-1}>
                <section
                  className={`pscc-settings-section${focusedSectionIdx === 0 ? ' section-focused' : ''}`}
                  data-settings-section="vault"
                >
                  <button
                    type="button"
                    className="pscc-section-header-btn"
                    aria-expanded={vaultOpen}
                    data-tip="クリック: 開閉 / Shift+クリック: 全項目を開閉"
                    onClick={(e) => controller.toggleConfigSection(subPanel, 'vault', true, { all: e.shiftKey })}
                  >
                    <span>{vaultOpen ? '▾' : '▸'}</span>
                    <span>Vault</span>
                  </button>
                  {vaultOpen && (
                    <>
                      <div className="pscc-settings-kv">
                        <span className="pscc-settings-label">現在のVault</span>
                        <code className="pscc-settings-value" data-tip={snap.vault?.root ?? '未選択'}>
                          {snap.vault ? snap.vault.root : '未選択'}
                        </code>
                      </div>
                      <div className="pscc-settings-row">
                        <button
                          type="button"
                          data-focus-primary="true"
                          className="pscc-btn primary"
                          onClick={onOpenVaultClick}
                        >
                          Vaultを開く
                        </button>
                        <button
                          type="button"
                          className="pscc-btn"
                          onClick={() => {
                            void controller.refreshThinkList();
                            void controller.refreshHtmlFileList();
                          }}
                        >
                          再読込
                        </button>
                      </div>
                    </>
                  )}
                </section>

                <CliStatusSection
                  snap={snap}
                  controller={controller}
                  collapsible
                  subPanel={subPanel}
                  sectionId="cli"
                  sectionIndex={1}
                />

                <section
                  className={`pscc-settings-section${focusedSectionIdx === 2 ? ' section-focused' : ''}`}
                  data-settings-section="panelAi"
                >
                  <button
                    type="button"
                    className="pscc-section-header-btn"
                    aria-expanded={panelAiOpen}
                    data-tip="クリック: 開閉 / Shift+クリック: 全項目を開閉"
                    onClick={(e) => controller.toggleConfigSection(subPanel, 'panelAi', true, { all: e.shiftKey })}
                  >
                    <span>{panelAiOpen ? '▾' : '▸'}</span>
                    <span>パネルAI</span>
                  </button>
                  {panelAiOpen &&
                    (
                      [
                        ['Thinktank', 'ThinktankPanel.AIChat.ModelName'],
                        ['Seeds', 'SeedsPanel.AIChat.ModelName'],
                        ['Working', 'WorkingSettingPanel.AIChat.ModelName'],
                        ['Harvest', 'HarvestPanel.AIChat.ModelName'],
                      ] as const
                    ).map(([label, statusId]) => (
                      <div
                        key={statusId}
                        className="pscc-settings-row"
                        style={{ justifyContent: 'space-between' }}
                      >
                        <span className="pscc-settings-label">{label}</span>
                        <select
                          className="pscc-select"
                          aria-label={`${label} AIプロバイダ`}
                          value={controller.store.getString(statusId)}
                          onChange={(e) => controller.executeExpression(`set ${statusId} ${e.target.value}`)}
                        >
                          {AI_PROVIDERS.map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                </section>

                <section
                  className={`pscc-settings-section${focusedSectionIdx === 3 ? ' section-focused' : ''}`}
                  data-settings-section="display"
                >
                  <button
                    type="button"
                    className="pscc-section-header-btn"
                    aria-expanded={displayOpen}
                    data-tip="クリック: 開閉 / Shift+クリック: 全項目を開閉"
                    onClick={(e) => controller.toggleConfigSection(subPanel, 'display', true, { all: e.shiftKey })}
                  >
                    <span>{displayOpen ? '▾' : '▸'}</span>
                    <span>パネル表示</span>
                  </button>
                  {displayOpen && (
                    <>
                      <div className="pscc-settings-row">
                        <span className="pscc-settings-label">パネル構成</span>
                        <button
                          type="button"
                          className={`pscc-btn ${snap.panelDisplayMode === 'Think' ? 'active' : ''}`}
                          onClick={() => controller.executeExpression('set Application.PanelDisplay.Mode Think')}
                        >
                          Think
                        </button>
                        <button
                          type="button"
                          className={`pscc-btn ${snap.panelDisplayMode === 'Edit' ? 'active' : ''}`}
                          onClick={() => controller.executeExpression('set Application.PanelDisplay.Mode Edit')}
                        >
                          Edit
                        </button>
                      </div>
                      <div className="pscc-settings-row">
                        <span className="pscc-settings-label">文字サイズ</span>
                        <button
                          type="button"
                          className="pscc-btn mini"
                          data-tip="縮小"
                          onClick={() => controller.executeExpression('step Application.Display.Zoom -10')}
                        >
                          A-
                        </button>
                        <span className="pscc-zoom-val">{snap.zoom}%</span>
                        <button
                          type="button"
                          className="pscc-btn mini"
                          data-tip="拡大"
                          onClick={() => controller.executeExpression('step Application.Display.Zoom +10')}
                        >
                          A+
                        </button>
                        <button
                          type="button"
                          className="pscc-btn mini"
                          data-tip="100%へ戻す"
                          onClick={() => controller.executeExpression('set Application.Display.Zoom 100')}
                        >
                          100%
                        </button>
                      </div>
                      <PanelColorPresetControls snap={snap} controller={controller} />
                    </>
                  )}
                </section>
              </div>
            );
          })()}

          {(state.mode === 'Aiview' || state.mode === 'Aichat') && (
            <AiPanelShell
              panel="Thinktank"
              mode={state.mode === 'Aichat' ? 'Aichat' : 'Aiview'}
              snap={snap}
              controller={controller}
            />
          )}
        </aside>
      </PanelArea>
      {isOpen && (
        <PanelSplitter
          panel="Thinktank"
          side="left"
          currentWidth={layoutEntry.width}
          onDragStateChange={onDragStateChange}
          onResize={onResizePanel}
        />
      )}
    </div>
  );
}

/* ── 2. SeedsPanel (2nd from left, Think mode only) ───────────────────────── */

export function SeedsPanelView({
  snap,
  controller,
  layoutEntry,
  isDraggingPanel,
  onDragStateChange,
  onTogglePanel,
  onStepTogglePanel,
  onStepOpenPanel,
  onSelectPanelMode,
  onResizePanel,
}: Omit<CommonPanelProps, 'onOpenVaultClick'>) {
  const state = snap.panels.Seeds;
  const isOpen = layoutEntry.isOpen;
  const width = isOpen ? layoutEntry.width : layoutEntry.desiredWidth;
  const isFocused = snap.focus.panel === 'Seeds';
  const focusTarget = panelModeToFocusTarget('Seeds', state.mode);
  const [dropActive, setDropActive] = useState(false);

  const handleFocusArea = () => {
    if (!isOpen) return;
    controller.setFocus(
      {
        panel: 'Seeds',
        subPanel: focusTarget.subPanel,
        uiComponent: focusTarget.uiComponent,
      },
      { syncDomFocus: false },
    );
  };

  const handleSeedsDragOverCapture = (e: React.DragEvent) => {
    if ((e.target as Element | null)?.closest('[data-think-drop-field]')) {
      if (dropActive) setDropActive(false);
    }
  };

  const handleSeedsDragOver = (e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes(THINK_DRAG_MIME)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    if (!dropActive) setDropActive(true);
  };

  const handleSeedsDragLeave = (e: React.DragEvent) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setDropActive(false);
    }
  };

  const handleSeedsDrop = (e: React.DragEvent) => {
    const thinkid = e.dataTransfer.getData(THINK_DRAG_MIME);
    setDropActive(false);
    if (!thinkid) return;
    e.preventDefault();
    void controller.dropThinkOnProjectPanel('Seeds', thinkid, {
      forceSection: e.shiftKey ? 'reference' : 'auto',
    });
  };

  const seedsProjectList = snap.panelLists.Seeds;
  const bundleBottomLabel =
    seedsProjectList.projectDoc?.title ||
    (seedsProjectList.projectId && seedsProjectList.projectId !== 'none'
      ? seedsProjectList.projectId
      : undefined);
  const tabLabel = SEEDS_TABS.find((t) => t.mode === state.mode)?.label ?? state.mode;

  return (
    <div
      className={`pscc-app-panel pscc-app-panel--seeds${isFocused ? ' focused' : ''}${dropActive ? ' drop-target-active' : ''}`}
      data-key-panel="Seeds"
      data-key-subpanel={isOpen ? focusTarget.subPanel : 'None'}
      data-panel-width={layoutEntry.width}
      data-auto-collapsed={layoutEntry.autoCollapsed ? 'true' : undefined}
      onDragOverCapture={handleSeedsDragOverCapture}
      onDragOver={handleSeedsDragOver}
      onDragLeave={handleSeedsDragLeave}
      onDrop={handleSeedsDrop}
    >
      <VerticalTabBar
        panelId="seeds"
        side="left"
        isOpen={isOpen}
        activeMode={state.mode}
        tabs={SEEDS_TABS}
        onToggle={() => onTogglePanel('Seeds')}
        onStepToggle={() => onStepTogglePanel('Seeds')}
        onStepOpen={() => onStepOpenPanel('Seeds')}
        onSelectMode={(mode) => onSelectPanelMode('Seeds', mode)}
        bottomLabel={bundleBottomLabel}
        isFocused={isFocused}
      />
      <PanelArea panelId="seeds" isOpen={isOpen} width={width} isDragging={isDraggingPanel}>
        <aside className={`pscc-panel-body${isFocused ? ' focused' : ''}`} onMouseDown={handleFocusArea}>
          <div className="pscc-panel-titlebar">
            <span className="pscc-panel-title">Seeds&gt;{tabLabel}</span>
          </div>

          {state.mode === 'Filter' && (
            <ThinkListPanel
              panel="Seeds"
              snap={snap}
              controller={controller}
              onFocusArea={handleFocusArea}
            />
          )}

          {state.mode === 'Project' && (
            <AbstractProjectView
              panel="Seeds"
              snap={snap}
              controller={controller}
              onFocusArea={handleFocusArea}
            />
          )}

          {state.mode === 'Settings' && (
            <SeedsSettingsView snap={snap} controller={controller} />
          )}

          {(state.mode === 'Aiview' || state.mode === 'Aichat') && (
            <AiPanelShell
              panel="Seeds"
              mode={state.mode === 'Aichat' ? 'Aichat' : 'Aiview'}
              snap={snap}
              controller={controller}
            />
          )}
        </aside>
      </PanelArea>
      {isOpen && (
        <PanelSplitter
          panel="Seeds"
          side="left"
          currentWidth={layoutEntry.width}
          onDragStateChange={onDragStateChange}
          onResize={onResizePanel}
        />
      )}
    </div>
  );
}

/* ── 3. WorkingSettingPanel (inside WorkingPanel, left of Panes) ──────────── */

export function WorkingSettingPanelView({
  snap,
  controller,
  layoutEntry,
  isDraggingPanel,
  onDragStateChange,
  onTogglePanel,
  onStepTogglePanel,
  onStepOpenPanel,
  onSelectPanelMode,
  onResizePanel,
}: Omit<CommonPanelProps, 'onOpenVaultClick'>) {
  const state = snap.panels.WorkingSetting;
  const isOpen = layoutEntry.isOpen;
  const width = isOpen ? layoutEntry.width : layoutEntry.desiredWidth;
  const isFocused = snap.focus.panel === 'WorkingSetting';
  const focusTarget = panelModeToFocusTarget('WorkingSetting', state.mode);

  const handleFocusArea = () => {
    if (!isOpen) return;
    controller.setFocus(
      {
        panel: 'WorkingSetting',
        subPanel: focusTarget.subPanel,
        uiComponent: focusTarget.uiComponent,
      },
      { syncDomFocus: false },
    );
  };

  const focusedThinkLabel = snap.focusedPane?.doc?.title ?? snap.focusedPane?.title ?? 'Working';
  const tabLabel = WORKING_SETTING_TABS.find((t) => t.mode === state.mode)?.label ?? state.mode;

  return (
    <div
      className={`pscc-app-panel pscc-app-panel--working-setting${isFocused ? ' focused' : ''}`}
      data-key-panel="WorkingSetting"
      data-key-subpanel={isOpen ? focusTarget.subPanel : 'None'}
      data-panel-width={layoutEntry.width}
      data-auto-collapsed={layoutEntry.autoCollapsed ? 'true' : undefined}
    >
      <VerticalTabBar
        panelId="working"
        side="left"
        isOpen={isOpen}
        activeMode={state.mode}
        tabs={WORKING_SETTING_TABS}
        onToggle={() => onTogglePanel('WorkingSetting')}
        onStepToggle={() => onStepTogglePanel('WorkingSetting')}
        onStepOpen={() => onStepOpenPanel('WorkingSetting')}
        onSelectMode={(mode) => onSelectPanelMode('WorkingSetting', mode)}
        bottomLabel={focusedThinkLabel}
        isFocused={isFocused}
      />
      <PanelArea panelId="working" isOpen={isOpen} width={width} isDragging={isDraggingPanel}>
        <aside className={`pscc-panel-body${isFocused ? ' focused' : ''}`} onMouseDown={handleFocusArea}>
          <div className="pscc-panel-titlebar">
            <span className="pscc-panel-title">Working&gt;{tabLabel}</span>
          </div>

          {state.mode === 'Filter' && (
            <WorkingThinkTabsView
              snap={snap}
              controller={controller}
              onFocusArea={handleFocusArea}
            />
          )}

          {state.mode === 'Panes' && (
            <WorkingPaneSettings snap={snap} controller={controller} />
          )}

          {state.mode === 'Texteditor' && (
            <WorkingTextEditorSettings snap={snap} controller={controller} />
          )}

          {state.mode === 'Chatsetting' && <WorkingChatSettings controller={controller} />}

          {state.mode === 'Datagrid' && (
            <WorkingDataGridSettings snap={snap} controller={controller} />
          )}

          {state.mode === 'Markdown' && (
            <WorkingMarkdownSettings snap={snap} controller={controller} />
          )}

          {(state.mode === 'Aiview' || state.mode === 'Aichat') && (
            <AiPanelShell
              panel="WorkingSetting"
              mode={state.mode === 'Aichat' ? 'Aichat' : 'Aiview'}
              snap={snap}
              controller={controller}
            />
          )}
        </aside>
      </PanelArea>
      {isOpen && (
        <PanelSplitter
          panel="WorkingSetting"
          side="left"
          currentWidth={layoutEntry.width}
          onDragStateChange={onDragStateChange}
          onResize={onResizePanel}
        />
      )}
    </div>
  );
}

/* ── 4. HarvestPanel (rightmost, Think mode only, LEFT-RIGHT MIRRORED!) ───── */

export function HarvestPanelView({
  snap,
  controller,
  layoutEntry,
  isDraggingPanel,
  onDragStateChange,
  onTogglePanel,
  onStepTogglePanel,
  onStepOpenPanel,
  onSelectPanelMode,
  onResizePanel,
}: Omit<CommonPanelProps, 'onOpenVaultClick'>) {
  const state = snap.panels.Harvest;
  const isOpen = layoutEntry.isOpen;
  const width = isOpen ? layoutEntry.width : layoutEntry.desiredWidth;
  const isFocused = snap.focus.panel === 'Harvest';
  const focusTarget = panelModeToFocusTarget('Harvest', state.mode);

  const handleFocusArea = () => {
    if (!isOpen) return;
    controller.setFocus(
      {
        panel: 'Harvest',
        subPanel: focusTarget.subPanel,
        uiComponent: focusTarget.uiComponent,
      },
      { syncDomFocus: false },
    );
  };

  const tabLabel = HARVEST_TABS.find((t) => t.mode === state.mode)?.label ?? state.mode;
  const harvestProvider = controller.store.getString('HarvestPanel.AIChat.ModelName');
  const seedsProjectList = snap.panelLists.Seeds;
  const linkedProject = seedsProjectList.projectDoc;
  const harvestBottomLabel =
    linkedProject?.title ||
    (seedsProjectList.projectId && seedsProjectList.projectId !== 'none'
      ? seedsProjectList.projectId
      : undefined);

  // Mirrored layout: [Splitter] [PanelArea] [VerticalTabBar side="right"]
  return (
    <div
      className={`pscc-app-panel pscc-app-panel--harvest${isFocused ? ' focused' : ''}`}
      data-key-panel="Harvest"
      data-key-subpanel={isOpen ? focusTarget.subPanel : 'None'}
      data-panel-width={layoutEntry.width}
      data-auto-collapsed={layoutEntry.autoCollapsed ? 'true' : undefined}
      data-mirrored="true"
    >
      {isOpen && (
        <PanelSplitter
          panel="Harvest"
          side="right"
          currentWidth={layoutEntry.width}
          onDragStateChange={onDragStateChange}
          onResize={onResizePanel}
        />
      )}
      <PanelArea panelId="harvest" isOpen={isOpen} width={width} isDragging={isDraggingPanel}>
        <aside className={`pscc-panel-body${isFocused ? ' focused' : ''}`} onMouseDown={handleFocusArea}>
          <div className="pscc-panel-titlebar">
            <span className="pscc-panel-title">Harvest&gt;{tabLabel}</span>
          </div>

          {state.mode === 'Settings' ? (
            <div className="pscc-settings-body" data-harvest-settings="true" tabIndex={-1}>
              <section className="pscc-settings-section">
                <div className="pscc-settings-heading">Harvest 設定</div>
                <div className="pscc-settings-row" style={{ justifyContent: 'space-between' }}>
                  <span className="pscc-settings-label">AIプロバイダ</span>
                  <select
                    className="pscc-select"
                    data-focus-primary="true"
                    aria-label="Harvest AIプロバイダ"
                    value={harvestProvider}
                    onChange={(e) =>
                      controller.executeExpression(`set HarvestPanel.AIChat.ModelName ${e.target.value}`)
                    }
                  >
                    {AI_PROVIDERS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="pscc-settings-kv">
                  <span className="pscc-settings-label">連動Project</span>
                  <code className="pscc-settings-value">
                    {linkedProject ? linkedProject.title : '未選択'}
                  </code>
                </div>
              </section>

              <CliStatusSection snap={snap} controller={controller} />
            </div>
          ) : (
            <AiPanelShell
              panel="Harvest"
              mode={state.mode === 'Aichat' ? 'Aichat' : 'Aiview'}
              snap={snap}
              controller={controller}
            />
          )}
        </aside>
      </PanelArea>
      <VerticalTabBar
        panelId="harvest"
        side="right"
        isOpen={isOpen}
        activeMode={state.mode}
        tabs={HARVEST_TABS}
        onToggle={() => onTogglePanel('Harvest')}
        onStepToggle={() => onStepTogglePanel('Harvest')}
        onStepOpen={() => onStepOpenPanel('Harvest')}
        onSelectMode={(mode) => onSelectPanelMode('Harvest', mode)}
        bottomLabel={harvestBottomLabel}
        isFocused={isFocused}
      />
    </div>
  );
}
