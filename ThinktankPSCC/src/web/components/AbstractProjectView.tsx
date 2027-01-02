import React, { useMemo } from 'react';
import type { PsccController, PsccSnapshot } from '../../app/psccController.ts';
import { THINK_DRAG_MIME, type ThinkListPanelId } from '../../app/thinkListUtils.ts';
import { MonacoEditorView } from './MonacoEditorView.tsx';
import { IconSave } from './PanelChrome.tsx';

export interface AbstractProjectViewProps {
  readonly panel: ThinkListPanelId;
  readonly snap: PsccSnapshot;
  readonly controller: PsccController;
  readonly onFocusArea: () => void;
}

/**
 * AbstractView (Project tab) shared between ThinktankPanel and SeedsPanel.
 * Allows loading/creating/clearing a project Think and editing it directly in Monaco,
 * switching the owner panel's Think list population immediately.
 */
export function AbstractProjectView({
  panel,
  snap,
  controller,
  onFocusArea,
}: AbstractProjectViewProps) {
  const listState = snap.panelLists[panel];
  const projectDoc = listState.projectDoc;
  const fontSize = Math.round((13 * snap.zoom) / 100);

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

  return (
    <div
      className="pscc-abstract-view"
      data-abstract-panel={panel}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      <div className="pscc-menu-ribbon" role="toolbar" aria-label={`${panel} プロジェクトリボン`}>
        <button
          type="button"
          className="pscc-ribbon-btn"
          disabled={!snap.vault || snap.vault.isReadOnly}
          data-tip="新規Projectを作成してロード"
          aria-label="新規Projectを作成"
          onClick={() => void controller.createProject(panel)}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
        </button>
        <button
          type="button"
          className="pscc-ribbon-btn"
          data-tip="Thinktank projectに戻す"
          aria-label="Thinktank projectに戻す"
          onClick={() => void controller.loadProject(panel, null)}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
            <path d="M3 3v5h5" />
          </svg>
        </button>

        <select
          className="pscc-ribbon-select"
          aria-label={`${panel} プロジェクト選択`}
          value={listState.projectId === 'none' ? '' : listState.projectId}
          onChange={(e) => void controller.loadProject(panel, e.target.value || null)}
        >
          {allProjects.map((p) => (
            <option key={p.thinkid} value={p.thinkid}>
              {p.title}
            </option>
          ))}
        </select>

        {projectDoc && (
          <>
            <span className="pscc-ribbon-spacer" />
            <button
              type="button"
              className={`pscc-ribbon-btn${projectDoc.dirty ? ' active' : ''}`}
              disabled={snap.isRemoteCopy}
              data-tip={projectDoc.dirty ? 'プロジェクトを保存 (未保存の変更あり / Ctrl+S)' : 'プロジェクトを保存 (Ctrl+S)'}
              aria-label="プロジェクトを保存"
              onClick={() => void controller.saveProjectDoc(panel)}
            >
              <IconSave size={14} />
            </button>
          </>
        )}
      </div>

      {projectDoc ? (
        <div className="pscc-abstract-editor-wrap" data-editor-host="monaco-project">
          <input
            className="pscc-input pscc-project-title-input"
            value={projectDoc.title}
            disabled={snap.isRemoteCopy}
            placeholder="プロジェクトタイトル"
            onChange={(e) => controller.editProjectDoc(panel, { title: e.target.value })}
          />
          <div className="pscc-abstract-monaco-slot">
            <MonacoEditorView
              bridgeId={`Project:${panel}`}
              docKey={`Project:${panel}:${projectDoc.thinkid}`}
              controller={controller}
              value={projectDoc.body}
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
              caretPos={snap.projectEditors[panel].caretPos}
              selectionEnd={snap.projectEditors[panel].selectionEnd}
              selectionVersion={snap.projectEditors[panel].selectionVersion}
              onChange={(nextBody, nextCaret, nextSelEnd) =>
                controller.editProjectDoc(panel, {
                  body: nextBody,
                  caretPos: nextCaret,
                  selectionEnd: nextSelEnd,
                })
              }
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
