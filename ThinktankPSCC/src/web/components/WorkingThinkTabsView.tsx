import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { PsccController, PsccSnapshot, WorkingThinkTabItem } from '../../app/psccController.ts';
import {
  ALL_CONTENT_TYPES,
  DEFAULT_LIST_COLUMNS,
  formatThinkColumnValue,
  sortThinkItems,
  THINK_DRAG_MIME,
  type ListColumnConfig,
  type SortDir,
  type SortField,
  type ThinkColumnDisplayItem,
} from '../../app/thinkListUtils.ts';
import { IconCloseX, PaneContentTypeIcon } from './PanelChrome.tsx';

const TYPE_CREATE_LABELS: Readonly<Record<string, string>> = {
  memo: 'メモ',
  aiview: 'AIWork',
  project: 'Project',
  table: 'テーブル',
  links: 'リンク',
  chat: 'チャット',
  page: 'ページ',
  html: 'ページ',
  skill: 'Skill',
};

export interface WorkingThinkTabsViewProps {
  snap: PsccSnapshot;
  controller: PsccController;
  onFocusArea?: () => void;
}

/**
 * Vertical tab list inside `Working>Think一覧` (WorkingSettingPanel.Mode.Name === 'Filter').
 * Includes a horizontal MenuBar (各種設定 drawer + 新規作成 type menu), customizable
 * display columns / sort order, and outside-project styling aligned with Pane headers.
 */
