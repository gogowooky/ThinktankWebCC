import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { PsccController, PsccSnapshot } from '../app/psccController.ts';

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

export function App({ controller }: { controller: PsccController }) {
  const [snap, setSnap] = useState<PsccSnapshot>(() => controller.getSnapshot());
  const [showBindingsDrawer, setShowBindingsDrawer] = useState(false);
  const [bindingFilter, setBindingFilter] = useState('');
  const [vaultInput, setVaultInput] = useState('');
  const [showVaultPrompt, setShowVaultPrompt] = useState(false);
  const editorRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const unsub = controller.subscribe(setSnap);
    void controller.initialize();
    return unsub;
  }, [controller]);

  // Global keyboard handler routed through PSCC KeyBindings + OperationDispatcher
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Ctrl+S saves current Think directly
      if (e.ctrlKey && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void controller.saveCurrentThink();
        return;
      }

      const target = e.target as HTMLElement | null;
      const isPlainInput =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') && !e.ctrlKey && !e.altKey && !e.metaKey;
      const exMode = controller.store.getString('Application.Status.ExMode');

      // Allow normal typing inside inputs/textarea when not in ExMode and no modifier pressed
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

  const editorFontSize = Math.round((14 * snap.zoom) / 100);
  const editorLineCount = snap.editorDoc ? snap.editorDoc.body.split(/\r?\n/).length : 0;

  const handleOpenVaultClick = async () => {
    if (snap.hostKind === 'webview2') {
      await controller.pickAndOpenVault(false);
    } else {
      setVaultInput(snap.vault?.root ?? '/memory-vault');
      setShowVaultPrompt((v) => !v);
    }
  };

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
        <button
          className={`pscc-btn ${snap.showReferencePane ? 'active' : ''}`}
          onClick={() =>
            controller.executeExpression(
              snap.showReferencePane ? 'WorkingPanel.Pane.Close' : 'WorkingPanel.Pane.Add kind=reference',
            )
          }
        >
          {snap.showReferencePane ? '参照ペインを閉じる' : '参照ペインを追加'}
        </button>
        <button
          className="pscc-btn"
          title="段階2接続点（未実装であることを明示表示）"
          onClick={() => controller.executeExpression('WorkingPanel.Pane.Add kind=html')}
        >
          HTMLペイン(接続点)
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
              <button className="pscc-btn" onClick={() => void controller.refreshThinkList()}>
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
                const isSelected = snap.editorDoc?.thinkid === item.thinkid;
                const isCursor = snap.cursorPosId === item.thinkid;
                return (
                  <li
                    key={item.thinkid}
                    className={`pscc-list-item ${isSelected || isCursor ? 'selected' : ''}`}
                    onClick={() => void controller.openThinkInEditor(item.thinkid)}
                  >
                    <div className="pscc-list-item-main">
                      <div className="pscc-list-title">{item.title}</div>
                      <div className="pscc-list-meta">
                        {item.thinkid} · {item.category}
                      </div>
                    </div>
                    <button
                      className="pscc-btn"
                      title="参照ペインで開く"
                      onClick={(e) => {
                        e.stopPropagation();
                        void controller.openThinkInReference(item.thinkid);
                      }}
                    >
                      参照
                    </button>
                  </li>
                );
              })}
              {snap.filteredThinks.length === 0 && (
                <li className="pscc-empty">該当するThinkがありません。</li>
              )}
            </ul>
          </aside>
        )}

        <section className="pscc-working">
          {/* Primary Editor Pane */}
          <div
            className={`pscc-pane ${
              snap.focus.panel === 'Working' && snap.focus.uiComponent === 'TextEditor' ? 'focused' : ''
            }`}
            onMouseDown={() =>
              controller.setFocus({
                panel: 'Working',
                subPanel: snap.editorDoc ? `Editor:${snap.editorDoc.thinkid}` : 'Editor',
                uiComponent: 'TextEditor',
              })
            }
          >
            <div className="pscc-panel-header">
              <span>
                編集ペイン
                {snap.editorDoc ? ` — ${snap.editorDoc.thinkid}.md` : ''}
                {snap.editorDoc?.dirty ? ' *' : ''}
                {snap.isRemoteCopy ? ' [閲覧専用]' : ''}
              </span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  className="pscc-btn"
                  disabled={snap.fileHistoryPos <= 1}
                  onClick={() => controller.executeExpression('step WorkingPanel.FocusedPane.FileHistoryPos -1')}
                >
                  ←履歴
                </button>
                <button
                  className="pscc-btn"
                  disabled={snap.fileHistoryPos >= snap.fileHistoryMax}
                  onClick={() => controller.executeExpression('step WorkingPanel.FocusedPane.FileHistoryPos +1')}
                >
                  履歴→
                </button>
                <button
                  className="pscc-btn primary"
                  disabled={!snap.editorDoc || snap.isRemoteCopy}
                  onClick={() => void controller.saveCurrentThink()}
                >
                  保存 (Ctrl+S)
                </button>
              </div>
            </div>

            {snap.editorDoc ? (
              <>
                <div className="pscc-editor-meta">
                  <input
                    className="pscc-input title"
                    value={snap.editorDoc.title}
                    disabled={snap.isRemoteCopy}
                    placeholder="タイトル"
                    onChange={(e) => controller.editCurrentThink({ title: e.target.value })}
                  />
                  <input
                    className="pscc-input keywords"
                    value={snap.editorDoc.keywords}
                    disabled={snap.isRemoteCopy}
                    placeholder="キーワード (CSV)"
                    onChange={(e) => controller.editCurrentThink({ keywords: e.target.value })}
                  />
                </div>
                <div className="pscc-editor-wrap" style={{ fontSize: editorFontSize }}>
                  {snap.lineNumbersVisible && (
                    <div className="pscc-gutter" style={{ fontSize: editorFontSize }}>
                      {Array.from({ length: Math.max(1, editorLineCount) }, (_, i) => (
                        <div key={i}>{i + 1}</div>
                      ))}
                    </div>
                  )}
                  <textarea
                    ref={editorRef}
                    className={`pscc-textarea ${snap.wordWrapVisible ? '' : 'nowrap'}`}
                    style={{ fontSize: editorFontSize }}
                    value={snap.editorDoc.body}
                    readOnly={snap.isRemoteCopy}
                    onChange={(e) => controller.editCurrentThink({ body: e.target.value })}
                    placeholder="Markdown 本文を入力..."
                  />
                </div>
              </>
            ) : (
              <div className="pscc-empty">
                Vaultフォルダを開き、一覧からThinkを選ぶか「＋ 新規Think」で作成してください。
              </div>
            )}
          </div>

          {/* Optional Reference Pane (Stage 1: max 1 editor + 1 reference) */}
          {snap.showReferencePane && (
            <div
              className={`pscc-pane ${
                snap.focus.panel === 'Working' && snap.focus.uiComponent === 'MarkdownViewer' ? 'focused' : ''
              }`}
              onMouseDown={() =>
                controller.setFocus({
                  panel: 'Working',
                  subPanel: snap.referenceDoc ? `Reference:${snap.referenceDoc.thinkid}` : 'Reference',
                  uiComponent: 'MarkdownViewer',
                })
              }
            >
              <div className="pscc-panel-header">
                <span>
                  参照ペイン
                  {snap.referenceDoc
                    ? ` — ${snap.referenceDoc.title} (${snap.referenceDoc.thinkid})`
                    : snap.editorDoc
                      ? ` — 編集中のプレビュー (${snap.editorDoc.thinkid})`
                      : ''}
                </span>
                <button
                  className="pscc-btn"
                  onClick={() => controller.executeExpression('WorkingPanel.Pane.Close')}
                >
                  閉じる
                </button>
              </div>
              <MarkdownPreview text={(snap.referenceDoc ?? snap.editorDoc)?.body ?? ''} />
            </div>
          )}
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
        </span>
        <button
          className="pscc-btn"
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
          className="pscc-btn"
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
        <span>Panes: {snap.panes.length}</span>
        <span>History: {snap.fileHistoryPos}/{snap.fileHistoryMax}</span>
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
            <button className="pscc-btn" onClick={() => setShowBindingsDrawer(false)}>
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
                        className="pscc-btn"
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
