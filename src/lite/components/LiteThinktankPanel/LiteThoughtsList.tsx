/**
 * LiteThoughtsList.tsx
 * Think 一覧。本体の ThoughtsList と同じクラス名・行の高さ・仮想スクロールで、
 * 表示行にだけ列とチェック欄を作る。行はクリックで開き、ドラッグでエディタへ落とせる。
 */
import { memo, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Bot, File, FileCode, FileText, Link, MessagesSquare, ScrollText, Table, Target } from 'lucide-react';
import { toLocalDate, toLocalStamp } from '../../../utils/localDateTime';
import { beginThinkDrag, endThinkDrag } from '../../../utils/thinkDrag';
import { displayTitle, type LiteThinkMeta } from '../../models/LiteVault';
import '../../../components/ThinktankPanel/ThoughtsList.css';

const ROW_HEIGHT = 36;

const CategoryIcon = memo(function CategoryIcon({ category }: { category: string }) {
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
});

interface Props {
  items: readonly LiteThinkMeta[];
  openId: string | null;
  onOpen(id: string): void;
  singleClick: boolean;
  fields: string[];
  checked: Set<string>;
  onCheck(rows: readonly LiteThinkMeta[], value: boolean): void;
  onMessage(text: string): void;
}

const Cells = memo(function Cells({ meta, fields }: { meta: LiteThinkMeta; fields: string[] }) {
  const hasTitle = fields.includes('Name');
  const dates = fields.filter(f => f === 'ID' || f === 'UpdatedAt');
  return <>{fields.map(f => {
    if (f === 'Name') return (
      <span key={f} className="thoughts-list__title-block" data-tip={displayTitle(meta)} data-tip-side="left">
        <span className="thoughts-list__title">{displayTitle(meta)}</span>
        {!!dates.length && <span className="thoughts-list__id-sub">
          {dates.map(d => <span key={d}>{d === 'ID' ? meta.id : ' ↑' + toLocalStamp(meta.updatedAt)}</span>)}
        </span>}
      </span>
    );
    if (f === 'ID' || f === 'UpdatedAt') return hasTitle ? null :
      <span key={f} className="thoughts-list__date">{f === 'ID' ? meta.id : toLocalDate(meta.updatedAt)}</span>;
    const type = f === 'ContentType';
    const text = type ? meta.category : meta.keywords;
    return <span key={f} className={'thoughts-list__cell thoughts-list__cell--' + (type ? 'sm' : 'md')} title={text}>{text}</span>;
  })}</>;
});

