import React, { useMemo, useRef, useState } from 'react';
import { findHighlighterMatchesInText } from '../../app/editorTextOps.ts';
import type { PsccController, PsccSnapshot, ThinkListItem } from '../../app/psccController.ts';
import {
  ALL_CONTENT_TYPES,
  parseDateRange,
  THINK_DRAG_MIME,
  toLocalDateKey,
  type FilterFieldKey,
  type ListColumnConfig,
  type SortDir,
  type ThinkDropField,
  type ThinkListPanelId,
} from '../../app/thinkListUtils.ts';
import { HighlightedText } from './HighlightedText.tsx';

const TYPE_META: Readonly<Record<string, { short: string; label: string }>> = {
  memo: { short: 'M', label: 'メモ' },
  aiview: { short: 'AI', label: 'AIWork' },
  project: { short: 'P', label: 'Project' },
  table: { short: 'T', label: 'テーブル' },
  links: { short: 'L', label: 'リンク' },
  chat: { short: 'C', label: 'チャット' },
  html: { short: 'H', label: 'HTML' },
  skill: { short: 'S', label: 'Skill' },
};

const FILTER_FIELD_LABELS: readonly { key: FilterFieldKey; label: string }[] = [
  { key: 'title', label: 'タイトル' },
  { key: 'createdDate', label: '作成日(ID)' },
  { key: 'updatedDate', label: '更新日' },
  { key: 'content', label: 'コンテンツ' },
  { key: 'type', label: '種別' },
];

export interface ThinkListPanelProps {
  readonly panel: ThinkListPanelId;
  readonly snap: PsccSnapshot;
  readonly controller: PsccController;
  readonly onFocusArea: () => void;
  readonly onOpenVaultClick?: () => void;
}

