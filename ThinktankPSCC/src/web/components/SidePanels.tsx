import React, { useState } from 'react';
import {
  panelModeToFocusTarget,
  resolveAreaWidth,
  type CollapsiblePanelId,
} from '../../app/panelLayout.ts';
import type { PsccController, PsccSnapshot } from '../../app/psccController.ts';
import { THINK_DRAG_MIME } from '../../app/thinkListUtils.ts';
import { AbstractProjectView } from './AbstractProjectView.tsx';
import {
  IconAiChat,
  IconAiView,
  IconChat,
  IconEditor,
  IconHtml,
  IconList,
  IconMarkdown,
  IconPanes,
  IconProject,
  IconSettings,
  IconSkill,
  IconTable,
  PanelArea,
  PanelSplitter,
  VerticalTabBar,
  type VerticalTabItem,
} from './PanelChrome.tsx';
import { ThinkListPanel } from './ThinkListPanel.tsx';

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

/** WorkingSetting tabs (Card / Graph excluded per Q2 decision). */
const WORKING_SETTING_TABS: readonly VerticalTabItem[] = [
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
  { mode: 'Skillsetting', label: 'Skill設定', id: 'WorkingSkillSetting', icon: <IconSkill /> },
  { mode: 'Markdown', label: 'Markdown設定', id: 'WorkingMarkdown', icon: <IconMarkdown /> },
  { mode: 'Datagrid', label: 'DataGrid設定', id: 'WorkingDataGrid', icon: <IconTable /> },
  { mode: 'Html', label: 'Html設定', id: 'WorkingHtml', icon: <IconHtml /> },
];

const HARVEST_TABS: readonly VerticalTabItem[] = [
  { mode: 'Aiview', label: 'AIView', id: 'HarvestAIView', icon: <IconAiView /> },
  { mode: 'Aichat', label: 'AIChat', id: 'HarvestAIChat', icon: <IconAiChat /> },
  { mode: 'Settings', label: '設定', id: 'HarvestSetting', icon: <IconSettings />, disabled: true },
];

function vaultBaseName(root?: string | null): string {
  if (!root) return 'Thinktank';
  const parts = root.replace(/\\/g, '/').split('/').filter(Boolean);
  return parts[parts.length - 1] || root;
}

function widthBadgeLabel(mode: 'init' | 'user' | 'foredit'): string {
  if (mode === 'foredit') return '30%';
  if (mode === 'user') return '手動';
  return '初期';
}

interface CommonPanelProps {
  snap: PsccSnapshot;
  controller: PsccController;
  viewportWidth: number;
  isDraggingPanel: boolean;
  onDragStateChange: (dragging: boolean) => void;
  onOpenVaultClick: () => void;
}

/* ── 1. ThinktankPanel (leftmost, always visible) ─────────────────────────── */

