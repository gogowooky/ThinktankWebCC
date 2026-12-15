/**
 * LiteWorkingPanel.tsx
 * 簡易版の Working パネル。本体の WorkingPanel の Pane 1枚分（タイトルのリボン＋テキストエディタ／Markdown表示）。
 * 複数の Pane・AI・チャット・表などのメディアは持たない。
 */
import type { Ref } from 'react';
import { ArrowLeft, ArrowRight, BookOpenText, FileText, NotebookPen, X } from 'lucide-react';
import type { EditorJump } from '../../../utils/editorJump';
import type { LiteEditorState, LiteThinkDoc } from '../../models/LiteVault';
import type { LiteViewMode } from '../../services/liteSettings';
import { LiteTabBar, LiteTabButton } from '../LiteLayout/LiteTabBar';
import { LiteMarkdownView } from './LiteMarkdownView';
import { LiteTextEditor, type LiteTextEditorHandle } from './LiteTextEditor';
import type { LiteEditorSettings } from './liteEditorStyles';
import '../../../components/WorkingPanel/WorkingPanel.css';
import '../../../components/WorkingPanel/WorkingMenuRibbon.css';

interface Props {
  doc: LiteThinkDoc | null;
  /** エディタを作り直す合図（他で更新された版を読み直したとき） */
  editorKey: number;
  editorRef: Ref<LiteTextEditorHandle>;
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
  onClose(): void;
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
  return (
    <div className="lite-working-panel">
      <LiteTabBar panelId="working" bottomLabel={doc ? props.title || '（無題）' : undefined}>
        <LiteTabButton active={viewMode === 'editor'} tip="テキストエディタ" label="TextEditor" onClick={() => props.onSetViewMode('editor')}>
          <NotebookPen size={16} />
        </LiteTabButton>
        <LiteTabButton active={viewMode === 'preview'} tip="Markdown表示" label="Markdown" onClick={() => props.onSetViewMode('preview')}>
          <BookOpenText size={16} />
        </LiteTabButton>
      </LiteTabBar>
      <div className="lite-working-area">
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
              <button className="working-menu-ribbon__close" aria-label="閉じる" data-tip="閉じる" onClick={props.onClose}>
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
          <div className="lite-working-area__empty">
            <p>左の一覧からタイトルを選ぶと、ここで開きます。</p>
            <p className="lite-working-area__hint">右クリック / Alt+Enter: カーソルの位置のタグ・URL・パスを開く　Ctrl+S: 保存</p>
          </div>
        )}
      </div>
    </div>
  );
}
