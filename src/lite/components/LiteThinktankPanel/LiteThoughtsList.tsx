/**
 * LiteThoughtsList.tsx
 * Think 一覧。本体の ThoughtsList と同じクラス名・行の高さ・仮想スクロールで、
 * 列の並べ替えや複数選択などは持たない。行はクリックで開き、ドラッグでエディタへ落とせる。
 */
import { useEffect, useRef } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Bot, File, FileCode, FileText, Link, MessagesSquare, ScrollText, Table, Target } from 'lucide-react';
import { toLocalStamp } from '../../../utils/localDateTime';
import { THINK_DRAG_TYPE } from '../../../utils/thinkDrag';
import { displayTitle, type LiteThinkMeta } from '../../models/LiteVault';
import '../../../components/ThinktankPanel/ThoughtsList.css';

const ROW_HEIGHT = 36;

function CategoryIcon({ category }: { category: string }) {
  switch (category) {
    case 'bundle':
    case 'project': return <Target size={13} className="thoughts-list__icon" />;
    case 'skill': return <ScrollText size={13} className="thoughts-list__icon" />;
    case 'memo': return <FileText size={13} className="thoughts-list__icon" />;
    case 'aiview': return <Bot size={13} className="thoughts-list__icon" />;
    case 'chat': return <MessagesSquare size={13} className="thoughts-list__icon" />;
    case 'links': return <Link size={13} className="thoughts-list__icon" />;
    case 'table': return <Table size={13} className="thoughts-list__icon" />;
    case 'html': return <FileCode size={13} className="thoughts-list__icon" />;
    default: return <File size={13} className="thoughts-list__icon" />;
  }
}

interface Props {
  items: readonly LiteThinkMeta[];
  openId: string | null;
  onOpen(id: string): void;
}

export function LiteThoughtsList({ items, openId, onOpen }: Props) {
  const parentRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 10,
  });

  // 開いている Think が一覧の外に隠れていたら見える位置へ送る
  useEffect(() => {
    const idx = openId ? items.findIndex((m) => m.id === openId) : -1;
    if (idx >= 0) virtualizer.scrollToIndex(idx, { align: 'auto' });
  }, [openId, items, virtualizer]);

  if (items.length === 0) {
    return <div className="thoughts-list thoughts-list--empty">Think がありません</div>;
  }

  return (
    <div className="thoughts-list" ref={parentRef}>
      <div style={{ height: virtualizer.getTotalSize(), position: 'relative' }}>
        {virtualizer.getVirtualItems().map((vItem) => {
          const meta = items[vItem.index];
          const isOpen = meta.id === openId;
          return (
            <div
              key={meta.id}
              draggable
              onDragStart={(e) => {
                // 'copy' だけだと Alt を押したドロップを受けない環境があるので 'link' も許す（本体の beginThinkDrag と同じ）
                e.dataTransfer.effectAllowed = 'copyLink';
                e.dataTransfer.setData(THINK_DRAG_TYPE, meta.id);
              }}
              className={['thoughts-list__row', isOpen ? 'thoughts-list__row--working thoughts-list__row--working-focused' : ''].join(' ')}
              style={{ position: 'absolute', top: vItem.start, left: 0, right: 0, height: ROW_HEIGHT }}
              onClick={() => onOpen(meta.id)}
              data-think-id={meta.id}
            >
              <CategoryIcon category={meta.category} />
              <span className="thoughts-list__title-block" data-tip={displayTitle(meta)} data-tip-side="left">
                <span className="thoughts-list__title">{displayTitle(meta)}</span>
                <span className="thoughts-list__id-sub">
                  <span>{meta.id}</span>
                  <span>{` ↑${toLocalStamp(meta.updatedAt)}`}</span>
                </span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