export const LiteThoughtsList = memo(function LiteThoughtsList({ items: latest, openId, onOpen, checked, onCheck, fields, singleClick, onMessage }: Props) {
  const parentRef = useRef<HTMLDivElement>(null);
  // 押下で Monaco がフォーカスを失うと保存・再ソートが走る。クリック完了まで押した行を動かさない。
  const [pressed, setPressed] = useState<readonly LiteThinkMeta[] | null>(null);
  const items = pressed ?? latest;
  useEffect(() => {
    if (!pressed) return;
    let timer: ReturnType<typeof setTimeout>;
    const release = () => { timer = setTimeout(() => setPressed(null), 0); };
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    window.addEventListener('blur', release);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
      window.removeEventListener('blur', release);
    };
  }, [pressed]);
  const [cursor, setCursor] = useState<string | null>(openId);
  const [menu, setMenu] = useState<{ item: LiteThinkMeta; x: number; y: number } | null>(null);
  const virtualizer = useVirtualizer({
    count: items.length, getScrollElement: () => parentRef.current, estimateSize: () => ROW_HEIGHT, overscan: 10,
  });
  useEffect(() => {
    const idx = openId ? items.findIndex(m => m.id === openId) : -1;
    if (idx >= 0) {
      virtualizer.scrollToIndex(idx, { align: 'auto' });
    }
  }, [openId, items, virtualizer]);
  useEffect(() => { setCursor(openId); }, [openId]);

  const check = (index: number, range: boolean) => {
    const anchor = range ? items.findIndex(m => m.id === cursor) : -1;
    const item = items[index];
    onCheck(anchor < 0 ? [item] : items.slice(Math.min(index, anchor), Math.max(index, anchor) + 1), !checked.has(item.id));
    setCursor(item.id);
  };
  const context = (item: LiteThinkMeta, x: number, y: number) => {
    setCursor(item.id);
    setMenu({ item, x: Math.max(0, Math.min(x, innerWidth - 200)), y: Math.max(0, Math.min(y, innerHeight - 192)) });
  };
  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); onMessage('コピーしました'); }
    catch { onMessage('クリップボードにコピーできませんでした'); }
  };
  if (!items.length) return <div className="thoughts-list thoughts-list--empty">Think がありません</div>;
  return (
    <div className="thoughts-list" ref={parentRef} tabIndex={0} aria-label="Think一覧"
      onScroll={() => { if (menu) setMenu(null); }}
      onKeyDown={e => {
        if (menu || e.altKey || e.ctrlKey || e.metaKey || e.target !== e.currentTarget) return;
        const idx = items.findIndex(m => m.id === cursor);
        const page = Math.max(1, Math.floor(e.currentTarget.clientHeight / ROW_HEIGHT));
        let next = idx;
        switch (e.key) {
          case 'Home': next = 0; break;
          case 'End': next = items.length - 1; break;
          case 'ArrowDown': next++; break;
          case 'ArrowUp': next = idx < 0 ? items.length - 1 : idx - 1; break;
          case 'PageDown': next += page; break;
          case 'PageUp': next -= page; break;
          case 'Enter': onOpen(items[Math.max(0, idx)].id); break;
          case ' ': check(Math.max(0, idx), e.shiftKey); break;
          case 'ContextMenu':
          case 'F10': {
            if (e.key === 'F10' && !e.shiftKey) return;
            const rect = e.currentTarget.getBoundingClientRect();
            context(items[Math.max(0, idx)], rect.left + 25, rect.top + 10);
            break;
          }
          default: return;
        }
        e.preventDefault();
        if (next === idx) return;
        next = Math.min(items.length - 1, Math.max(0, next));
        setCursor(items[next].id);
        virtualizer.scrollToIndex(next, { align: 'auto' });
      }}>
      <div style={{ height: virtualizer.getTotalSize(), position: 'relative' }}>
        {virtualizer.getVirtualItems().map(({ index, start }) => {
          const meta = items[index];
          return (
            <div key={meta.id} draggable
              onPointerDown={() => {
                if (document.activeElement?.closest('.lite-text-editor')) setPressed(items);
              }}
              onDragStart={e => beginThinkDrag(e.dataTransfer, { ID: meta.id, Name: meta.title, UpdatedAt: meta.updatedAt })}
              onDragEnd={endThinkDrag}
              className={['thoughts-list__row', meta.id === openId ? 'thoughts-list__row--working thoughts-list__row--working-focused' : '',
                cursor === meta.id ? 'thoughts-list__row--focused' : '', checked.has(meta.id) ? 'thoughts-list__row--checked' : ''].join(' ')}
              style={{ position: 'absolute', top: start, left: 0, right: 0, height: ROW_HEIGHT }}
              onClick={e => {
                parentRef.current?.focus({ preventScroll: true });
                if (e.ctrlKey || e.shiftKey) { check(index, e.shiftKey); return; }
                setCursor(meta.id);
                if (singleClick && e.detail < 2) onOpen(meta.id);
              }}
              onDoubleClick={() => { if (!singleClick) onOpen(meta.id); }}
              onContextMenu={e => { e.preventDefault(); context(meta, e.clientX, e.clientY); }}
              data-think-id={meta.id}>
              <input type="checkbox" tabIndex={-1} className="thoughts-list__check" checked={checked.has(meta.id)}
                aria-label={displayTitle(meta) + ' を選択'} onChange={() => {}}
                onClick={e => { e.stopPropagation(); check(index, e.shiftKey); parentRef.current?.focus({ preventScroll: true }); }}
                onDoubleClick={e => e.stopPropagation()} />
              <CategoryIcon category={meta.category} />
              <Cells meta={meta} fields={fields} />
            </div>
          );
        })}
      </div>
      {menu && createPortal(<div className="lite-menu-shade" onMouseDown={e => { if (e.target === e.currentTarget) setMenu(null); }}
        onContextMenu={e => { e.preventDefault(); setMenu(null); }}>
        <div className="lite-context" role="menu" style={{ left: menu.x, top: menu.y }}
          onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setMenu(null); }}
          onKeyDown={e => {
            if (e.key === 'Escape') { setMenu(null); parentRef.current?.focus(); }
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              const buttons = Array.from(e.currentTarget.querySelectorAll('button'));
              buttons[(buttons.indexOf(e.target as HTMLButtonElement) + (e.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length].focus();
            }
          }}
          onClick={() => { setMenu(null); parentRef.current?.focus(); }}>
          <button role="menuitem" autoFocus onClick={() => onOpen(menu.item.id)}>文書を開く</button>
          <button role="menuitem" onClick={() => onCheck([menu.item], !checked.has(menu.item.id))}>{checked.has(menu.item.id) ? 'チェックを外す' : 'チェックする'}</button>
          <button role="menuitem" onClick={() => void copy(menu.item.id)}>IDをコピー</button>
          <button role="menuitem" onClick={() => void copy(displayTitle(menu.item))}>タイトルをコピー</button>
          {checked.size > 0 && <button role="menuitem" onClick={() => void copy([...checked].join('\n'))}>チェックしたIDをコピー</button>}
        </div>
      </div>, document.body)}
    </div>
  );
});
