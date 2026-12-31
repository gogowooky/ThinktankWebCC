import React, { useEffect, useMemo, useRef, useState } from 'react';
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

const ROW_HEIGHT = 36;
const VIRTUAL_THRESHOLD = 80;
const VIRTUAL_OVERSCAN = 8;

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

export const ThinkListPanel = React.memo(function ThinkListPanel({
  panel,
  snap,
  controller,
  onFocusArea,
}: ThinkListPanelProps) {
  const listState = snap.panelLists[panel];
  const panelState = snap.panels[panel];
  const [showMenuDrawer, setShowMenuDrawer] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [dragFieldOver, setDragFieldOver] = useState<ThinkDropField | null>(null);
  const [colDragIdx, setColDragIdx] = useState<number | null>(null);
  const [colDropIdx, setColDropIdx] = useState<number | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(0);
  const listRef = useRef<HTMLUListElement | null>(null);
  const lastCheckIdxRef = useRef<number | null>(null);

  useEffect(() => {
    const el = listRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    setViewportHeight(el.clientHeight);
    const ro = new ResizeObserver((entries) => {
      const h = entries[0]?.contentRect.height ?? 0;
      setViewportHeight(h);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const checkedSet = useMemo(() => new Set(snap.checkedIds), [snap.checkedIds]);
  const openSet = useMemo(() => new Set(snap.openThinkIds), [snap.openThinkIds]);
  const seedsIncludedSet = useMemo(() => new Set(snap.seedsIncludedIds), [snap.seedsIncludedIds]);
  const enabledTypes = useMemo(() => new Set(listState.contentTypes), [listState.contentTypes]);
  const seedsTargetSet = useMemo(() => new Set(listState.projectTargetIds), [listState.projectTargetIds]);
  const seedsRefSet = useMemo(() => new Set(listState.projectReferenceIds), [listState.projectReferenceIds]);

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

  const totalItems = listState.filteredThinks.length;
  const effectiveViewportHeight = viewportHeight > 0 ? viewportHeight : 720;
  const useVirtual = totalItems > VIRTUAL_THRESHOLD;
  const maxScrollTop = Math.max(0, totalItems * ROW_HEIGHT - effectiveViewportHeight);
  const clampedScrollTop = useVirtual ? Math.min(scrollTop, maxScrollTop) : 0;
  const startIdx = useVirtual ? Math.max(0, Math.floor(clampedScrollTop / ROW_HEIGHT) - VIRTUAL_OVERSCAN) : 0;
  const endIdx = useVirtual
    ? Math.min(totalItems, Math.ceil((clampedScrollTop + effectiveViewportHeight) / ROW_HEIGHT) + VIRTUAL_OVERSCAN)
    : totalItems;
  const topSpacerPx = useVirtual ? startIdx * ROW_HEIGHT : 0;
  const bottomSpacerPx = useVirtual ? Math.max(0, (totalItems - endIdx) * ROW_HEIGHT) : 0;
  const visibleSlice = useVirtual
    ? listState.filteredThinks.slice(startIdx, endIdx)
    : listState.filteredThinks;

  useEffect(() => {
    if (scrollTop > maxScrollTop) {
      setScrollTop(0);
      if (listRef.current) listRef.current.scrollTop = 0;
    }
  }, [scrollTop, maxScrollTop]);

  return (
    <div className="pscc-thinklist-root" data-thinklist-panel={panel}>
      {/* ── Menu Ribbon (canonical borderless icon toolbar) ── */}
      <div className="pscc-menu-ribbon" role="toolbar" aria-label={`${panel} Think一覧リボン`}>
        <button
          type="button"
          className={`pscc-ribbon-btn${showMenuDrawer ? ' active' : ''}${listState.activeIconGroup === 'menu' && listState.activeIconIndex === 0 ? ' icon-focused' : ''}`}
          title={showMenuDrawer ? 'メニューを閉じる' : 'メニューを開く'}
          aria-label={showMenuDrawer ? 'メニューを閉じる' : 'メニューを開く'}
          aria-expanded={showMenuDrawer}
          data-list-menu-drawer-toggle="true"
          onClick={() => setShowMenuDrawer((v) => !v)}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="3" y1="6" x2="21" y2="6" />
            <line x1="3" y1="12" x2="21" y2="12" />
            <line x1="3" y1="18" x2="21" y2="18" />
          </svg>
        </button>
        <button
          type="button"
          className={`pscc-ribbon-btn${allVisibleChecked ? ' active' : ''}${listState.activeIconGroup === 'menu' && listState.activeIconIndex === 1 ? ' icon-focused' : ''}`}
          disabled={visibleIds.length === 0}
          title={allVisibleChecked ? '全チェックをクリア' : '表示中を全てチェック'}
          aria-label={allVisibleChecked ? '全チェックをクリア' : '表示中を全てチェック'}
          onClick={() => {
            if (allVisibleChecked) controller.clearAllChecks();
            else controller.checkAllVisible(panel);
          }}
        >
          {allVisibleChecked ? (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="3" width="18" height="18" rx="2" />
              <polyline points="9 12 11 14 15 10" />
            </svg>
          ) : (
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="3" width="18" height="18" rx="2" />
            </svg>
          )}
        </button>
        <button
          type="button"
          className={`pscc-ribbon-btn${listState.isCheckedOnly ? ' active' : ''}${listState.activeIconGroup === 'menu' && listState.activeIconIndex === 2 ? ' icon-focused' : ''}`}
          disabled={!hasChecked && !listState.isCheckedOnly}
          title="チェック済みアイテムのみ表示"
          aria-label="チェック済みアイテムのみ表示"
          onClick={() => controller.toggleListCheckedOnly(panel)}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polyline points="9 11 12 14 22 4" />
            <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
          </svg>
        </button>
        {panel === 'Thinktank' ? (
          <button
            type="button"
            className="pscc-ribbon-btn danger"
            disabled={!hasChecked || !snap.vault || snap.vault.isReadOnly}
            title="チェック中のアイテムを削除（trash/へ退避）"
            aria-label="チェック中のアイテムを削除"
            onClick={() => void controller.deleteCheckedThinks()}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="3 6 5 6 21 6" />
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
            </svg>
          </button>
        ) : (
          <button
            type="button"
            className="pscc-ribbon-btn danger"
            disabled={!hasChecked || !listState.projectDoc || snap.vault?.isReadOnly}
            title="チェック中のアイテムをBundle(project)から除外"
            aria-label="チェック中のアイテムをBundleから除外"
            onClick={() => void controller.excludeCheckedFromProject('Seeds')}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M11 12H3" />
              <path d="M16 6H3" />
              <path d="M16 18H3" />
              <path d="m19 10-4 4" />
              <path d="m15 10 4 4" />
            </svg>
          </button>
        )}
        <button
          type="button"
          className={`pscc-ribbon-btn${panelState.openWidth === 'foredit' ? ' active' : ''}`}
          title="パネル幅プリセット切替 (Shift+Q)"
          aria-label="パネル幅プリセット切替"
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
            {loadedProjectTitle ?? listState.projectId}
          </button>
          <button
            type="button"
            className="pscc-filter-mini-btn"
            title="プロジェクトのロードを解除"
            onClick={() => void controller.loadProject(panel, null)}
          >
            ×
          </button>
        </div>
      )}

      {/* ── Click-outside backdrop for Menu Drawer ── */}
      {showMenuDrawer && (
        <div
          className="pscc-dialog-backdrop"
          onClick={() => setShowMenuDrawer(false)}
        />
      )}

      {/* ── Menu Drawer (新規作成 / チェックアイテムからprojectを作成 / 表示更新 / フィルター選択 / 表示項目とソート) ── */}
      {showMenuDrawer && (
        <div
          className="pscc-list-drawer"
          role="dialog"
          aria-label="Think一覧メニュー"
          data-list-menu-drawer="true"
        >
          <div className="pscc-inline-dialog-header">
            <span>メニュー</span>
            <button
              type="button"
              className="pscc-filter-mini-btn"
              aria-label="メニューを閉じる"
              onClick={() => setShowMenuDrawer(false)}
            >
              ×
            </button>
          </div>
          <div className="pscc-list-drawer-body">
            <div className="pscc-list-drawer-actions">
              {panel === 'Thinktank' && (
                <>
                  <button
                    type="button"
                    className="pscc-list-drawer-action-btn"
                    disabled={!snap.vault || snap.vault.isReadOnly}
                    title="新規Thinkを作成"
                    aria-label="新規作成"
                    onClick={() => {
                      void controller.createNewThinkForList(panel);
                      setShowMenuDrawer(false);
                    }}
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                      <line x1="12" y1="5" x2="12" y2="19" />
                      <line x1="5" y1="12" x2="19" y2="12" />
                    </svg>
                    <span>新規作成</span>
                  </button>
                  <button
                    type="button"
                    className="pscc-list-drawer-action-btn"
                    disabled={!hasChecked || !snap.vault || snap.vault.isReadOnly}
                    title="チェックアイテムからprojectを作成"
                    aria-label="チェックアイテムからprojectを作成"
                    onClick={() => {
                      void controller.createProject('Thinktank', { fromChecked: true });
                      setShowMenuDrawer(false);
                    }}
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z" />
                      <line x1="12" y1="10" x2="12" y2="16" />
                      <line x1="9" y1="13" x2="15" y2="13" />
                    </svg>
                    <span>チェックアイテムからprojectを作成</span>
                  </button>
                </>
              )}
              <button
                type="button"
                className="pscc-list-drawer-action-btn"
                title="表示更新"
                aria-label="表示更新"
                onClick={() => {
                  void controller.refreshThinkList();
                  void controller.refreshHtmlFileList();
                  setShowMenuDrawer(false);
                }}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polyline points="23 4 23 10 17 10" />
                  <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
                </svg>
                <span>表示更新</span>
              </button>
            </div>

            <div className="pscc-list-drawer-section" data-drawer-section="filter-select">
              <div className="pscc-list-drawer-section-title">フィルター選択</div>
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

            <div className="pscc-list-drawer-section" data-drawer-section="columns-sort">
              <div className="pscc-list-drawer-section-title">表示項目とソート（ドラッグで順序変更）</div>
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
          </div>
        </div>
      )}

      {/* ── Filter Panel (Title + History, Created Date/Range, Updated Date/Range, Content, Types) ── */}
      <div className="pscc-filter-box">
        {listState.visibleFields.title && (
          <div
            className={`pscc-filter-row${dragFieldOver === 'title' ? ' drop-hover' : ''}`}
            {...makeFilterDropProps('title')}
          >
            <span className="pscc-filter-label" title="タイトル・キーワード絞り込み">
              標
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
              記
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
              const tipSide =
                idx <= 1 ? 'top-start' : idx >= ALL_CONTENT_TYPES.length - 2 ? 'top-end' : undefined;
              return (
                <button
                  key={type}
                  type="button"
                  className={`pscc-type-btn${active ? ' active' : ''}${iconFocused ? ' icon-focused' : ''}`}
                  aria-pressed={active}
                  aria-label={meta.label}
                  data-tip={meta.label}
                  data-tip-side={tipSide}
                  onClick={() => controller.toggleListContentType(panel, type)}
                >
                  {meta.short}
                </button>
              );
            })}
            <button
              type="button"
              className={`pscc-type-btn all${allTypesSelected ? ' active' : ''}`}
              aria-label={allTypesSelected ? '全種別をクリア' : '全種別を選択'}
              data-tip={allTypesSelected ? '全種別をクリア' : '全種別を選択'}
              data-tip-side="top-end"
              onClick={() => controller.setAllListContentTypes(panel, !allTypesSelected)}
            >
              {allTypesSelected ? '×' : '全'}
            </button>
          </div>
        )}
      </div>

      {/* ── ThoughtsList (Virtualized when large, SSR-safe) ── */}
      <ul
        ref={listRef}
        className="pscc-list"
        role="listbox"
        aria-label={`${panel} Think一覧`}
        tabIndex={-1}
        onScroll={useVirtual ? (e) => setScrollTop(e.currentTarget.scrollTop) : undefined}
      >
        {topSpacerPx > 0 && <li aria-hidden="true" style={{ height: topSpacerPx, listStyle: 'none' }} />}
        {visibleSlice.map((item, localIdx) => {
          const idx = startIdx + localIdx;
          const treeRow = listState.treeRows?.[idx] ?? null;
          const isOpenInFocused = snap.focusedPane?.thinkid === item.thinkid;
          const isInWorking = openSet.has(item.thinkid);
          const isCursor = listState.cursorPosId === item.thinkid;
          const isChecked = checkedSet.has(item.thinkid);
          const isSeedsIncluded = seedsIncludedSet.has(item.thinkid);
          const isSeedsRefOnly =
            panel === 'Seeds' &&
            seedsRefSet.has(item.thinkid) &&
            !seedsTargetSet.has(item.thinkid);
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
        {bottomSpacerPx > 0 && <li aria-hidden="true" style={{ height: bottomSpacerPx, listStyle: 'none' }} />}
        {listState.filteredThinks.length === 0 && (
          <li className="pscc-empty">
            {snap.isLoadingThinks
              ? 'Think一覧を読み込み中…'
              : panel === 'Seeds' && (!listState.projectId || listState.projectId === 'none')
                ? 'Seedsにprojectがロードされていません。projectをドロップするか「プロジェクト」タブで作成/選択してください。'
                : '該当するThinkがありません。'}
          </li>
        )}
      </ul>
    </div>
  );
});
