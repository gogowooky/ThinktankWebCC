import React, { useRef } from 'react';
import type { PsccController, PsccSnapshot, WorkingThinkTabItem } from '../../app/psccController.ts';
import { THINK_DRAG_MIME } from '../../app/thinkListUtils.ts';
import { IconCloseX, PaneContentTypeIcon } from './PanelChrome.tsx';

export interface WorkingThinkTabsViewProps {
  snap: PsccSnapshot;
  controller: PsccController;
  onFocusArea?: () => void;
}

/**
 * Vertical tab list inside `Working>Think一覧` (WorkingSettingPanel.Mode.Name === 'Filter').
 * Replaces the legacy horizontal tab strip at the top of the Working area with the exact
 * same usage: click to switch/focus, dirty `●` indicator, `×` close with unsaved guard,
 * drag-to-pane support, and vertical keyboard navigation (Up/Down/Enter/Delete).
 */
export function WorkingThinkTabsView({
  snap,
  controller,
  onFocusArea,
}: WorkingThinkTabsViewProps) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const tabs = snap.workingTabs;
  const cursorId = snap.workingTabCursorId;

  const paneIndexById = new Map(snap.panes.map((p) => [p.id, p.index]));
  const showPaneBadges = snap.panes.length > 1;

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

  return (
    <div
      className="pscc-working-tabs"
      data-working-tabs="true"
      onMouseDown={() => onFocusArea?.()}
    >
      <div className="pscc-working-tabs-toolbar">
        <span className="pscc-working-tabs-count">開いているThink ({tabs.length})</span>
        <button
          type="button"
          className="pscc-working-tabs-add"
          disabled={!snap.vault || snap.vault.isReadOnly}
          title="新規Thinkを作成"
          aria-label="新規Thinkを作成"
          onClick={() => controller.executeExpression('WorkingPanel.Pane.HistoryAct action=addNew')}
        >
          ＋ 新規
        </button>
      </div>

      {tabs.length === 0 ? (
        <div className="pscc-working-tabs-empty" tabIndex={-1} data-focus-primary="true">
          <p>開いているThinkはありません。</p>
          <p className="pscc-working-tabs-hint">
            左のThink一覧から選択するか「＋ 新規」で作成できます。
          </p>
        </div>
      ) : (
        <div
          ref={listRef}
          className="pscc-working-tabs-list"
          role="tablist"
          aria-orientation="vertical"
          aria-label="開いているThink一覧"
        >
          {tabs.map((tab, idx) => {
            const isCursor = cursorId === tab.thinkid;
            const isPrimary = tab.isActive || (!tabs.some((t) => t.isActive) && idx === 0);
            const paneNums = tab.openPaneIds
              .map((pid) => paneIndexById.get(pid))
              .filter((n): n is number => typeof n === 'number');

            return (
              <div
                key={tab.thinkid}
                className={`pscc-working-tab${tab.isActive ? ' active' : ''}${isCursor ? ' cursor' : ''}`}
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
                  title={`${tab.title} (${tab.thinkid})`}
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
                  <span className="pscc-working-tab-title">{tab.title || '（無題）'}</span>
                  {showPaneBadges && paneNums.length > 0 && (
                    <span
                      className="pscc-working-tab-pane-badge"
                      title={`表示中のペイン: ${paneNums.map((n) => `#${n}`).join(', ')}`}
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
                  title="タブを閉じる"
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
