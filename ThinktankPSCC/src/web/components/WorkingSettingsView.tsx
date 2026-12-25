import { parseMarksCsv } from '../../app/editorTextOps.ts';
import type { ConfigTarget, PsccController, PsccSnapshot } from '../../app/psccController.ts';
import { colorToHexInput } from '../../app/styleCss.ts';
import type { StyleAttribute, StyleSpec } from '../../registry/types.ts';

const FULL_WIDTH_DIGITS = ['１', '２', '３', '４', '５', '６'] as const;

const PANEL_COLOR_ROWS: readonly { statusId: string; label: string; tip: string }[] = [
  { statusId: 'Thinktank.Theme', label: 'Thinktank', tip: 'Thinktankパネルの基礎色' },
  { statusId: 'Seeds.Theme', label: 'Seeds', tip: 'Seedsパネルの基礎色' },
  { statusId: 'Working.Theme', label: 'Working', tip: 'Workingパネルの基礎色' },
  { statusId: 'Harvest.Theme', label: 'Harvest', tip: 'Harvestパネルの基礎色' },
  { statusId: 'ToolBar.Theme', label: 'ToolBar', tip: 'ToolBarの基礎色' },
  { statusId: 'FocusingBorder.Theme', label: 'Border', tip: 'スプリッター強調色' },
  { statusId: 'DDGhost.Added.Theme', label: 'Added', tip: 'D&D追加ゴースト色' },
  { statusId: 'DDGhost.Divided.Theme', label: 'Divided', tip: 'D&D分割ゴースト色' },
  { statusId: 'DDGhost.Replaced.Theme', label: 'Replaced', tip: 'D&D置換ゴースト色' },
];

const CONFIG_MEMO_ROWS: readonly { target: ConfigTarget; label: string; memo: string }[] = [
  { target: 'keyBinding', label: 'キー設定', memo: 'ThinktankKeyBinding' },
  { target: 'colorBinding', label: '色設定', memo: 'ThinktankColorBinding' },
  { target: 'searchTag', label: 'タグ設定', memo: 'ThinktankSearchTag' },
];

const EMPHASIS_ROWS: readonly { statusId: string; label: string; marker: string }[] = [
  { statusId: 'TextEditor.Bold.Style', label: '太字', marker: '**' },
  { statusId: 'TextEditor.Italic.Style', label: '斜体', marker: '*' },
  { statusId: 'TextEditor.Underline.Style', label: '下線', marker: '__' },
  { statusId: 'TextEditor.Strikethrough.Style', label: '打消', marker: '~~' },
];

const LINK_COLOR_ROWS: readonly { statusId: string; label: string }[] = [
  { statusId: 'TextEditor.Url.Style', label: 'Url' },
  { statusId: 'TextEditor.Filepath.Style', label: 'File' },
  { statusId: 'TextEditor.Tag.Style', label: 'Tag' },
];

function getStyleSpec(controller: PsccController, statusId: string): StyleSpec {
  return controller.store.get(statusId) as StyleSpec;
}

function ColorStyleRow({
  controller,
  statusId,
  label,
}: {
  controller: PsccController;
  statusId: string;
  label: string;
}) {
  const spec = getStyleSpec(controller, statusId);
  const attrs = new Set<StyleAttribute>(spec.attributes);
  const hasBg = spec.background !== undefined;
  return (
    <div className="pscc-color-row">
      <span className="pscc-color-label" title={statusId}>{label}</span>
      <input
        type="color"
        className="pscc-color-picker"
        aria-label={`${label}の文字色`}
        value={colorToHexInput(spec.foreground, '#e6ebf5')}
        onChange={(e) => controller.updateStyleStatus(statusId, { foreground: e.target.value })}
      />
      <label className="pscc-mini-check" title="太字">
        <input
          type="checkbox"
          checked={attrs.has('bold')}
          onChange={(e) =>
            controller.updateStyleStatus(statusId, { setAttr: { attr: 'bold', enabled: e.target.checked } })
          }
        />
        B
      </label>
      <label className="pscc-mini-check" title="下線">
        <input
          type="checkbox"
          checked={attrs.has('underline')}
          onChange={(e) =>
            controller.updateStyleStatus(statusId, { setAttr: { attr: 'underline', enabled: e.target.checked } })
          }
        />
        U
      </label>
      <label className="pscc-mini-check" title="背景色あり/なし">
        <input
          type="checkbox"
          checked={hasBg}
          onChange={(e) =>
            controller.updateStyleStatus(statusId, { background: e.target.checked ? '#242a3b' : null })
          }
        />
        BG
      </label>
      {hasBg && (
        <input
          type="color"
          className="pscc-color-picker"
          aria-label={`${label}の背景色`}
          value={colorToHexInput(spec.background, '#242a3b')}
          onChange={(e) => controller.updateStyleStatus(statusId, { background: e.target.value })}
        />
      )}
    </div>
  );
}

