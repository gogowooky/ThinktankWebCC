import React, { useEffect, useRef, useState } from 'react';
import type { CollapsiblePanelId } from '../../app/panelLayout.ts';

export type PanelSide = 'left' | 'right';

export interface VerticalTabItem {
  readonly mode: string;
  readonly label: string;
  readonly id: string;
  readonly icon: React.ReactNode;
  readonly disabled?: boolean;
  readonly dividerBefore?: boolean;
}

interface VerticalTabBarProps {
  panelId: 'thinktank' | 'seeds' | 'working' | 'harvest';
  side: PanelSide;
  isOpen: boolean;
  activeMode: string;
  tabs: readonly VerticalTabItem[];
  onToggle: () => void;
  onStepToggle?: (isCurrentlyOpen: boolean) => void;
  onSelectMode: (mode: string) => void;
  bottomLabel?: string;
  isFocused?: boolean;
}

export const VerticalTabBar = React.memo(function VerticalTabBar({
  panelId,
  side,
  isOpen,
  activeMode,
  tabs,
  onToggle,
  onStepToggle,
  onSelectMode,
  bottomLabel,
  isFocused = false,
}: VerticalTabBarProps) {
  // left  tab-bar: closed -> right arrow (open), open -> left arrow (close)
  // right tab-bar: closed -> left arrow (open), open -> right arrow (close)
  const showChevronRight = (side === 'left' && !isOpen) || (side === 'right' && isOpen);

  const handleToggleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (e.shiftKey && onStepToggle) {
      e.preventDefault();
      e.stopPropagation();
      onStepToggle(isOpen);
      return;
    }
    onToggle();
  };

  return (
    <div
      className={`pscc-vtab pscc-vtab--${panelId}${isFocused ? ' focused' : ''}`}
      data-vtab-panel={panelId}
      data-side={side}
    >
      <button
        type="button"
        className="pscc-vtab-toggle"
        onClick={handleToggleClick}
        data-tip={isOpen ? '閉じる (Shift: 段階)' : '開く (Shift: 段階)'}
        title={
          isOpen
            ? 'エリアを閉じる（Shift+クリック: 段階的に閉じる）'
            : 'エリアを開く（Shift+クリック: 段階的に開く）'
        }
        aria-label={isOpen ? `${panelId}エリアを閉じる` : `${panelId}エリアを開く`}
        aria-expanded={isOpen}
      >
        {showChevronRight ? (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
            <polyline points="9 18 15 12 9 6" />
          </svg>
        ) : (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        )}
      </button>

      <div className="pscc-vtab-buttons" role="tablist" aria-orientation="vertical">
        {tabs.map((tab) => {
          const isActive = isOpen && activeMode === tab.mode;
          return (
            <React.Fragment key={tab.mode}>
              {tab.dividerBefore && <div className="pscc-vtab-divider" />}
              <button
                type="button"
                id={tab.id}
                role="tab"
                aria-selected={isActive}
                aria-label={tab.label}
                disabled={tab.disabled}
                className={`pscc-vtab-btn${isActive ? ' active' : ''}`}
                data-tip={tab.label}
                title={tab.label}
                onClick={() => {
                  if (!tab.disabled) onSelectMode(tab.mode);
                }}
              >
                {tab.icon}
              </button>
            </React.Fragment>
          );
        })}
      </div>

      <div className="pscc-vtab-spacer" />

      {bottomLabel && (
        <div className="pscc-vtab-label-wrap" title={bottomLabel}>
          <span className="pscc-vtab-label">{bottomLabel}</span>
        </div>
      )}
    </div>
  );
});

interface PanelAreaProps {
  panelId: 'thinktank' | 'seeds' | 'working' | 'harvest';
  isOpen: boolean;
  width: number;
  isDragging?: boolean;
  children: React.ReactNode;
}

