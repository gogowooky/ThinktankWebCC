import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PaneDropPlacement, PaneGroupNode, PaneLayoutNode } from '../app/paneLayout.ts';
import type { PsccController, PsccPaneInfo, PsccSnapshot } from '../app/psccController.ts';
import { PANE_DRAG_MIME, THINK_DRAG_MIME } from '../app/thinkListUtils.ts';
import { MarkdownViewer } from './components/MarkdownViewer.tsx';
import { MonacoEditorView } from './components/MonacoEditorView.tsx';
import {
  HarvestPanelView,
  SeedsPanelView,
  ThinktankPanelView,
  WorkingSettingPanelView,
} from './components/SidePanels.tsx';

function vaultDisplayName(root?: string | null): string {
  if (!root) return '未選択';
  const parts = root.replace(/\\/g, '/').split('/').filter(Boolean);
  return parts[parts.length - 1] || root;
}

function computePaneDropZone(
  rect: DOMRect,
  clientX: number,
  clientY: number,
  isHeader: boolean,
): PaneDropPlacement {
  if (isHeader) return 'swap';
  const rx = (clientX - rect.left) / Math.max(1, rect.width);
  const ry = (clientY - rect.top) / Math.max(1, rect.height);
  const edge = 0.24;
  if (rx < edge) return 'left';
  if (rx > 1 - edge) return 'right';
  if (ry < edge) return 'top';
  if (ry > 1 - edge) return 'bottom';
  return 'swap';
}

interface PaneCardProps {
  pane: PsccPaneInfo;
  snap: PsccSnapshot;
  controller: PsccController;
  isDraggingSplitter: boolean;
}

