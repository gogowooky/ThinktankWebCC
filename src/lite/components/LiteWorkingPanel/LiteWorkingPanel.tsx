/**
 * LiteWorkingPanel.tsx
 * 簡易版の Working パネル。本体の WorkingPanel の Pane 1枚分（タイトルのリボン＋テキストエディタ／Markdown表示）。
 * 分割中も編集用の Monaco は1つ。もう一方にライブ表示または固定した文書を置く。
 */
import { lazy, Suspense, useEffect, useRef, useState, type RefObject } from 'react';
import { Columns2, Rows2 } from 'lucide-react';
import { useSplitterDrag } from '../../../hooks/useSplitterDrag';
import { ArrowLeft, ArrowRight, BookOpenText, FileText, NotebookPen, PanelsTopLeft, Plus, Save, X } from 'lucide-react';
import type { EditorJump } from '../../../utils/editorJump';
import type { LiteEditorState, LiteThinkDoc, LiteThinkMeta, LiteVault } from '../../models/LiteVault';
import type { LiteViewMode } from '../../services/liteSettings';
import { PanelArea } from '../../../components/Layout/PanelArea';
import { Splitter } from '../../../components/Layout/Splitter';
import { EditorOptions, ListOptions, type Preferences } from './LitePreferences';
import '../../../components/WorkingPanel/WorkingArea.css';
import '../../../components/WorkingPanel/WorkingAreaEmpty.css';
import '../../../components/WorkingPanel/WorkingTabBar.css';
import '../../../components/WorkingPanel/WorkingSettingArea.css';
import { LiteTabBar } from '../LiteLayout/LiteTabBar';
import { LiteMarkdownView } from './LiteMarkdownView';
import { LiteTextEditor, type LiteTextEditorHandle } from './LiteTextEditor';
import type { LiteEditorSettings } from './liteEditorStyles';
import '../../../components/WorkingPanel/WorkingPanel.css';
import '../../../components/WorkingPanel/WorkingMenuRibbon.css';

const ReferencePane = lazy(() => import('./LiteReferencePane'));

interface Props {
  items: readonly LiteThinkMeta[];
  vault: LiteVault | null;
  openDocument(id: string): Promise<boolean>;
  doc: LiteThinkDoc | null;
  /** エディタを作り直す合図（他で更新された版を読み直したとき） */
  editorKey: number;
  editorRef: RefObject<LiteTextEditorHandle>;
  title: string;
  dirty: boolean;
  readOnly: boolean;
  viewMode: LiteViewMode;
  settings: LiteEditorSettings;
  jump?: EditorJump;
  focusEditor: boolean;
  canBack: boolean;
  canForward: boolean;
  onBack(): void;
  onForward(): void;
  tabs: { id: string; title: string }[];
  preferences: Preferences;
  onClose(id?: string): void;
  onCreate(): void;
  onFlush(): void;
  onStats(text: string): void;
  onSetViewMode(mode: LiteViewMode): void;
  onDirtyChange(dirty: boolean): void;
  onTitleChange(title: string): void;
  onSave(id: string, content: string, state: LiteEditorState): Promise<boolean>;
  onOpenText(text: string): void;
  onOpenThink(id: string): void;
  thinkTagFor(id: string): Promise<string>;
  resolveDroppedPaths(files: File[]): Promise<string[]>;
  onMessage(text: string): void;
  /** D&D の疑似キー（LocalFileDrag）をキー割り当ての表で実行する */
  runKey(keyStr: string, mods: string): boolean;
  onPreviewClosedHeadings(closedHeadings: string): void;
}

