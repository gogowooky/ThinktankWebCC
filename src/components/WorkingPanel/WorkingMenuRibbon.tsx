/**
 * WorkingMenuRibbon.tsx
 * WorkingArea のリボンバー。
 *
 * 左から: [ドラッグハンドル] [タイトル] [MediaTypeボタン群] [閉じるボタン]
 * isFocused=true のとき青みがかった背景で強調表示。
 */

import { useState, useCallback } from 'react';
import { FileText, Bot, Target, Table, Link, MessageCircle, MessagesSquare, Globe, ScrollText, NotebookPen, BookOpenText, IdCard, Camera, History, X, type LucideIcon } from 'lucide-react';

const CONTENT_TYPE_ICONS: Record<string, LucideIcon> = {
  memo:    FileText,
  aiview:  Bot,
  project: Target,
  bundle:  Target,
  table:   Table,
  links:   Link,
  chat:    MessagesSquare,
  html:    Globe,
  skill:   ScrollText,
};
import type { TTWorkingArea } from '../../views/TTWorkingArea';
import { TTShortcutManager } from '../../views/TTShortcutManager';
import { isLocalFileDrag } from '../../utils/keyboardUtils';
import { linkKindOf, photoDateOf } from '../../utils/linkFormat';
import type { MediaType } from '../../types';
import './WorkingMenuRibbon.css';

const MEMO_BUTTONS: Array<{ type: MediaType; Icon: LucideIcon; title: string }> = [
  { type: 'texteditor', Icon: NotebookPen,  title: 'テキストエディタ' },
  { type: 'markdown',   Icon: BookOpenText, title: 'Markdown' },
];

const HTML_BUTTONS: Array<{ type: MediaType; Icon: LucideIcon; title: string }> = [
  { type: 'texteditor', Icon: NotebookPen, title: 'HTMLソース編集' },
  { type: 'html', Icon: Globe, title: 'HTML表示' },
];

// linkファイルの HTML表示は、ファイル自体ではなくリンク先を表示する
const LINKS_BUTTONS: Array<{ type: MediaType; Icon: LucideIcon; title: string }> = [
  { type: 'texteditor', Icon: NotebookPen,  title: 'テキストエディタ' },
  { type: 'markdown',   Icon: BookOpenText, title: 'Markdown' },
  { type: 'html',       Icon: Globe,        title: 'リンク先表示' },
];

// projectファイルは TextEditor でだけ表示する
const PROJECT_BUTTONS: Array<{ type: MediaType; Icon: LucideIcon; title: string }> = [
  { type: 'texteditor', Icon: NotebookPen,  title: 'テキストエディタ' },
];

const TABLE_BUTTONS: Array<{ type: MediaType; Icon: LucideIcon; title: string }> = [
  { type: 'texteditor', Icon: NotebookPen,  title: 'テキストエディタ' },
  { type: 'datagrid',   Icon: Table,        title: 'テーブル' },
  { type: 'card',       Icon: IdCard,       title: 'カード' },
];

const CHAT_BUTTONS: Array<{ type: MediaType; Icon: LucideIcon; title: string }> = [
  { type: 'texteditor', Icon: NotebookPen,    title: 'テキストエディタ' },
  { type: 'chat',       Icon: MessageCircle,  title: 'チャット' },
];

// ── URL / パス ドロップ判定ヘルパー ─────────────────────────────────────

function titleFromUrl(url: string): string {
  try {
    const u = new URL(url);
    const segs = u.pathname.split('/').filter(Boolean);
    return segs.length ? decodeURIComponent(segs[segs.length - 1]) : u.hostname;
  } catch {
    return url;
  }
}

function titleFromPath(path: string): string {
  return path.replace(/\\/g, '/').replace(/\/$/, '').split('/').filter(Boolean).pop() ?? path;
}

export function isDragLink(types: readonly string[]): boolean {
  return types.includes('text/uri-list') || types.includes('Files') || types.includes('text/plain');
}

