import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PaneGroupNode, PaneLayoutNode } from '../app/paneLayout.ts';
import type { PsccController, PsccPaneInfo, PsccSnapshot } from '../app/psccController.ts';

function MarkdownPreview({ text }: { text: string }) {
  const blocks = useMemo(() => {
    const lines = text.split(/\r?\n/);
    const elements: React.ReactNode[] = [];
    let codeLines: string[] | null = null;

    lines.forEach((line, idx) => {
      if (line.trimStart().startsWith('```')) {
        if (codeLines === null) {
          codeLines = [];
        } else {
          elements.push(
            <pre key={`code-${idx}`}>
              <code>{codeLines.join('\n')}</code>
            </pre>,
          );
          codeLines = null;
        }
        return;
      }
      if (codeLines !== null) {
        codeLines.push(line);
        return;
      }
      if (line.startsWith('### ')) {
        elements.push(<h3 key={idx}>{line.slice(4)}</h3>);
      } else if (line.startsWith('## ')) {
        elements.push(<h2 key={idx}>{line.slice(3)}</h2>);
      } else if (line.startsWith('# ')) {
        elements.push(<h1 key={idx}>{line.slice(2)}</h1>);
      } else if (line.startsWith('- ') || line.startsWith('* ')) {
        elements.push(
          <div key={idx} style={{ paddingLeft: 12 }}>
            • {line.slice(2)}
          </div>,
        );
      } else if (line.trim() === '') {
        elements.push(<div key={idx} style={{ height: 8 }} />);
      } else {
        elements.push(<div key={idx}>{line}</div>);
      }
    });

    if (codeLines !== null) {
      elements.push(
        <pre key="code-unclosed">
          <code>{(codeLines as string[]).join('\n')}</code>
        </pre>,
      );
    }

    return elements;
  }, [text]);

  return <div className="pscc-reference-body">{blocks}</div>;
}

interface PaneCardProps {
  pane: PsccPaneInfo;
  snap: PsccSnapshot;
  controller: PsccController;
  isDraggingSplitter: boolean;
}