export function WorkingThinkTabsView({
  snap,
  controller,
  onFocusArea,
}: WorkingThinkTabsViewProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const [showSettingsDrawer, setShowSettingsDrawer] = useState(false);
  const [showCreateMenu, setShowCreateMenu] = useState(false);
  const [columns, setColumns] = useState<ListColumnConfig[]>(() => [...DEFAULT_LIST_COLUMNS]);
  const [sortField, setSortField] = useState<SortField>('None');
  const [sortOrder, setSortOrder] = useState<SortDir>('desc');
  const [colDragIdx, setColDragIdx] = useState<number | null>(null);
  const [colDropIdx, setColDropIdx] = useState<number | null>(null);
  const [drawerPos, setDrawerPos] = useState<{ left: number; top: number; maxHeight: number; maxWidth: number } | null>(null);

  useEffect(() => {
    if (!showSettingsDrawer) {
      setDrawerPos(null);
      return;
    }
    const updatePos = () => {
      const el = rootRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const left = Math.round(rect.right) + 4;
      const top = Math.round(rect.top);
      const maxHeight = Math.max(160, window.innerHeight - top - 8);
      const maxWidth = Math.max(200, window.innerWidth - left - 12);
      setDrawerPos({ left, top, maxHeight, maxWidth });
    };
    updatePos();
    window.addEventListener('resize', updatePos);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updatePos) : null;
    if (ro && rootRef.current) ro.observe(rootRef.current);
    return () => {
      window.removeEventListener('resize', updatePos);
      ro?.disconnect();
    };
  }, [showSettingsDrawer]);

  const cursorId = snap.workingTabCursorId;
  const paneIndexById = useMemo(
    () => new Map(snap.panes.map((p) => [p.id, p.index])),
    [snap.panes],
  );
  const showPaneBadges = snap.panes.length > 1;
  const seedsIncludedSet = useMemo(() => new Set(snap.seedsIncludedIds), [snap.seedsIncludedIds]);
  const seedsProjectId = snap.panelLists.Seeds.projectId;

  const thinkById = useMemo(
    () => new Map(snap.thinks.map((t) => [t.thinkid, t])),
    [snap.thinks],
  );

  const visibleColumns = useMemo(
    () => columns.filter((c) => c.visible && c.field !== 'Bundle'),
    [columns],
  );
  const primaryCol = visibleColumns[0] ?? null;
  const secondaryCols = useMemo(() => visibleColumns.slice(1), [visibleColumns]);

  const enrichedTabs = useMemo(() => {
    const entries = snap.workingTabs.map((tab) => {
      const meta = thinkById.get(tab.thinkid);
      const displayItem: ThinkColumnDisplayItem = {
        thinkid: tab.thinkid,
        title: tab.title || meta?.title || '（無題）',
        category: tab.category || meta?.category || 'memo',
        keywords: meta?.keywords ?? '',
        relatedIds: meta?.relatedIds ?? '',
        createdAt: meta?.createdAt ?? '',
        updatedAt: meta?.updatedAt ?? '',
      };
      return { tab, displayItem };
    });
    if (sortField === 'None') return entries;
    const sortedItems = sortThinkItems(
      entries.map((e) => ({ ...e.displayItem, _entry: e })),
      sortField,
      sortOrder,
    );
    return sortedItems.map((s) => s._entry);
  }, [snap.workingTabs, thinkById, sortField, sortOrder]);

  const tabs = useMemo(() => enrichedTabs.map((e) => e.tab), [enrichedTabs]);

  const handleToggleColumn = (field: ListColumnConfig['field']) => {
    setColumns((prev) => prev.map((c) => (c.field === field ? { ...c, visible: !c.visible } : c)));
  };

  const handleToggleSort = (field: ListColumnConfig['field'], dir: SortDir) => {
    if (sortField === field && sortOrder === dir) {
      setSortField('None');
    } else {
      setSortField(field);
      setSortOrder(dir);
    }
  };

  const handleReorderColumn = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx) return;
    setColumns((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const focusTabDom = (thinkid: string) => {
    const btn = listRef.current?.querySelector<HTMLElement>(
      `[data-working-tab-btn="${CSS.escape(thinkid)}"]`,
    );
    btn?.focus({ preventScroll: true });
  };

  const handleTabKeyDown = (e: React.KeyboardEvent, tab: WorkingThinkTabItem, index: number) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = tabs[(index + 1) % tabs.length];
      if (next) {
        controller.moveWorkingTabCursor('next');
        void controller.activateWorkingTab(next.thinkid);
        focusTabDom(next.thinkid);
      }
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prev = tabs[(index - 1 + tabs.length) % tabs.length];
      if (prev) {
        controller.moveWorkingTabCursor('prev');
        void controller.activateWorkingTab(prev.thinkid);
        focusTabDom(prev.thinkid);
      }
      return;
    }
    if (e.key === 'Home' && tabs.length > 0) {
      e.preventDefault();
      const first = tabs[0];
      void controller.activateWorkingTab(first.thinkid);
      focusTabDom(first.thinkid);
      return;
    }
    if (e.key === 'End' && tabs.length > 0) {
      e.preventDefault();
      const last = tabs[tabs.length - 1];
      void controller.activateWorkingTab(last.thinkid);
      focusTabDom(last.thinkid);
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      void controller.activateWorkingTab(tab.thinkid);
      return;
    }
    if (e.key === 'Delete') {
      e.preventDefault();
      void controller.closeWorkingTab(tab.thinkid);
    }
  };

  const canCreate = Boolean(snap.vault && !snap.vault.isReadOnly);

  return (
    <div
      ref={rootRef}
      className="pscc-working-tabs"
      data-working-tabs="true"
      onMouseDown={() => onFocusArea?.()}
    >
      {/* ── Horizontal MenuBar (各種設定 + 新規作成) ── */}
      <div className="pscc-menu-ribbon" role="toolbar" aria-label="Working Think一覧リボン">
        <button
          type="button"
          className={`pscc-ribbon-btn${showSettingsDrawer ? ' active' : ''}`}
          data-tip="各種設定"
          aria-label="各種設定"
          aria-expanded={showSettingsDrawer}
          data-working-settings-drawer-toggle="true"
          onClick={() => {
            setShowCreateMenu(false);
            setShowSettingsDrawer((v) => !v);
          }}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 17v4" />
            <path d="m14.305 7.53.923-.382" />
            <path d="m15.228 4.852-.923-.383" />
            <path d="m16.852 3.228-.383-.924" />
            <path d="m16.852 8.772-.383.923" />
            <path d="m19.148 3.228.383-.924" />
            <path d="m19.53 9.696-.382-.924" />
            <path d="m20.772 4.852.924-.383" />
            <path d="m20.772 7.148.924.383" />
            <path d="M22 13v2a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7" />
            <path d="M8 21h8" />
            <circle cx="18" cy="6" r="3" />
          </svg>
        </button>

        <div className="pscc-working-tabs-add-wrap">
          <button
            type="button"
            className={`pscc-ribbon-btn${showCreateMenu ? ' active' : ''}`}
            disabled={!canCreate}
            data-tip="新規作成"
            aria-label="新規作成"
            aria-haspopup="menu"
            aria-expanded={showCreateMenu}
            data-working-create-trigger="true"
            onClick={() => {
              setShowSettingsDrawer(false);
              setShowCreateMenu((v) => !v);
            }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect width="18" height="18" x="3" y="3" rx="2" />
              <path d="M8 12h8" />
              <path d="M12 8v8" />
            </svg>
          </button>

          {showCreateMenu && (
            <>
              <div
                className="pscc-dialog-backdrop pscc-list-drawer-backdrop"
                onClick={() => setShowCreateMenu(false)}
              />
              <div
                className="pscc-working-create-menu"
                role="menu"
                aria-label="新規作成する種別を選択"
                data-working-create-menu="true"
              >
                {ALL_CONTENT_TYPES.map((type) => {
                  const label = TYPE_CREATE_LABELS[type] ?? type;
                  return (
                    <button
                      key={type}
                      type="button"
                      role="menuitem"
                      className="pscc-working-create-menu-item"
                      data-create-think-type={type}
                      disabled={!canCreate}
                      onClick={() => {
                        setShowCreateMenu(false);
                        void controller.createNewThink(undefined, { category: type });
                      }}
                    >
                      <PaneContentTypeIcon contentType={type} size={13} />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        <span className="pscc-ribbon-spacer" />
        <span className="pscc-ribbon-count" data-tip="開いているThink件数">
          {tabs.length}
        </span>
      </div>

      {/* ── Settings Drawer (表示項目とソートのみ) ── */}
      {showSettingsDrawer && (
        <>
          <div
            className="pscc-dialog-backdrop pscc-list-drawer-backdrop"
            onClick={() => setShowSettingsDrawer(false)}
          />
          <div
            className="pscc-list-drawer"
            role="dialog"
            aria-label="Working Think一覧 各種設定"
            data-working-settings-drawer="true"
            data-drawer-anchor="panel-right"
            style={
              drawerPos
                ? {
                    left: drawerPos.left,
                    top: drawerPos.top,
                    maxHeight: drawerPos.maxHeight,
                    maxWidth: drawerPos.maxWidth,
                  }
                : undefined
            }
          >
            <div className="pscc-inline-dialog-header">
              <span>Working&gt;Think一覧 各種設定</span>
              <button
                type="button"
                className="pscc-btn mini"
                aria-label="各種設定を閉じる"
                onClick={() => setShowSettingsDrawer(false)}
              >
                閉じる
              </button>
            </div>
            <div className="pscc-list-drawer-body">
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
                    {columns
                      .map((col, idx) => ({ col, idx }))
                      .filter(({ col }) => col.field !== 'Bundle')
                      .map(({ col, idx }) => (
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
                              checked={sortField === col.field && sortOrder === 'asc'}
                              aria-label={`${col.label}の昇順`}
                              onChange={() => handleToggleSort(col.field, 'asc')}
                            />
                          </td>
                          <td>
                            <input
                              type="checkbox"
                              checked={sortField === col.field && sortOrder === 'desc'}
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
        </>
      )}

      {enrichedTabs.length > 0 && (
        <div
          ref={listRef}
          className="pscc-working-tabs-list"
          role="tablist"
          aria-orientation="vertical"
          aria-label="開いているThink一覧"
        >
          {enrichedTabs.map(({ tab, displayItem }, idx) => {
            const isCursor = cursorId === tab.thinkid;
            const isPrimary = tab.isActive || (!tabs.some((t) => t.isActive) && idx === 0);
            const paneNums = tab.openPaneIds
              .map((pid) => paneIndexById.get(pid))
              .filter((n): n is number => typeof n === 'number');
            const isOutsideBundle =
              Boolean(seedsProjectId && seedsProjectId !== 'none') &&
              tab.thinkid !== seedsProjectId &&
              !seedsIncludedSet.has(tab.thinkid);

            const primaryText = primaryCol
              ? formatThinkColumnValue(primaryCol.field, displayItem, true, snap.bundleNames)
              : displayItem.title;
            const secondaryText = secondaryCols
              .map((col) => formatThinkColumnValue(col.field, displayItem, false, snap.bundleNames))
              .filter(Boolean)
              .join(' · ');

            return (
              <div
                key={tab.thinkid}
                className={`pscc-working-tab${tab.isActive ? ' active' : ''}${isCursor ? ' cursor' : ''}${isOutsideBundle ? ' outside-bundle' : ''}`}
                data-think-id={tab.thinkid}
                data-active={tab.isActive ? 'true' : 'false'}
                data-cursor={isCursor ? 'true' : 'false'}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.effectAllowed = 'copy';
                  e.dataTransfer.setData(THINK_DRAG_MIME, tab.thinkid);
                  e.dataTransfer.setData('text/plain', tab.thinkid);
                }}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab.isActive}
                  tabIndex={isPrimary ? 0 : -1}
                  data-focus-primary={isPrimary ? 'true' : undefined}
                  data-working-tab-btn={tab.thinkid}
                  className="pscc-working-tab-main"
                  data-tip={`${tab.title} (${tab.thinkid})`}
                  onClick={() => void controller.activateWorkingTab(tab.thinkid)}
                  onKeyDown={(e) => handleTabKeyDown(e, tab, idx)}
                >
                  <span className="pscc-working-tab-icon">
                    <PaneContentTypeIcon contentType={tab.category} size={13} />
                  </span>
                  {tab.dirty && (
                    <span className="pscc-working-tab-dirty" aria-label="未保存の変更があります">
                      ●
                    </span>
                  )}
                  <span className="pscc-working-tab-text-col">
                    {primaryCol && (
                      <span className="pscc-working-tab-title">{primaryText || '（無題）'}</span>
                    )}
                    {secondaryText && (
                      <span className="pscc-working-tab-meta">{secondaryText}</span>
                    )}
                  </span>
                  {showPaneBadges && paneNums.length > 0 && (
                    <span
                      className="pscc-working-tab-pane-badge"
                      data-tip={`表示中のペイン: ${paneNums.map((n) => `#${n}`).join(', ')}`}
                    >
                      {paneNums.map((n) => `#${n}`).join(',')}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  className="pscc-working-tab-close"
                  data-working-tab-close={tab.thinkid}
                  aria-label={`${tab.title || tab.thinkid} のタブを閉じる`}
                  data-tip="タブを閉じる"
                  onClick={(e) => {
                    e.stopPropagation();
                    void controller.closeWorkingTab(tab.thinkid);
                  }}
                >
                  <IconCloseX size={11} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