export function ThinktankPanelView({
  snap,
  controller,
  viewportWidth,
  isDraggingPanel,
  onDragStateChange,
  onOpenVaultClick,
}: CommonPanelProps) {
  const state = snap.panels.Thinktank;
  const width = resolveAreaWidth('Thinktank', state.openWidth, state.userWidth, viewportWidth);
  const isFocused = snap.focus.panel === 'Thinktank';
  const focusTarget = panelModeToFocusTarget('Thinktank', state.mode);

  const handleFocusArea = () => {
    if (!state.isOpen) return;
    controller.setFocus({
      panel: 'Thinktank',
      subPanel: focusTarget.subPanel,
      uiComponent: focusTarget.uiComponent,
    });
  };

  const handleStepToggle = (isOpen: boolean) => {
    if (state.isOpen) handleFocusArea();
    controller.executeExpression(isOpen ? 'FocusedPanel.Area.StepClose' : 'FocusedPanel.Area.StepOpen');
  };

  return (
    <div
      className={`pscc-app-panel pscc-app-panel--thinktank${isFocused ? ' focused' : ''}`}
      data-key-panel="Thinktank"
      data-key-subpanel={state.isOpen ? focusTarget.subPanel : 'None'}
    >
      <VerticalTabBar
        panelId="thinktank"
        side="left"
        isOpen={state.isOpen}
        activeMode={state.mode}
        tabs={THINKTANK_TABS}
        onToggle={() => controller.togglePanelArea('Thinktank')}
        onStepToggle={handleStepToggle}
        onSelectMode={(mode) => controller.selectPanelMode('Thinktank', mode)}
        bottomLabel={vaultBaseName(snap.vault?.root)}
        isFocused={isFocused}
      />
      <PanelArea panelId="thinktank" isOpen={state.isOpen} width={width} isDragging={isDraggingPanel}>
        <aside className={`pscc-panel-body${isFocused ? ' focused' : ''}`} onMouseDown={handleFocusArea}>
          <div className="pscc-panel-titlebar">
            <span className="pscc-panel-title">
              Thinktank · {THINKTANK_TABS.find((t) => t.mode === state.mode)?.label ?? state.mode}
            </span>
            <span className="pscc-panel-width-tag" title="幅モード（Alt+A → Shift+Q で切替）">
              {widthBadgeLabel(state.openWidth)} {width}px
            </span>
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

              <div className="pscc-panel-header pscc-sub-header">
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
                {snap.htmlFiles.length === 0 && (
                  <li className="pscc-empty pscc-empty-compact">
                    Vault内に `.html` ファイルがありません
                  </li>
                )}
              </ul>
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

          {state.mode === 'Settings' && (
            <div className="pscc-settings-body" tabIndex={-1}>
              <section className="pscc-settings-section">
                <div className="pscc-settings-heading">Vault 設定</div>
                <div className="pscc-settings-kv">
                  <span className="pscc-settings-label">現在のVault</span>
                  <code className="pscc-settings-value" title={snap.vault?.root ?? '未選択'}>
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
              </section>

              <section className="pscc-settings-section">
                <div className="pscc-settings-heading">表示モード・倍率</div>
                <div className="pscc-settings-row">
                  <button
                    type="button"
                    className={`pscc-btn ${snap.panelDisplayMode === 'Think' ? 'active' : ''}`}
                    onClick={() => controller.executeExpression('set Application.PanelDisplay.Mode Think')}
                  >
                    Think (4パネル)
                  </button>
                  <button
                    type="button"
                    className={`pscc-btn ${snap.panelDisplayMode === 'Edit' ? 'active' : ''}`}
                    onClick={() => controller.executeExpression('set Application.PanelDisplay.Mode Edit')}
                  >
                    Edit (2パネル)
                  </button>
                </div>
                <div className="pscc-settings-row">
                  <button
                    type="button"
                    className="pscc-btn"
                    onClick={() => controller.executeExpression('step Application.Display.Zoom -10')}
                  >
                    A-
                  </button>
                  <span className="pscc-zoom-val">{snap.zoom}%</span>
                  <button
                    type="button"
                    className="pscc-btn"
                    onClick={() => controller.executeExpression('step Application.Display.Zoom +10')}
                  >
                    A+
                  </button>
                </div>
              </section>

              <section className="pscc-settings-section">
                <div className="pscc-settings-heading">外部リンク方針</div>
                <div className="pscc-stage-note">
                  リンク先はアプリ内プレビューを持たず、外部ブラウザで表示します。詳細設定は段階Eで移植予定です。
                </div>
              </section>
            </div>
          )}

          {(state.mode === 'Aiview' || state.mode === 'Aichat') && (
            <div className="pscc-stage-shell" tabIndex={-1} data-focus-primary="true">
              <div className="pscc-stage-shell-title">
                {state.mode === 'Aiview'
                  ? 'Thinktank AIView（現状要約）'
                  : 'Thinktank AIChat（要約・単発相談）'}
              </div>
              <p className="pscc-stage-note">段階Dで要約＋単発相談（CLI連携）を接続予定です。</p>
            </div>
          )}
        </aside>
      </PanelArea>
      {state.isOpen && (
        <PanelSplitter
          panel="Thinktank"
          side="left"
          currentWidth={width}
          onDragStateChange={onDragStateChange}
          onResize={(p, w) => controller.resizePanelArea(p, w)}
        />
      )}
    </div>
  );
}

/* ── 2. SeedsPanel (2nd from left, Think mode only) ───────────────────────── */

