import React, { useMemo, useState } from 'react';
import type { PsccController, PsccSnapshot } from '../../app/psccController.ts';
import { THINK_DRAG_MIME, type ThinkListPanelId } from '../../app/thinkListUtils.ts';
import { MonacoEditorView } from './MonacoEditorView.tsx';
import { IconNotebookPen, IconScrollText } from './PanelChrome.tsx';
import { SeedsSettingsView } from './SeedsSettingsView.tsx';

export interface AbstractProjectViewProps {
  readonly panel: ThinkListPanelId;
  readonly snap: PsccSnapshot;
  readonly controller: PsccController;
  readonly onFocusArea: () => void;
}

/**
 * AbstractView (Project tab) shared between ThinktankPanel and SeedsPanel.
 * Allows loading/creating/clearing a project Think, switching between TextEditor (Shift+click for Metadata mode)
 * and Settings (設定値) views, and editing directly in Monaco.
 */
export function AbstractProjectView({
  panel,
  snap,
  controller,
  onFocusArea,
}: AbstractProjectViewProps) {
  const listState = snap.panelLists[panel];
  const projectDoc = listState.projectDoc;
  const edState = snap.projectEditors[panel];
  const fontSize = Math.round((13 * snap.zoom) / 100);
  const [viewMode, setViewMode] = useState<'editor' | 'settings'>('editor');

  const allProjects = useMemo(
    () => snap.thinks.filter((t) => t.category === 'project'),
    [snap.thinks],
  );

  const handleDragOver = (e: React.DragEvent) => {
    if (e.dataTransfer.types.includes(THINK_DRAG_MIME)) {
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = 'link';
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    const thinkid = e.dataTransfer.getData(THINK_DRAG_MIME);
    if (!thinkid) return;
    e.preventDefault();
    e.stopPropagation();
    void controller.dropThinkOnProjectPanel(panel, thinkid);
  };

  const isMetaActive = viewMode === 'editor' && edState.showMetadata;

  return (
    <div
      className="pscc-abstract-view"
      data-abstract-panel={panel}
      data-project-view-mode={viewMode}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      <div className="pscc-menu-ribbon" role="toolbar" aria-label={`${panel} プロジェクトリボン`}>
        <button
          type="button"
          className="pscc-ribbon-btn"
          disabled={!snap.vault || snap.vault.isReadOnly}
          data-tip="新規作成"
          aria-label="新規作成"
          onClick={() => void controller.createProject(panel)}
        >
          {/* package-plus */}
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M16 16h6" />
            <path d="M19 13v6" />
            <path d="M21 10V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l2-1.14" />
            <path d="m7.5 4.27 9 5.15" />
            <polyline points="3.29 7 12 12 20.71 7" />
            <line x1="12" x2="12" y1="22" y2="12" />
          </svg>
        </button>
        <button
          type="button"
          className="pscc-ribbon-btn"
          data-tip="選択解除"
          aria-label="選択解除"
          onClick={() => void controller.loadProject(panel, null)}
        >
          {/* package-minus */}
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M16 16h6" />
            <path d="M21 10V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l2-1.14" />
            <path d="m7.5 4.27 9 5.15" />
            <polyline points="3.29 7 12 12 20.71 7" />
            <line x1="12" x2="12" y1="22" y2="12" />
          </svg>
        </button>

        <select
          className="pscc-ribbon-select"
          aria-label={`${panel} プロジェクト選択`}
          value={listState.projectId === 'none' ? '' : listState.projectId}
          onChange={(e) => void controller.loadProject(panel, e.target.value || null)}
        >
          <option value="">(未選択)</option>
          {allProjects.map((p) => (
            <option key={p.thinkid} value={p.thinkid}>
              {p.title}
            </option>
          ))}
        </select>

        <span className="pscc-ribbon-spacer" />

        <button
          type="button"
          className={`pscc-ribbon-btn${viewMode === 'editor' ? ' active' : ''}${isMetaActive ? ' metadata-mode' : ''}`}
          aria-pressed={viewMode === 'editor'}
          data-project-mode-btn="editor"
          data-metadata-mode={isMetaActive ? 'true' : undefined}
          data-tip="テキストエディタ（Shift+クリック: Metadata付き）"
          aria-label="テキストエディタ"
          onClick={(e) => {
            if (e.shiftKey) {
              if (viewMode !== 'editor') {
                setViewMode('editor');
                controller.setProjectMetadataMode(panel, true);
              } else {
                controller.toggleProjectMetadataMode(panel);
              }
            } else {
              setViewMode('editor');
              if (edState.showMetadata) {
                controller.setProjectMetadataMode(panel, false);
              }
            }
          }}
        >
          <IconNotebookPen size={14} />
        </button>

        <button
          type="button"
          className={`pscc-ribbon-btn${viewMode === 'settings' ? ' active' : ''}`}
          aria-pressed={viewMode === 'settings'}
          data-project-mode-btn="settings"
          data-tip="設定値"
          aria-label="設定値"
          onClick={() => setViewMode('settings')}
        >
          <IconScrollText size={14} />
        </button>
      </div>

      {viewMode === 'settings' ? (
        <SeedsSettingsView panel={panel} readOnlyTitle snap={snap} controller={controller} />
      ) : projectDoc ? (
        <div className="pscc-abstract-editor-wrap" data-editor-host="monaco-project">
          <div className="pscc-abstract-monaco-slot">
            <MonacoEditorView
              bridgeId={`Project:${panel}`}
              docKey={
                edState.showMetadata
                  ? `Project:${panel}:${projectDoc.thinkid}:meta`
                  : `Project:${panel}:${projectDoc.thinkid}`
              }
              controller={controller}
              value={edState.showMetadata ? (edState.rawMetadataText ?? projectDoc.body) : projectDoc.body}
              language="markdown"
              readOnly={snap.isRemoteCopy}
              fontSize={fontSize}
              lineNumbersVisible={snap.lineNumbersVisible}
              wordWrapVisible={snap.wordWrapVisible}
              minimapVisible={false}
              fullWidthSpaceVisible={snap.fullWidthSpaceVisible}
              unicodeHighlightVisible={snap.unicodeHighlightVisible}
              bracketPairColorizationVisible={snap.bracketPairColorizationVisible}
              highlighterText={snap.highlighterText}
              highlighterOptions={snap.highlighterOptions}
              styleVersion={snap.styleVersion}
              caretPos={edState.caretPos}
              selectionEnd={edState.selectionEnd}
              selectionVersion={edState.selectionVersion}
              onChange={(nextBody, nextCaret, nextSelEnd) => {
                if (edState.showMetadata) {
                  controller.editProjectRawMetadata(panel, nextBody, nextCaret, nextSelEnd);
                } else {
                  controller.editProjectDoc(panel, {
                    body: nextBody,
                    caretPos: nextCaret,
                    selectionEnd: nextSelEnd,
                  });
                }
              }}
              onSelectionChange={(start, end) => controller.setPaneSelection(`Project:${panel}`, start, end)}
              onFocus={onFocusArea}
              onThinkDrop={(thinkid) => void controller.dropThinkOnProjectPanel(panel, thinkid)}
              onExternalDrop={(targets, mods, insertOffset) => {
                controller.handleExternalDropInPane(`Project:${panel}`, targets, mods, { insertOffset });
              }}
            />
          </div>
        </div>
      ) : (
        <div className="pscc-stage-shell" tabIndex={-1} data-focus-primary="true">
          <div className="pscc-stage-shell-title">プロジェクト未選択</div>
          <p className="pscc-stage-note">
            上のドロップダウンから project を選ぶか、Think一覧から project 行をドロップすると一覧の母集合が切り替わります。
          </p>
        </div>
      )}
    </div>
  );
}
