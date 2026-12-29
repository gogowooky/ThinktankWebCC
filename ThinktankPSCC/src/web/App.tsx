import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  computeWorkingDropOverlay,
  getWorkingDropGhostLabel,
  type WorkingDropDragKind,
  type WorkingDropOverlay,
  type WorkingDropPaneHit,
} from '../app/paneDropZone.ts';
import type { PaneGroupNode, PaneLayoutNode } from '../app/paneLayout.ts';
import {
  extractLinkTargetFromBody,
  getPaneModeButtonMeta,
  parseChatBody,
  parseTableBody,
  type PaneDisplayMode,
} from '../app/paneModes.ts';
import {
  DEFAULT_DESKTOP_VIEWPORT_WIDTH,
  resolveResponsivePanelLayout,
  type CollapsiblePanelId,
} from '../app/panelLayout.ts';
import type { PsccController, PsccPaneInfo, PsccSnapshot } from '../app/psccController.ts';
import { PANE_DRAG_MIME, THINK_DRAG_MIME } from '../app/thinkListUtils.ts';
import { MarkdownViewer } from './components/MarkdownViewer.tsx';
import { MonacoEditorView } from './components/MonacoEditorView.tsx';
import {
  IconBookOpenText,
  IconChevronLeft,
  IconChevronRight,
  IconCloseX,
  IconEllipsis,
  IconGlobe,
  IconHistory,
  IconMessagesSquare,
  IconNotebookPen,
  IconSave,
  IconTableSmall,
  PaneContentTypeIcon,
} from './components/PanelChrome.tsx';
import {
  HarvestPanelView,
  SeedsPanelView,
  ThinktankPanelView,
  WorkingSettingPanelView,
} from './components/SidePanels.tsx';
import { ToolBar } from './components/ToolBar.tsx';

function findElementUnderDrag(
  e: React.DragEvent,
  selector: string,
  excludePaneId?: string | null,
): HTMLElement | null {
  const matches = (el: Element | null): HTMLElement | null => {
    const hit = el?.closest?.(selector) as HTMLElement | null;
    if (!hit) return null;
    if (excludePaneId) {
      const paneEl = hit.closest('[data-pane-id]') as HTMLElement | null;
      if (paneEl?.getAttribute('data-pane-id') === excludePaneId) return null;
    }
    return hit;
  };
  if (typeof document !== 'undefined' && typeof document.elementsFromPoint === 'function') {
    const els = document.elementsFromPoint(e.clientX, e.clientY);
    for (const el of els) {
      const found = matches(el);
      if (found) return found;
    }
  }
  return matches(e.target as Element | null);
}

function renderPaneModeIcon(mode: PaneDisplayMode): React.ReactNode {
  switch (mode) {
    case 'Texteditor':
      return <IconNotebookPen size={12} />;
    case 'Markdown':
      return <IconBookOpenText size={12} />;
    case 'Html':
      return <IconGlobe size={12} />;
    case 'Datagrid':
      return <IconTableSmall size={12} />;
    case 'Chat':
      return <IconMessagesSquare size={12} />;
  }
}

interface PaneCardProps {
  pane: PsccPaneInfo;
  snap: PsccSnapshot;
  controller: PsccController;
  isDraggingSplitter: boolean;
  isDropHeaderTarget: boolean;
  isDragShieldActive: boolean;
  onPaneDragStart: (paneId: string) => void;
  onPaneDragEnd: () => void;
  onPaneHeaderDragOver: (e: React.DragEvent, paneId: string, paneEl: HTMLDivElement | null) => void;
  onPaneHeaderDrop: (e: React.DragEvent, paneId: string) => void;
  onClearWorkingDropState: () => void;
}