function EmphasisStyleRow({
  controller,
  statusId,
  label,
  marker,
}: {
  controller: PsccController;
  statusId: string;
  label: string;
  marker: string;
}) {
  const spec = getStyleSpec(controller, statusId);
  const attrs = new Set<StyleAttribute>(spec.attributes);
  const hasFg = spec.foreground !== undefined;
  const hasBg = spec.background !== undefined;
  return (
    <div className="pscc-color-row wrap">
      <span className="pscc-color-label" title={`${marker}文字${marker}`}>{label}</span>
      {(['bold', 'italic', 'underline', 'strikethrough'] as const).map((attr) => {
        const short = attr === 'bold' ? 'B' : attr === 'italic' ? 'I' : attr === 'underline' ? 'U' : 'S';
        return (
          <label key={attr} className="pscc-mini-check">
            <input
              type="checkbox"
              checked={attrs.has(attr)}
              onChange={(e) =>
                controller.updateStyleStatus(statusId, { setAttr: { attr, enabled: e.target.checked } })
              }
            />
            {short}
          </label>
        );
      })}
      <label className="pscc-mini-check">
        <input
          type="checkbox"
          checked={hasFg}
          onChange={(e) =>
            controller.updateStyleStatus(statusId, { foreground: e.target.checked ? '#e6ebf5' : null })
          }
        />
        FG
      </label>
      {hasFg && (
        <input
          type="color"
          className="pscc-color-picker"
          aria-label={`${label}の文字色`}
          value={colorToHexInput(spec.foreground, '#e6ebf5')}
          onChange={(e) => controller.updateStyleStatus(statusId, { foreground: e.target.value })}
        />
      )}
      <label className="pscc-mini-check">
        <input
          type="checkbox"
          checked={hasBg}
          onChange={(e) =>
            controller.updateStyleStatus(statusId, { background: e.target.checked ? '#242a3b' : null })
          }
        />
        BG
      </label>
      {hasBg && (
        <input
          type="color"
          className="pscc-color-picker"
          aria-label={`${label}の背景色`}
          value={colorToHexInput(spec.background, '#242a3b')}
          onChange={(e) => controller.updateStyleStatus(statusId, { background: e.target.value })}
        />
      )}
    </div>
  );
}

/* ── 1. WorkingPaneSettings (WorkingSettingPanel.Mode.Name === 'Panes') ────── */