function PaneCard({ pane, snap, controller, isDraggingSplitter }: PaneCardProps) {
  const paneRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [dropZone, setDropZone] = useState<{ kind: 'pane' | 'think'; zone: PaneDropPlacement; alt: boolean } | null>(
    null,
  );
  const isFocused = snap.focus.panel === 'Working' && snap.focus.subPanel === pane.id;
  const fontSize = Math.round((14 * snap.zoom) / 100);

  // Detect mouse clicks inside sandboxed HTML iframe via window blur + document.activeElement
  useEffect(() => {
    if (pane.kind !== 'html') return;
    const onWindowBlur = () => {
      if (iframeRef.current && document.activeElement === iframeRef.current) {
        controller.focusPaneById(pane.id);
      }
    };
    window.addEventListener('blur', onWindowBlur);
    return () => window.removeEventListener('blur', onWindowBlur);
  }, [pane.kind, pane.id, controller]);

  const kindLabel = pane.kind === 'editor' ? '編集' : pane.kind === 'reference' ? '参照' : 'HTML';
  const showMenu = snap.paneMenuOpenForId === pane.id;
  const showHistory = snap.historyMenuOpenForId === pane.id;

  const switchMode = (mode: 'Texteditor' | 'Markdown' | 'Html') => {
    controller.focusPaneById(pane.id);
    controller.executeExpression(`set WorkingPanel.FocusedPane.Mode ${mode}`);
  };

  const handlePaneDragOver = (e: React.DragEvent, isHeader = false) => {
    const types = e.dataTransfer.types;
    const isPaneDrag = types.includes(PANE_DRAG_MIME);
    const isThinkDrag = types.includes(THINK_DRAG_MIME);
    if (!isPaneDrag && !isThinkDrag) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = isPaneDrag ? 'move' : e.altKey ? 'link' : 'copy';
    const rect = paneRef.current?.getBoundingClientRect();
    const zone = rect ? computePaneDropZone(rect, e.clientX, e.clientY, isHeader) : 'swap';
    setDropZone({ kind: isPaneDrag ? 'pane' : 'think', zone, alt: e.altKey });
  };

  const handlePaneDragLeave = (e: React.DragEvent) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setDropZone(null);
    }
  };

  const handlePaneDrop = (e: React.DragEvent, isHeader = false) => {
    const rect = paneRef.current?.getBoundingClientRect();
    const zone = rect ? computePaneDropZone(rect, e.clientX, e.clientY, isHeader) : 'swap';
    setDropZone(null);

    const sourcePaneId = e.dataTransfer.getData(PANE_DRAG_MIME);
    if (sourcePaneId) {
      e.preventDefault();
      e.stopPropagation();
      if (sourcePaneId !== pane.id) {
        controller.movePane(sourcePaneId, pane.id, zone);
      }
      return;
    }

    const thinkId = e.dataTransfer.getData(THINK_DRAG_MIME);
    if (thinkId) {
      e.preventDefault();
      e.stopPropagation();
      if (e.altKey && pane.kind === 'editor') {
        controller.dropThinkOnPane(thinkId, pane.id, { mode: 'insert' });
      } else {
        const placement = zone === 'swap' ? 'replace' : zone;
        controller.dropThinkOnPane(thinkId, pane.id, { mode: 'load', placement });
      }
    }
  };

  return (
    <div
      ref={paneRef}
      className={`pscc-pane ${isFocused ? 'focused' : ''}${dropZone ? ' drop-hover' : ''}`}
      data-key-panel="Working"
      data-key-subpanel={pane.id}
      data-pane-id={pane.id}
      data-pane-kind={pane.kind}
      onMouseDown={() => controller.focusPaneById(pane.id)}
      onDragOver={(e) => handlePaneDragOver(e, false)}
      onDragLeave={handlePaneDragLeave}
      onDrop={(e) => handlePaneDrop(e, false)}
    >
      {dropZone && (
        <div
          className={`pscc-drop-ghost zone-${dropZone.zone} kind-${dropZone.kind}`}
          aria-hidden="true"
        >
          <span>
            {dropZone.kind === 'pane'
              ? dropZone.zone === 'swap'
                ? 'ペイン入替'
                : `ペイン移動 (${dropZone.zone})`
              : dropZone.alt
                ? '参照タグを挿入 (Alt)'
                : dropZone.zone === 'swap'
                  ? 'このペインに開く'
                  : `分割して開く (${dropZone.zone})`}
          </span>
        </div>
      )}

      <div
        className="pscc-panel-header pscc-pane-header"
        onDragOver={(e) => handlePaneDragOver(e, true)}
        onDrop={(e) => handlePaneDrop(e, true)}
      >
        <div className="pscc-pane-title-group">
          <span
            className={`pscc-pane-badge ${pane.kind} pscc-pane-drag-handle`}
            draggable
            title="ドラッグしてペインを移動・入替"
            onDragStart={(e) => {
              e.dataTransfer.effectAllowed = 'move';
              e.dataTransfer.setData(PANE_DRAG_MIME, pane.id);
              e.dataTransfer.setData('text/plain', pane.id);
            }}
          >
            ⋮⋮ #{pane.index} {kindLabel}
          </span>
          <span className="pscc-pane-title" title={pane.title}>
            {pane.doc
              ? `${pane.doc.title} (${pane.doc.thinkid})`
              : pane.kind === 'html' && pane.htmlPath
                ? pane.htmlPath
                : pane.title}
            {pane.doc?.dirty ? ' *' : ''}
            {pane.kind === 'editor' && snap.isRemoteCopy ? ' [閲覧専用]' : ''}
          </span>
        </div>

        <div className="pscc-pane-actions" onMouseDown={(e) => e.stopPropagation()}>
          <div className="pscc-mode-pills" role="group" aria-label="ペインモード切替">
            <button
              type="button"
              className={`pscc-btn mini ${pane.kind === 'editor' ? 'active' : ''}`}
              title="編集モードへ切替"
              onClick={() => switchMode('Texteditor')}
            >
              編集
            </button>
            <button
              type="button"
              className={`pscc-btn mini ${pane.kind === 'reference' ? 'active' : ''}`}
              title="参照モードへ切替"
              onClick={() => switchMode('Markdown')}
            >
              参照
            </button>
            <button
              type="button"
              className={`pscc-btn mini ${pane.kind === 'html' ? 'active' : ''}`}
              title="HTML表示モードへ切替"
              onClick={() => switchMode('Html')}
            >
              HTML
            </button>
          </div>

          {pane.kind !== 'html' && (
            <>
              <button
                type="button"
                className="pscc-btn mini"
                disabled={pane.fileHistoryPos <= 1}
                title="履歴を戻る (Alt+Backspace)"
                onClick={() => {
                  controller.focusPaneById(pane.id);
                  controller.executeExpression('step WorkingPanel.FocusedPane.FileHistoryPos -1');
                }}
              >
                ←
              </button>
              <button
                type="button"
                className="pscc-btn mini"
                disabled={pane.fileHistoryPos >= pane.fileHistory.length}
                title="履歴を進む"
                onClick={() => {
                  controller.focusPaneById(pane.id);
                  controller.executeExpression('step WorkingPanel.FocusedPane.FileHistoryPos +1');
                }}
              >
                →
              </button>
              <button
                type="button"
                className={`pscc-btn mini ${showHistory ? 'active' : ''}`}
                title="ファイル履歴メニュー (Shift+Alt+Backspace)"
                onClick={() => {
                  controller.focusPaneById(pane.id);
                  controller.executeExpression('WorkingPanel.Pane.HistoryAct action=menu');
                }}
              >
                履歴
              </button>
            </>
          )}

          {pane.kind === 'editor' && (
            <button
              type="button"
              className="pscc-btn mini primary"
              disabled={!pane.doc || snap.isRemoteCopy}
              title="保存 (Ctrl+S)"
              onClick={() => void controller.savePane(pane.id)}
            >
              保存
            </button>
          )}

          <button
            type="button"
            className={`pscc-btn mini ${showMenu ? 'active' : ''}`}
            title="ペインメニュー (Shift+F10)"
            onClick={() => {
              controller.focusPaneById(pane.id);
              controller.executeExpression('WorkingPanel.FocusedPane.ShowMenu');
            }}
          >
            ⋯
          </button>

          <button
            type="button"
            className="pscc-btn mini"
            disabled={snap.panes.length <= 1}
            title={snap.panes.length <= 1 ? '最後の1枚は閉じられません' : 'このペインを閉じる'}
            onClick={() => controller.closePaneById(pane.id)}
          >
            ×
          </button>
        </div>

        {showMenu && (
          <div className="pscc-popover" onMouseDown={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="pscc-menu-item"
              onClick={() => controller.executeExpression('WorkingPanel.Pane.Add kind=editor dir=right')}
            >
              右に編集ペインを追加
            </button>
            <button
              type="button"
              className="pscc-menu-item"
              onClick={() => controller.executeExpression('WorkingPanel.Pane.Add kind=editor dir=down')}
            >
              下に編集ペインを縦分割
            </button>
            <button
              type="button"
              className="pscc-menu-item"
              onClick={() => controller.executeExpression('WorkingPanel.Pane.Add kind=reference dir=right')}
            >
              右に参照ペインを追加
            </button>
            <button
              type="button"
              className="pscc-menu-item"
              onClick={() => controller.executeExpression('WorkingPanel.Pane.Add kind=html dir=right')}
            >
              右にHTMLペインを追加
            </button>
            <button
              type="button"
              className="pscc-menu-item"
              onClick={() => controller.executeExpression('WorkingPanel.Pane.Add kind=html dir=down')}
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
              onClick={() => controller.executeExpression('WorkingPanel.Pane.Close')}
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
                    controller.focusPaneById(pane.id);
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

      {/* ── Editor Pane (Stage B Monaco Editor) ── */}
      {pane.kind === 'editor' && (
        pane.doc ? (
          <>
            <div className="pscc-editor-meta">
              <input
                className="pscc-input title"
                value={pane.doc.title}
                disabled={snap.isRemoteCopy}
                placeholder="タイトル"
                onChange={(e) => controller.editPaneThink(pane.id, { title: e.target.value })}
              />
              <input
                className="pscc-input keywords"
                value={pane.doc.keywords}
                disabled={snap.isRemoteCopy}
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
                controller={controller}
                value={pane.doc.body}
                language={pane.doc.category === 'html' ? 'html' : 'markdown'}
                readOnly={snap.isRemoteCopy}
                fontSize={fontSize}
                lineNumbersVisible={snap.lineNumbersVisible}
                wordWrapVisible={snap.wordWrapVisible}
                minimapVisible={snap.minimapVisible}
                fullWidthSpaceVisible={snap.fullWidthSpaceVisible}
                unicodeHighlightVisible={snap.unicodeHighlightVisible}
                bracketPairColorizationVisible={snap.bracketPairColorizationVisible}
                highlighterText={snap.highlighterText}
                highlighterOptions={snap.highlighterOptions}
                caretPos={pane.caretPos}
                selectionEnd={pane.selectionEnd}
                onChange={(nextBody) => controller.editPaneThink(pane.id, { body: nextBody })}
                onSelectionChange={(start, end) => controller.setPaneSelection(pane.id, start, end)}
                onFocus={() => controller.focusPaneById(pane.id)}
                onThinkDrop={(thinkid, altKey, insertOffset) =>
                  controller.dropThinkOnPane(thinkid, pane.id, {
                    mode: altKey ? 'insert' : 'load',
                    placement: 'replace',
                    insertOffset,
                  })
                }
                onExternalUrlDrop={(url, altKey) =>
                  controller.dropExternalLinkInPane(pane.id, url, { mode: altKey ? 'tag' : 'link' })
                }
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

      {/* ── Reference Pane (Read-Only Marked + Collapsible Headings) ── */}
      {pane.kind === 'reference' && (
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

      {/* ── HTML Pane (Offline Sandbox, Scripts Disabled) ── */}
      {pane.kind === 'html' && (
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
      )}
    </div>
  );
}

interface PaneGroupViewProps {
  group: PaneGroupNode;
  paneMap: ReadonlyMap<string, PsccPaneInfo>;
  snap: PsccSnapshot;
  controller: PsccController;
  isDraggingSplitter: boolean;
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
              className={`pscc-splitter ${isVertical ? 'vertical' : 'horizontal'}`}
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

export function App({ controller }: { controller: PsccController }) {
  const [snap, setSnap] = useState<PsccSnapshot>(() => controller.getSnapshot());
  const [showBindingsDrawer, setShowBindingsDrawer] = useState(false);
  const [bindingFilter, setBindingFilter] = useState('');
  const [vaultInput, setVaultInput] = useState('');
  const [showVaultPrompt, setShowVaultPrompt] = useState(false);
  const [isDraggingSplitter, setIsDraggingSplitter] = useState(false);
  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280,
  );
  const shellRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const unsub = controller.subscribe(setSnap);
    void controller.initialize();
    return unsub;
  }, [controller]);

  // Track viewport width for `foredit` (30%) panel width preset
  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Sync real DOM focus whenever controller focus / FocusMemory / sub-component changes
  useEffect(() => {
    const root = shellRef.current;
    if (!root) return;

    const { panel, subPanel } = snap.focus;
    if (panel === 'Working') {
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
      focusElementInContainer(areaEl, snap.activeSubComponentIndex);
      return;
    }

    if (panel === 'ToolBar') {
      const barEl = root.querySelector<HTMLElement>('[data-key-panel="ToolBar"]');
      focusElementInContainer(barEl, snap.activeSubComponentIndex);
    }
  }, [snap.focus, snap.focusVersion, snap.activeSubComponentIndex, snap.panelDisplayMode]);

  // Global keyboard handler routed through PSCC KeyBindings + OperationDispatcher + modifier-held ExMode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Ctrl+S saves focused editor Think directly
      if (e.ctrlKey && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void controller.saveCurrentThink();
        return;
      }

      const target = e.target as HTMLElement | null;
      const exMode = controller.store.getString('Application.Status.ExMode');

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
      controller.handleKeyUp({
        key: e.key,
        ctrlKey: e.ctrlKey,
        altKey: e.altKey,
        shiftKey: e.shiftKey,
        metaKey: e.metaKey,
      });
    };

    const onWindowBlur = () => {
      controller.handleWindowBlur();
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('blur', onWindowBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      window.removeEventListener('blur', onWindowBlur);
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

  const pendingClosePane = snap.pendingClosePaneId ? paneMap.get(snap.pendingClosePaneId) ?? null : null;
  const isThinkMode = snap.panelDisplayMode === 'Think';

  return (
    <div ref={shellRef} className="pscc-shell" data-display-mode={snap.panelDisplayMode}>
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
      <main className="pscc-main" aria-label="4パネルレイアウト">
        <ThinktankPanelView
          snap={snap}
          controller={controller}
          viewportWidth={viewportWidth}
          isDraggingPanel={isDraggingSplitter}
          onDragStateChange={setIsDraggingSplitter}
          onOpenVaultClick={() => void handleOpenVaultClick()}
        />

        {isThinkMode && (
          <SeedsPanelView
            snap={snap}
            controller={controller}
            viewportWidth={viewportWidth}
            isDraggingPanel={isDraggingSplitter}
            onDragStateChange={setIsDraggingSplitter}
          />
        )}

        <section className="pscc-working-column" aria-label="Workingパネル">
          <WorkingSettingPanelView
            snap={snap}
            controller={controller}
            viewportWidth={viewportWidth}
            isDraggingPanel={isDraggingSplitter}
            onDragStateChange={setIsDraggingSplitter}
          />
          <section className="pscc-working" aria-label="Workingマルチペイン領域">
            <PaneGroupView
              group={snap.layout}
              paneMap={paneMap}
              snap={snap}
              controller={controller}
              isDraggingSplitter={isDraggingSplitter}
              onStartDrag={handleStartSplitterDrag}
            />
          </section>
        </section>

        {isThinkMode && (
          <HarvestPanelView
            snap={snap}
            controller={controller}
            viewportWidth={viewportWidth}
            isDraggingPanel={isDraggingSplitter}
            onDragStateChange={setIsDraggingSplitter}
          />
        )}
      </main>

      {snap.lastNotice && (
        <div className={`pscc-notice ${snap.lastNotice.kind}`} role="status">
          <span>
            {snap.lastNotice.key ? `[${snap.lastNotice.key}] ` : ''}
            {snap.lastNotice.message}
          </span>
          {snap.lastNotice.expression && <code>{snap.lastNotice.expression}</code>}
        </div>
      )}

      {/* ── Bottom ToolBar / StatusBar (28px, always visible) ── */}
      <footer
        className={`pscc-statusbar${snap.focus.panel === 'ToolBar' ? ' focused' : ''}`}
        data-key-panel="ToolBar"
        data-key-subpanel={snap.toolBarMode}
        tabIndex={-1}
        onMouseDown={() =>
          controller.setFocus({ panel: 'ToolBar', subPanel: snap.toolBarMode, uiComponent: 'None' })
        }
      >
        <div className="pscc-statusbar-left">
          <div className="pscc-mode-pills" role="group" aria-label="パネル表示モード切替">
            <button
              type="button"
              className={`pscc-btn mini ${isThinkMode ? 'active' : ''}`}
              title="Thinkモード（4パネル全表示）"
              onClick={(e) => {
                e.stopPropagation();
                controller.executeExpression('set Application.PanelDisplay.Mode Think');
              }}
            >
              Think
            </button>
            <button
              type="button"
              className={`pscc-btn mini ${!isThinkMode ? 'active' : ''}`}
              title="Editモード（Seeds/Harvest非表示）"
              onClick={(e) => {
                e.stopPropagation();
                controller.executeExpression('set Application.PanelDisplay.Mode Edit');
              }}
            >
              Edit
            </button>
          </div>

          <button
            type="button"
            className="pscc-vault-chip"
            title={`Vault: ${snap.vault?.root ?? '未選択'}（クリックで切替）`}
            onClick={(e) => {
              e.stopPropagation();
              void handleOpenVaultClick();
            }}
          >
            Vault: {vaultDisplayName(snap.vault?.root)}
          </button>
        </div>

        <div className="pscc-statusbar-center">
          <span>
            Focus: <strong>{snap.focus.panel}</strong> / {snap.focus.subPanel} / {snap.focus.uiComponent}
          </span>
          <span className={`pscc-badge ${snap.exMode !== 'None' ? 'exmode' : ''}`}>
            ExMode: {snap.exMode}
            {snap.exMode !== 'None'
              ? snap.exModeModKey
                ? ' (修飾キー解除で終了)'
                : ' (Escで解除)'
              : ''}
          </span>
          <button
            type="button"
            className={`pscc-btn mini ${snap.exMode === 'ExApp' ? 'active' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              controller.executeExpression(
                snap.exMode === 'ExApp'
                  ? 'set Application.Status.ExMode None'
                  : 'set Application.Status.ExMode ExApp',
              );
            }}
          >
            ExApp
          </button>
          <button
            type="button"
            className={`pscc-btn mini ${snap.exMode === 'ExOpt' ? 'active' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              controller.executeExpression(
                snap.exMode === 'ExOpt'
                  ? 'set Application.Status.ExMode None'
                  : 'set Application.Status.ExMode ExOpt',
              );
            }}
          >
            ExOpt
          </button>
          <span>
            Panes: {snap.panes.length}/{snap.maxPanes}
            {snap.focusedPane ? ` (#${snap.focusedPane.index} ${snap.focusedPane.kind})` : ''}
          </span>
          <span>History: {snap.fileHistoryPos}/{snap.fileHistoryMax}</span>
          <span>
            FocusMem(W): {String(snap.statusSnapshot['Working.FocusMemory.PaneTitle'] ?? 'None')}
          </span>
          <span>{snap.zoom}%</span>
          <span>RemoteCopy: {String(snap.isRemoteCopy)}</span>
          <span>Inbox: {snap.inboxPendingCount}</span>
          <span>Sync: {snap.syncState}</span>
          <span>Host: {snap.hostKind}</span>
        </div>

        <div className="pscc-statusbar-right">
          <button
            type="button"
            className={`pscc-btn mini ${showBindingsDrawer ? 'active' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              setShowBindingsDrawer((v) => !v);
            }}
          >
            キーバインド ({snap.implementedBindingsCount}/{snap.bindingsCount})
          </button>
        </div>
      </footer>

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