export function LiteWorkingPanel(props: Props) {
  const { doc, viewMode } = props;
  const [panel, setPanel] = useState<'Pane' | 'TextEditor'>('TextEditor');
  const [open, setOpen] = useState(false);
  const [width, setWidth] = useState(240);
  const [split, setSplit] = useState<'columns' | 'rows' | null>(null);
  const [reversed, setReversed] = useState(false);
  const [pin, setPin] = useState('');
  const draft = useRef<((value: string) => void) | null>(null);
  const panes = useRef<HTMLDivElement>(null);
  const ratio = props.preferences.settings.splitRatio;
  const resize = (value: number) => props.preferences.update({ splitRatio: Math.max(20, Math.min(80, value)) });
  const drag = useSplitterDrag(split === 'rows' ? 'y' : 'x', delta => {
    if (!panes.current) return;
    const space = split === 'rows' ? panes.current.clientHeight : panes.current.clientWidth;
    if (space > 0) resize(ratio + (reversed ? -1 : 1) * delta * 100 / space);
  });
  const closeSplit = () => { setSplit(null); setPin(''); setReversed(false); };
  const showSplit = (direction: 'columns' | 'rows') => {
    setSplit(direction);
    setOpen(false);
  };
  const editReference = async (id: string) => {
    if (id !== doc?.id) {
      if (!await props.openDocument(id)) return;
      setPin(doc?.id ?? '');
    }
    if (viewMode !== 'editor') props.onSetViewMode('editor');
    setReversed(v => !v);
  };
  const activeTab = useRef<HTMLButtonElement>(null);
  const showTabs = props.preferences.settings.showTabs && props.tabs.length > 1;
  useEffect(() => { activeTab.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [doc?.id, showTabs]);
  const toggle = (which: typeof panel) => {
    setOpen(!open || panel !== which);
    setPanel(which);
  };
  return (
    <div className="working-panel lite-working-panel" data-key-panel="WorkingSetting">
      <LiteTabBar panelId="working" isOpen={open} onToggle={step => {
        if (step && open && width > 185) setWidth(Math.max(185, width - 80));
        else setOpen(!open);
      }} bottomLabel={doc ? props.title || '（無題）' : undefined}>
        <button className={'working-tab-bar__btn' + (panel === 'Pane' ? ' working-tab-bar__btn--active' : '')}
          aria-label="Pane設定" data-tip="Pane設定" onClick={() => toggle('Pane')}><PanelsTopLeft size={16} /></button>
        <div className="working-tab-bar__divider" />
        <button className="working-tab-bar__btn" data-tip="左右に分割" aria-label="左右に分割" aria-pressed={split === 'columns'}
          onClick={() => split === 'columns' ? closeSplit() : showSplit('columns')}><Columns2 size={16} /></button>
        <button className="working-tab-bar__btn" data-tip="上下に分割" aria-label="上下に分割" aria-pressed={split === 'rows'}
          onClick={() => split === 'rows' ? closeSplit() : showSplit('rows')}><Rows2 size={16} /></button>
        <div className="working-tab-bar__divider" />
        <button className={'working-tab-bar__btn' + (panel === 'TextEditor' ? ' working-tab-bar__btn--active' : '')}
          aria-label="TextEditor設定" data-tip="TextEditor設定" onClick={() => toggle('TextEditor')}><NotebookPen size={16} /></button>
        <button className="working-tab-bar__btn" data-tip="Markdown表示" aria-label="Markdown" disabled={!doc}
          onClick={() => props.onSetViewMode(viewMode === 'editor' ? 'preview' : 'editor')}><BookOpenText size={16} /></button>
      </LiteTabBar>
      {open && <>
        <PanelArea panelId="working" isOpen width={width}>
          <div className="working-setting-area">
            <div className="working-setting-area__header">Working&gt;{panel}設定</div>
            <div className="working-setting-area__body">
              {panel === 'TextEditor' ? <EditorOptions {...props.preferences} /> : <>
                <div className="lite-pane-actions">
                  <button onClick={() => showSplit('columns')}>左右分割</button>
                  <button onClick={() => showSplit('rows')}>上下分割</button>
                  <button disabled={!split} onClick={() => resize(50)}>均等にする</button>
                  <button disabled={!split} onClick={() => setReversed(v => !v)}>位置を交換</button>
                  <button disabled={!split} onClick={closeSplit}>分割を解除</button>
                </div>
                <ListOptions {...props.preferences} />
              </>}
            </div>
          </div>
        </PanelArea>
        <Splitter onResize={dx => setWidth(w => Math.max(185, Math.min(400, w + dx)))} />
      </>}
      <div className="working-area ContentsArea lite-working-area" data-key-panel="Working">
        {showTabs && <div className="lite-tabs" role="tablist" aria-label="開いている文書">
          {props.tabs.map(t => {
            const current = t.id === doc?.id;
            const title = (current ? props.title : t.title) || '（無題）';
            return <div className="lite-tab" key={t.id} data-active={current}>
              <button role="tab" aria-selected={current} title={title + '  ' + t.id}
                ref={current ? activeTab : undefined} tabIndex={current ? 0 : -1}
                onClick={() => { if (!current) props.onOpenThink(t.id); }}
                onKeyDown={e => {
                  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
                  e.preventDefault();
                  const buttons = Array.from(e.currentTarget.closest('.lite-tabs')!.querySelectorAll<HTMLButtonElement>('[role=tab]'));
                  const target = buttons[(buttons.indexOf(e.currentTarget) + (e.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length];
                  target.focus();
                  target.click();
                }}>{current && props.dirty ? '● ' : ''}{title}</button>
              <button aria-label={title + ' のタブを閉じる'} onClick={() => props.onClose(t.id)}><X size={12} /></button>
            </div>;
          })}
        </div>}
        <div className="lite-panes" ref={panes} data-axis={split ?? 'none'} data-reversed={reversed}>
        <div className="lite-primary" style={split ? { flexBasis: ratio + '%' } : undefined}>
        {doc ? (
          <>
            <div className="working-menu-ribbon working-menu-ribbon--focused">
              <button className="working-menu-ribbon__media-btn" data-tip="戻る" aria-label="戻る" onClick={props.onBack} disabled={!props.canBack}>
                <ArrowLeft size={14} />
              </button>
              <button className="working-menu-ribbon__media-btn" data-tip="進む" aria-label="進む" onClick={props.onForward} disabled={!props.canForward}>
                <ArrowRight size={14} />
              </button>
              <FileText size={14} className="lite-working-area__icon" />
              <span className="working-menu-ribbon__title" data-tip={props.title} data-tip-side="bottom">
                {props.dirty && <span className="working-menu-ribbon__dirty">●</span>}
                {props.title || '（無題）'}
                {props.readOnly && <span className="lite-working-area__readonly">（閲覧のみ）</span>}
              </span>
              <div className="working-menu-ribbon__media">
                <button className="working-menu-ribbon__media-btn" data-tip="保存（Ctrl+S）" aria-label="保存"
                  disabled={props.readOnly || viewMode !== 'editor'} onClick={props.onFlush}><Save size={14} /></button>
                <button type="button" aria-label="テキストエディタで表示" data-tip="テキストエディタ"
                  className={`working-menu-ribbon__media-btn${viewMode === 'editor' ? ' working-menu-ribbon__media-btn--active' : ''}`}
                  onClick={() => props.onSetViewMode('editor')}>
                  <NotebookPen size={14} />
                </button>
                <button type="button" aria-label="Markdownで表示" data-tip="Markdown表示"
                  className={`working-menu-ribbon__media-btn${viewMode === 'preview' ? ' working-menu-ribbon__media-btn--active' : ''}`}
                  onClick={() => props.onSetViewMode('preview')}>
                  <BookOpenText size={14} />
                </button>
              </div>
              <button className="working-menu-ribbon__close" aria-label="閉じる" data-tip="閉じる" onClick={() => props.onClose()}>
                <X size={14} />
              </button>
            </div>
            <div className="lite-working-area__body">
              {viewMode === 'editor' ? (
                <LiteTextEditor
                  key={`${doc.id}-${props.editorKey}`}
                  ref={props.editorRef}
                  doc={doc}
                  readOnly={props.readOnly}
                  settings={props.settings}
                  jump={props.jump}
                  autoFocus={props.focusEditor}
                  onStats={props.onStats}
                  onDraft={split ? value => draft.current?.(value) : undefined}
                  onDirtyChange={props.onDirtyChange}
                  onTitleChange={props.onTitleChange}
                  onSave={props.onSave}
                  onOpenThink={props.onOpenThink}
                  thinkTagFor={props.thinkTagFor}
                  resolveDroppedPaths={props.resolveDroppedPaths}
                  onMessage={props.onMessage}
                  runKey={props.runKey}
                />
              ) : (
                <LiteMarkdownView
                  content={doc.content}
                  closedHeadings={doc.editorState.closedHeadings}
                  settings={props.settings}
                  onClosedHeadingsChange={props.onPreviewClosedHeadings}
                  onOpenText={props.onOpenText}
                />
              )}
            </div>
          </>
        ) : (
          <div className="working-area-empty working-area-empty--full">
            <button className="working-area-empty__add" onClick={props.onCreate}>
              {props.readOnly ? <FileText size={20} /> : <Plus size={20} />}
              {props.readOnly ? 'Thinkを選択' : 'メモを作成'}
            </button>
          </div>
        )}
        </div>
        {split && <>
          <div role="separator" tabIndex={0} className="lite-pane-divider" aria-label="ペインの境界"
            aria-orientation={split === 'columns' ? 'vertical' : 'horizontal'} aria-valuenow={Math.round(ratio)}
            aria-valuemin={20} aria-valuemax={80} onDoubleClick={() => resize(50)}
            onPointerDown={drag.handlePointerDown} onPointerMove={drag.handlePointerMove}
            onPointerUp={drag.handlePointerUp} onPointerCancel={drag.handlePointerUp}
            onKeyDown={e => {
              const keys = split === 'columns' ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown'];
              if (!keys.includes(e.key)) return;
              e.preventDefault();
              resize(ratio + ((e.key === keys[0]) !== reversed ? -5 : 5));
            }} />
          <Suspense fallback={<div className="lite-reference">読み込み中…</div>}>
            <ReferencePane doc={doc} items={props.items} vault={props.vault} tabs={props.tabs}
              settings={props.settings} editorRef={props.editorRef} editorKey={props.editorKey} viewMode={viewMode}
              draft={draft} pin={pin} setPin={setPin} close={closeSplit} edit={editReference}
              onOpenText={props.onOpenText} />
          </Suspense>
        </>}
        </div>
      </div>
    </div>
  );
}
