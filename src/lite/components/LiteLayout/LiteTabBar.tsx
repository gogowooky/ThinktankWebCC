/**
 * LiteTabBar.tsx
 * パネルの縦型タブバー。本体の VerticalTabBar と同じ見た目（同じ CSS）で、
 * 本体の Action（Shift+クリックの段階開閉）に依存しないようにしたもの。
 */
import type { ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import '../../../components/Layout/VerticalTabBar.css';
import '../../../components/ThinktankPanel/ThinktankTabBar.css';

interface Props {
  panelId: 'thinktank' | 'working' | 'seeds' | 'harvest';
  isOpen?: boolean;
  onToggle?: (step: boolean) => void;
  children?: ReactNode;
  bottomLabel?: string;
}

export function LiteTabBar({ panelId, isOpen, onToggle, children, bottomLabel }: Props) {
  const right = panelId === 'harvest';
  return (
    <div className={`vertical-tab-bar vertical-tab-bar--${panelId}`} data-panel={panelId} data-side={right ? 'right' : 'left'}>
      {onToggle && (
        <button
          className="vertical-tab-bar__toggle"
          onClick={e => onToggle(e.shiftKey)}
          data-tip={isOpen ? 'エリアを閉じる（Shift+クリックで段階的に閉じる）' : 'エリアを開く'}
          aria-expanded={isOpen}
          aria-label={isOpen ? 'エリアを閉じる' : 'エリアを開く'}
        >
          {isOpen !== right ? <ChevronLeft size={14} /> : <ChevronRight size={14} />}
        </button>
      )}
      {children && <div className="vertical-tab-bar__buttons">{children}</div>}
      <div className="vertical-tab-bar__spacer" />
      {bottomLabel && (
        <div className="vertical-tab-bar__label-wrap" data-tip={bottomLabel} data-tip-side="right">
          <span className="vertical-tab-bar__label">{bottomLabel}</span>
        </div>
      )}
    </div>
  );
}

export function LiteTabButton({ active, tip, label, onClick, children, disabled }: {
  active?: boolean; tip: string; label: string; onClick: () => void; children: ReactNode; disabled?: boolean;
}) {
  return (
    <button
      className={`tab-icon-btn${active ? ' tab-icon-btn--active' : ''}`}
      data-tip={tip}
      aria-pressed={active}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  );
}
