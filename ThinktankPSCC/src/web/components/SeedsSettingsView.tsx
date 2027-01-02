import { useEffect, useMemo, useState } from 'react';
import type { PsccController, PsccSnapshot } from '../../app/psccController.ts';
import { toLocalDateKey, type ThinkListPanelId } from '../../app/thinkListUtils.ts';

export interface SeedsSettingsViewProps {
  readonly panel?: ThinkListPanelId;
  readonly readOnlyTitle?: boolean;
  readonly snap: PsccSnapshot;
  readonly controller: PsccController;
}

/**
 * Project profile settings view (used in `Seeds>設定` and `Thinktank/Seeds>プロジェクト` 設定値 mode).
 * - Displays and edits the loaded Project's title (saves frontmatter + line 1).
 * - Shows ID, created/updated dates, category, filter line, `# 対象` / `# 参照` members with open & exclude controls.
 * - Section collapse state integrates with `FocusedPanel.Config.SectionMove` / `SectionToggle`.
 */
export function SeedsSettingsView({
  panel = 'Seeds',
  readOnlyTitle = false,
  snap,
  controller,
}: SeedsSettingsViewProps) {
  const seedsState = snap.panelLists[panel];
  const projectDoc = seedsState.projectDoc;
  const [titleValue, setTitleValue] = useState(projectDoc?.title ?? '');
  const [saving, setSaving] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);

  useEffect(() => {
    setTitleValue(projectDoc?.title ?? '');
    setSavedFlag(false);
  }, [projectDoc?.thinkid, projectDoc?.title]);

  const thinkById = useMemo(
    () => new Map(snap.thinks.map((t) => [t.thinkid, t])),
    [snap.thinks],
  );

  const availableBundles = useMemo(
    () => snap.thinks.filter((t) => t.category === 'project'),
    [snap.thinks],
  );

  const subPanel = 'SeedsConfig';
  const focusedSectionIdx = snap.configSectionFocus[subPanel] ?? -1;
  const isBasicOpen = controller.getConfigSectionState(subPanel, 'basic', true);
  const isMembersOpen = controller.getConfigSectionState(subPanel, 'members', true);
  const isMetaOpen = controller.getConfigSectionState(subPanel, 'meta', true);

  const handleSaveTitle = async () => {
    if (!projectDoc || !titleValue.trim() || snap.isRemoteCopy) return;
    setSaving(true);
    try {
      const ok = await controller.updateProjectTitle(panel, titleValue);
      if (ok) {
        setSavedFlag(true);
        setTimeout(() => setSavedFlag(false), 1500);
      }
    } finally {
      setSaving(false);
    }
  };

  if (!projectDoc) {
    return (
      <div className="pscc-settings-body pscc-seeds-settings-empty" data-seeds-settings="empty" tabIndex={-1}>
        <div className="pscc-stage-shell-title">Project プロファイル未選択</div>
        <p className="pscc-stage-note">
          Think一覧から Project を Seeds パネルへドロップするか、下から Project を選択・作成してください。
        </p>
        <div className="pscc-settings-row">
          <select
            className="pscc-select"
            data-focus-primary="true"
            aria-label={`${panel} Projectを選択`}
            value=""
            onChange={(e) => {
              if (e.target.value) void controller.loadProject(panel, e.target.value);
            }}
          >
            <option value="">(Projectを選択...)</option>
            {availableBundles.map((b) => (
              <option key={b.thinkid} value={b.thinkid}>
                {b.title}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="pscc-btn primary"
            disabled={!snap.vault || snap.vault.isReadOnly}
            onClick={() => void controller.createProject(panel)}
          >
            ＋新規Project
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="pscc-settings-body" data-seeds-settings="profile" data-bundle-id={projectDoc.thinkid} tabIndex={-1}>
      {/* Section 0: 基本情報 */}
      <section className={`pscc-settings-section${focusedSectionIdx === 0 ? ' section-focused' : ''}`}>
        <button
          type="button"
          className="pscc-section-header-btn"
          aria-expanded={isBasicOpen}
          data-tip="クリック: 開閉 / Shift+クリック: 全項目を開閉"
          onClick={(e) => controller.toggleConfigSection(subPanel, 'basic', true, { all: e.shiftKey })}
        >
          <span>{isBasicOpen ? '▾' : '▸'}</span>
          <span>基本情報</span>
        </button>

        {isBasicOpen && (
          <dl className="pscc-profile-dl">
            <dt>タイトル</dt>
            <dd>
              {readOnlyTitle ? (
                <span data-project-settings-title="true">{projectDoc.title || '（無題）'}</span>
              ) : (
                <div className="pscc-profile-field">
                  <input
                    className="pscc-input"
                    data-focus-primary="true"
                    aria-label="Projectタイトル"
                    type="text"
                    value={titleValue}
                    disabled={snap.isRemoteCopy}
                    placeholder="（無題）"
                    onChange={(e) => {
                      setTitleValue(e.target.value.slice(0, 100));
                      setSavedFlag(false);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void handleSaveTitle();
                    }}
                  />
                  <button
                    type="button"
                    className={`pscc-btn mini ${savedFlag ? 'active' : 'primary'}`}
                    disabled={saving || !titleValue.trim() || snap.isRemoteCopy}
                    data-tip="タイトルを保存"
                    onClick={() => void handleSaveTitle()}
                  >
                    {savedFlag ? '保存済' : '保存'}
                  </button>
                  <button
                    type="button"
                    className="pscc-btn mini"
                    data-tip="Projectをクリア"
                    onClick={() => void controller.loadProject(panel, null)}
                  >
                    ×
                  </button>
                </div>
              )}
            </dd>
            <dt>ID</dt>
            <dd><code>{projectDoc.thinkid}</code></dd>
            <dt>作成日</dt>
            <dd>{projectDoc.thinkid.slice(0, 10)}</dd>
            <dt>更新日</dt>
            <dd>{projectDoc.updatedAt ? toLocalDateKey(projectDoc.updatedAt) : '—'}</dd>
            <dt>種別</dt>
            <dd><code>{projectDoc.category}</code></dd>
          </dl>
        )}
      </section>

      {/* Section 1: 対象 / 参照 Think */}
      <section className={`pscc-settings-section${focusedSectionIdx === 1 ? ' section-focused' : ''}`}>
        <button
          type="button"
          className="pscc-section-header-btn"
          aria-expanded={isMembersOpen}
          data-tip="クリック: 開閉 / Shift+クリック: 全項目を開閉"
          onClick={(e) => controller.toggleConfigSection(subPanel, 'members', true, { all: e.shiftKey })}
        >
          <span>{isMembersOpen ? '▾' : '▸'}</span>
          <span>参照 Think ({seedsState.population.length}件)</span>
        </button>

        {isMembersOpen && (
          <div className="pscc-profile-members">
            {seedsState.projectFilterLine && (
              <div className="pscc-settings-kv">
                <span className="pscc-settings-label">Filter</span>
                <code className="pscc-settings-value">{seedsState.projectFilterLine}</code>
              </div>
            )}

            <div className="pscc-profile-group-title"># 対象 ({seedsState.projectTargetIds.length})</div>
            {seedsState.projectTargetIds.length === 0 ? (
              <div className="pscc-stage-note">対象なし（ThinkをSeedsへドロップして追加）</div>
            ) : (
              <ul className="pscc-profile-id-list">
                {seedsState.projectTargetIds.map((id) => {
                  const t = thinkById.get(id);
                  return (
                    <li key={id} className="pscc-profile-id-item">
                      <button
                        type="button"
                        className="pscc-profile-id-link"
                        data-tip={`${id} をペインに開く`}
                        onClick={() => void controller.openThinkInFocusedOrEditorPane(id)}
                      >
                        <code>{id.slice(0, 10)}</code>
                        <span>{t?.title ?? id}</span>
                      </button>
                      <button
                        type="button"
                        className="pscc-btn mini"
                        disabled={snap.isRemoteCopy}
                        data-tip="Projectから除外"
                        onClick={() => void controller.excludeIdsFromProject(panel, [id])}
                      >
                        ×
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            <div className="pscc-profile-group-title"># 参照 ({seedsState.projectReferenceIds.length})</div>
            {seedsState.projectReferenceIds.length === 0 ? (
              <div className="pscc-stage-note">参照なし（他Project所属のThinkをドロップすると #参照 に追加されます）</div>
            ) : (
              <ul className="pscc-profile-id-list">
                {seedsState.projectReferenceIds.map((id) => {
                  const t = thinkById.get(id);
                  return (
                    <li key={id} className="pscc-profile-id-item">
                      <button
                        type="button"
                        className="pscc-profile-id-link"
                        data-tip={`${id} をペインに開く`}
                        onClick={() => void controller.openThinkInFocusedOrEditorPane(id)}
                      >
                        <code>{id.slice(0, 10)}</code>
                        <span>{t?.title ?? id}</span>
                      </button>
                      <button
                        type="button"
                        className="pscc-btn mini"
                        disabled={snap.isRemoteCopy}
                        data-tip="Projectから除外"
                        onClick={() => void controller.excludeIdsFromProject(panel, [id])}
                      >
                        ×
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </section>

      {/* Section 2: メタデータ */}
      {(projectDoc.keywords || projectDoc.relatedIds) && (
        <section className={`pscc-settings-section${focusedSectionIdx === 2 ? ' section-focused' : ''}`}>
          <button
            type="button"
            className="pscc-section-header-btn"
            aria-expanded={isMetaOpen}
            data-tip="クリック: 開閉 / Shift+クリック: 全項目を開閉"
            onClick={(e) => controller.toggleConfigSection(subPanel, 'meta', true, { all: e.shiftKey })}
          >
            <span>{isMetaOpen ? '▾' : '▸'}</span>
            <span>メタデータ</span>
          </button>
          {isMetaOpen && (
            <dl className="pscc-profile-dl">
              {projectDoc.keywords && (
                <>
                  <dt>Keywords</dt>
                  <dd>{projectDoc.keywords}</dd>
                </>
              )}
              {projectDoc.relatedIds && (
                <>
                  <dt>RelatedIDs</dt>
                  <dd>{projectDoc.relatedIds}</dd>
                </>
              )}
            </dl>
          )}
        </section>
      )}
    </div>
  );
}
