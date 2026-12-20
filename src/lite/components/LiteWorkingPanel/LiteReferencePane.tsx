import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject, type RefObject } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { NotebookPen, Pin, PinOff, X } from 'lucide-react';
import { THINK_DRAG_TYPE, isThinkDrag } from '../../../utils/thinkDrag';
import { diffLines } from '../../../utils/lineDiff';
import { parseTableContent, readColHeader } from '../../../utils/tableFormat';
import type { LiteThinkDoc, LiteThinkMeta, LiteVault } from '../../models/LiteVault';
import type { LiteViewMode } from '../../services/liteSettings';
import { useReference } from '../LiteSidePanels/sidePanel';
import type { LiteTextEditorHandle } from './LiteTextEditor';
import type { LiteEditorSettings } from './liteEditorStyles';
import { LiteMarkdownView } from './LiteMarkdownView';

interface Props {
  doc: LiteThinkDoc | null;
  items: readonly LiteThinkMeta[];
  vault: LiteVault | null;
  tabs: { id: string; title: string }[];
  editorRef: RefObject<LiteTextEditorHandle>;
  editorKey: number;
  viewMode: LiteViewMode;
  draft: MutableRefObject<((value: string) => void) | null>;
  settings: LiteEditorSettings;
  pin: string;
  setPin(id: string): void;
  close(): void;
  edit(id: string): Promise<void>;
  onOpenText(text: string): void;
}

type Mode = 'markdown' | 'text' | 'outline' | 'table' | 'diff';

function Grid({ content, header }: { content: string; header?: string }) {
  const table = useMemo(() => parseTableContent(content, header)[0], [content, header]);
  const [filter, setFilter] = useState('');
  const [sort, setSort] = useState<{ index: number; ascending: boolean }>();
  const parent = useRef<HTMLDivElement>(null);
  const rows = useMemo(() => {
    if (!table) return [];
    const term = filter.toLowerCase();
    const data = term ? table.rows.filter(row => row.some(cell => cell.toLowerCase().includes(term))) : table.rows;
    if (!sort) return data;
    const compare = new Intl.Collator('ja', { numeric: true }).compare;
    return [...data].sort((a, b) => (sort.ascending ? 1 : -1) * compare(a[sort.index] ?? '', b[sort.index] ?? ''));
  }, [table, filter, sort]);
  const count = useMemo(() => table?.rows.reduce((n, row) => Math.max(n, row.length), table.columns.length) ?? 0, [table]);
  const virtual = useVirtualizer({ count: rows.length, getScrollElement: () => parent.current, estimateSize: () => 28, overscan: 5 });
  const columns = Array.from({ length: count }, (_, index) => table?.columns[index] || String(index + 1));
  if (!table) return <p className="reference-note">表データがありません</p>;
  return <>
    <input className="lite-grid-filter" aria-label="表を絞り込み" placeholder={'表を絞り込み　' + rows.length + ' 件'} value={filter}
      onChange={e => { setFilter(e.target.value); if (parent.current) parent.current.scrollTop = 0; }} />
    <div className="lite-grid" ref={parent} role="table" aria-label="データ表">
      <div role="row" className="lite-grid-header">{columns.map((name, index) =>
        <button key={index} role="columnheader" title={name} onClick={() =>
          setSort({ index, ascending: sort?.index !== index || !sort.ascending })}>
          {name}{sort?.index === index && (sort.ascending ? ' ↑' : ' ↓')}
        </button>)}</div>
      <div style={{ position: 'relative', height: virtual.getTotalSize() }}>
        {virtual.getVirtualItems().map(({ index, start }) =>
          <div role="row" key={index} style={{ position: 'absolute', top: start }}>
            {columns.map((_, col) => <span role="cell" key={col} title={rows[index][col]}>{rows[index][col]}</span>)}
          </div>)}
      </div>
    </div>
  </>;
}