export function WorkingPaneSettings({
  snap,
  controller,
}: {
  snap: PsccSnapshot;
  controller: PsccController;
}) {
  const subPanel = 'PanesConfig';
  const focusedIdx = snap.configSectionFocus[subPanel] ?? -1;
  const isActionsOpen = controller.getConfigSectionState(subPanel, 'actions', true);
  const isColorsOpen = controller.getConfigSectionState(subPanel, 'panelColors', true);
  const hasFocus = Boolean(snap.focusedPane);
  const hasBundle = Boolean(snap.panelLists.Seeds.projectId && snap.panelLists.Seeds.projectId !== 'none');

  return (
    <div className="pscc-settings-body" data-working-settings="panes" tabIndex={-1}>
      {/* Section 0: アクション */}
      <section className={`pscc-settings-section${focusedIdx === 0 ? ' section-focused' : ''}`}>
        <button
          type="button"
          className="pscc-section-header-btn"
          aria-expanded={isActionsOpen}
          onClick={() => controller.toggleConfigSection(subPanel, 'actions', true)}
        >
          <span>{isActionsOpen ? '▾' : '▸'}</span>
          <span>アクション ({snap.panes.length}/{snap.maxPanes})</span>
        </button>

        {isActionsOpen && (
          <div className="pscc-settings-subsections">
            <div className="pscc-action-line">
              <span className="pscc-action-tag">分割</span>
              <div className="pscc-action-btns">
                <button
                  type="button"
                  data-focus-primary="true"
                  className="pscc-btn mini"
                  disabled={!hasFocus}
                  title="フォーカスペインの左に分割して追加"
                  onClick={() => controller.splitFocusedPane('left')}
                >
                  ←左
                </button>
                <button
                  type="button"
                  className="pscc-btn mini"
                  disabled={!hasFocus}
                  title="フォーカスペインの右に分割して追加"
                  onClick={() => controller.splitFocusedPane('right')}
                >
                  右→
                </button>
                <button
                  type="button"
                  className="pscc-btn mini"
                  disabled={!hasFocus}
                  title="フォーカスペインの上に分割して追加"
                  onClick={() => controller.splitFocusedPane('top')}
                >
                  ↑上
                </button>
                <button
                  type="button"
                  className="pscc-btn mini"
                  disabled={!hasFocus}
                  title="フォーカスペインの下に分割して追加"
                  onClick={() => controller.splitFocusedPane('bottom')}
                >
                  下↓
                </button>
              </div>
            </div>

            <div className="pscc-action-line">
              <span className="pscc-action-tag">追加</span>
              <div className="pscc-action-btns">
                <button
                  type="button"
                  className="pscc-btn mini"
                  title="左端に追加"
                  onClick={() => controller.addPaneAtEdge('left')}
                >
                  ⇤左端
                </button>
                <button
                  type="button"
                  className="pscc-btn mini"
                  title="右端に追加"
                  onClick={() => controller.addPaneAtEdge('right')}
                >
                  右端⇥
                </button>
                <button
                  type="button"
                  className="pscc-btn mini"
                  title="上端に追加"
                  onClick={() => controller.addPaneAtEdge('top')}
                >
                  ⤒上端
                </button>
                <button
                  type="button"
                  className="pscc-btn mini"
                  title="下端に追加"
                  onClick={() => controller.addPaneAtEdge('bottom')}
                >
                  下端⤓
                </button>
              </div>
            </div>

            <div className="pscc-action-line">
              <span className="pscc-action-tag">種別</span>
              <div className="pscc-action-btns">
                <button
                  type="button"
                  className="pscc-btn mini"
                  title="右に編集ペインを追加"
                  onClick={() => controller.executeExpression('WorkingPanel.Pane.Add kind=editor dir=right')}
                >
                  ＋編集
                </button>
                <button
                  type="button"
                  className="pscc-btn mini"
                  title="右に参照ペインを追加"
                  onClick={() => controller.executeExpression('WorkingPanel.Pane.Add kind=reference dir=right')}
                >
                  ＋参照
                </button>
                <button
                  type="button"
                  className="pscc-btn mini"
                  title="右にHTMLペインを追加"
                  onClick={() => controller.executeExpression('WorkingPanel.Pane.Add kind=html dir=right')}
                >
                  ＋HTML
                </button>
              </div>
            </div>

            <div className="pscc-action-line">
              <span className="pscc-action-tag">消去</span>
              <div className="pscc-action-btns">
                <button
                  type="button"
                  className="pscc-btn mini danger"
                  disabled={!hasFocus || snap.panes.length <= 1}
                  title="フォーカスペインを消去 (WorkingPanel.Pane.Close)"
                  onClick={() => controller.executeExpression('WorkingPanel.Pane.Close')}
                >
                  選択消
                </button>
                <button
                  type="button"
                  className="pscc-btn mini danger"
                  title="ペインを1枚へ初期化"
                  onClick={() => controller.clearAllPanes()}
                >
                  全消去
                </button>
                <button
                  type="button"
                  className="pscc-btn mini danger"
                  disabled={!hasBundle}
                  title="選択中BundleにないPaneをすべて消去"
                  onClick={() => controller.closePanesNotInSeedsBundle()}
                >
                  Bundle外
                </button>
              </div>
            </div>

            <div className="pscc-action-line">
              <span className="pscc-action-tag">均等</span>
              <div className="pscc-action-btns">
                <button
                  type="button"
                  className="pscc-btn mini"
                  disabled={!hasFocus}
                  title="幅を均等化"
                  onClick={() => controller.equalizePanes('width')}
                >
                  ↔ 幅均等
                </button>
                <button
                  type="button"
                  className="pscc-btn mini"
                  disabled={!hasFocus}
                  title="高さを均等化"
                  onClick={() => controller.equalizePanes('height')}
                >
                  ↕ 高さ均等
                </button>
              </div>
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
            </div>
          </div>
        )}
      </section>

      {/* Section 1: パネル色 */}
      <section className={`pscc-settings-section${focusedIdx === 1 ? ' section-focused' : ''}`}>
        <button
          type="button"
          className="pscc-section-header-btn"
          aria-expanded={isColorsOpen}
          onClick={() => controller.toggleConfigSection(subPanel, 'panelColors', true)}
        >
          <span>{isColorsOpen ? '▾' : '▸'}</span>
          <span>パネル色</span>
        </button>

        {isColorsOpen && (
          <div className="pscc-settings-subsections">
            {PANEL_COLOR_ROWS.map(({ statusId, label, tip }) => {
              const spec = getStyleSpec(controller, statusId);
              return (
                <div key={statusId} className="pscc-color-row">
                  <span className="pscc-color-label" title={tip}>{label}</span>
                  <input
                    type="color"
                    className="pscc-color-picker"
                    aria-label={`${label}のテーマ色`}
                    value={colorToHexInput(spec.foreground, '#1d618f')}
                    onChange={(e) => controller.updateStyleStatus(statusId, { foreground: e.target.value })}
                  />
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

/* ── 2. WorkingTextEditorSettings (WorkingSettingPanel.Mode.Name === 'Texteditor') ── */

export function WorkingTextEditorSettings({
  snap,
  controller,
}: {
  snap: PsccSnapshot;
  controller: PsccController;
}) {
  const subPanel = 'TextEditorConfig';
  const focusedIdx = snap.configSectionFocus[subPanel] ?? -1;

  const isConfigOpen = controller.getConfigSectionState(subPanel, 'configMemo', true);
  const isDisplayOpen = controller.getConfigSectionState(subPanel, 'display', true);
  const isBaseColorOpen = controller.getConfigSectionState(subPanel, 'baseColors', false);
  const isCommentColorOpen = controller.getConfigSectionState(subPanel, 'commentColors', false);
  const isBulletColorOpen = controller.getConfigSectionState(subPanel, 'bulletColors', false);
  const isHeadingColorOpen = controller.getConfigSectionState(subPanel, 'headingColors', false);
  const isIndentColorOpen = controller.getConfigSectionState(subPanel, 'indentColors', false);
  const isHighlightColorOpen = controller.getConfigSectionState(subPanel, 'highlightColors', true);

  const commentMarksCsv = controller.store.getString('TextEditor.Comment.Marks');
  const bulletMarksCsv = controller.store.getString('TextEditor.Bullet.Marks');
  const commentMarks = parseMarksCsv(commentMarksCsv);
  const bulletMarks = parseMarksCsv(bulletMarksCsv);

  const addContentHl = controller.store.getBoolean('ToolBar.HighlighterMode.Text.AddContentSearchKeywordFlag');
  const addTitleHl = controller.store.getBoolean('ToolBar.HighlighterMode.Text.AddTitleSearchKeywordFlag');

  return (
    <div className="pscc-settings-body" data-working-settings="texteditor" tabIndex={-1}>
      {/* Section 0: キー/色/タグ設定メモ入出力 */}
      <section className={`pscc-settings-section${focusedIdx === 0 ? ' section-focused' : ''}`}>
        <button
          type="button"
          className="pscc-section-header-btn"
          aria-expanded={isConfigOpen}
          onClick={() => controller.toggleConfigSection(subPanel, 'configMemo', true)}
        >
          <span>{isConfigOpen ? '▾' : '▸'}</span>
          <span>設定メモ入出力</span>
        </button>

        {isConfigOpen && (
          <div className="pscc-settings-subsections">
            {CONFIG_MEMO_ROWS.map(({ target, label, memo }, rowIdx) => (
              <div key={target} className="pscc-action-line">
                <span className="pscc-action-tag wide" title={memo}>{label}</span>
                <div className="pscc-action-btns">
                  <button
                    type="button"
                    data-focus-primary={rowIdx === 0 ? 'true' : undefined}
                    className="pscc-btn mini"
                    title={`${memo}から読み込む (TextEditor.Config.Load target=${target})`}
                    onClick={() => controller.executeExpression(`TextEditor.Config.Load target=${target}`)}
                  >
                    読込
                  </button>
                  <button
                    type="button"
                    className="pscc-btn mini"
                    title={`${label}を既定値へ戻す (TextEditor.Config.Reset target=${target})`}
                    onClick={() => controller.executeExpression(`TextEditor.Config.Reset target=${target}`)}
                  >
                    既定
                  </button>
                  <button
                    type="button"
                    className="pscc-btn mini"
                    disabled={!snap.vault || snap.vault.isReadOnly}
                    title={`${memo}へ書き戻す (TextEditor.Config.Save target=${target})`}
                    onClick={() => controller.executeExpression(`TextEditor.Config.Save target=${target}`)}
                  >
                    書出
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Section 1: 表示設定 */}
      <section className={`pscc-settings-section${focusedIdx === 1 ? ' section-focused' : ''}`}>
        <button
          type="button"
          className="pscc-section-header-btn"
          aria-expanded={isDisplayOpen}
          onClick={() => controller.toggleConfigSection(subPanel, 'display', true)}
        >
          <span>{isDisplayOpen ? '▾' : '▸'}</span>
          <span>表示設定 (Alt+O)</span>
        </button>

        {isDisplayOpen && (
          <div className="pscc-settings-subsections">
            <div className="pscc-check-list">
              <label className="pscc-check-row">
                <input
                  type="checkbox"
                  checked={snap.lineNumbersVisible}
                  onChange={() => controller.executeExpression('toggle TextEditor.LineNumbers.IsVisible')}
                />
                <span>行番号</span>
              </label>
              <label className="pscc-check-row">
                <input
                  type="checkbox"
                  checked={snap.wordWrapVisible}
                  onChange={() => controller.executeExpression('toggle TextEditor.WordWrap.IsVisible')}
                />
                <span>WordWrap（折り返し）</span>
              </label>
              <label className="pscc-check-row">
                <input
                  type="checkbox"
                  checked={snap.minimapVisible}
                  onChange={() => controller.executeExpression('toggle TextEditor.Minimap.IsVisible')}
                />
                <span>ミニマップ</span>
              </label>
              <label className="pscc-check-row">
                <input
                  type="checkbox"
                  checked={snap.fullWidthSpaceVisible}
                  onChange={() => controller.executeExpression('toggle TextEditor.FullWidthSpace.IsVisible')}
                />
                <span>全角スペース表示</span>
              </label>
              <label className="pscc-check-row">
                <input
                  type="checkbox"
                  checked={snap.unicodeHighlightVisible}
                  onChange={() => controller.executeExpression('toggle TextEditor.UnicodeHighlight.IsVisible')}
                />
                <span>Unicode文字強調</span>
              </label>
              <label className="pscc-check-row">
                <input
                  type="checkbox"
                  checked={snap.bracketPairColorizationVisible}
                  onChange={() => controller.executeExpression('toggle TextEditor.BracketPairColorization.IsVisible')}
                />
                <span>括弧ペア色分け</span>
              </label>
              <label className="pscc-check-row">
                <input
                  type="checkbox"
                  checked={addTitleHl}
                  onChange={() =>
                    controller.executeExpression('toggle ToolBar.HighlighterMode.Text.AddTitleSearchKeywordFlag')
                  }
                />
                <span>タイトル検索語を自動ハイライト</span>
              </label>
              <label className="pscc-check-row">
                <input
                  type="checkbox"
                  checked={addContentHl}
                  onChange={() =>
                    controller.executeExpression('toggle ToolBar.HighlighterMode.Text.AddContentSearchKeywordFlag')
                  }
                />
                <span>本文検索語を自動ハイライト</span>
              </label>
            </div>

            <div className="pscc-settings-row">
              <span className="pscc-settings-label">文字倍率</span>
              <button
                type="button"
                className="pscc-btn mini"
                onClick={() => controller.executeExpression('step Application.Display.Zoom -10')}
              >
                A-
              </button>
              <span className="pscc-zoom-val">{snap.zoom}%</span>
              <button
                type="button"
                className="pscc-btn mini"
                onClick={() => controller.executeExpression('step Application.Display.Zoom +10')}
              >
                A+
              </button>
            </div>
            <div className="pscc-stage-note">
              音声入力は Windows 標準（Win+H）を利用します。
            </div>
          </div>
        )}
      </section>

      {/* Section 2: 基本色・強調・リンク色 */}
      <section className={`pscc-settings-section${focusedIdx === 2 ? ' section-focused' : ''}`}>
        <button
          type="button"
          className="pscc-section-header-btn"
          aria-expanded={isBaseColorOpen}
          onClick={() => controller.toggleConfigSection(subPanel, 'baseColors', false)}
        >
          <span>{isBaseColorOpen ? '▾' : '▸'}</span>
          <span>基本色・強調・リンク</span>
        </button>

        {isBaseColorOpen && (
          <div className="pscc-settings-subsections">
            <div className="pscc-color-row">
              <span className="pscc-color-label">本文</span>
              <input
                type="color"
                className="pscc-color-picker"
                aria-label="本文文字色"
                value={colorToHexInput(getStyleSpec(controller, 'TextEditor.Text.Style').foreground, '#1e1e1e')}
                onChange={(e) => controller.updateStyleStatus('TextEditor.Text.Style', { foreground: e.target.value })}
              />
              <span className="pscc-settings-label">BG</span>
              <input
                type="color"
                className="pscc-color-picker"
                aria-label="本文背景色"
                value={colorToHexInput(getStyleSpec(controller, 'TextEditor.Text.Style').background, '#f5f5f5')}
                onChange={(e) => controller.updateStyleStatus('TextEditor.Text.Style', { background: e.target.value })}
              />
            </div>

            {EMPHASIS_ROWS.map((row) => (
              <EmphasisStyleRow key={row.statusId} controller={controller} {...row} />
            ))}
            {LINK_COLOR_ROWS.map((row) => (
              <ColorStyleRow key={row.statusId} controller={controller} {...row} />
            ))}
          </div>
        )}
      </section>

      {/* Section 3: コメント色 */}
      <section className={`pscc-settings-section${focusedIdx === 3 ? ' section-focused' : ''}`}>
        <button
          type="button"
          className="pscc-section-header-btn"
          aria-expanded={isCommentColorOpen}
          onClick={() => controller.toggleConfigSection(subPanel, 'commentColors', false)}
        >
          <span>{isCommentColorOpen ? '▾' : '▸'}</span>
          <span>コメント色</span>
        </button>

        {isCommentColorOpen && (
          <div className="pscc-settings-subsections">
            <input
              className="pscc-input"
              aria-label="コメント行頭記号"
              value={commentMarksCsv}
              onChange={(e) =>
                controller.executeExpression(`set TextEditor.Comment.Marks ${JSON.stringify(e.target.value)}`)
              }
            />
            {commentMarks.slice(0, 6).map((mark, i) => (
              <ColorStyleRow
                key={`${mark}-${i}`}
                controller={controller}
                statusId={`TextEditor.Comment.Style${i + 1}`}
                label={mark}
              />
            ))}
          </div>
        )}
      </section>

      {/* Section 4: 項目（箇条書き）色 */}
      <section className={`pscc-settings-section${focusedIdx === 4 ? ' section-focused' : ''}`}>
        <button
          type="button"
          className="pscc-section-header-btn"
          aria-expanded={isBulletColorOpen}
          onClick={() => controller.toggleConfigSection(subPanel, 'bulletColors', false)}
        >
          <span>{isBulletColorOpen ? '▾' : '▸'}</span>
          <span>項目色</span>
        </button>

        {isBulletColorOpen && (
          <div className="pscc-settings-subsections">
            <input
              className="pscc-input"
              aria-label="箇条書き行頭記号"
              value={bulletMarksCsv}
              onChange={(e) =>
                controller.executeExpression(`set TextEditor.Bullet.Marks ${JSON.stringify(e.target.value)}`)
              }
            />
            {bulletMarks.slice(0, 9).map((mark, i) => (
              <ColorStyleRow
                key={`${mark}-${i}`}
                controller={controller}
                statusId={`TextEditor.Bullet.Style${i + 1}`}
                label={mark}
              />
            ))}
          </div>
        )}
      </section>

      {/* Section 5: セクション（見出し）色 */}
      <section className={`pscc-settings-section${focusedIdx === 5 ? ' section-focused' : ''}`}>
        <button
          type="button"
          className="pscc-section-header-btn"
          aria-expanded={isHeadingColorOpen}
          onClick={() => controller.toggleConfigSection(subPanel, 'headingColors', false)}
        >
          <span>{isHeadingColorOpen ? '▾' : '▸'}</span>
          <span>セクション色</span>
        </button>

        {isHeadingColorOpen && (
          <div className="pscc-settings-subsections">
            {FULL_WIDTH_DIGITS.map((fw, idx) => (
              <ColorStyleRow
                key={fw}
                controller={controller}
                statusId={`TextEditor.Heading.Style${idx + 1}`}
                label={`セクション${fw}`}
              />
            ))}
          </div>
        )}
      </section>

      {/* Section 6: 字下げ色 */}
      <section className={`pscc-settings-section${focusedIdx === 6 ? ' section-focused' : ''}`}>
        <button
          type="button"
          className="pscc-section-header-btn"
          aria-expanded={isIndentColorOpen}
          onClick={() => controller.toggleConfigSection(subPanel, 'indentColors', false)}
        >
          <span>{isIndentColorOpen ? '▾' : '▸'}</span>
          <span>字下げ色</span>
        </button>

        {isIndentColorOpen && (
          <div className="pscc-settings-subsections">
            {FULL_WIDTH_DIGITS.map((fw, idx) => (
              <ColorStyleRow
                key={fw}
                controller={controller}
                statusId={`TextEditor.Indent.Style${idx + 1}`}
                label={idx === FULL_WIDTH_DIGITS.length - 1 ? `TAB${fw}以上` : `TAB${fw}`}
              />
            ))}
          </div>
        )}
      </section>

      {/* Section 7: ハイライト色 */}
      <section className={`pscc-settings-section${focusedIdx === 7 ? ' section-focused' : ''}`}>
        <button
          type="button"
          className="pscc-section-header-btn"
          aria-expanded={isHighlightColorOpen}
          onClick={() => controller.toggleConfigSection(subPanel, 'highlightColors', true)}
        >
          <span>{isHighlightColorOpen ? '▾' : '▸'}</span>
          <span>ハイライト色 (1〜6)</span>
        </button>

        {isHighlightColorOpen && (
          <div className="pscc-settings-subsections">
            {[1, 2, 3, 4, 5, 6].map((group) => {
              const statusId = `TextEditor.Highlighter.Style${group}`;
              const spec = getStyleSpec(controller, statusId);
              const attrs = new Set<StyleAttribute>(spec.attributes);
              const hasBg = spec.background !== undefined;
              const hasFg = spec.foreground !== undefined;
              const fw = FULL_WIDTH_DIGITS[group - 1];
              return (
                <div key={group} className="pscc-color-row wrap">
                  <span className="pscc-color-label">グループ{fw}</span>
                  <label className="pscc-mini-check">
                    <input
                      type="checkbox"
                      checked={hasBg}
                      onChange={(e) =>
                        controller.updateStyleStatus(statusId, {
                          background: e.target.checked ? '#fff0b3' : null,
                        })
                      }
                    />
                    BG
                  </label>
                  {hasBg && (
                    <input
                      type="color"
                      className="pscc-color-picker"
                      aria-label={`ハイライトグループ${fw}背景色`}
                      value={colorToHexInput(spec.background, '#fff0b3')}
                      onChange={(e) => controller.updateStyleStatus(statusId, { background: e.target.value })}
                    />
                  )}
                  <label className="pscc-mini-check">
                    <input
                      type="checkbox"
                      checked={hasFg}
                      onChange={(e) =>
                        controller.updateStyleStatus(statusId, {
                          foreground: e.target.checked ? '#151821' : null,
                        })
                      }
                    />
                    FG
                  </label>
                  {hasFg && (
                    <input
                      type="color"
                      className="pscc-color-picker"
                      aria-label={`ハイライトグループ${fw}文字色`}
                      value={colorToHexInput(spec.foreground, '#151821')}
                      onChange={(e) => controller.updateStyleStatus(statusId, { foreground: e.target.value })}
                    />
                  )}
                  <label className="pscc-mini-check">
                    <input
                      type="checkbox"
                      checked={attrs.has('bold')}
                      onChange={(e) =>
                        controller.updateStyleStatus(statusId, { setAttr: { attr: 'bold', enabled: e.target.checked } })
                      }
                    />
                    B
                  </label>
                  <label className="pscc-mini-check">
                    <input
                      type="checkbox"
                      checked={attrs.has('underline')}
                      onChange={(e) =>
                        controller.updateStyleStatus(statusId, {
                          setAttr: { attr: 'underline', enabled: e.target.checked },
                        })
                      }
                    />
                    U
                  </label>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

/* ── 3. WorkingChatSettings (Working>Chat設定) ─────────────────────────────── */

export function WorkingChatSettings({ controller }: { controller: PsccController }) {
  return (
    <div className="pscc-settings-body" data-working-settings="chatsetting" tabIndex={-1}>
      <section className="pscc-settings-section">
        <div className="pscc-section-header-btn">
          <span>▾</span>
          <span>Chat</span>
        </div>
        <div className="pscc-settings-subsections">
          <div className="pscc-action-line">
            <span className="pscc-action-tag">新規</span>
            <div className="pscc-ws-icon-row">
              <button
                type="button"
                data-focus-primary="true"
                className="pscc-ws-icon-btn"
                title="新規chatファイルを作成"
                aria-label="新規chatファイルを作成"
                onClick={() => controller.notifyUnimplemented('新規chatファイルを作成', 'AIChat作成')}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

/* ── 4. WorkingSkillSettings (Working>Skill設定) ───────────────────────────── */

export function WorkingSkillSettings({ controller }: { controller: PsccController }) {
  return (
    <div className="pscc-settings-body" data-working-settings="skillsetting" tabIndex={-1}>
      <section className="pscc-settings-section">
        <div className="pscc-section-header-btn">
          <span>▾</span>
          <span>Skill</span>
        </div>
        <div className="pscc-settings-subsections">
          <div className="pscc-action-line">
            <span className="pscc-action-tag">新規</span>
            <div className="pscc-ws-icon-row">
              <button
                type="button"
                data-focus-primary="true"
                className="pscc-ws-icon-btn"
                title="新規Skillファイルを作成"
                aria-label="新規Skillファイルを作成"
                onClick={() => controller.notifyUnimplemented('新規Skillファイルを作成', 'Skill管理')}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                  <path d="M8 21h12a2 2 0 0 0 2-2v-2H10v2a2 2 0 1 1-4 0V5a2 2 0 1 0-4 0v3h4" />
                  <path d="M19 17V5a2 2 0 0 0-2-2H4" />
                </svg>
              </button>
              <button
                type="button"
                className="pscc-ws-icon-btn"
                title="SKILL.mdを読み込む"
                aria-label="SKILL.mdを読み込む"
                onClick={() => controller.notifyUnimplemented('SKILL.mdを読み込む', 'Skill読込')}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                  <path d="M12 18v-6" />
                  <path d="m9 15 3-3 3 3" />
                </svg>
              </button>
            </div>
          </div>
          <div className="pscc-action-line">
            <span className="pscc-action-tag">保存</span>
            <div className="pscc-ws-icon-row">
              <button
                type="button"
                className="pscc-ws-icon-btn"
                title="表示中のSkillをSKILL.mdで保存"
                aria-label="表示中のSkillをSKILL.mdで保存"
                onClick={() => controller.notifyUnimplemented('SKILL.mdで保存', 'Skill書出')}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                  <path d="M12 12v6" />
                  <path d="m9 15 3 3 3-3" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

/* ── 5. WorkingDataGridSettings (Working>DataGrid設定) ─────────────────────── */

export function WorkingDataGridSettings({
  snap,
  controller,
}: {
  snap: PsccSnapshot;
  controller: PsccController;
}) {
  const cellDisplay = String(snap.statusSnapshot['Table.CellContent.Display'] ?? 'OneLine');
  const cellPosition = String(snap.statusSnapshot['Table.CellContent.Position'] ?? 'Left');

  return (
    <div className="pscc-settings-body" data-working-settings="datagrid" tabIndex={-1}>
      <section className="pscc-settings-section">
        <div className="pscc-section-header-btn">
          <span>▾</span>
          <span>テーブル</span>
        </div>
        <div className="pscc-settings-subsections">
          <div className="pscc-action-line">
            <span className="pscc-action-tag">新規</span>
            <button
              type="button"
              data-focus-primary="true"
              className="pscc-ws-icon-btn"
              title="新規テーブルファイルを作成"
              aria-label="新規テーブルファイルを作成"
              onClick={() => controller.notifyUnimplemented('新規テーブルファイルを作成', 'DataGrid作成')}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="12" y1="18" x2="12" y2="12" />
                <line x1="9" y1="15" x2="15" y2="15" />
              </svg>
            </button>
          </div>
          <div className="pscc-action-line">
            <span className="pscc-action-tag">読取</span>
            <button
              type="button"
              className="pscc-ws-icon-btn"
              title="CSV / XLSX を読み取って新規テーブルを作成"
              aria-label="CSV / XLSX を読み取って新規テーブルを作成"
              onClick={() => controller.notifyUnimplemented('CSV / XLSX 読取', 'DataGridインポート')}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                <rect x="3" y="3" width="18" height="18" rx="2" />
                <line x1="3" y1="9" x2="21" y2="9" />
                <line x1="3" y1="15" x2="21" y2="15" />
                <line x1="9" y1="3" x2="9" y2="21" />
              </svg>
            </button>
          </div>
          <div className="pscc-action-line">
            <span className="pscc-action-tag">保存</span>
            <button
              type="button"
              className="pscc-ws-icon-btn"
              title="表示中のテーブルデータを CSV で保存"
              aria-label="表示中のテーブルデータを CSV で保存"
              onClick={() => controller.notifyUnimplemented('CSV で保存', 'DataGridエクスポート')}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
                <polyline points="17 21 17 13 7 13 7 21" />
                <polyline points="7 3 7 8 15 8" />
              </svg>
            </button>
          </div>
        </div>
      </section>

      <div className="pscc-settings-divider" />

      <section className="pscc-settings-section">
        <div className="pscc-section-header-btn">
          <span>▾</span>
          <span>表示</span>
        </div>
        <div className="pscc-settings-subsections">
          <div className="pscc-action-line">
            <span className="pscc-action-tag wide">折返し</span>
            <button
              type="button"
              className={`pscc-ws-icon-btn${cellDisplay === 'FitToColumn' ? ' active' : ''}`}
              aria-pressed={cellDisplay === 'FitToColumn'}
              title="Table.CellContent.Display を切替"
              aria-label="折返し"
              onClick={() => controller.executeExpression('cycle Table.CellContent.Display next')}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                <line x1="3" y1="6" x2="21" y2="6" />
                <path d="M3 12h15a3 3 0 1 1 0 6h-4" />
                <polyline points="16 16 14 18 16 20" />
                <line x1="3" y1="18" x2="10" y2="18" />
              </svg>
            </button>
          </div>
          <div className="pscc-action-line">
            <span className="pscc-action-tag wide">左寄</span>
            <button
              type="button"
              className={`pscc-ws-icon-btn${cellPosition === 'Left' ? ' active' : ''}`}
              aria-pressed={cellPosition === 'Left'}
              title="set Table.CellContent.Position Left"
              aria-label="左寄"
              onClick={() => controller.executeExpression('set Table.CellContent.Position Left')}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="12" x2="15" y2="12" />
                <line x1="3" y1="18" x2="18" y2="18" />
              </svg>
            </button>
          </div>
          <div className="pscc-action-line">
            <span className="pscc-action-tag wide">中央寄</span>
            <button
              type="button"
              className={`pscc-ws-icon-btn${cellPosition === 'Center' ? ' active' : ''}`}
              aria-pressed={cellPosition === 'Center'}
              title="set Table.CellContent.Position Center"
              aria-label="中央寄"
              onClick={() => controller.executeExpression('set Table.CellContent.Position Center')}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="6" y1="12" x2="18" y2="12" />
                <line x1="4" y1="18" x2="20" y2="18" />
              </svg>
            </button>
          </div>
          <div className="pscc-action-line">
            <span className="pscc-action-tag wide">右寄</span>
            <button
              type="button"
              className={`pscc-ws-icon-btn${cellPosition === 'Right' ? ' active' : ''}`}
              aria-pressed={cellPosition === 'Right'}
              title="set Table.CellContent.Position Right"
              aria-label="右寄"
              onClick={() => controller.executeExpression('set Table.CellContent.Position Right')}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="9" y1="12" x2="21" y2="12" />
                <line x1="6" y1="18" x2="21" y2="18" />
              </svg>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

/* ── 6. WorkingHtmlSettings (Working>Html設定) ─────────────────────────────── */

export function WorkingHtmlSettings({ controller }: { controller: PsccController }) {
  return (
    <div className="pscc-settings-body" data-working-settings="html" tabIndex={-1}>
      <section className="pscc-settings-section">
        <div className="pscc-section-header-btn">
          <span>▾</span>
          <span>Html</span>
        </div>
        <div className="pscc-settings-subsections">
          <div className="pscc-action-line">
            <span className="pscc-action-tag">新規</span>
            <button
              type="button"
              data-focus-primary="true"
              className="pscc-ws-icon-btn"
              title="HTML表示ペインを追加"
              aria-label="Htmlファイルを新規作成"
              onClick={() => controller.executeExpression('WorkingPanel.Pane.Add kind=html dir=right')}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="12" y1="18" x2="12" y2="12" />
                <line x1="9" y1="15" x2="15" y2="15" />
              </svg>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

/* ── 7. WorkingMarkdownSettings (Working>Markdown設定) ─────────────────────── */

export function WorkingMarkdownSettings({
  snap,
  controller,
}: {
  snap: PsccSnapshot;
  controller: PsccController;
}) {
  return (
    <div className="pscc-settings-body" data-working-settings="markdown" tabIndex={-1}>
      <section className="pscc-settings-section">
        <div className="pscc-section-header-btn">
          <span>▾</span>
          <span>Markdown</span>
        </div>
        <div className="pscc-settings-subsections">
          <div className="pscc-action-line">
            <span className="pscc-action-tag">参照</span>
            <button
              type="button"
              data-focus-primary="true"
              className="pscc-btn mini"
              title="右にMarkdown参照ペインを追加"
              onClick={() => controller.executeExpression('WorkingPanel.Pane.Add kind=reference dir=right')}
            >
              ＋参照ペイン
            </button>
          </div>
          <div className="pscc-action-line">
            <span className="pscc-action-tag">倍率</span>
            <div className="pscc-action-btns">
              <button
                type="button"
                className="pscc-btn mini"
                onClick={() => controller.executeExpression('step Application.Display.Zoom -10')}
              >
                A-
              </button>
              <span className="pscc-zoom-val">{snap.zoom}%</span>
              <button
                type="button"
                className="pscc-btn mini"
                onClick={() => controller.executeExpression('step Application.Display.Zoom +10')}
              >
                A+
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