/** file:// URI → ローカルパス文字列に変換 */
function fileUriToPath(uri: string): string {
  try {
    // file:///C:/path/to/file → C:\path\to\file
    const withoutScheme = decodeURIComponent(uri.replace(/^file:\/\/\/?/, ''));
    // Windows: 先頭が /C: などの場合スラッシュを除去
    return withoutScheme.replace(/^\/([a-zA-Z]:)/, '$1').replace(/\//g, '\\');
  } catch {
    return uri;
  }
}

/** Windows の Internet Shortcut（.url）本文からリンク先を取り出す。 */
export function parseWindowsUrlShortcut(content: string): string | null {
  // WindowsがUTF-16で保存した .url を File.text() がNUL交じりで返す場合も読めるようにする。
  const match = content.split('\0').join('').match(/^\s*URL\s*=\s*(.+?)\s*$/im);
  if (!match) return null;
  const target = match[1].trim();
  if (!target) return null;
  return /^file:\/\//i.test(target) ? fileUriToPath(target) : target;
}

/**
 * 疑似キー LocalFileDrag / Alt+LocalFileDrag（ディレクトリも含む）
 * （docs/DefaultShortcut.md）のデフォルトAction。ThinkFileDragのLoad/Insertと同じく、
 * 通常ドロップ＝Load（Links Think作成・Pane差し替え）、Alt+ドロップ＝Insert
 * （カーソル位置へのファイル参照挿入。TextEditorMedia.tsx側の既存アップロード/
 * 挿入ロジック）に対応する。現状はどちらも既定動作のままだが、Shortcutテーブルで
 * 別Actionへ振り替える／フォーカス限定するといった拡張の受け口として、呼び出し元
 * （WorkingMenuRibbon/WorkingArea/WorkingPanel/TextEditorMedia）は直接
 * extractLinkDrop() の結果を使わず shouldAllowLocalDrop() / shouldInsertLocalDrop()
 * を必ず経由する。
 */
const LOCAL_FILE_DRAG = 'LocalFileDrag';
const LOCAL_DROP_DEFAULT_ACTION = 'WorkingPanel.Load.DroppedLink';
const LOCAL_DROP_INSERT_ACTION  = 'WorkingPanel.Insert.DroppedLink';
const LOCAL_DROP_MENU_ACTION    = 'TextEditor.CurrentEditor.DDInsert:Menu';
const LOCAL_DROP_TAG_ACTION     = 'TextEditor.CurrentEditor.DDInsert:Tag';

/**
 * OSファイルシステムからのFile/Dirドロップかどうかを判定し、疑似キー
 * LocalFileDrag としてShortcutテーブルに照会する。
 * URL/テキストドラッグ（Filesを含まない）はこの仕組みの対象外のため null を返す。
 */
function resolveLocalDropAction(e: React.DragEvent): { actionId: string | null } | null {
  if (!isLocalFileDrag(e.dataTransfer)) return null;
  return { actionId: TTShortcutManager.instance.resolveDragAction(LOCAL_FILE_DRAG, e.nativeEvent) };
}

/**
 * 既定（Load）動作を実行してよいかを判定する。ローカルFile/Dirドラッグでなければ
 * この仕組みの対象外としてそのまま許可する（true）。ローカルFile/Dirドラッグで、
 * Shortcutテーブルで既定Action以外に振り替えられている場合やフォーカス不一致等で
 * 解決できなかった場合は false を返し、呼び出し元は既定動作（リンク作成）を抑止する。
 */
export function shouldAllowLocalDrop(e: React.DragEvent): boolean {
  const resolved = resolveLocalDropAction(e);
  if (!resolved) return true;
  return resolved.actionId === LOCAL_DROP_DEFAULT_ACTION
    || resolved.actionId === LOCAL_DROP_MENU_ACTION
    || resolved.actionId === LOCAL_DROP_TAG_ACTION;
}

/**
 * Alt+ドロップ時のInsert動作（TextEditorMedia.tsx既存のアップロード/カーソル挿入）を
 * 実行してよいかを判定する。ローカルFile/Dirドラッグでない場合や、Shortcutテーブルで
 * Insert Action以外に解決された場合は false を返す。
 */
export function shouldInsertLocalDrop(e: React.DragEvent): boolean {
  const resolved = resolveLocalDropAction(e);
  if (!resolved) return false;
  return resolved.actionId === LOCAL_DROP_INSERT_ACTION || resolved.actionId === LOCAL_DROP_TAG_ACTION;
}

/** D&Dされたリンク先。pageTitle はブラウザが渡したページ・リンクの本当のタイトル */
export interface LinkDrop {
  url: string;
  title: string;
  pageTitle?: string;
  isDirectory?: boolean;
}

/**
 * ブラウザからのドラッグに付く text/html（<a href>タイトル</a>）からタイトルを取る。
 * テキストの無いサムネイル（Googleフォト等）は aria-label / title 属性を使う。
 */
export function pageTitleFromDragHtml(html: string, url: string): string | undefined {
  if (!html.trim() || typeof DOMParser === 'undefined') return undefined;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const anchors = Array.from(doc.querySelectorAll('a'));
  const anchor = anchors.find(a => a.getAttribute('href') === url) ?? anchors[0];
  const img = anchor?.querySelector('img');
  const candidates = [
    anchor?.textContent,
    anchor?.getAttribute('aria-label'),
    anchor?.getAttribute('title'),
    img?.getAttribute('alt'),
    img?.getAttribute('aria-label'),
    doc.querySelector('title')?.textContent,
  ];
  const normalize = (c: string | null | undefined) => (c ?? '').replace(/\s+/g, ' ').trim();
  if (linkKindOf(url) === 'gphoto') {
    // 撮影日の入った説明が <a> 自身でなく子要素の aria-label 等に付くことや、
    // <a> に日付を含まない文字（動画の長さ等）が入ることがあるため、HTML全体から日付入りのものを探す
    const described = Array.from(doc.querySelectorAll('[aria-label], [title], [alt]'))
      .flatMap(el => ['aria-label', 'title', 'alt'].map(name => el.getAttribute(name)));
    const dated = [...candidates, ...described, doc.body?.textContent].map(normalize).find(c => photoDateOf(c));
    if (dated) return dated;
  }
  const found = candidates.map(normalize).find(c => c && c !== url);
  return found || undefined;
}

function droppedItemIsDirectory(dataTransfer: DataTransfer): boolean | undefined {
  const item = dataTransfer.items?.[0];
  if (!item || item.kind !== 'file' || typeof item.webkitGetAsEntry !== 'function') return undefined;
  const entry = item.webkitGetAsEntry();
  return entry ? entry.isDirectory : undefined;
}

export function extractLinkDrop(e: React.DragEvent): LinkDrop | null {
  // 1. URI list（ブラウザのアドレスバー / リンクドラッグ）。ブラウザによってはFilesや
  //    text/plainも同時に付くため、タイトルや一時ショートカットよりURLを必ず優先する。
  const uriList = e.dataTransfer.getData('text/uri-list');
  if (uriList) {
    const first = uriList.split(/\r?\n/).find(l => l.trim() && !l.startsWith('#'))?.trim();
    if (first) {
      if (/^file:\/\//i.test(first)) {
        const localPath = fileUriToPath(first);
        return { url: localPath, title: titleFromPath(localPath) };
      }
      const pageTitle = pageTitleFromDragHtml(e.dataTransfer.getData('text/html'), first);
      return { url: first, title: titleFromUrl(first), ...(pageTitle ? { pageTitle } : {}) };
    }
  }

  // 2. プレーンテキスト（URL / Windows パス / Unix パス）
  const plain = e.dataTransfer.getData('text/plain').trim();
  if (plain) {
    if (/^https?:\/\//i.test(plain) || /^ftp:\/\//i.test(plain)) {
      const pageTitle = pageTitleFromDragHtml(e.dataTransfer.getData('text/html'), plain);
      return { url: plain, title: titleFromUrl(plain), ...(pageTitle ? { pageTitle } : {}) };
    }
    if (/^file:\/\//i.test(plain)) {
      const localPath = fileUriToPath(plain);
      return { url: localPath, title: titleFromPath(localPath) };
    }
    if (/^[a-zA-Z]:[\\/]/.test(plain) || /^\\\\/.test(plain) || /^\//.test(plain)) {
      return { url: plain, title: titleFromPath(plain) };
    }
  }
  // 3. ファイルドロップ（OS ファイルエクスプローラー、またはブラウザのショートカット）
  //    フルパス取得優先順: Electron API > text/plain のパス > file.name
  if (e.dataTransfer.files.length > 0) {
    const file         = e.dataTransfer.files[0];
    const electronPath = window.electronAPI?.getPathForFile(file) ?? undefined;
    const plainIsPath  = /^[a-zA-Z]:[\\/]/.test(plain) || /^\\\\/.test(plain) || /^\//.test(plain);
    const url = electronPath ?? (plainIsPath ? plain : null) ?? file.name;
    const isDirectory = droppedItemIsDirectory(e.dataTransfer);
    const title = isDirectory ? file.name : file.name.replace(/\.[^/.]+$/, '');
    return { url, title, ...(isDirectory !== undefined ? { isDirectory } : {}) };
  }
  return null;
}

/**
 * 外部URL/パスをショートカットのD&D疑似イベントへ正規化する。
 * ローカルのファイル・ディレクトリもブラウザURLも LocalFileDrag にまとめる。
 */
export function externalDropDragKind(e: React.DragEvent, link: LinkDrop | null): typeof LOCAL_FILE_DRAG | null {
  return isLocalFileDrag(e.dataTransfer) || link ? LOCAL_FILE_DRAG : null;
}

/**
 * extractLinkDrop() の非同期版。通常の URL / パスに加え、Windows の .url / .lnk
 * ショートカットはリンク先を解決して返す。解決できない場合はショートカット自身のパスへ
 * フォールバックし、D&D 操作そのものは失わない。
 */
export async function resolveLinkDrop(e: React.DragEvent): Promise<LinkDrop | null> {
  const fallback = extractLinkDrop(e);
  const file = e.dataTransfer.files[0];
  if (!file) return fallback;

  const shortcutTitle = file.name.replace(/\.(?:url|lnk)$/i, '');
  if (/\.url$/i.test(file.name)) {
    try {
      const target = parseWindowsUrlShortcut(await file.text());
      // ブラウザのアドレスバーからのドラッグでは、.url のファイル名がページのタイトルになっている
      if (target) return { url: target, title: shortcutTitle, pageTitle: fallback?.pageTitle ?? shortcutTitle };
    } catch {
      // File.text() を利用できないブラウザでは通常のファイルパス扱いへ戻す。
    }
  }

  if (/\.lnk$/i.test(file.name)) {
    const shortcutPath = window.electronAPI?.getPathForFile(file);
    const readShortcutLink = window.electronAPI?.system?.readShortcutLink;
    if (shortcutPath && readShortcutLink) {
      try {
        const result = await readShortcutLink(shortcutPath);
        if (result.ok && result.target.trim()) return { url: result.target.trim(), title: shortcutTitle };
      } catch {
        // IPC エラー時もショートカット自身のパスを挿入できるようフォールバックする。
      }
    }
  }

  return fallback;
}

// ── コンポーネント ───────────────────────────────────────────────────────

interface Props {
  area:              TTWorkingArea;
  contentType?:      string;
  isFocused:         boolean;
  isDirty?:          boolean;
  isOutsideBundle?:  boolean;
  onDragStart:       (e: React.MouseEvent) => void;
  /** rawYaml: TextEditor アイコンを Shift+Click したとき true（YAML＋本文表示）*/
  onMediaTypeChange: (type: MediaType, rawYaml?: boolean) => void;
  onClose:           () => void;
  onResourceDrop:    (thinkId: string, e: React.DragEvent) => void;
  onUrlDrop?:        (link: LinkDrop) => void;
  onSaveSnapshot?:   () => Promise<unknown>;
  /** Think の版の比較を開く（スナップショットに対応した環境だけ） */
  onShowVersions?:   () => void;
  /** skillファイルのときの「この Skill を実行」ボタン（SkillRunButton） */
  skillRunButton?:   React.ReactNode;
}

export function WorkingMenuRibbon({ area, contentType, isFocused, isDirty = false, isOutsideBundle = false, onDragStart, onMediaTypeChange, onClose, onResourceDrop, onUrlDrop, onSaveSnapshot, onShowVersions, skillRunButton }: Props) {
  const mediaButtons = contentType === 'chat'    ? CHAT_BUTTONS
    : (contentType === 'project' || contentType === 'bundle') ? PROJECT_BUTTONS
    : contentType === 'table'   ? TABLE_BUTTONS
    : contentType === 'html' ? HTML_BUTTONS
    : contentType === 'links' ? LINKS_BUTTONS
    : MEMO_BUTTONS;

  const [isDropTarget, setIsDropTarget] = useState(false);
  const [savingSnapshot, setSavingSnapshot] = useState(false);

  async function saveSnapshot() {
    if (!onSaveSnapshot || isDirty || savingSnapshot) return;
    const title = area.Title;
    setSavingSnapshot(true);
    try {
      await onSaveSnapshot();
      window.alert(`「${title}」のスナップショットを保存しました。`);
    } catch (error) {
      window.alert(`スナップショットを保存できませんでした。\n${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setSavingSnapshot(false);
    }
  }

  const handleDragOver = useCallback((e: React.DragEvent) => {
    const types = e.dataTransfer.types;
    const hasThink = types.includes('application/x-thought-id');
    const hasLink  = isDragLink(types);
    if (!hasThink && !hasLink) return;
    e.preventDefault();
    e.stopPropagation();
    // Think＋Alt修飾（Insert）のときは 'link' を示し、既定（Load/URL等）は 'copy' のままにする
    e.dataTransfer.dropEffect =
      hasThink && TTShortcutManager.instance.isDragAltHeld(e.nativeEvent) ? 'link' : 'copy';
    setIsDropTarget(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node)) setIsDropTarget(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDropTarget(false);
    const thinkId = e.dataTransfer.getData('application/x-thought-id');
    if (thinkId) { onResourceDrop(thinkId, e); return; }
    if (!onUrlDrop || !shouldAllowLocalDrop(e)) return;
    // dataTransfer は drop の処理中しか読めないため、非同期の解決もここで始めておく。
    // .url / .lnk はショートカット自身ではなくリンク先の linkファイルにする
    const fallback = extractLinkDrop(e);
    void resolveLinkDrop(e)
      .catch(() => null)
      .then(link => {
        const target = link ?? fallback;
        if (target) onUrlDrop(target);
      });
  }, [onResourceDrop, onUrlDrop]);

  return (
    <div
      className={[
        'working-menu-ribbon',
        isFocused       ? 'working-menu-ribbon--focused'        : '',
        isOutsideBundle ? 'working-menu-ribbon--outside-bundle' : '',
        isDropTarget    ? 'working-menu-ribbon--drop-target'    : '',
      ].join(' ')}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >

      {/* 種別アイコン（ドラッグハンドル兼用）*/}
      <div
        className="working-menu-ribbon__drag"
        onMouseDown={onDragStart}
        data-tip="ドラッグして移動"
        data-tip-side="bottom"
      >
        {(() => { const Icon = CONTENT_TYPE_ICONS[contentType ?? ''] ?? FileText; return <Icon size={13} />; })()}
      </div>

      {/* タイトル（未保存変更があれば ● を表示）*/}
      <span className="working-menu-ribbon__title" data-tip={area.Title} data-tip-side="bottom">
        {isDirty && <span className="working-menu-ribbon__dirty">●</span>}
        {area.Title || '（無題）'}
      </span>

      {/* MediaType ボタン群 */}
      <div className="working-menu-ribbon__media">
        {mediaButtons.map(({ type, Icon, title }) => (
          <button
            key={type}
            className={`working-menu-ribbon__media-btn${area.MediaType === type ? ' working-menu-ribbon__media-btn--active' : ''}${type === 'texteditor' && area.MediaType === 'texteditor' && area.RawYaml ? ' working-menu-ribbon__media-btn--raw' : ''}`}
            onClick={e => onMediaTypeChange(type, type === 'texteditor' && e.shiftKey)}
            data-tip={type === 'texteditor'
              ? contentType === 'aiview'
                ? `${title}（読み取り専用、Shift+クリック: YAML込みで表示）`
                : `${title}（Shift+クリック: YAML込みで表示・保存）`
              : title}
            data-tip-side="left"
          >
            <Icon size={12} />
          </button>
        ))}
      </div>

      {skillRunButton}
      {/* 閉じるボタン */}
      {onSaveSnapshot && <button type="button" className="working-menu-ribbon__media-btn"
        aria-label="スナップショットを保存" disabled={isDirty || savingSnapshot}
        data-tip={isDirty ? '編集中の内容を保存してからスナップショットを作成できます' : 'スナップショットを保存'}
        data-tip-side="bottom" onClick={saveSnapshot}>
        <Camera size={13} />
      </button>}
      {onShowVersions && <button type="button" className="working-menu-ribbon__media-btn"
        aria-label="版の比較" data-tip="版の比較" data-tip-side="bottom" onClick={onShowVersions}>
        <History size={13} />
      </button>}
      <button
        className="working-menu-ribbon__close"
        onClick={onClose}
        data-tip="閉じる"
        data-tip-side="bottom"
      >
        <X size={12} />
      </button>
    </div>
  );
}