function PaneCard({ pane, snap, controller, isDraggingSplitter }: PaneCardProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const isFocused = snap.focus.panel === 'Working' && snap.focus.subPanel === pane.id;
  const fontSize = Math.round((14 * snap.zoom) / 100);
  const lineCount = pane.doc ? pane.doc.body.split(/\r?\n/).length : 0;

  // Keep DOM textarea focus & caret synced when focus moves via keyboard shortcuts (ExApp / Alt+PageDown etc.)
  useEffect(() => {
    if (isFocused && pane.kind === 'editor' && textareaRef.current) {
      const el = textareaRef.current;
      if (document.activeElement !== el && snap.exMode === 'None') {
        el.focus({ preventScroll: true });
      }
      if (el.selectionStart !== pane.caretPos || el.selectionEnd !== pane.selectionEnd) {
        try {
          el.setSelectionRange(pane.caretPos, pane.selectionEnd);
        } catch {
          // ignore if detached
        }
      }
    }
  }, [isFocused, pane.kind, pane.caretPos, pane.selectionEnd, snap.exMode]);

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

  return (
    <div
      className={`pscc-pane ${isFocused ? 'focused' : ''}`}
      data-pane-id={pane.id}
      data-pane-kind={pane.kind}
      onMouseDown={() => controller.focusPaneById(pane.id)}
    >
      <div className="pscc-panel-header pscc-pane-header">
        <div className="pscc-pane-title-group">
          <span className={`pscc-pane-badge ${pane.kind}`}>
            #{pane.index} {kindLabel}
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
              className={`pscc-btn mini ${pane.kind === 'editor' ? 'active' : ''}`}
              title="編集モードへ切替"
              onClick={() => switchMode('Texteditor')}
            >
              編集
            </button>
            <button
              className={`pscc-btn mini ${pane.kind === 'reference' ? 'active' : ''}`}
              title="参照モードへ切替"
              onClick={() => switchMode('Markdown')}
            >
              参照
            </button>
            <button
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
              className="pscc-btn mini primary"
              disabled={!pane.doc || snap.isRemoteCopy}
              title="保存 (Ctrl+S)"
              onClick={() => void controller.savePane(pane.id)}
            >
              保存
            </button>
          )}

          <button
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
              className="pscc-menu-item"
              onClick={() => controller.executeExpression('WorkingPanel.Pane.Add kind=editor dir=right')}
            >
              右に編集ペインを追加
            </button>
            <button
              className="pscc-menu-item"
              onClick={() => controller.executeExpression('WorkingPanel.Pane.Add kind=editor dir=down')}
            >
              下に編集ペインを縦分割
            </button>
            <button
              className="pscc-menu-item"
              onClick={() => controller.executeExpression('WorkingPanel.Pane.Add kind=reference dir=right')}
            >
              右に参照ペインを追加
            </button>
            <button
              className="pscc-menu-item"
              onClick={() => controller.executeExpression('WorkingPanel.Pane.Add kind=html dir=right')}
            >
              右にHTMLペインを追加
            </button>
            <button
              className="pscc-menu-item"
              onClick={() => controller.executeExpression('WorkingPanel.Pane.Add kind=html dir=down')}
            >
              下にHTMLペインを縦分割
            </button>
            <hr className="pscc-menu-sep" />
            <button
              className="pscc-menu-item"
              onClick={() => controller.executeExpression('WorkingPanel.Pane.CopyTag')}
            >
              参照タグをコピー
            </button>
            <button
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

      {/* ── Editor Pane ── */}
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
            <div className="pscc-editor-wrap" style={{ fontSize }}>
              {snap.lineNumbersVisible && (
                <div className="pscc-gutter" style={{ fontSize }}>
                  {Array.from({ length: Math.max(1, lineCount) }, (_, i) => (
                    <div key={i}>{i + 1}</div>
                  ))}
                </div>
              )}
              <textarea
                ref={textareaRef}
                className={`pscc-textarea ${snap.wordWrapVisible ? '' : 'nowrap'}`}
                style={{ fontSize }}
                value={pane.doc.body}
                readOnly={snap.isRemoteCopy}
                onChange={(e) => {
                  controller.setPaneSelection(pane.id, e.target.selectionStart, e.target.selectionEnd);
                  controller.editPaneThink(pane.id, { body: e.target.value });
                }}
                onSelect={(e) => {
                  const el = e.currentTarget;
                  controller.setPaneSelection(pane.id, el.selectionStart, el.selectionEnd);
                }}
                onKeyUp={(e) => {
                  const el = e.currentTarget;
                  controller.setPaneSelection(pane.id, el.selectionStart, el.selectionEnd);
                }}
                placeholder="Markdown 本文を入力..."
              />
              {snap.minimapVisible && (
                <div className="pscc-minimap" aria-label="ミニマップ">
                  {pane.doc.body}
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="pscc-empty">
            左の一覧からThinkを選択するか「＋ 新規Think」で作成してください。
          </div>
        )
      )}

      {/* ── Reference Pane (Read-Only) ── */}
      {pane.kind === 'reference' && (
        pane.doc ? (
          <MarkdownPreview text={pane.doc.body} />
        ) : (
          <div className="pscc-empty">
            参照するThinkが未選択です。左の一覧からThinkの「参照」ボタンを押すか選択してください。
          </div>
        )
      )}

      {/* ── HTML Pane (Offline Sandbox, Scripts Disabled) ── */}
      {pane.kind === 'html' && (
        <div className="pscc-html-pane">
          <div className="pscc-html-toolbar" onMouseDown={(e) => e.stopPropagation()}>
            <select
              className="pscc-select"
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

export function App({ controller }: { controller: PsccController }) {
  const [snap, setSnap] = useState<PsccSnapshot>(() => controller.getSnapshot());
  const [showBindingsDrawer, setShowBindingsDrawer] = useState(false);
  const [bindingFilter, setBindingFilter] = useState('');
  const [vaultInput, setVaultInput] = useState('');
  const [showVaultPrompt, setShowVaultPrompt] = useState(false);
  const [isDraggingSplitter, setIsDraggingSplitter] = useState(false);

  useEffect(() => {
    const unsub = controller.subscribe(setSnap);
    void controller.initialize();
    return unsub;
  }, [controller]);

  // Global keyboard handler routed through PSCC KeyBindings + OperationDispatcher
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Ctrl+S saves focused editor Think directly
      if (e.ctrlKey && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void controller.saveCurrentThink();
        return;
      }

      const target = e.target as HTMLElement | null;
      const isPlainInput =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') &&
        !e.ctrlKey &&
        !e.altKey &&
        !e.metaKey;
      const exMode = controller.store.getString('Application.Status.ExMode');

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
      });

      if (result.handled && !result.passThrough) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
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
    const all = controller.listKeyBindingsWithStatus();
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

  const handleOpenVaultClick = async () => {
    if (snap.hostKind === 'webview2') {
      await controller.pickAndOpenVault(false);
    } else {
      setVaultInput(snap.vault?.root ?? '/memory-vault');
      setShowVaultPrompt((v) => !v);
    }
  };

  const pendingClosePane = snap.pendingClosePaneId ? paneMap.get(snap.pendingClosePaneId) ?? null : null;

  return (
    <div className="pscc-shell">
      <header className="pscc-topbar">
        <span className="pscc-brand">ThinktankPSCC</span>
        <span className="pscc-vault-path" title={snap.vault?.root ?? '未選択'}>
          Vault: {snap.vault ? snap.vault.root : '未選択'}
        </span>

        <button className="pscc-btn" onClick={() => void handleOpenVaultClick()}>
          Vaultを開く
        </button>
        <button
          className="pscc-btn primary"
          disabled={!snap.vault || snap.vault.isReadOnly}
          onClick={() => controller.executeExpression('WorkingPanel.Pane.HistoryAct action=addNew')}
        >
          ＋ 新規Think
        </button>

        <span className="pscc-sep" />

        <button
          className={`pscc-btn ${snap.isThinktankPanelOpen ? 'active' : ''}`}
          onClick={() => controller.executeExpression('toggle ThinktankPanel.Area.IsOpen')}
        >
          一覧パネル
        </button>

        {/* Multi-pane controls (all routed through WorkingPanel.Pane.Add / Close) */}
        <button
          className="pscc-btn"
          title="右に編集ペインを追加 (WorkingPanel.Pane.Add kind=editor dir=right)"
          onClick={() => controller.executeExpression('WorkingPanel.Pane.Add kind=editor dir=right')}
        >
          ＋編集
        </button>
        <button
          className="pscc-btn"
          title="右に参照ペインを追加 (WorkingPanel.Pane.Add kind=reference dir=right)"
          onClick={() => controller.executeExpression('WorkingPanel.Pane.Add kind=reference dir=right')}
        >
          ＋参照
        </button>
        <button
          className="pscc-btn"
          title="右にHTMLペインを追加 (WorkingPanel.Pane.Add kind=html dir=right)"
          onClick={() => controller.executeExpression('WorkingPanel.Pane.Add kind=html dir=right')}
        >
          ＋HTML
        </button>
        <button
          className="pscc-btn"
          title="フォーカス中ペインの下に縦分割追加 (dir=down)"
          onClick={() => {
            const defaultKind = controller.store.getString('Vault.DefaultPane.Kind');
            controller.executeExpression(`WorkingPanel.Pane.Add kind=${defaultKind} dir=down`);
          }}
        >
          ＋下分割
        </button>
        <button
          className="pscc-btn"
          disabled={snap.panes.length <= 1}
          title="フォーカス中ペインを閉じる (WorkingPanel.Pane.Close)"
          onClick={() => controller.executeExpression('WorkingPanel.Pane.Close')}
        >
          ペイン閉じる
        </button>

        <span className="pscc-sep" />

        <button
          className={`pscc-btn ${snap.panelDisplayMode === 'Edit' ? 'active' : ''}`}
          onClick={() => controller.executeExpression('set Application.PanelDisplay.Mode Edit')}
        >
          Edit
        </button>
        <button
          className={`pscc-btn ${snap.panelDisplayMode === 'Think' ? 'active' : ''}`}
          onClick={() => controller.executeExpression('set Application.PanelDisplay.Mode Think')}
        >
          Think
        </button>
        <button className="pscc-btn" onClick={() => controller.executeExpression('step Application.Display.Zoom -10')}>
          A-
        </button>
        <span>{snap.zoom}%</span>
        <button className="pscc-btn" onClick={() => controller.executeExpression('step Application.Display.Zoom +10')}>
          A+
        </button>
        <button
          className={`pscc-btn ${snap.lineNumbersVisible ? 'active' : ''}`}
          onClick={() => controller.executeExpression('toggle TextEditor.LineNumbers.IsVisible')}
        >
          行番号
        </button>
        <button
          className={`pscc-btn ${snap.wordWrapVisible ? 'active' : ''}`}
          onClick={() => controller.executeExpression('toggle TextEditor.WordWrap.IsVisible')}
        >
          折り返し
        </button>

        <span className="pscc-sep" />

        <button
          className={`pscc-btn ${showBindingsDrawer ? 'active' : ''}`}
          onClick={() => setShowBindingsDrawer((v) => !v)}
        >
          キーバインド ({snap.implementedBindingsCount}/{snap.bindingsCount})
        </button>
      </header>

      {showVaultPrompt && (
        <div className="pscc-topbar" style={{ background: '#192030' }}>
          <span>メモリVault名:</span>
          <input
            className="pscc-input"
            value={vaultInput}
            onChange={(e) => setVaultInput(e.target.value)}
            style={{ width: 260 }}
          />
          <button
            className="pscc-btn primary"
            onClick={() => {
              setShowVaultPrompt(false);
              void controller.openVault(vaultInput, false);
            }}
          >
            開く
          </button>
          <button className="pscc-btn" onClick={() => setShowVaultPrompt(false)}>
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
              className="pscc-btn primary"
              onClick={() => void controller.confirmClosePane('save')}
            >
              保存して閉じる
            </button>
            <button
              className="pscc-btn danger"
              onClick={() => void controller.confirmClosePane('discard')}
            >
              破棄して閉じる
            </button>
            <button className="pscc-btn" onClick={() => controller.cancelClosePane()}>
              キャンセル
            </button>
          </div>
        </div>
      )}

      <main className="pscc-main">
        {snap.isThinktankPanelOpen && (
          <aside
            className={`pscc-sidebar ${snap.focus.panel === 'Thinktank' ? 'focused' : ''}`}
            onMouseDown={() =>
              controller.setFocus({ panel: 'Thinktank', subPanel: 'Filer', uiComponent: 'ThinkFiler' })
            }
          >
            <div className="pscc-panel-header">
              <span>Think一覧 ({snap.filteredThinks.length})</span>
              <button
                className="pscc-btn mini"
                onClick={() => {
                  void controller.refreshThinkList();
                  void controller.refreshHtmlFileList();
                }}
              >
                再読込
              </button>
            </div>
            <input
              className="pscc-search"
              placeholder="タイトル・本文で絞り込み..."
              value={snap.filterQuery}
              onChange={(e) => void controller.setFilterQuery(e.target.value)}
            />
            <ul className="pscc-list">
              {snap.filteredThinks.map((item) => {
                const isOpenInFocused = snap.focusedPane?.thinkid === item.thinkid;
                const isCursor = snap.cursorPosId === item.thinkid;
                return (
                  <li
                    key={item.thinkid}
                    className={`pscc-list-item ${isOpenInFocused || isCursor ? 'selected' : ''}`}
                    onClick={() => void controller.openThinkInFocusedOrEditorPane(item.thinkid)}
                  >
                    <div className="pscc-list-item-main">
                      <div className="pscc-list-title">{item.title}</div>
                      <div className="pscc-list-meta">
                        {item.thinkid} · {item.category}
                      </div>
                    </div>
                    <div className="pscc-list-item-btns">
                      <button
                        className="pscc-btn mini"
                        title="参照ペインで開く"
                        onClick={(e) => {
                          e.stopPropagation();
                          void controller.openThinkInReference(item.thinkid);
                        }}
                      >
                        参照
                      </button>
                    </div>
                  </li>
                );
              })}
              {snap.filteredThinks.length === 0 && (
                <li className="pscc-empty">該当するThinkがありません。</li>
              )}
            </ul>

            {/* Vault-internal HTML files list */}
            <div className="pscc-panel-header" style={{ borderTop: '1px solid var(--tt-border)' }}>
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
                <li className="pscc-empty" style={{ padding: '8px 12px', fontSize: 11 }}>
                  Vault内に `.html` ファイルがありません
                </li>
              )}
            </ul>
          </aside>
        )}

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

      <footer className="pscc-statusbar">
        <span>
          Focus: <strong>{snap.focus.panel}</strong> / {snap.focus.subPanel} / {snap.focus.uiComponent}
        </span>
        <span className={`pscc-badge ${snap.exMode !== 'None' ? 'exmode' : ''}`}>
          ExMode: {snap.exMode}
          {snap.exMode !== 'None' ? ' (Escで解除)' : ''}
        </span>
        <button
          className={`pscc-btn mini ${snap.exMode === 'ExApp' ? 'active' : ''}`}
          onClick={() =>
            controller.executeExpression(
              snap.exMode === 'ExApp'
                ? 'set Application.Status.ExMode None'
                : 'set Application.Status.ExMode ExApp',
            )
          }
        >
          ExApp
        </button>
        <button
          className={`pscc-btn mini ${snap.exMode === 'ExOpt' ? 'active' : ''}`}
          onClick={() =>
            controller.executeExpression(
              snap.exMode === 'ExOpt'
                ? 'set Application.Status.ExMode None'
                : 'set Application.Status.ExMode ExOpt',
            )
          }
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
        <span>RemoteCopy: {String(snap.isRemoteCopy)}</span>
        <span>Inbox: {snap.inboxPendingCount}</span>
        <span>Sync: {snap.syncState}</span>
        <span>Host: {snap.hostKind}</span>
      </footer>

      {showBindingsDrawer && (
        <aside className="pscc-drawer">
          <div className="pscc-panel-header">
            <span>
              キーバインディング ({snap.implementedBindingsCount} 実装済 /{' '}
              {snap.bindingsCount - snap.implementedBindingsCount} 未実装)
            </span>
            <button className="pscc-btn mini" onClick={() => setShowBindingsDrawer(false)}>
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