export function SeedsPanelView({
  snap,
  controller,
  viewportWidth,
  isDraggingPanel,
  onDragStateChange,
}: Omit<CommonPanelProps, 'onOpenVaultClick'>) {
  const state = snap.panels.Seeds;
  const width = resolveAreaWidth('Seeds', state.openWidth, state.userWidth, viewportWidth);
  const isFocused = snap.focus.panel === 'Seeds';
  const focusTarget = panelModeToFocusTarget('Seeds', state.mode);
  const [dropActive, setDropActive] = useState(false);

  const handleFocusArea = () => {
    if (!state.isOpen) return;
    controller.setFocus({
      panel: 'Seeds',
      subPanel: focusTarget.subPanel,
      uiComponent: focusTarget.uiComponent,
    });
  };

  const handleStepToggle = (isOpen: boolean) => {
    if (state.isOpen) handleFocusArea();
    controller.executeExpression(isOpen ? 'FocusedPanel.Area.StepClose' : 'FocusedPanel.Area.StepOpen');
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
    void controller.dropThinkOnProjectPanel('Seeds', thinkid);
  };

  return (
    <div
      className={`pscc-app-panel pscc-app-panel--seeds${isFocused ? ' focused' : ''}${dropActive ? ' drop-target-active' : ''}`}
      data-key-panel="Seeds"
      data-key-subpanel={state.isOpen ? focusTarget.subPanel : 'None'}
      onDragOver={handleSeedsDragOver}
      onDragLeave={handleSeedsDragLeave}
      onDrop={handleSeedsDrop}
    >
      <VerticalTabBar
        panelId="seeds"
        side="left"
        isOpen={state.isOpen}
        activeMode={state.mode}
        tabs={SEEDS_TABS}
        onToggle={() => controller.togglePanelArea('Seeds')}
        onStepToggle={handleStepToggle}
        onSelectMode={(mode) => controller.selectPanelMode('Seeds', mode)}
        bottomLabel="Seeds"
        isFocused={isFocused}
      />
      <PanelArea panelId="seeds" isOpen={state.isOpen} width={width} isDragging={isDraggingPanel}>
        <aside className={`pscc-panel-body${isFocused ? ' focused' : ''}`} onMouseDown={handleFocusArea}>
          <div className="pscc-panel-titlebar">
            <span className="pscc-panel-title">
              Seeds · {SEEDS_TABS.find((t) => t.mode === state.mode)?.label ?? state.mode}
            </span>
            <span className="pscc-panel-width-tag">
              {widthBadgeLabel(state.openWidth)} {width}px
            </span>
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

          {state.mode !== 'Filter' && state.mode !== 'Project' && (
            <div className="pscc-stage-shell" tabIndex={-1} data-focus-primary="true">
              <div className="pscc-stage-shell-title">
                Seeds ({SEEDS_TABS.find((t) => t.mode === state.mode)?.label ?? state.mode})
              </div>
              <p className="pscc-stage-note">
                {state.mode === 'Settings'
                  ? 'Bundleプロファイル設定は段階Cで接続予定です。'
                  : '要約＋単発相談は段階Dで接続予定です。'}
              </p>
            </div>
          )}
        </aside>
      </PanelArea>
      {state.isOpen && (
        <PanelSplitter
          panel="Seeds"
          side="left"
          currentWidth={width}
          onDragStateChange={onDragStateChange}
          onResize={(p, w) => controller.resizePanelArea(p, w)}
        />
      )}
    </div>
  );
}

/* ── 3. WorkingSettingPanel (inside WorkingPanel, left of Panes) ──────────── */

