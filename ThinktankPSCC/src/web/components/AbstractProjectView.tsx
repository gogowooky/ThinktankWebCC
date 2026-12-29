import React, { useMemo } from 'react';
import type { PsccController, PsccSnapshot } from '../../app/psccController.ts';
import { THINK_DRAG_MIME, type ThinkListPanelId } from '../../app/thinkListUtils.ts';
import { MonacoEditorView } from './MonacoEditorView.tsx';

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
        {panel === 'Thinktank' && (
          <button
            type="button"
            className="pscc-ribbon-btn"
            title="ルートproject（Thinktank）を開く／無ければ作成"
            onClick={() => void controller.openRootProject('Thinktank')}
          >
            root
          </button>
        )}
        <button
          type="button"
          className="pscc-ribbon-btn"
          disabled={!snap.vault || snap.vault.isReadOnly}
          title="新規projectを作成してロード"
          onClick={() => void controller.createProject(panel)}
        >
          ＋新規
        </button>
        <button
          type="button"
          className="pscc-ribbon-btn"
          disabled={!projectDoc && (!listState.projectId || listState.projectId === 'none')}
          title="ロード中のprojectを解除"
          onClick={() => void controller.loadProject(panel, null)}
        >
          クリア
        </button>

        <select
          className="pscc-ribbon-select"
          aria-label={`${panel} プロジェクト選択`}
          value={listState.projectId === 'none' ? '' : listState.projectId}
          onChange={(e) => void controller.loadProject(panel, e.target.value || null)}
        >
          <option value="">(project未選択)</option>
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
              title="プロジェクトを保存 (Ctrl+S)"
              onClick={() => void controller.saveProjectDoc(panel)}
            >
              保存{projectDoc.dirty ? '*' : ''}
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
              onChange={(nextBody) => controller.editProjectDoc(panel, { body: nextBody })}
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