function Outline({ text, jump }: { text: string; jump?: (line: number) => void }) {
  const headings = useMemo(() => {
    let fence = '';
    return text.split('\n').flatMap((line, i) => {
      const marker = line.trimStart().match(/^(`{3,}|~{3,})/)?.[1];
      if (marker) { if (!fence) fence = marker; else if (marker.startsWith(fence)) fence = ''; return []; }
      const match = !fence && line.match(/^(#{1,6})\s+(.+)/);
      return match ? [{ line: i + 1, name: match[2], depth: match[1].length }] : [];
    });
  }, [text]);
  return <div className="lite-outline">
    {!headings.length && <p className="reference-note">見出しがありません</p>}
    {headings.map(h => <button key={h.line} disabled={!jump} style={{ paddingLeft: h.depth * 12 }}
      onClick={() => jump?.(h.line)}>{h.name}</button>)}
  </div>;
}

function Difference({ before, after }: { before: string; after: string }) {
  const diff = useMemo(() => diffLines(before, after), [before, after]);
  return <pre className="lite-source">{diff.changed ? diff.lines.join('\n') : '差分はありません'}</pre>;
}

export default function LiteReferencePane(props: Props) {
  const { doc, pin, setPin, items, editorRef, editorKey, viewMode, draft, vault } = props;
  const [mode, setMode] = useState<Mode>(doc?.category === 'table' ? 'table' : 'markdown');
  const [live, setLive] = useState('');
  const [over, setOver] = useState(false);
  const pinned = useMemo(() => pin ? items.find(m => m.id === pin) : undefined, [items, pin]);
  const { doc: other, error } = useReference(vault, pinned, doc);
  const reference = pin ? other : doc;
  const current = reference?.id === doc?.id;
  const needsDraft = current || mode === 'diff';
  // 入力中の解析は一旦止め、最後の入力だけをプレビューに渡す。固定文書の閲覧中は購読しない。
  useLayoutEffect(() => {
    if (!needsDraft) return;
    setLive(editorRef.current?.text() ?? doc?.content ?? '');
    let timer: ReturnType<typeof setTimeout>;
    draft.current = text => {
      clearTimeout(timer);
      timer = setTimeout(() => setLive(text), text.length > 100000 ? 800 : 260);
    };
    return () => { clearTimeout(timer); draft.current = null; };
  }, [doc?.id, doc?.content, editorKey, viewMode, draft, editorRef, needsDraft]);
  useEffect(() => { if (mode === 'diff' && !pin) setMode('markdown'); }, [mode, pin]);
  const text = current ? live : reference?.content ?? '';
  return <div className="lite-reference" data-over={over} aria-label="参照ペイン"
    onDragOver={e => { if (isThinkDrag(e.dataTransfer)) { e.preventDefault(); setOver(true); } }}
    onDragLeave={() => setOver(false)}
    onDrop={e => {
      setOver(false);
      const id = e.dataTransfer.getData(THINK_DRAG_TYPE);
      if (!items.some(m => m.id === id)) return;
      e.preventDefault();
      setPin(id);
    }}>
    <div className="working-menu-ribbon">
      <button className="working-menu-ribbon__media-btn" aria-label={pin ? '固定を解除' : 'この文書を固定'}
        disabled={!doc && !pin} data-tip={pin ? '固定を解除' : '現在の文書を固定'} onClick={() => setPin(pin ? '' : doc?.id ?? '')}>
        {pin ? <PinOff size={14} /> : <Pin size={14} />}
      </button>
      <select aria-label="参照文書" value={pin} onChange={e => setPin(e.target.value)} title={pinned?.title ?? '編集中の文書に追従'}>
        <option value="">編集中の文書</option>
        {pin && !props.tabs.some(t => t.id === pin) && <option value={pin}>{pinned?.title ?? pin}</option>}
        {props.tabs.map(t => <option key={t.id} value={t.id}>{t.title || t.id}</option>)}
      </select>
      <button className="working-menu-ribbon__media-btn" aria-label="このペインで編集" data-tip="このペインで編集"
        disabled={!reference} onClick={() => { if (reference) void props.edit(reference.id); }}><NotebookPen size={14} /></button>
      <button className="working-menu-ribbon__close" aria-label="分割を解除" onClick={props.close}><X size={14} /></button>
    </div>
    <div className="lite-reference-views">
      <select aria-label="参照形式" value={mode} onChange={e => setMode(e.target.value as Mode)}>
        <option value="markdown">Markdown</option><option value="text">テキスト</option>
        <option value="outline">見出し</option><option value="table">データ表</option>
        <option value="diff" disabled={!pin || !doc}>差分</option>
      </select>
      <span>{pin ? '固定' : '連動'} · {text.split('\n', 1)[0]}</span>
    </div>
    {!reference ? <p className="reference-note">{error || (pinned ? '読み込み中…' : '一覧から文書をドロップして固定できます。')}</p> :
      mode === 'text' ? <pre className="lite-source">{text}</pre> :
      mode === 'outline' ? <Outline text={text} jump={current && viewMode === 'editor' ? line => editorRef.current?.reveal(line) : undefined} /> :
      mode === 'table' ? <Grid key={reference.id} content={text} header={readColHeader(reference.support?.metadata)} /> :
      mode === 'diff' ? <Difference before={reference.content} after={live} /> :
      <LiteMarkdownView key={reference.id} content={text} closedHeadings={undefined} settings={props.settings} onOpenText={props.onOpenText} />}
  </div>;
}