export function WorkingSettingPanelView({
  snap,
  controller,
  viewportWidth,
  isDraggingPanel,
  onDragStateChange,
}: Omit<CommonPanelProps, 'onOpenVaultClick'>) {
  const state = snap.panels.WorkingSetting;
  const width = resolveAreaWidth('WorkingSetting', state.openWidth, state.userWidth, viewportWidth);
  const isFocused = snap.focus.panel === 'WorkingSetting';
  const focusTarget = panelModeToFocusTarget('WorkingSetting', state.mode);

  const handleFocusArea = () => {
    if (!state.isOpen) return;
    controller.setFocus({
      panel: 'WorkingSetting',
      subPanel: focusTarget.subPanel,
      uiComponent: focusTarget.uiComponent,
    });
  };

  const handleStepToggle = (isOpen: boolean) => {
    if (state.isOpen) handleFocusArea();
    controller.executeExpression(isOpen ? 'FocusedPanel.Area.StepClose' : 'FocusedPanel.Area.StepOpen');
  };

  const focusedThinkLabel = snap.focusedPane?.doc?.title ?? snap.focusedPane?.title ?? 'Working';

  return (
    <div
      className={`pscc-app-panel pscc-app-panel--working-setting${isFocused ? ' focused' : ''}`}
      data-key-panel="WorkingSetting"
      data-key-subpanel={state.isOpen ? focusTarget.subPanel : 'None'}
    >
      <VerticalTabBar
        panelId="working"
        side="left"
        isOpen={state.isOpen}
        activeMode={state.mode}
        tabs={WORKING_SETTING_TABS}
        onToggle={() => controller.togglePanelArea('WorkingSetting')}
        onStepToggle={handleStepToggle}
        onSelectMode={(mode) => controller.selectPanelMode('WorkingSetting', mode)}
        bottomLabel={focusedThinkLabel}
        isFocused={isFocused}
      />
      <PanelArea panelId="working" isOpen={state.isOpen} width={width} isDragging={isDraggingPanel}>
        <aside className={`pscc-panel-body${isFocused ? ' focused' : ''}`} onMouseDown={handleFocusArea}>
          <div className="pscc-panel-titlebar">
            <span className="pscc-panel-title">
              Working · {WORKING_SETTING_TABS.find((t) => t.mode === state.mode)?.label ?? state.mode}
            </span>
            <span className="pscc-panel-width-tag">
              {widthBadgeLabel(state.openWidth)} {width}px
            </span>
          </div>

          {state.mode === 'Panes' && (
            <div className="pscc-settings-body" tabIndex={-1}>
              <section className="pscc-settings-section">
                <div className="pscc-settings-heading">ペイン追加・分割 ({snap.panes.length}/{snap.maxPanes})</div>
                <div className="pscc-settings-grid">
                  <button
                    type="button"
                    data-focus-primary="true"
                    className="pscc-btn"
                    title="右に編集ペインを追加 (WorkingPanel.Pane.Add kind=editor dir=right)"
                    onClick={() => controller.executeExpression('WorkingPanel.Pane.Add kind=editor dir=right')}
                  >
                    ＋編集
                  </button>
                  <button
                    type="button"
                    className="pscc-btn"
                    title="右に参照ペインを追加 (WorkingPanel.Pane.Add kind=reference dir=right)"
                    onClick={() => controller.executeExpression('WorkingPanel.Pane.Add kind=reference dir=right')}
                  >
                    ＋参照
                  </button>
                  <button
                    type="button"
                    className="pscc-btn"
                    title="右にHTMLペインを追加 (WorkingPanel.Pane.Add kind=html dir=right)"
                    onClick={() => controller.executeExpression('WorkingPanel.Pane.Add kind=html dir=right')}
                  >
                    ＋HTML
                  </button>
                  <button
                    type="button"
                    className="pscc-btn"
                    title="フォーカス中ペインの下に縦分割追加 (dir=down)"
                    onClick={() => {
                      const defaultKind = controller.store.getString('Vault.DefaultPane.Kind');
                      controller.executeExpression(`WorkingPanel.Pane.Add kind=${defaultKind} dir=down`);
                    }}
                  >
                    ＋下分割
                  </button>
                </div>
                <div className="pscc-settings-row">
                  <button
                    type="button"
                    className="pscc-btn primary"
                    disabled={!snap.vault || snap.vault.isReadOnly}
                    onClick={() => controller.executeExpression('WorkingPanel.Pane.HistoryAct action=addNew')}
                  >
                    ＋ 新規Think
                  </button>
                  <button
                    type="button"
                    className="pscc-btn danger"
                    disabled={snap.panes.length <= 1}
                    title="フォーカス中ペインを閉じる (WorkingPanel.Pane.Close)"
                    onClick={() => controller.executeExpression('WorkingPanel.Pane.Close')}
                  >
                    ペイン閉じる
                  </button>
                </div>
              </section>
            </div>
          )}

          {state.mode === 'Texteditor' && (
            <div className="pscc-settings-body" tabIndex={-1}>
              <section className="pscc-settings-section">
                <div className="pscc-settings-heading">表示オプション (Alt+O)</div>
                <div className="pscc-settings-grid">
                  <button
                    type="button"
                    data-focus-primary="true"
                    className={`pscc-btn ${snap.lineNumbersVisible ? 'active' : ''}`}
                    onClick={() => controller.executeExpression('toggle TextEditor.LineNumbers.IsVisible')}
                  >
                    行番号
                  </button>
                  <button
                    type="button"
                    className={`pscc-btn ${snap.wordWrapVisible ? 'active' : ''}`}
                    onClick={() => controller.executeExpression('toggle TextEditor.WordWrap.IsVisible')}
                  >
                    折り返し
                  </button>
                  <button
                    type="button"
                    className={`pscc-btn ${snap.minimapVisible ? 'active' : ''}`}
                    onClick={() => controller.executeExpression('toggle TextEditor.Minimap.IsVisible')}
                  >
                    ミニマップ
                  </button>
                  <button
                    type="button"
                    className={`pscc-btn ${snap.fullWidthSpaceVisible ? 'active' : ''}`}
                    onClick={() => controller.executeExpression('toggle TextEditor.FullWidthSpace.IsVisible')}
                  >
                    全角スペース
                  </button>
                  <button
                    type="button"
                    className={`pscc-btn ${snap.unicodeHighlightVisible ? 'active' : ''}`}
                    onClick={() => controller.executeExpression('toggle TextEditor.UnicodeHighlight.IsVisible')}
                  >
                    Unicode強調
                  </button>
                  <button
                    type="button"
                    className={`pscc-btn ${snap.bracketPairColorizationVisible ? 'active' : ''}`}
                    onClick={() => controller.executeExpression('toggle TextEditor.BracketPairColorization.IsVisible')}
                  >
                    括弧色分け
                  </button>
                </div>
              </section>

              <section className="pscc-settings-section">
                <div className="pscc-settings-heading">表示倍率</div>
                <div className="pscc-settings-row">
                  <button
                    type="button"
                    className="pscc-btn"
                    onClick={() => controller.executeExpression('step Application.Display.Zoom -10')}
                  >
                    A-
                  </button>
                  <span className="pscc-zoom-val">{snap.zoom}%</span>
                  <button
                    type="button"
                    className="pscc-btn"
                    onClick={() => controller.executeExpression('step Application.Display.Zoom +10')}
                  >
                    A+
                  </button>
                </div>
              </section>

              <section className="pscc-settings-section">
                <div className="pscc-settings-heading">ハイライター語句 (Alt+W/S)</div>
                <input
                  className="pscc-input"
                  style={{ width: '100%' }}
                  placeholder="空白区切り語 / カンマ区切りグループ..."
                  value={snap.highlighterText}
                  onChange={(e) =>
                    controller.executeExpression(
                      `set ToolBar.HighlighterMode.Text ${JSON.stringify(e.target.value)}`,
                    )
                  }
                />
              </section>

              <section className="pscc-settings-section">
                <div className="pscc-settings-heading">Monaco Editor（段階B）</div>
                <div className="pscc-stage-note">
                  見出し操作 (Ctrl+I / Alt+P/N)・折り畳み (Alt+←/→ / Alt+Shift+!〜$)・検索置換 (Shift+Ctrl+F/H) が Action 経由で動作します。音声入力は Windows 標準 (Win+H) 前提です。
                </div>
              </section>
            </div>
          )}

          {state.mode !== 'Panes' && state.mode !== 'Texteditor' && (
            <div className="pscc-stage-shell" tabIndex={-1} data-focus-primary="true">
              <div className="pscc-stage-shell-title">
                {WORKING_SETTING_TABS.find((t) => t.mode === state.mode)?.label ?? state.mode}
              </div>
              <p className="pscc-stage-note">
                段階Aの器（縦タブ＋開閉＋フォーカス）を配置済みです。中身は段階B〜Eで順次接続します。
              </p>
            </div>
          )}
        </aside>
      </PanelArea>
      {state.isOpen && (
        <PanelSplitter
          panel="WorkingSetting"
          side="left"
          currentWidth={width}
          onDragStateChange={onDragStateChange}
          onResize={(p, w) => controller.resizePanelArea(p, w)}
        />
      )}
    </div>
  );
}