const PaneCard = React.memo(function PaneCard({
  pane,
  snap,
  controller,
  isDraggingSplitter,
  isDropHeaderTarget,
  isDragShieldActive,
  onPaneDragStart,
  onPaneDragEnd,
  onPaneHeaderDragOver,
  onPaneHeaderDrop,
  onClearWorkingDropState,
}: PaneCardProps) {
  const paneRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const isFocused = snap.focus.panel === 'Working' && snap.focus.subPanel === pane.id;
  const fontSize = Math.round((13 * snap.zoom) / 100);
  const isLinksHtmlView = pane.displayMode === 'Html' && pane.doc?.category === 'links';
  const isEditorReadOnly = snap.isRemoteCopy || pane.doc?.category === 'aiview';

  // Detect mouse clicks inside sandboxed HTML iframe via window blur + document.activeElement
  useEffect(() => {
    if (pane.displayMode !== 'Html' || isLinksHtmlView) return;
    const onWindowBlur = () => {
      if (iframeRef.current && document.activeElement === iframeRef.current) {
        controller.focusPaneById(pane.id, { syncDomFocus: false });
      }
    };
    window.addEventListener('blur', onWindowBlur);
    return () => window.removeEventListener('blur', onWindowBlur);
  }, [pane.displayMode, isLinksHtmlView, pane.id, controller]);

  const showMenu = snap.paneMenuOpenForId === pane.id;
  const showHistory = snap.historyMenuOpenForId === pane.id;

  const seedsProjectId = snap.panelLists.Seeds.projectId;
  const isOutsideBundle =
    Boolean(seedsProjectId && seedsProjectId !== 'none') &&
    Boolean(pane.doc) &&
    pane.doc!.thinkid !== seedsProjectId &&
    !snap.seedsIncludedIds.includes(pane.doc!.thinkid);

  const switchMode = (mode: PaneDisplayMode) => {
    controller.focusPaneById(pane.id, { syncDomFocus: false });
    controller.executeExpression(`set WorkingPanel.FocusedPane.Mode ${mode}`);
  };

  const displayTitle = pane.doc
    ? pane.doc.title
    : pane.kind === 'html' && pane.htmlPath
      ? pane.htmlPath
      : pane.title;

  const contentType = pane.doc?.category ?? (pane.kind === 'html' ? 'html' : 'memo');
  const closeTip = snap.panes.length <= 1 ? '最後の1枚は閉じられません' : '閉じる';

  const tableDisplayMode = String(snap.statusSnapshot['Table.CellContent.Display'] ?? 'Line');
  const tableAlign = String(snap.statusSnapshot['Table.CellContent.Position'] ?? 'Left').toLowerCase() as
    | 'left'
    | 'center'
    | 'right';

  const parsedTable = useMemo(
    () => (pane.displayMode === 'Datagrid' && pane.doc ? parseTableBody(pane.doc.body) : null),
    [pane.displayMode, pane.doc],
  );

  const parsedChat = useMemo(
    () => (pane.displayMode === 'Chat' && pane.doc ? parseChatBody(pane.doc.body) : null),
    [pane.displayMode, pane.doc],
  );

  const linkTarget = useMemo(
    () => (isLinksHtmlView && pane.doc ? extractLinkTargetFromBody(pane.doc.body) : null),
    [isLinksHtmlView, pane.doc],
  );

  return (
    <div
      ref={paneRef}
      className={`pscc-pane ${isFocused ? 'focused' : ''}`}
      data-key-panel="Working"
      data-key-subpanel={pane.id}
      data-pane-id={pane.id}
      data-pane-kind={pane.kind}
      data-pane-mode={pane.displayMode}
      onMouseDown={() => controller.focusPaneById(pane.id, { syncDomFocus: false })}
    >
      {isDragShieldActive && <div className="pscc-pane-drag-shield" aria-hidden="true" />}

      <div
        className={`pscc-pane-header${isOutsideBundle ? ' outside-bundle' : ''}${isDropHeaderTarget ? ' drop-target' : ''}`}
        onDragEnter={(e) => onPaneHeaderDragOver(e, pane.id, paneRef.current)}
        onDragOver={(e) => onPaneHeaderDragOver(e, pane.id, paneRef.current)}
        onDrop={(e) => onPaneHeaderDrop(e, pane.id)}
      >
        <div
          className="pscc-pane-drag-handle"
          draggable
          data-tip="ドラッグして移動"
          data-tip-side="bottom-start"
          aria-label="ドラッグして移動"
          onDragStart={(e) => {
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData(PANE_DRAG_MIME, pane.id);
            e.dataTransfer.setData('text/plain', pane.id);
            onPaneDragStart(pane.id);
          }}
          onDragEnd={() => onPaneDragEnd()}
        >
          <PaneContentTypeIcon contentType={contentType} size={13} />
        </div>

        <span
          className="pscc-pane-title"
          title={pane.doc ? `${pane.doc.title} (${pane.doc.thinkid})` : displayTitle || '（無題）'}
        >
          {pane.doc?.dirty && (
            <span className="pscc-pane-dirty" aria-label="未保存の変更があります">
              ●
            </span>
          )}
          <span className="pscc-pane-title-text">
            {displayTitle || '（無題）'}
            {pane.displayMode === 'Texteditor' && isEditorReadOnly ? ' [閲覧専用]' : ''}
          </span>
        </span>

        <div className="pscc-pane-actions" onMouseDown={(e) => e.stopPropagation()}>
          <div className="pscc-pane-media">
            {pane.allowedModes.map((mode) => {
              const meta = getPaneModeButtonMeta(mode, contentType);
              return (
                <button
                  key={mode}
                  type="button"
                  className={`pscc-pane-btn${pane.displayMode === mode ? ' active' : ''}`}
                  data-pane-action={meta.actionId}
                  data-tip={meta.tip}
                  data-tip-side="left"
                  aria-label={meta.title}
                  onClick={() => switchMode(mode)}
                >
                  {renderPaneModeIcon(mode)}
                </button>
              );
            })}
          </div>

          {pane.kind !== 'html' && (
            <>
              <span className="pscc-pane-sep" />
              <button
                type="button"
                className="pscc-pane-btn"
                data-pane-action="history-back"
                disabled={pane.fileHistoryPos <= 1}
                data-tip="履歴を戻る (Alt+Backspace)"
                data-tip-side="bottom-end"
                aria-label="履歴を戻る"
                onClick={() => {
                  controller.focusPaneById(pane.id, { syncDomFocus: false });
                  controller.executeExpression('step WorkingPanel.FocusedPane.FileHistoryPos -1');
                }}
              >
                <IconChevronLeft size={13} />
              </button>
              <button
                type="button"
                className="pscc-pane-btn"
                data-pane-action="history-forward"
                disabled={pane.fileHistoryPos >= pane.fileHistory.length}
                data-tip="履歴を進む"
                data-tip-side="bottom-end"
                aria-label="履歴を進む"
                onClick={() => {
                  controller.focusPaneById(pane.id, { syncDomFocus: false });
                  controller.executeExpression('step WorkingPanel.FocusedPane.FileHistoryPos +1');
                }}
              >
                <IconChevronRight size={13} />
              </button>
              <button
                type="button"
                className={`pscc-pane-btn${showHistory ? ' active' : ''}`}
                data-pane-action="history-menu"
                data-tip="ファイル履歴 (Shift+Alt+Backspace)"
                data-tip-side="bottom-end"
                aria-label="ファイル履歴"
                onClick={() => {
                  controller.focusPaneById(pane.id, { syncDomFocus: false });
                  controller.executeExpression('WorkingPanel.Pane.HistoryAct action=menu');
                }}
              >
                <IconHistory size={13} />
              </button>
            </>
          )}

          {pane.displayMode === 'Texteditor' && (
            <button
              type="button"
              className={`pscc-pane-btn${pane.doc?.dirty ? ' save-dirty' : ''}`}
              data-pane-action="save"
              disabled={!pane.doc || isEditorReadOnly}
              data-tip="保存 (Ctrl+S)"
              data-tip-side="bottom-end"
              aria-label="保存"
              onClick={() => void controller.savePane(pane.id)}
            >
              <IconSave size={13} />
            </button>
          )}

          <button
            type="button"
            className={`pscc-pane-btn${showMenu ? ' active' : ''}`}
            data-pane-action="pane-menu"
            data-tip="ペインメニュー (Shift+F10)"
            data-tip-side="bottom-end"
            aria-label="ペインメニュー"
            onClick={() => {
              controller.focusPaneById(pane.id, { syncDomFocus: false });
              controller.executeExpression('WorkingPanel.FocusedPane.ShowMenu');
            }}
          >
            <IconEllipsis size={13} />
          </button>

          <button
            type="button"
            className="pscc-pane-btn close"
            data-pane-action="close"
            disabled={snap.panes.length <= 1}
            data-tip={closeTip}
            data-tip-side="bottom-end"
            aria-label="閉じる"
            onClick={() => controller.closePaneById(pane.id)}
          >
            <IconCloseX size={12} />
          </button>
        </div>

        {(showMenu || showHistory) && (
          <div
            className="pscc-popover-backdrop"
            onMouseDown={(e) => {
              e.stopPropagation();
              controller.closeOpenMenus();
            }}
          />
        )}

        {showMenu && (
          <div className="pscc-popover" onMouseDown={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="pscc-menu-item"
              onClick={() => {
                controller.closeOpenMenus();
                controller.executeExpression('WorkingPanel.Pane.Add kind=editor dir=right');
              }}
            >
              右に編集ペインを追加
            </button>
            <button
              type="button"
              className="pscc-menu-item"
              onClick={() => {
                controller.closeOpenMenus();
                controller.executeExpression('WorkingPanel.Pane.Add kind=editor dir=down');
              }}
            >
              下に編集ペインを縦分割
            </button>
            <button
              type="button"
              className="pscc-menu-item"
              onClick={() => {
                controller.closeOpenMenus();
                controller.executeExpression('WorkingPanel.Pane.Add kind=reference dir=right');
              }}
            >
              右に参照ペインを追加
            </button>
            <button
              type="button"
              className="pscc-menu-item"
              onClick={() => {
                controller.closeOpenMenus();
                controller.executeExpression('WorkingPanel.Pane.Add kind=html dir=right');
              }}
            >
              右にHTMLペインを追加
            </button>
            <button
              type="button"
              className="pscc-menu-item"
              onClick={() => {
                controller.closeOpenMenus();
                controller.executeExpression('WorkingPanel.Pane.Add kind=html dir=down');
              }}
            >
              下にHTMLペインを縦分割
            </button>
            <hr className="pscc-menu-sep" />
            <button
              type="button"
              className="pscc-menu-item"
              onClick={() => controller.executeExpression('WorkingPanel.Pane.CopyTag')}
            >
              参照タグをコピー
            </button>
            <button
              type="button"
              className="pscc-menu-item danger"
              disabled={snap.panes.length <= 1}
              onClick={() => {
                controller.closeOpenMenus();
                controller.executeExpression('WorkingPanel.Pane.Close');
              }}
            >
              このペインを閉じる
            </button>
          </div>
        )}

        {showHistory && (
          <div className="pscc-popover" onMouseDown={(e) => e.stopPropagation()}>
            <div className="pscc-popover-title">ファイル履歴 ({pane.fileHistory.length})</div>
            {pane.fileHistory.length === 0 ? (
              <div className="pscc-popover-empty">履歴はありません</div>
            ) : (
              pane.fileHistory.map((id, idx) => (
                <button
                  type="button"
                  key={`${id}-${idx}`}
                  className={`pscc-menu-item ${idx + 1 === pane.fileHistoryPos ? 'active' : ''}`}
                  onClick={() => {
                    controller.focusPaneById(pane.id, { syncDomFocus: false });
                    controller.executeExpression(`set WorkingPanel.FocusedPane.FileHistoryPos ${idx + 1}`);
                  }}
                >
                  {idx + 1}. {id}
                </button>
              ))
            )}
          </div>
        )}
      </div>

      {/* ── Texteditor Mode (Monaco Editor) ── */}
      {pane.displayMode === 'Texteditor' && (
        pane.doc ? (
          <>
            <div className="pscc-editor-meta">
              <input
                className="pscc-input title"
                value={pane.doc.title}
                disabled={isEditorReadOnly}
                placeholder="タイトル"
                onChange={(e) => controller.editPaneThink(pane.id, { title: e.target.value })}
              />
              <input
                className="pscc-input keywords"
                value={pane.doc.keywords}
                disabled={isEditorReadOnly}
                placeholder="キーワード (CSV)"
                onChange={(e) => controller.editPaneThink(pane.id, { keywords: e.target.value })}
              />
            </div>
            <div
              className="pscc-editor-wrap"
              data-editor-host="monaco-slot"
              data-pane-id={pane.id}
              style={{ fontSize }}
            >
              <MonacoEditorView
                bridgeId={pane.id}
                docKey={pane.doc.thinkid}
                controller={controller}
                value={pane.doc.body}
                language={pane.doc.category === 'html' ? 'html' : 'markdown'}
                readOnly={isEditorReadOnly}
                fontSize={fontSize}
                lineNumbersVisible={snap.lineNumbersVisible}
                wordWrapVisible={snap.wordWrapVisible}
                minimapVisible={snap.minimapVisible}
                fullWidthSpaceVisible={snap.fullWidthSpaceVisible}
                unicodeHighlightVisible={snap.unicodeHighlightVisible}
                bracketPairColorizationVisible={snap.bracketPairColorizationVisible}
                highlighterText={snap.highlighterText}
                highlighterOptions={snap.highlighterOptions}
                styleVersion={snap.styleVersion}
                caretPos={pane.caretPos}
                selectionEnd={pane.selectionEnd}
                onChange={(nextBody) => controller.editPaneThink(pane.id, { body: nextBody })}
                onSelectionChange={(start, end) => controller.setPaneSelection(pane.id, start, end)}
                onFocus={() => controller.focusPaneById(pane.id, { syncDomFocus: false })}
                onThinkDrop={(thinkid, _altKey, insertOffset) => {
                  onClearWorkingDropState();
                  controller.dropThinkOnPane(thinkid, pane.id, {
                    mode: 'insert',
                    insertOffset,
                  });
                }}
                onExternalDrop={(targets, mods, insertOffset) => {
                  controller.handleExternalDropInPane(pane.id, targets, mods, { insertOffset });
                }}
              />
            </div>
          </>
        ) : (
          <div className="pscc-empty pscc-empty-pane" tabIndex={-1} data-focus-primary="true">
            <p>
              {snap.isThinktankPanelOpen
                ? '左の一覧からThinkを選択するか「＋ 新規Think」で作成してください。'
                : '一覧パネルを開くか、新規Thinkで作成してください。'}
            </p>
            <div className="pscc-empty-actions">
              {!snap.isThinktankPanelOpen && (
                <button
                  type="button"
                  className="pscc-btn"
                  onClick={() => controller.togglePanelArea('Thinktank')}
                >
                  一覧パネルを開く
                </button>
              )}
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
        )
      )}

      {/* ── Markdown Mode (Read-Only Marked + Collapsible Headings) ── */}
      {pane.displayMode === 'Markdown' && (
        pane.doc ? (
          <MarkdownViewer
            text={pane.doc.body}
            paneId={pane.id}
            closedLines={pane.foldedLines}
            controller={controller}
          />
        ) : (
          <div className="pscc-empty pscc-empty-pane" tabIndex={-1} data-focus-primary="true">
            <p>
              {snap.isThinktankPanelOpen
                ? '参照するThinkが未選択です。左の一覧からThinkの「参照」ボタンを押すか選択してください。'
                : '参照するThinkが未選択です。一覧パネルを開くか、新規Thinkで作成してください。'}
            </p>
            <div className="pscc-empty-actions">
              {!snap.isThinktankPanelOpen && (
                <button
                  type="button"
                  className="pscc-btn"
                  onClick={() => controller.togglePanelArea('Thinktank')}
                >
                  一覧パネルを開く
                </button>
              )}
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
        )
      )}

      {/* ── DataGrid Mode (`table` Think) ── */}
      {pane.displayMode === 'Datagrid' && (
        <div
          className={`pscc-datagrid-pane${tableDisplayMode === 'FitToColumn' ? ' wrap-cells' : ''}`}
          data-pane-view="datagrid"
          tabIndex={-1}
          data-focus-primary="true"
          style={{ fontSize }}
        >
          {parsedTable && parsedTable.columns.length > 0 ? (
            <table className="pscc-datagrid-table" style={{ textAlign: tableAlign }}>
              <thead>
                <tr>
                  <th className="pscc-datagrid-rownum">#</th>
                  {parsedTable.columns.map((col, ci) => (
                    <th key={`${col}-${ci}`}>{col}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {parsedTable.rows.length === 0 ? (
                  <tr>
                    <td colSpan={parsedTable.columns.length + 1} className="pscc-datagrid-empty">
                      行データがありません（Texteditor モードでCSV行を追加できます）
                    </td>
                  </tr>
                ) : (
                  parsedTable.rows.map((row, ri) => (
                    <tr key={ri}>
                      <td className="pscc-datagrid-rownum">{ri + 1}</td>
                      {parsedTable.columns.map((_, ci) => (
                        <td key={ci}>{row[ci] ?? ''}</td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : (
            <div className="pscc-empty pscc-empty-pane">
              <p>テーブルデータがありません（先頭行に &gt; 列1, 列2 の形式でヘッダを記述できます）</p>
            </div>
          )}
        </div>
      )}

      {/* ── Chat Mode (`chat` Think) ── */}
      {pane.displayMode === 'Chat' && (
        <div
          className="pscc-chat-pane"
          data-pane-view="chat"
          tabIndex={-1}
          data-focus-primary="true"
          style={{ fontSize }}
        >
          {parsedChat && parsedChat.length > 0 ? (
            <div className="pscc-chat-messages">
              {parsedChat.map((msg) => (
                <div key={msg.id} className={`pscc-chat-msg ${msg.role}`}>
                  <div className="pscc-chat-msg-role">
                    {msg.role === 'user' ? 'User' : 'Assistant'}
                  </div>
                  <div className="pscc-chat-msg-body">{msg.content}</div>
                </div>
              ))}
            </div>
          ) : (
            <div className="pscc-empty pscc-empty-pane">
              <p>チャット履歴がありません（`## 質問` 形式で記述すると会話表示になります）</p>
            </div>
          )}
        </div>
      )}

      {/* ── Html / LinkTarget Mode (`html` / `links` Think or Vault HTML file) ── */}
      {pane.displayMode === 'Html' && (
        isLinksHtmlView ? (
          <div
            className="pscc-link-target-pane"
            data-pane-view="link-target"
            tabIndex={-1}
            data-focus-primary="true"
          >
            <div className="pscc-link-target-card">
              <div className="pscc-link-target-label">リンク先</div>
              {linkTarget ? (
                <>
                  <code className="pscc-link-target-url">{linkTarget}</code>
                  <div className="pscc-link-target-actions">
                    <button
                      type="button"
                      className="pscc-btn primary"
                      onClick={() => void controller.openExternalLink(linkTarget)}
                    >
                      外部ブラウザで開く
                    </button>
                  </div>
                </>
              ) : (
                <p className="pscc-link-target-empty">
                  本文の <code># Link</code> セクションまたは URL が見つかりません。
                </p>
              )}
              <p className="pscc-link-target-note">
                ThinktankPSCC ではオフライン保護のため外部ページの直接埋め込みは行わず、外部ブラウザで安全に開きます。
              </p>
            </div>
          </div>
        ) : (
          <div className="pscc-html-pane" tabIndex={-1}>
            <div className="pscc-html-toolbar" onMouseDown={(e) => e.stopPropagation()}>
              <select
                className="pscc-select"
                data-focus-primary="true"
                value={pane.htmlSource === 'file' ? `file:${pane.htmlPath ?? ''}` : `think:${pane.doc?.thinkid ?? ''}`}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v.startsWith('file:')) {
                    const rel = v.slice(5);
                    if (rel) void controller.loadHtmlFileIntoPane(pane.id, rel);
                  } else if (v.startsWith('think:')) {
                    const tid = v.slice(6);
                    if (tid) void controller.loadThinkHtmlIntoPane(pane.id, tid);
                  }
                }}
              >
                <optgroup label="Vault内 HTMLファイル">
                  {snap.htmlFiles.length === 0 ? (
                    <option value="file:" disabled>
                      (Vault内に .html がありません)
                    </option>
                  ) : (
                    snap.htmlFiles.map((f) => (
                      <option key={f.path} value={`file:${f.path}`}>
                        {f.path}
                      </option>
                    ))
                  )}
                </optgroup>
                <optgroup label="Think本文内 HTMLブロック">
                  {snap.thinks.map((t) => (
                    <option key={t.thinkid} value={`think:${t.thinkid}`}>
                      {t.title} ({t.thinkid})
                    </option>
                  ))}
                </optgroup>
              </select>

              <span className="pscc-html-security" title="sandbox属性＋厳格CSPでスクリプト無効・外部通信ゼロ">
                スクリプト無効 · 外部接続遮断
              </span>
              {pane.htmlPrepared && pane.htmlPrepared.blockedExternalRefs.length > 0 && (
                <span
                  className="pscc-badge stub"
                  title={pane.htmlPrepared.blockedExternalRefs.join('\n')}
                >
                  外部参照 {pane.htmlPrepared.blockedExternalRefs.length}件遮断
                </span>
              )}
            </div>

            <iframe
              ref={iframeRef}
              className="pscc-html-frame"
              style={isDraggingSplitter ? { pointerEvents: 'none' } : undefined}
              title={`HTML Pane ${pane.id}`}
              sandbox=""
              referrerPolicy="no-referrer"
              srcDoc={pane.htmlPrepared?.safeHtml ?? ''}
            />
          </div>
        )
      )}
    </div>
  );
});

interface PaneGroupViewProps {
  group: PaneGroupNode;
  paneMap: ReadonlyMap<string, PsccPaneInfo>;
  snap: PsccSnapshot;
  controller: PsccController;
  isDraggingSplitter: boolean;
  dropHeaderTargetPaneId: string | null;
  isDragShieldActive: boolean;
  onPaneDragStart: (paneId: string) => void;
  onPaneDragEnd: () => void;
  onPaneHeaderDragOver: (e: React.DragEvent, paneId: string, paneEl: HTMLDivElement | null) => void;
  onPaneHeaderDrop: (e: React.DragEvent, paneId: string) => void;
  onClearWorkingDropState: () => void;
  onStartDrag: (
    groupId: string,
    orientation: 'horizontal' | 'vertical',
    splitterIndex: number,
    containerEl: HTMLDivElement | null,
    startEvent: React.MouseEvent,
  ) => void;
}

function PaneGroupView({
  group,
  paneMap,
  snap,
  controller,
  isDraggingSplitter,
  dropHeaderTargetPaneId,
  isDragShieldActive,
  onPaneDragStart,
  onPaneDragEnd,
  onPaneHeaderDragOver,
  onPaneHeaderDrop,
  onClearWorkingDropState,
  onStartDrag,
}: PaneGroupViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const isVertical = group.orientation === 'vertical';

  return (
    <div
      ref={containerRef}
      className={`pscc-pane-group ${isVertical ? 'vertical' : 'horizontal'}`}
      style={{ flex: `${group.ratio} 1 0%` }}
    >
      {group.children.map((child: PaneLayoutNode, idx: number) => (
        <React.Fragment key={child.type === 'pane' ? child.paneId : child.id}>
          {idx > 0 && (
            <div
              className={`pscc-splitter ${isVertical ? 'vertical' : 'horizontal'}${isDraggingSplitter ? ' dragging' : ''}`}
              role="separator"
              aria-orientation={isVertical ? 'horizontal' : 'vertical'}
              title="ドラッグしてペインサイズを調整"
              onMouseDown={(e) =>
                onStartDrag(group.id, group.orientation, idx - 1, containerRef.current, e)
              }
            />
          )}
          {child.type === 'pane' ? (
            (() => {
              const pane = paneMap.get(child.paneId);
              if (!pane) return null;
              return (
                <div className="pscc-pane-slot" style={{ flex: `${child.ratio} 1 0%` }}>
                  <PaneCard
                    pane={pane}
                    snap={snap}
                    controller={controller}
                    isDraggingSplitter={isDraggingSplitter}
                    isDropHeaderTarget={dropHeaderTargetPaneId === pane.id}
                    isDragShieldActive={isDragShieldActive}
                    onPaneDragStart={onPaneDragStart}
                    onPaneDragEnd={onPaneDragEnd}
                    onPaneHeaderDragOver={onPaneHeaderDragOver}
                    onPaneHeaderDrop={onPaneHeaderDrop}
                    onClearWorkingDropState={onClearWorkingDropState}
                  />
                </div>
              );
            })()
          ) : (
            <PaneGroupView
              group={child}
              paneMap={paneMap}
              snap={snap}
              controller={controller}
              isDraggingSplitter={isDraggingSplitter}
              dropHeaderTargetPaneId={dropHeaderTargetPaneId}
              isDragShieldActive={isDragShieldActive}
              onPaneDragStart={onPaneDragStart}
              onPaneDragEnd={onPaneDragEnd}
              onPaneHeaderDragOver={onPaneHeaderDragOver}
              onPaneHeaderDrop={onPaneHeaderDrop}
              onClearWorkingDropState={onClearWorkingDropState}
              onStartDrag={onStartDrag}
            />
          )}
        </React.Fragment>
      ))}
    </div>
  );
}

const FOCUSABLE_SELECTOR =
  'textarea:not([disabled]), input:not([disabled]), select:not([disabled]), button:not([disabled]), [tabindex="-1"]';

function focusElementInContainer(container: HTMLElement | null, componentIndex: number): void {
  if (!container) return;
  if (container.closest('[inert]') || container.classList.contains('closed')) return;

  const candidates = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => !el.closest('[inert]') && !el.closest('.closed'),
  );

  if (componentIndex > 0 && candidates.length > 0) {
    const target = candidates[componentIndex % candidates.length];
    target.focus({ preventScroll: true });
    return;
  }

  // If DOM focus is already inside this target container (e.g., user clicked a button/input inside it), preserve it
  const active = document.activeElement;
  if (active instanceof HTMLElement && container.contains(active) && !active.closest('[inert]')) {
    return;
  }

  const primary = container.querySelector<HTMLElement>('[data-focus-primary="true"]');
  if (primary && !primary.closest('[inert]') && !primary.closest('.closed')) {
    primary.focus({ preventScroll: true });
    return;
  }

  if (candidates.length > 0) {
    candidates[0].focus({ preventScroll: true });
    return;
  }

  if (!container.hasAttribute('tabindex')) {
    container.setAttribute('tabindex', '-1');
  }
  container.focus({ preventScroll: true });
}

export function App({
  controller,
  initialViewportWidth,
}: {
  controller: PsccController;
  initialViewportWidth?: number;
}) {
  const [snap, setSnap] = useState<PsccSnapshot>(() => controller.getSnapshot());
  const [showBindingsDrawer, setShowBindingsDrawer] = useState(false);
  const [bindingFilter, setBindingFilter] = useState('');
  const [vaultInput, setVaultInput] = useState('');
  const [showVaultPrompt, setShowVaultPrompt] = useState(false);
  const [isDraggingSplitter, setIsDraggingSplitter] = useState(false);
  const [workingDropOverlay, setWorkingDropOverlay] = useState<WorkingDropOverlay | null>(null);
  const [isWorkingDragShieldActive, setIsWorkingDragShieldActive] = useState(false);
  const [preferredPanel, setPreferredPanel] = useState<CollapsiblePanelId | null>(null);
  const [viewportWidth, setViewportWidth] = useState(() =>
    initialViewportWidth ?? (typeof window !== 'undefined' ? window.innerWidth : DEFAULT_DESKTOP_VIEWPORT_WIDTH),
  );
  const shellRef = useRef<HTMLDivElement | null>(null);
  const workingAreaRef = useRef<HTMLElement | null>(null);
  const draggedPaneIdRef = useRef<string | null>(null);
  const lastWorkingDropOverlayRef = useRef<WorkingDropOverlay | null>(null);

  const updateWorkingDropOverlay = useCallback((overlay: WorkingDropOverlay | null) => {
    lastWorkingDropOverlayRef.current = overlay;
    setWorkingDropOverlay((prev) => {
      if (prev === overlay) return prev;
      if (
        prev &&
        overlay &&
        prev.dragKind === overlay.dragKind &&
        prev.action === overlay.action &&
        prev.ghost === overlay.ghost &&
        prev.dir === overlay.dir &&
        prev.targetPaneId === overlay.targetPaneId &&
        Math.abs(prev.rect.left - overlay.rect.left) < 0.5 &&
        Math.abs(prev.rect.top - overlay.rect.top) < 0.5 &&
        Math.abs(prev.rect.width - overlay.rect.width) < 0.5 &&
        Math.abs(prev.rect.height - overlay.rect.height) < 0.5
      ) {
        return prev;
      }
      return overlay;
    });
  }, []);

  const clearWorkingDropState = useCallback(() => {
    lastWorkingDropOverlayRef.current = null;
    setWorkingDropOverlay(null);
    setIsWorkingDragShieldActive(false);
    draggedPaneIdRef.current = null;
  }, []);

  const handlePaneDragStart = useCallback((paneId: string) => {
    draggedPaneIdRef.current = paneId;
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onDragEnd = () => {
      lastWorkingDropOverlayRef.current = null;
      setWorkingDropOverlay(null);
      setIsWorkingDragShieldActive(false);
      draggedPaneIdRef.current = null;
    };
    window.addEventListener('dragend', onDragEnd, true);
    window.addEventListener('drop', onDragEnd, false);
    return () => {
      window.removeEventListener('dragend', onDragEnd, true);
      window.removeEventListener('drop', onDragEnd, false);
    };
  }, []);

  useEffect(() => {
    const unsub = controller.subscribe(setSnap);
    void controller.initialize();
    return unsub;
  }, [controller]);

  // Sync canonical body[data-focus-column] and --tt-font-scale
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.body.dataset.focusColumn = snap.focus.panel;
  }, [snap.focus.panel]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.style.setProperty('--tt-font-scale', String(snap.zoom / 100));
  }, [snap.zoom]);

  // Auto-dismiss non-error floating toast after 3.2s; keep error notices visible until dismissed
  useEffect(() => {
    if (!snap.toastNotice || snap.toastNotice.kind === 'error') return;
    const timer = setTimeout(() => {
      controller.dismissToast();
    }, 3200);
    return () => clearTimeout(timer);
  }, [snap.toastNotice, controller]);

  // Track viewport width for `foredit` (30%) panel width preset
  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Sync real DOM focus ONLY on programmatic/keyboard focus transitions (`domFocusVersion`),
  // never on passive mouse-down focus tracking (so clicks on buttons/selects/inputs always land cleanly).
  useEffect(() => {
    const root = shellRef.current;
    if (!root) return;

    const { panel, subPanel } = snap.focus;
    if (panel === 'Working') {
      if (
        snap.activeSubComponentIndex === 0 &&
        snap.focusedPane?.id === subPanel &&
        snap.focusedPane.displayMode === 'Texteditor' &&
        snap.focusedPane.doc &&
        controller.focusEditorBridge(subPanel)
      ) {
        return;
      }
      const paneEl =
        root.querySelector<HTMLElement>(`[data-key-panel="Working"][data-pane-id="${subPanel}"]`) ??
        root.querySelector<HTMLElement>('[data-key-panel="Working"]');
      focusElementInContainer(paneEl, snap.activeSubComponentIndex);
      return;
    }

    if (panel === 'Thinktank' || panel === 'Seeds' || panel === 'WorkingSetting' || panel === 'Harvest') {
      const areaEl = root.querySelector<HTMLElement>(
        `[data-key-panel="${panel}"] .pscc-panel-area:not(.closed)`,
      );
      if (areaEl) {
        focusElementInContainer(areaEl, snap.activeSubComponentIndex);
      } else {
        const toggleBtn = root.querySelector<HTMLElement>(
          `[data-key-panel="${panel}"] .pscc-vtab-toggle`,
        );
        toggleBtn?.focus({ preventScroll: true });
      }
      return;
    }

    if (panel === 'ToolBar') {
      const barEl = root.querySelector<HTMLElement>('[data-key-panel="ToolBar"]');
      focusElementInContainer(barEl, snap.activeSubComponentIndex);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snap.domFocusVersion, snap.activeSubComponentIndex, snap.panelDisplayMode]);

  // Global keyboard handler routed through PSCC KeyBindings + OperationDispatcher + modifier-held ExMode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const exMode = controller.store.getString('Application.Status.ExMode');

      // Never intercept active IME composition for plain typing,
      // but DO allow modifier-held shortcuts (e.g., Alt+A on Windows Japanese IME fires keyCode=229 / key='Process')
      // and active ExMode chords to be resolved via `e.code`.
      if (
        exMode === 'None' &&
        !e.altKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        (e.isComposing || e.keyCode === 229)
      ) {
        return;
      }

      // Ctrl+S saves focused editor Think directly
      if (e.ctrlKey && !e.altKey && !e.shiftKey && (e.key.toLowerCase() === 's' || e.code === 'KeyS')) {
        e.preventDefault();
        void controller.saveCurrentThink();
        return;
      }

      // Allow Monaco's built-in Find/Replace widget to handle typing and Escape when outside ExMode
      if (target?.closest('.find-widget') && exMode === 'None' && !(e.ctrlKey && e.shiftKey && ['f', 'h'].includes(e.key.toLowerCase()))) {
        return;
      }

      const isPlainInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') &&
        !e.ctrlKey &&
        !e.altKey &&
        !e.metaKey;

      // Editor-centric rule: single keys inside inputs/textarea go directly to Editor when NOT in ExMode
      if (isPlainInput && exMode === 'None' && e.key !== 'Escape') {
        return;
      }

      const result = controller.handleKeyInput({
        key: e.key,
        code: e.code,
        ctrlKey: e.ctrlKey,
        altKey: e.altKey,
        shiftKey: e.shiftKey,
        metaKey: e.metaKey,
        repeat: e.repeat,
      });

      if (result.handled && !result.passThrough) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const clearedExMode = controller.handleKeyUp({
        key: e.key,
        code: e.code,
        ctrlKey: e.ctrlKey,
        altKey: e.altKey,
        shiftKey: e.shiftKey,
        metaKey: e.metaKey,
      });
      if (clearedExMode) {
        // Prevent Alt keyup from focusing the Windows/WebView2 menu bar after exiting ExMode
        e.preventDefault();
      }
    };

    const onWindowBlur = () => {
      controller.handleWindowBlur();
    };

    const dispatchMouseBinding = (type: 'click' | 'dblclick' | 'contextmenu', e: MouseEvent) => {
      if (e.defaultPrevented) return;
      const target = e.target as HTMLElement | null;
      if (
        target?.closest('.pscc-cursor-menu') ||
        target?.closest('.pscc-popover') ||
        target?.closest('.find-widget')
      ) {
        return;
      }
      const isEditableTarget = Boolean(
        target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.getAttribute('contenteditable') === 'true'),
      );
      const res = controller.handleMouseInput(
        type,
        {
          ctrlKey: e.ctrlKey,
          altKey: e.altKey,
          shiftKey: e.shiftKey,
          metaKey: e.metaKey,
        },
        { isEditableTarget },
      );
      if (res.handled && !res.passThrough) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    const onClick = (e: MouseEvent) => dispatchMouseBinding('click', e);
    const onDblClick = (e: MouseEvent) => dispatchMouseBinding('dblclick', e);
    const onContextMenu = (e: MouseEvent) => dispatchMouseBinding('contextmenu', e);

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('blur', onWindowBlur);
    document.addEventListener('click', onClick);
    document.addEventListener('dblclick', onDblClick);
    document.addEventListener('contextmenu', onContextMenu);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('blur', onWindowBlur);
      document.removeEventListener('click', onClick);
      document.removeEventListener('dblclick', onDblClick);
      document.removeEventListener('contextmenu', onContextMenu);
    };
  }, [controller]);

  const handleStartSplitterDrag = useCallback(
    (
      groupId: string,
      orientation: 'horizontal' | 'vertical',
      splitterIndex: number,
      containerEl: HTMLDivElement | null,
      startEvent: React.MouseEvent,
    ) => {
      startEvent.preventDefault();
      if (!containerEl) return;
      const rect = containerEl.getBoundingClientRect();
      const totalPx = orientation === 'vertical' ? rect.height : rect.width;
      if (totalPx <= 0) return;

      let lastPos = orientation === 'vertical' ? startEvent.clientY : startEvent.clientX;
      setIsDraggingSplitter(true);

      const onMove = (ev: MouseEvent) => {
        const curPos = orientation === 'vertical' ? ev.clientY : ev.clientX;
        const deltaPx = curPos - lastPos;
        if (Math.abs(deltaPx) < 2) return;
        lastPos = curPos;
        const deltaPercent = (deltaPx / totalPx) * 100;
        controller.resizePaneSplitter(groupId, splitterIndex, deltaPercent);
      };

      const onUp = () => {
        setIsDraggingSplitter(false);
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
      };

      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    },
    [controller],
  );

  const paneMap = useMemo(() => {
    const map = new Map<string, PsccPaneInfo>();
    for (const p of snap.panes) map.set(p.id, p);
    return map;
  }, [snap.panes]);

  const bindingsWithStatus = useMemo(() => {
    const all = snap.bindingsCount > 0 ? controller.listKeyBindingsWithStatus() : [];
    const q = bindingFilter.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      ({ binding, status }) =>
        binding.keySpec.raw.toLowerCase().includes(q) ||
        binding.expression.raw.toLowerCase().includes(q) ||
        binding.description.toLowerCase().includes(q) ||
        status.includes(q),
    );
  }, [controller, snap.bindingsCount, bindingFilter]);

  const handleOpenVaultClick = useCallback(async () => {
    if (snap.hostKind === 'webview2') {
      await controller.pickAndOpenVault(false);
    } else {
      setVaultInput(snap.vault?.root ?? '/memory-vault');
      setShowVaultPrompt((v) => !v);
    }
  }, [controller, snap.hostKind, snap.vault?.root]);

  const responsiveLayout = useMemo(
    () =>
      resolveResponsivePanelLayout({
        panels: snap.panels,
        panelDisplayMode: snap.panelDisplayMode,
        viewportWidth,
        focusedPanel: snap.focus.panel,
        preferredPanel,
      }),
    [snap.panels, snap.panelDisplayMode, viewportWidth, snap.focus.panel, preferredPanel],
  );

  const handleTogglePanel = useCallback(
    (panel: CollapsiblePanelId) => {
      const entry = responsiveLayout.panels[panel];
      if (entry.autoCollapsed) {
        setPreferredPanel(panel);
        controller.focusPanelByName(panel);
        return;
      }
      if (entry.isOpen && preferredPanel === panel) {
        setPreferredPanel(null);
      } else if (!entry.isOpen) {
        setPreferredPanel(panel);
      }
      controller.togglePanelArea(panel);
    },
    [responsiveLayout, preferredPanel, controller],
  );

  const handleStepTogglePanel = useCallback(
    (panel: CollapsiblePanelId) => {
      const entry = responsiveLayout.panels[panel];
      if (entry.autoCollapsed) {
        setPreferredPanel(panel);
        controller.focusPanelByName(panel);
        return;
      }
      if (!entry.isOpen) {
        setPreferredPanel(panel);
      }
      controller.stepTogglePanelArea(panel);
    },
    [responsiveLayout, controller],
  );

  const handleSelectPanelMode = useCallback(
    (panel: CollapsiblePanelId, mode: string) => {
      const entry = responsiveLayout.panels[panel];
      if (entry.autoCollapsed) {
        setPreferredPanel(panel);
        if (snap.panels[panel].mode !== mode) {
          controller.selectPanelMode(panel, mode);
        } else {
          controller.focusPanelByName(panel);
        }
        return;
      }
      if (entry.isOpen && snap.panels[panel].mode === mode && preferredPanel === panel) {
        setPreferredPanel(null);
      } else {
        setPreferredPanel(panel);
      }
      controller.selectPanelMode(panel, mode);
    },
    [responsiveLayout, snap.panels, preferredPanel, controller],
  );

  const handleResizePanel = useCallback(
    (panel: CollapsiblePanelId, widthPx: number) => {
      setPreferredPanel(panel);
      controller.resizePanelArea(panel, widthPx);
    },
    [controller],
  );

  const pendingClosePane = snap.pendingClosePaneId ? paneMap.get(snap.pendingClosePaneId) ?? null : null;
  const isThinkMode = snap.panelDisplayMode === 'Think';

  const resolveWorkingDropOverlay = useCallback(
    (
      e: React.DragEvent,
      dragKind: WorkingDropDragKind,
      excludePaneId?: string | null,
    ): WorkingDropOverlay | null => {
      const workingEl = workingAreaRef.current;
      if (!workingEl) return null;
      const workingRect = workingEl.getBoundingClientRect();

      let headerPane: WorkingDropPaneHit | null = null;
      const headerEl = findElementUnderDrag(e, '.pscc-pane-header', excludePaneId);
      if (headerEl) {
        const enclosingPane = headerEl.closest('.pscc-pane[data-pane-id]') as HTMLElement | null;
        const paneId = enclosingPane?.getAttribute('data-pane-id');
        if (enclosingPane && paneId) {
          headerPane = { paneId, rect: enclosingPane.getBoundingClientRect() };
        }
      }

      let targetPane: WorkingDropPaneHit | null = null;
      const paneEl = findElementUnderDrag(e, '.pscc-pane[data-pane-id]', excludePaneId);
      if (paneEl) {
        const paneId = paneEl.getAttribute('data-pane-id');
        if (paneId) {
          targetPane = { paneId, rect: paneEl.getBoundingClientRect() };
        }
      }

      return computeWorkingDropOverlay({
        workingRect,
        clientX: e.clientX,
        clientY: e.clientY,
        dragKind,
        paneCount: snap.panes.length,
        headerPane,
        targetPane,
        excludePaneId,
      });
    },
    [snap.panes.length],
  );

  const handlePaneHeaderDragOver = useCallback(
    (e: React.DragEvent, paneId: string, paneEl: HTMLDivElement | null) => {
      const types = e.dataTransfer.types;
      const isPaneDrag = types.includes(PANE_DRAG_MIME);
      const isThinkDrag = types.includes(THINK_DRAG_MIME);
      if (!isPaneDrag && !isThinkDrag) return;
      e.preventDefault();
      e.stopPropagation();

      const excludePaneId = isPaneDrag ? draggedPaneIdRef.current : null;
      if (excludePaneId && excludePaneId === paneId) {
        e.dataTransfer.dropEffect = 'none';
        updateWorkingDropOverlay(null);
        return;
      }

      e.dataTransfer.dropEffect = isPaneDrag ? 'move' : 'copy';
      setIsWorkingDragShieldActive(true);
      const workingEl = workingAreaRef.current;
      if (!workingEl || !paneEl) return;
      const workingRect = workingEl.getBoundingClientRect();
      const paneRect = paneEl.getBoundingClientRect();
      updateWorkingDropOverlay(
        computeWorkingDropOverlay({
          workingRect,
          clientX: e.clientX,
          clientY: e.clientY,
          dragKind: isPaneDrag ? 'pane' : 'think',
          paneCount: snap.panes.length,
          headerPane: { paneId, rect: paneRect },
          targetPane: { paneId, rect: paneRect },
          excludePaneId,
        }),
      );
    },
    [snap.panes.length, updateWorkingDropOverlay],
  );

  const handlePaneHeaderDrop = useCallback(
    (e: React.DragEvent, paneId: string) => {
      const sourcePaneId = e.dataTransfer.getData(PANE_DRAG_MIME);
      const thinkId = e.dataTransfer.getData(THINK_DRAG_MIME);
      if (!sourcePaneId && !thinkId) return;

      e.preventDefault();
      e.stopPropagation();
      clearWorkingDropState();

      if (sourcePaneId) {
        if (sourcePaneId !== paneId) {
          controller.movePane(sourcePaneId, paneId, 'swap');
        }
        return;
      }

      if (thinkId) {
        controller.dropThinkOnPane(thinkId, paneId, {
          mode: 'load',
          strategy: 'replace',
          placement: 'replace',
        });
      }
    },
    [clearWorkingDropState, controller],
  );

  const handleWorkingDragOver = useCallback(
    (e: React.DragEvent) => {
      const types = e.dataTransfer.types;
      const isPaneDrag = types.includes(PANE_DRAG_MIME);
      const isThinkDrag = types.includes(THINK_DRAG_MIME);
      if (!isPaneDrag && !isThinkDrag) return;
      e.preventDefault();

      if (isThinkDrag && e.altKey) {
        const hoveredPaneEl = findElementUnderDrag(e, '.pscc-pane[data-pane-id]');
        const hoveredPaneId = hoveredPaneEl?.getAttribute('data-pane-id') ?? null;
        const hoveredPane = hoveredPaneId ? paneMap.get(hoveredPaneId) : null;
        if (hoveredPane?.displayMode === 'Texteditor' && hoveredPane.doc) {
          e.dataTransfer.dropEffect = 'link';
          setIsWorkingDragShieldActive(false);
          updateWorkingDropOverlay(null);
          return;
        }
      }

      e.dataTransfer.dropEffect = isPaneDrag ? 'move' : 'copy';
      setIsWorkingDragShieldActive(true);
      const overlay = resolveWorkingDropOverlay(
        e,
        isPaneDrag ? 'pane' : 'think',
        isPaneDrag ? draggedPaneIdRef.current : null,
      );
      updateWorkingDropOverlay(overlay);
    },
    [paneMap, resolveWorkingDropOverlay, updateWorkingDropOverlay],
  );

  const handleWorkingDragLeave = useCallback((e: React.DragEvent) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      lastWorkingDropOverlayRef.current = null;
      setWorkingDropOverlay(null);
      setIsWorkingDragShieldActive(false);
    }
  }, []);

  const handleWorkingDrop = useCallback(
    (e: React.DragEvent) => {
      const sourcePaneId = e.dataTransfer.getData(PANE_DRAG_MIME);
      const thinkId = e.dataTransfer.getData(THINK_DRAG_MIME);
      if (!sourcePaneId && !thinkId) return;

      e.preventDefault();
      e.stopPropagation();

      const overlay =
        resolveWorkingDropOverlay(
          e,
          sourcePaneId ? 'pane' : 'think',
          sourcePaneId || draggedPaneIdRef.current,
        ) ?? lastWorkingDropOverlayRef.current;
      clearWorkingDropState();

      if (sourcePaneId) {
        if (!overlay) return;
        if (overlay.action === 'replace' && overlay.targetPaneId) {
          controller.movePane(sourcePaneId, overlay.targetPaneId, 'swap');
        } else if (overlay.action === 'add') {
          controller.movePaneToEdge(sourcePaneId, overlay.dir);
        } else if (overlay.action === 'split' && overlay.targetPaneId) {
          controller.movePane(sourcePaneId, overlay.targetPaneId, overlay.dir);
        }
        return;
      }

      if (thinkId) {
        if (e.altKey) {
          const hoveredPaneEl = findElementUnderDrag(e, '.pscc-pane[data-pane-id]');
          const hoveredPaneId = hoveredPaneEl?.getAttribute('data-pane-id') ?? snap.focusedPane?.id;
          const hoveredPane = hoveredPaneId ? paneMap.get(hoveredPaneId) : null;
          if (hoveredPane?.displayMode === 'Texteditor' && hoveredPane.doc) {
            controller.dropThinkOnPane(thinkId, hoveredPane.id, { mode: 'insert' });
            return;
          }
        }
        if (!overlay) return;
        if (overlay.action === 'replace') {
          controller.dropThinkOnPane(thinkId, overlay.targetPaneId, {
            mode: 'load',
            strategy: 'replace',
            placement: 'replace',
          });
        } else if (overlay.action === 'add') {
          controller.dropThinkOnPane(thinkId, overlay.targetPaneId, {
            mode: 'load',
            strategy: 'add',
            placement: overlay.dir,
          });
        } else {
          controller.dropThinkOnPane(thinkId, overlay.targetPaneId, {
            mode: 'load',
            strategy: 'split',
            placement: overlay.dir,
          });
        }
      }
    },
    [clearWorkingDropState, controller, paneMap, resolveWorkingDropOverlay, snap.focusedPane?.id],
  );

  const dropHeaderTargetPaneId =
    workingDropOverlay?.ghost === 'replaced' ? (workingDropOverlay.targetPaneId ?? null) : null;

  return (
    <div
      ref={shellRef}
      className="pscc-shell"
      data-display-mode={snap.panelDisplayMode}
      onMouseDown={(e) => {
        const label = e.button === 0 ? 'Left' : e.button === 1 ? 'Middle' : e.button === 2 ? 'Right' : `Btn${e.button}`;
        controller.recordMouseTelemetry(label);
      }}
    >
      {snap.dynamicThemeCss && (
        <style data-pscc-theme-styles="true">{snap.dynamicThemeCss}</style>
      )}
      {showVaultPrompt && (
        <div className="pscc-vault-prompt" role="dialog" aria-label="メモリVault切替">
          <span>メモリVault名:</span>
          <input
            className="pscc-input"
            value={vaultInput}
            onChange={(e) => setVaultInput(e.target.value)}
            style={{ width: 260 }}
          />
          <button
            type="button"
            className="pscc-btn primary"
            onClick={() => {
              setShowVaultPrompt(false);
              void controller.openVault(vaultInput, false);
            }}
          >
            開く
          </button>
          <button type="button" className="pscc-btn" onClick={() => setShowVaultPrompt(false)}>
            キャンセル
          </button>
        </div>
      )}

      {pendingClosePane && (
        <div className="pscc-confirm-bar" role="alertdialog" aria-label="未保存ペインを閉じる確認">
          <span>
            未保存の変更があります（{pendingClosePane.id}: {pendingClosePane.doc?.title ?? ''}）。どうしますか？
          </span>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="pscc-btn primary"
              onClick={() => void controller.confirmClosePane('save')}
            >
              保存して閉じる
            </button>
            <button
              type="button"
              className="pscc-btn danger"
              onClick={() => void controller.confirmClosePane('discard')}
            >
              破棄して閉じる
            </button>
            <button type="button" className="pscc-btn" onClick={() => controller.cancelClosePane()}>
              キャンセル
            </button>
          </div>
        </div>
      )}

      {/* ── 4-Panel Horizontal Layout: Thinktank | Seeds? | Working | Harvest? ── */}
      <main
        className="pscc-main"
        aria-label="4パネルレイアウト"
        data-narrow-adjusted={responsiveLayout.isNarrowAdjusted ? 'true' : undefined}
      >
        <ThinktankPanelView
          snap={snap}
          controller={controller}
          layoutEntry={responsiveLayout.panels.Thinktank}
          isDraggingPanel={isDraggingSplitter}
          onDragStateChange={setIsDraggingSplitter}
          onTogglePanel={handleTogglePanel}
          onStepTogglePanel={handleStepTogglePanel}
          onSelectPanelMode={handleSelectPanelMode}
          onResizePanel={handleResizePanel}
          onOpenVaultClick={() => void handleOpenVaultClick()}
        />

        {isThinkMode && (
          <SeedsPanelView
            snap={snap}
            controller={controller}
            layoutEntry={responsiveLayout.panels.Seeds}
            isDraggingPanel={isDraggingSplitter}
            onDragStateChange={setIsDraggingSplitter}
            onTogglePanel={handleTogglePanel}
            onStepTogglePanel={handleStepTogglePanel}
            onSelectPanelMode={handleSelectPanelMode}
            onResizePanel={handleResizePanel}
          />
        )}

        <section className="pscc-working-column" aria-label="Workingパネル">
          <WorkingSettingPanelView
            snap={snap}
            controller={controller}
            layoutEntry={responsiveLayout.panels.WorkingSetting}
            isDraggingPanel={isDraggingSplitter}
            onDragStateChange={setIsDraggingSplitter}
            onTogglePanel={handleTogglePanel}
            onStepTogglePanel={handleStepTogglePanel}
            onSelectPanelMode={handleSelectPanelMode}
            onResizePanel={handleResizePanel}
          />
          <section
            ref={workingAreaRef}
            className="pscc-working"
            aria-label="Workingマルチペイン領域"
            data-working-width={responsiveLayout.workingWidth}
            onDragEnter={handleWorkingDragOver}
            onDragOver={handleWorkingDragOver}
            onDragLeave={handleWorkingDragLeave}
            onDrop={handleWorkingDrop}
          >
            <PaneGroupView
              group={snap.layout}
              paneMap={paneMap}
              snap={snap}
              controller={controller}
              isDraggingSplitter={isDraggingSplitter}
              dropHeaderTargetPaneId={dropHeaderTargetPaneId}
              isDragShieldActive={isWorkingDragShieldActive}
              onPaneDragStart={handlePaneDragStart}
              onPaneDragEnd={clearWorkingDropState}
              onPaneHeaderDragOver={handlePaneHeaderDragOver}
              onPaneHeaderDrop={handlePaneHeaderDrop}
              onClearWorkingDropState={clearWorkingDropState}
              onStartDrag={handleStartSplitterDrag}
            />
            {workingDropOverlay && (
              <div
                className={`pscc-working-drop-overlay pscc-working-drop-overlay--${workingDropOverlay.ghost}`}
                data-drop-ghost={workingDropOverlay.ghost}
                data-drop-action={workingDropOverlay.action}
                data-drop-dir={workingDropOverlay.dir}
                data-drop-target-pane={workingDropOverlay.targetPaneId ?? ''}
                style={{
                  left: `${workingDropOverlay.rect.left}px`,
                  top: `${workingDropOverlay.rect.top}px`,
                  width: `${workingDropOverlay.rect.width}px`,
                  height: `${workingDropOverlay.rect.height}px`,
                }}
                aria-hidden="true"
              >
                <span className="pscc-working-drop-badge">
                  {getWorkingDropGhostLabel(workingDropOverlay)}
                </span>
              </div>
            )}
          </section>
        </section>

        {isThinkMode && (
          <HarvestPanelView
            snap={snap}
            controller={controller}
            layoutEntry={responsiveLayout.panels.Harvest}
            isDraggingPanel={isDraggingSplitter}
            onDragStateChange={setIsDraggingSplitter}
            onTogglePanel={handleTogglePanel}
            onStepTogglePanel={handleStepTogglePanel}
            onSelectPanelMode={handleSelectPanelMode}
            onResizePanel={handleResizePanel}
          />
        )}
      </main>

      {/* ── Floating Toast Notification (zero layout shift) ── */}
      {snap.toastNotice && (
        <div className={`pscc-toast ${snap.toastNotice.kind}`} role="status">
          <span>
            {snap.toastNotice.key ? `[${snap.toastNotice.key}] ` : ''}
            {snap.toastNotice.message}
          </span>
          {snap.toastNotice.expression && <code>{snap.toastNotice.expression}</code>}
          <button
            type="button"
            className="pscc-toast-close"
            aria-label="通知を閉じる"
            onClick={() => controller.dismissToast()}
          >
            ×
          </button>
        </div>
      )}

      {snap.cursorMenu && (
        <div
          className="pscc-cursor-menu-backdrop"
          data-cursor-menu="true"
          onMouseDown={() => controller.closeCursorMenu()}
        >
          <div
            className="pscc-cursor-menu"
            role="menu"
            aria-label={snap.cursorMenu.title}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="pscc-cursor-menu-header">
              <span>{snap.cursorMenu.title}</span>
              <button
                type="button"
                className="pscc-btn mini"
                onClick={() => controller.closeCursorMenu()}
              >
                Esc
              </button>
            </div>
            <div className="pscc-cursor-menu-list">
              {snap.cursorMenu.items.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  role="menuitem"
                  className="pscc-cursor-menu-item"
                  data-cursor-menu-opt={opt.id}
                  onClick={() => controller.runCursorMenuOption(opt.id)}
                >
                  <kbd className="pscc-cursor-menu-key">{opt.shortcutKey}</kbd>
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── Bottom 7-Mode ToolBar (28px, always visible) ── */}
      <ToolBar
        snap={snap}
        controller={controller}
        showBindingsDrawer={showBindingsDrawer}
        onToggleBindingsDrawer={() => setShowBindingsDrawer((v) => !v)}
        onOpenVaultClick={() => void handleOpenVaultClick()}
      />

      {showBindingsDrawer && (
        <aside className="pscc-drawer" aria-label="キーバインディング一覧">
          <div className="pscc-panel-header">
            <span>
              キーバインディング ({snap.implementedBindingsCount} 実装済 /{' '}
              {snap.bindingsCount - snap.implementedBindingsCount} 未実装)
            </span>
            <button type="button" className="pscc-btn mini" onClick={() => setShowBindingsDrawer(false)}>
              閉じる
            </button>
          </div>
          <input
            className="pscc-search"
            placeholder="キー・式・説明・implemented/unimplemented で検索..."
            value={bindingFilter}
            onChange={(e) => setBindingFilter(e.target.value)}
          />
          <div className="pscc-drawer-table-wrap">
            <table className="pscc-drawer-table">
              <thead>
                <tr>
                  <th>状態</th>
                  <th>キー</th>
                  <th>操作式</th>
                  <th>試す</th>
                </tr>
              </thead>
              <tbody>
                {bindingsWithStatus.map(({ binding, status }, idx) => (
                  <tr key={`${binding.lineNumber}-${idx}`}>
                    <td>
                      <span className={`pscc-badge ${status === 'implemented' ? 'impl' : 'stub'}`}>
                        {status === 'implemented' ? '実装済' : '未実装'}
                      </span>
                    </td>
                    <td>
                      <code>{binding.keySpec.raw}</code>
                    </td>
                    <td>
                      <code>{binding.expression.raw}</code>
                      <div style={{ color: 'var(--tt-text-muted)' }}>{binding.description}</div>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="pscc-btn mini"
                        onClick={() =>
                          controller.executeExpression(binding.expression.raw, { key: binding.keySpec.raw })
                        }
                      >
                        実行
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </aside>
      )}
    </div>
  );
}