export function ThinkListPanel({
  panel,
  snap,
  controller,
  onFocusArea,
  onOpenVaultClick,
}: ThinkListPanelProps) {
  const listState = snap.panelLists[panel];
  const panelState = snap.panels[panel];
  const [showColDialog, setShowColDialog] = useState(false);
  const [showFilterDialog, setShowFilterDialog] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [dragFieldOver, setDragFieldOver] = useState<ThinkDropField | null>(null);
  const [colDragIdx, setColDragIdx] = useState<number | null>(null);
  const [colDropIdx, setColDropIdx] = useState<number | null>(null);
  const lastCheckIdxRef = useRef<number | null>(null);

  const checkedSet = useMemo(() => new Set(snap.checkedIds), [snap.checkedIds]);
  const openSet = useMemo(() => new Set(snap.openThinkIds), [snap.openThinkIds]);
  const seedsIncludedSet = useMemo(() => new Set(snap.seedsIncludedIds), [snap.seedsIncludedIds]);
  const enabledTypes = useMemo(() => new Set(listState.contentTypes), [listState.contentTypes]);

  const visibleIds = useMemo(
    () => listState.filteredThinks.map((t) => t.thinkid),
    [listState.filteredThinks],
  );
  const visibleCheckedCount = useMemo(
    () => visibleIds.filter((id) => checkedSet.has(id)).length,
    [visibleIds, checkedSet],
  );
  const allVisibleChecked = visibleIds.length > 0 && visibleCheckedCount === visibleIds.length;
  const hasChecked = snap.checkedIds.length > 0;
  const allTypesSelected = enabledTypes.size === ALL_CONTENT_TYPES.length;
  const visibleColumns = useMemo(
    () => listState.columns.filter((c) => c.visible),
    [listState.columns],
  );

  const createdRangeInvalid =
    listState.createdRange.trim() !== '' && !parseDateRange(listState.createdRange);
  const updatedRangeInvalid =
    listState.updatedRange.trim() !== '' && !parseDateRange(listState.updatedRange);

  const makeFilterDropProps = (field: ThinkDropField) => ({
    'data-think-drop-field': field,
    onDragOver: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes(THINK_DRAG_MIME)) return;
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = 'copy';
      if (dragFieldOver !== field) setDragFieldOver(field);
    },
    onDragLeave: (e: React.DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
        setDragFieldOver((prev) => (prev === field ? null : prev));
      }
    },
    onDrop: (e: React.DragEvent) => {
      const thinkid = e.dataTransfer.getData(THINK_DRAG_MIME);
      setDragFieldOver(null);
      if (!thinkid) return;
      e.preventDefault();
      e.stopPropagation();
      controller.dropThinkOnFilterField(panel, field, thinkid);
    },
  });

  const handleToggleColumn = (field: ListColumnConfig['field']) => {
    const next = listState.columns.map((c) =>
      c.field === field ? { ...c, visible: !c.visible } : c,
    );
    controller.setListColumns(panel, next);
  };

  const handleToggleSort = (field: ListColumnConfig['field'], dir: SortDir) => {
    if (listState.sortField === field && listState.sortOrder === dir) {
      controller.setListSort(panel, 'None', dir);
    } else {
      controller.setListSort(panel, field, dir);
    }
  };

  const handleReorderColumn = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx) return;
    const next = [...listState.columns];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    controller.setListColumns(panel, next);
  };

  const handleCheckClick = (e: React.MouseEvent, item: ThinkListItem, rowIdx: number) => {
    e.stopPropagation();
    const currentlyChecked = checkedSet.has(item.thinkid);
    if (e.shiftKey && lastCheckIdxRef.current !== null) {
      controller.toggleCheckRange(panel, lastCheckIdxRef.current, rowIdx, !currentlyChecked);
    } else {
      controller.toggleCheckById(item.thinkid);
    }
    lastCheckIdxRef.current = rowIdx;
  };

  const renderRowMetaColumns = (item: ThinkListItem) => {
    const subParts: string[] = [];
    for (const col of visibleColumns) {
      if (col.field === 'Name') continue;
      if (col.field === 'ID') subParts.push(item.thinkid);
      else if (col.field === 'UpdatedAt') subParts.push(`更:${toLocalDateKey(item.updatedAt)}`);
      else if (col.field === 'ContentType') subParts.push(item.category);
      else if (col.field === 'Keywords' && item.keywords) subParts.push(`#${item.keywords}`);
      else if (col.field === 'RelatedIDs' && item.relatedIds) subParts.push(`関連:${item.relatedIds}`);
      else if (col.field === 'Bundle') {
        const bName = snap.bundleNames[item.thinkid];
        if (bName) subParts.push(`[${bName}]`);
      }
    }
    return subParts.join(' · ');
  };

  const showTitleCol = visibleColumns.some((c) => c.field === 'Name');
  const loadedProjectTitle = listState.projectDoc?.title ?? null;

  return (
    <div className="pscc-thinklist-root" data-thinklist-panel={panel}>
      {/* ── Menu Ribbon ── */}
      <div className="pscc-menu-ribbon" role="toolbar" aria-label={`${panel} Think一覧リボン`}>
        {panel === 'Thinktank' && (
          <button
            type="button"
            className="pscc-btn mini primary"
            disabled={!snap.vault || snap.vault.isReadOnly}
            title="新規Thinkを作成"
            onClick={() => controller.executeExpression('WorkingPanel.Pane.HistoryAct action=addNew')}
          >
            ＋
          </button>
        )}
        <button
          type="button"
          className={`pscc-btn mini${listState.activeIconGroup === 'menu' && listState.activeIconIndex === 0 ? ' icon-focused' : ''}`}
          title="表示更新"
          onClick={() => {
            void controller.refreshThinkList();
            void controller.refreshHtmlFileList();
          }}
        >
          ↻
        </button>
        <button
          type="button"
          className={`pscc-btn mini${allVisibleChecked ? ' active' : ''}${listState.activeIconGroup === 'menu' && listState.activeIconIndex === 1 ? ' icon-focused' : ''}`}
          disabled={visibleIds.length === 0}
          title={allVisibleChecked ? '全チェックをクリア' : '表示中を全てチェック'}
          onClick={() => {
            if (allVisibleChecked) controller.clearAllChecks();
            else controller.checkAllVisible(panel);
          }}
        >
          {allVisibleChecked ? '☑' : '☐'}
        </button>
        <button
          type="button"
          className={`pscc-btn mini${listState.isCheckedOnly ? ' active' : ''}${listState.activeIconGroup === 'menu' && listState.activeIconIndex === 2 ? ' icon-focused' : ''}`}
          disabled={!hasChecked && !listState.isCheckedOnly}
          title="チェック済みアイテムのみ表示"
          onClick={() => controller.toggleListCheckedOnly(panel)}
        >
          ✓絞
        </button>
        <button
          type="button"
          className={`pscc-btn mini${showColDialog ? ' active' : ''}`}
          title="表示項目とソート"
          onClick={() => {
            setShowColDialog((v) => !v);
            setShowFilterDialog(false);
          }}
        >
          列⇅
        </button>
        <button
          type="button"
          className={`pscc-btn mini${showFilterDialog ? ' active' : ''}`}
          title="フィルター選択"
          onClick={() => {
            setShowFilterDialog((v) => !v);
            setShowColDialog(false);
          }}
        >
          絞選
        </button>
        {panel === 'Thinktank' ? (
          <>
            <button
              type="button"
              className="pscc-btn mini"
              disabled={!hasChecked || !snap.vault || snap.vault.isReadOnly}
              title="チェックアイテムからprojectを作成"
              onClick={() => void controller.createProject('Thinktank', { fromChecked: true })}
            >
              P化
            </button>
            <button
              type="button"
              className="pscc-btn mini danger"
              disabled={!hasChecked || !snap.vault || snap.vault.isReadOnly}
              title="チェック中のアイテムを削除（trash/へ退避）"
              onClick={() => void controller.deleteCheckedThinks()}
            >
              削除
            </button>
            {onOpenVaultClick && (
              <button
                type="button"
                className="pscc-btn mini"
                title="Vaultフォルダを開く"
                onClick={onOpenVaultClick}
              >
                Vault
              </button>
            )}
          </>
        ) : (
          <button
            type="button"
            className="pscc-btn mini danger"
            disabled={!hasChecked || !listState.projectDoc || snap.vault?.isReadOnly}
            title="チェック中のアイテムをBundle(project)から除外"
            onClick={() => void controller.excludeCheckedFromProject('Seeds')}
          >
            除外
          </button>
        )}
        <button
          type="button"
          className={`pscc-btn mini${panelState.openWidth === 'foredit' ? ' active' : ''}`}
          title="パネル幅プリセット切替 (Shift+Q)"
          onClick={() => {
            onFocusArea();
            controller.executeExpression('FocusedPanel.Area.Toggle position=forEdit');
          }}
        >
          30%
        </button>
        <span className="pscc-ribbon-spacer" />
        {hasChecked && (
          <span className="pscc-ribbon-count" title="表示中チェック / 全チェック">
            ✓{visibleCheckedCount}/{snap.checkedIds.length}
          </span>
        )}
        <span className="pscc-ribbon-count" title="表示件数 / 母集合件数">
          {listState.filteredThinks.length}/{listState.population.length}
        </span>
      </div>

      {/* ── Active Project Banner ── */}
      {listState.projectId && listState.projectId !== 'none' && (
        <div className="pscc-project-banner" data-loaded-project={listState.projectId}>
          <button
            type="button"
            className="pscc-project-banner-name"
            title="プロジェクトタブで編集"
            onClick={() => controller.selectPanelMode(panel, 'Project')}
          >
            🎯 {loadedProjectTitle ?? listState.projectId}
          </button>
          <button
            type="button"
            className="pscc-btn mini"
            title="プロジェクトのロードを解除"
            onClick={() => void controller.loadProject(panel, null)}
          >
            ×
          </button>
        </div>
      )}

      {/* ── Column / Sort Dialog ── */}
      {showColDialog && (
        <div className="pscc-inline-dialog" role="dialog" aria-label="表示項目とソート設定">
          <div className="pscc-inline-dialog-header">
            <span>表示項目とソート（ドラッグで順序変更）</span>
            <button type="button" className="pscc-btn mini" onClick={() => setShowColDialog(false)}>
              ×
            </button>
          </div>
          <table className="pscc-col-table">
            <thead>
              <tr>
                <th>順</th>
                <th>フィールド</th>
                <th>表示</th>
                <th>↑</th>
                <th>↓</th>
              </tr>
            </thead>
            <tbody>
              {listState.columns.map((col, idx) => (
                <tr
                  key={col.field}
                  draggable
                  className={colDropIdx === idx ? 'drag-over' : ''}
                  onDragStart={() => setColDragIdx(idx)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (colDropIdx !== idx) setColDropIdx(idx);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (colDragIdx !== null) handleReorderColumn(colDragIdx, idx);
                    setColDragIdx(null);
                    setColDropIdx(null);
                  }}
                  onDragEnd={() => {
                    setColDragIdx(null);
                    setColDropIdx(null);
                  }}
                >
                  <td className="pscc-col-grip">⋮⋮</td>
                  <td>{col.label}</td>
                  <td>
                    <input
                      type="checkbox"
                      checked={col.visible}
                      aria-label={`${col.label}を表示`}
                      onChange={() => handleToggleColumn(col.field)}
                    />
                  </td>
                  <td>
                    <input
                      type="checkbox"
                      checked={listState.sortField === col.field && listState.sortOrder === 'asc'}
                      aria-label={`${col.label}の昇順`}
                      onChange={() => handleToggleSort(col.field, 'asc')}
                    />
                  </td>
                  <td>
                    <input
                      type="checkbox"
                      checked={listState.sortField === col.field && listState.sortOrder === 'desc'}
                      aria-label={`${col.label}の降順`}
                      onChange={() => handleToggleSort(col.field, 'desc')}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ── Filter Select Dialog ── */}
      {showFilterDialog && (
        <div className="pscc-inline-dialog" role="dialog" aria-label="フィルター項目選択">
          <div className="pscc-inline-dialog-header">
            <span>フィルター欄の表示項目</span>
            <button type="button" className="pscc-btn mini" onClick={() => setShowFilterDialog(false)}>
              ×
            </button>
          </div>
          <div className="pscc-filter-select-grid">
            {FILTER_FIELD_LABELS.map(({ key, label }) => (
              <label key={key} className="pscc-filter-select-item">
                <input
                  type="checkbox"
                  checked={listState.visibleFields[key]}
                  onChange={() =>
                    controller.setListFilterVisibility(panel, {
                      ...listState.visibleFields,
                      [key]: !listState.visibleFields[key],
                    })
                  }
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* ── Filter Panel (Title + History, Created Date/Range, Updated Date/Range) ── */}
      <div className="pscc-filter-box">
        {listState.visibleFields.title && (
          <div
            className={`pscc-filter-row${dragFieldOver === 'title' ? ' drop-hover' : ''}`}
            {...makeFilterDropProps('title')}
          >
            <span className="pscc-filter-label" title="タイトル・キーワード絞り込み">
              T
            </span>
            <div className="pscc-filter-input-wrap">
              <input
                className="pscc-filter-input"
                data-focus-primary="true"
                placeholder="タイトル・キーワード..."
                value={listState.titleText}
                onChange={(e) => controller.setListFilterText(panel, 'TitleText', e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    controller.commitTitleHistory(panel, listState.titleText);
                    setShowHistory(false);
                  }
                }}
              />
              {listState.titleHistory.length > 0 && (
                <button
                  type="button"
                  className="pscc-filter-mini-btn"
                  title="検索履歴"
                  onClick={() => setShowHistory((v) => !v)}
                >
                  ▾
                </button>
              )}
              {showHistory && listState.titleHistory.length > 0 && (
                <div className="pscc-history-dropdown">
                  {listState.titleHistory.map((hist) => (
                    <button
                      type="button"
                      key={hist}
                      className="pscc-menu-item"
                      onClick={() => {
                        controller.setListFilterText(panel, 'TitleText', hist);
                        setShowHistory(false);
                      }}
                    >
                      {hist}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button
              type="button"
              className="pscc-filter-mini-btn"
              disabled={!listState.titleText}
              title="クリア"
              onClick={() => controller.setListFilterText(panel, 'TitleText', '')}
            >
              ×
            </button>
          </div>
        )}

        {listState.visibleFields.createdDate && (
          <div
            className={`pscc-filter-row${dragFieldOver === 'createdDate' ? ' drop-hover' : ''}`}
            {...makeFilterDropProps('createdDate')}
          >
            <span className="pscc-filter-label" title="作成日(ID)フィルター">
              作
            </span>
            <input
              type="date"
              className="pscc-filter-date"
              aria-label="作成日"
              value={listState.createdDate}
              onChange={(e) => controller.setListFilterText(panel, 'CreatedDate', e.target.value)}
            />
            <input
              className={`pscc-filter-range${createdRangeInvalid ? ' invalid' : ''}`}
              placeholder="@7d/+-3d"
              title="範囲指定: +Nd / -Nd / +-Nd / @Nd (y/m/w/d)"
              value={listState.createdRange}
              onChange={(e) => controller.setListFilterText(panel, 'CreatedRange', e.target.value)}
            />
            <button
              type="button"
              className="pscc-filter-mini-btn"
              disabled={!listState.createdDate && !listState.createdRange}
              title="作成日フィルターをクリア"
              onClick={() => {
                controller.setListFilterText(panel, 'CreatedDate', '');
                controller.setListFilterText(panel, 'CreatedRange', '');
              }}
            >
              ×
            </button>
          </div>
        )}

        {listState.visibleFields.updatedDate && (
          <div
            className={`pscc-filter-row${dragFieldOver === 'updatedDate' ? ' drop-hover' : ''}`}
            {...makeFilterDropProps('updatedDate')}
          >
            <span className="pscc-filter-label" title="更新日フィルター">
              更
            </span>
            <input
              type="date"
              className="pscc-filter-date"
              aria-label="更新日"
              value={listState.updatedDate}
              onChange={(e) => controller.setListFilterText(panel, 'UpdatedDate', e.target.value)}
            />
            <input
              className={`pscc-filter-range${updatedRangeInvalid ? ' invalid' : ''}`}
              placeholder="@7d/+-3d"
              title="範囲指定: +Nd / -Nd / +-Nd / @Nd (y/m/w/d)"
              value={listState.updatedRange}
              onChange={(e) => controller.setListFilterText(panel, 'UpdatedRange', e.target.value)}
            />
            <button
              type="button"
              className="pscc-filter-mini-btn"
              disabled={!listState.updatedDate && !listState.updatedRange}
              title="更新日フィルターをクリア"
              onClick={() => {
                controller.setListFilterText(panel, 'UpdatedDate', '');
                controller.setListFilterText(panel, 'UpdatedRange', '');
              }}
            >
              ×
            </button>
          </div>
        )}

        {listState.visibleFields.content && (
          <div
            className={`pscc-filter-row${dragFieldOver === 'content' ? ' drop-hover' : ''}`}
            {...makeFilterDropProps('content')}
          >
            <span className="pscc-filter-label" title="本文全文検索">
              🔍
            </span>
            <input
              className="pscc-filter-input"
              placeholder="コンテンツで絞り込み..."
              value={listState.contentText}
              onChange={(e) => controller.setListFilterText(panel, 'ContentText', e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  controller.commitContentSearchKeyword(listState.contentText);
                }
              }}
            />
            <button
              type="button"
              className="pscc-filter-mini-btn"
              disabled={!listState.contentText}
              title="クリア"
              onClick={() => controller.setListFilterText(panel, 'ContentText', '')}
            >
              ×
            </button>
          </div>
        )}

        {listState.visibleFields.type && (
          <div className="pscc-type-toggles" role="group" aria-label="種別トグル">
            {ALL_CONTENT_TYPES.map((type, idx) => {
              const active = enabledTypes.has(type);
              const meta = TYPE_META[type] ?? { short: type.slice(0, 2), label: type };
              const iconFocused =
                listState.activeIconGroup === 'contentType' && listState.activeIconIndex === idx;
              return (
                <button
                  key={type}
                  type="button"
                  className={`pscc-type-btn${active ? ' active' : ''}${iconFocused ? ' icon-focused' : ''}`}
                  aria-pressed={active}
                  title={meta.label}
                  onClick={() => controller.toggleListContentType(panel, type)}
                >
                  {meta.short}
                </button>
              );
            })}
            <button
              type="button"
              className={`pscc-type-btn all${allTypesSelected ? ' active' : ''}`}
              title={allTypesSelected ? '全種別をクリア' : '全種別を選択'}
              onClick={() => controller.setAllListContentTypes(panel, !allTypesSelected)}
            >
              {allTypesSelected ? '×' : '全'}
            </button>
          </div>
        )}
      </div>

      {/* ── ThoughtsList (Checks, Type badges, Color coding, Highlighter, Project Tree, Drag source) ── */}
      <ul className="pscc-list" role="listbox" aria-label={`${panel} Think一覧`} tabIndex={-1}>
        {listState.filteredThinks.map((item, idx) => {
          const treeRow = listState.treeRows?.[idx] ?? null;
          const isOpenInFocused = snap.focusedPane?.thinkid === item.thinkid;
          const isInWorking = openSet.has(item.thinkid);
          const isCursor = listState.cursorPosId === item.thinkid;
          const isChecked = checkedSet.has(item.thinkid);
          const isSeedsIncluded = seedsIncludedSet.has(item.thinkid);
          const isSeedsRefOnly =
            panel === 'Seeds' &&
            listState.projectReferenceIds.includes(item.thinkid) &&
            !listState.projectTargetIds.includes(item.thinkid);
          const isLoadedProject =
            snap.panelLists.Seeds.projectId === item.thinkid ||
            snap.panelLists.Thinktank.projectId === item.thinkid;
          const meta = TYPE_META[item.category] ?? { short: '?', label: item.category };
          const metaLine = renderRowMetaColumns(item);
          const hasHlMatch =
            snap.highlighterText.trim().length > 0 &&
            findHighlighterMatchesInText(
              `${item.title} ${metaLine}`,
              snap.highlighterText,
              snap.highlighterOptions,
            ).length > 0;

          const rowClasses = [
            'pscc-list-item',
            isCursor ? 'selected' : '',
            isChecked ? 'checked' : '',
            isInWorking ? 'in-working' : '',
            isOpenInFocused ? 'working-focused' : '',
            isSeedsIncluded ? 'seeds-included' : '',
            isLoadedProject ? 'loaded-project' : '',
            hasHlMatch ? 'has-hl-match' : '',
          ]
            .filter(Boolean)
            .join(' ');

          return (
            <li
              key={treeRow ? treeRow.key : item.thinkid}
              role="option"
              aria-selected={isCursor || isOpenInFocused}
              className={rowClasses}
              draggable
              data-think-id={item.thinkid}
              data-think-category={item.category}
              data-hl-match={hasHlMatch ? 'true' : undefined}
              style={treeRow ? { paddingLeft: 8 + treeRow.depth * 14 } : undefined}
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = 'copyLink';
                e.dataTransfer.setData(THINK_DRAG_MIME, item.thinkid);
                e.dataTransfer.setData('text/plain', item.thinkid);
              }}
              onClick={() => {
                controller.setPanelCursor(panel, item.thinkid, idx);
                void controller.openThinkInFocusedOrEditorPane(item.thinkid);
              }}
              onDoubleClick={() => {
                if (item.category === 'project') {
                  void controller.loadProject(panel, item.thinkid);
                } else {
                  void controller.openThinkInFocusedOrEditorPane(item.thinkid);
                }
              }}
            >
              {treeRow &&
                (treeRow.hasChildren ? (
                  <button
                    type="button"
                    className="pscc-tree-toggle"
                    aria-label={treeRow.expanded ? '子Projectを閉じる' : '子Projectを開く'}
                    aria-expanded={treeRow.expanded}
                    onClick={(e) => {
                      e.stopPropagation();
                      controller.toggleTreeNodeCollapsed(panel, treeRow.key);
                    }}
                  >
                    {treeRow.expanded ? '▾' : '▸'}
                  </button>
                ) : (
                  <span className="pscc-tree-spacer" aria-hidden="true" />
                ))}

              <input
                type="checkbox"
                className="pscc-row-check"
                checked={isChecked}
                aria-label={`${item.title} をチェック`}
                onChange={() => {}}
                onClick={(e) => handleCheckClick(e, item, idx)}
              />

              <span className={`pscc-cat-badge cat-${item.category}`} title={meta.label}>
                {meta.short}
              </span>

              {isSeedsRefOnly && (
                <span className="pscc-ref-tag" title="他Bundle所有のため #参照 として含まれます">
                  参
                </span>
              )}

              <div className="pscc-list-item-main">
                {showTitleCol && (
                  <div className="pscc-list-title">
                    <HighlightedText
                      text={item.title}
                      highlighterText={snap.highlighterText}
                      highlighterOptions={snap.highlighterOptions}
                    />
                  </div>
                )}
                {metaLine && (
                  <div className="pscc-list-meta">
                    <HighlightedText
                      text={metaLine}
                      highlighterText={snap.highlighterText}
                      highlighterOptions={snap.highlighterOptions}
                    />
                  </div>
                )}
              </div>

              <div className="pscc-list-item-btns">
                {item.category === 'project' && (
                  <button
                    type="button"
                    className="pscc-btn mini"
                    title={`このprojectを${panel}へロード`}
                    onClick={(e) => {
                      e.stopPropagation();
                      void controller.loadProject(panel, item.thinkid);
                    }}
                  >
                    読込
                  </button>
                )}
                <button
                  type="button"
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
        {listState.filteredThinks.length === 0 && (
          <li className="pscc-empty">
            {panel === 'Seeds' && (!listState.projectId || listState.projectId === 'none')
              ? 'Seedsにprojectがロードされていません。projectをドロップするか「プロジェクト」タブで作成/選択してください。'
              : '該当するThinkがありません。'}
          </li>
        )}
      </ul>
    </div>
  );
}