export function PanelArea({ panelId, isOpen, width, isDragging = false, children }: PanelAreaProps) {
  const areaRef = useRef<HTMLDivElement | null>(null);

  // Set DOM `inert` on closed PanelArea so keyboard focus can never enter or stay inside a closed panel.
  useEffect(() => {
    const el = areaRef.current as (HTMLDivElement & { inert?: boolean }) | null;
    if (!el) return;
    el.inert = !isOpen;
  }, [isOpen]);

  return (
    <div
      ref={areaRef}
      className={`pscc-panel-area pscc-panel-area--${panelId}${isOpen ? '' : ' closed'}${isDragging ? ' dragging' : ''}`}
      style={{ width: isOpen ? width : 0 }}
      aria-hidden={!isOpen}
    >
      <div className="pscc-panel-area-inner" style={{ width }}>
        {children}
      </div>
    </div>
  );
}

interface PanelSplitterProps {
  panel: CollapsiblePanelId;
  side: PanelSide;
  currentWidth: number;
  onDragStateChange: (dragging: boolean) => void;
  onResize: (panel: CollapsiblePanelId, nextWidth: number) => void;
}

export function PanelSplitter({
  panel,
  side,
  currentWidth,
  onDragStateChange,
  onResize,
}: PanelSplitterProps) {
  const [dragging, setDragging] = useState(false);

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = currentWidth;
    setDragging(true);
    onDragStateChange(true);

    const onMove = (ev: MouseEvent) => {
      const dx = ev.clientX - startX;
      // Right-anchored panel (Harvest) expands to the left -> invert dx
      const delta = side === 'right' ? -dx : dx;
      onResize(panel, startWidth + delta);
    };

    const onUp = () => {
      setDragging(false);
      onDragStateChange(false);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  return (
    <div
      className={`pscc-panel-splitter pscc-panel-splitter--${panel.toLowerCase()}${dragging ? ' dragging' : ''}`}
      role="separator"
      aria-orientation="vertical"
      aria-label={`${panel}パネルの幅を調整`}
      title="ドラッグしてパネル幅を調整"
      onMouseDown={handleMouseDown}
    />
  );
}

/* ── Minimal inline SVG icons matching original ThinktankWebCC tab icons ── */

export const IconList = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <polyline points="14 2 14 8 20 8" />
    <line x1="8" y1="13" x2="16" y2="13" />
    <line x1="8" y1="17" x2="14" y2="17" />
  </svg>
);

export const IconProject = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="5" />
    <circle cx="12" cy="12" r="1.5" fill="currentColor" />
  </svg>
);

export const IconAiView = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
    <rect x="5" y="5" width="14" height="14" rx="2" />
    <path d="M9 9h6v6H9z" />
    <path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3" />
  </svg>
);

export const IconAiChat = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    <circle cx="9" cy="10" r="1" fill="currentColor" />
    <circle cx="15" cy="10" r="1" fill="currentColor" />
  </svg>
);

export const IconSettings = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </svg>
);

export const IconPanes = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
    <rect x="3" y="3" width="18" height="18" rx="2" />
    <line x1="9" y1="3" x2="9" y2="21" />
    <line x1="9" y1="12" x2="21" y2="12" />
  </svg>
);

export const IconEditor = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
  </svg>
);

export const IconChat = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
    <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
  </svg>
);

export const IconSkill = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
    <path d="M8 21h12a2 2 0 0 0 2-2v-2H10v2a2 2 0 1 1-4 0V5a2 2 0 1 0-4 0v3h4" />
    <path d="M19 17V5a2 2 0 0 0-2-2H4" />
  </svg>
);

export const IconMarkdown = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
    <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
    <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
  </svg>
);

export const IconTable = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
    <rect x="3" y="3" width="18" height="18" rx="2" />
    <line x1="3" y1="9" x2="21" y2="9" />
    <line x1="3" y1="15" x2="21" y2="15" />
    <line x1="9" y1="3" x2="9" y2="21" />
  </svg>
);

export const IconHtml = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
    <polyline points="16 18 22 12 16 6" />
    <polyline points="8 6 2 12 8 18" />
  </svg>
);