/* ── 4. HarvestPanel (rightmost, Think mode only, LEFT-RIGHT MIRRORED!) ───── */

export function HarvestPanelView({
  snap,
  controller,
  viewportWidth,
  isDraggingPanel,
  onDragStateChange,
}: Omit<CommonPanelProps, 'onOpenVaultClick'>) {
  const state = snap.panels.Harvest;
  const width = resolveAreaWidth('Harvest', state.openWidth, state.userWidth, viewportWidth);
  const isFocused = snap.focus.panel === 'Harvest';
  const focusTarget = panelModeToFocusTarget('Harvest', state.mode);

  const handleFocusArea = () => {
    if (!state.isOpen) return;
    controller.setFocus({
      panel: 'Harvest',
      subPanel: focusTarget.subPanel,
      uiComponent: focusTarget.uiComponent,
    });
  };

  const handleStepToggle = (isOpen: boolean) => {
    if (state.isOpen) handleFocusArea();
    controller.executeExpression(isOpen ? 'FocusedPanel.Area.StepClose' : 'FocusedPanel.Area.StepOpen');
  };

  // Mirrored layout: [Splitter] [PanelArea] [VerticalTabBar side="right"]
  return (
    <div
      className={`pscc-app-panel pscc-app-panel--harvest${isFocused ? ' focused' : ''}`}
      data-key-panel="Harvest"
      data-key-subpanel={state.isOpen ? focusTarget.subPanel : 'None'}
      data-mirrored="true"
    >
      {state.isOpen && (
        <PanelSplitter
          panel="Harvest"
          side="right"
          currentWidth={width}
          onDragStateChange={onDragStateChange}
          onResize={(p: CollapsiblePanelId, w: number) => controller.resizePanelArea(p, w)}
        />
      )}
      <PanelArea panelId="harvest" isOpen={state.isOpen} width={width} isDragging={isDraggingPanel}>
        <aside className={`pscc-panel-body${isFocused ? ' focused' : ''}`} onMouseDown={handleFocusArea}>
          <div className="pscc-panel-titlebar">
            <span className="pscc-panel-title">
              Harvest · {HARVEST_TABS.find((t) => t.mode === state.mode)?.label ?? state.mode}
            </span>
            <span className="pscc-panel-width-tag">
              {widthBadgeLabel(state.openWidth)} {width}px
            </span>
          </div>

          <div className="pscc-menu-ribbon" role="toolbar" aria-label="Harvestリボン">
            <button
              type="button"
              className={`pscc-btn mini${state.openWidth === 'foredit' ? ' active' : ''}`}
              title="パネル幅プリセット切替 (Shift+Q)"
              onClick={() => {
                handleFocusArea();
                controller.executeExpression('FocusedPanel.Area.Toggle position=forEdit');
              }}
            >
              幅30%
            </button>
          </div>

          <div className="pscc-stage-shell" tabIndex={-1} data-focus-primary="true">
            <div className="pscc-stage-shell-title">
              {state.mode === 'Aichat' ? 'Harvest AIChat（要約・単発相談）' : 'Harvest AIView（実績要約）'}
            </div>
            <p className="pscc-stage-note">
              Thinkモードで表示される成果・振り返りパネル（左右反転レイアウト）です。段階Dで要約＋単発相談を接続します。
            </p>
          </div>
        </aside>
      </PanelArea>
      <VerticalTabBar
        panelId="harvest"
        side="right"
        isOpen={state.isOpen}
        activeMode={state.mode}
        tabs={HARVEST_TABS}
        onToggle={() => controller.togglePanelArea('Harvest')}
        onStepToggle={handleStepToggle}
        onSelectMode={(mode) => controller.selectPanelMode('Harvest', mode)}
        bottomLabel="Harvest"
        isFocused={isFocused}
      />
    </div>
  );
}
