/**
 * LiteStatusBar.tsx
 * 画面下のステータスバー。開いているフォルダ・直近の知らせ・件数・版を出す。
 */
import { Columns2, Columns4, FolderOpen, Highlighter, Info, Laptop, Search, X } from 'lucide-react';
import type { VaultInfo, VaultKind } from '../../host/hostTypes';
import type { LiteMessage } from '../../useLiteController';
import { useState, type ReactNode, type RefObject } from 'react';

const KIND_LABELS: Record<VaultKind, string> = { local: 'ローカル運用', backup: 'バックアップ（閲覧のみ）', plain: '.md フォルダ' };

interface Props {
  vault: VaultInfo | null;
  message: LiteMessage | null;
  count: number;
  version: string;
  /** 製品名。ホスト（hello）が名乗る。省略時は "Thinktank Lite"（画面は lite と tiny で共用のため） */
  productName?: string;
  /** キー操作の拡張モード（ExDate・ExOpt）。本体のステータスバーと同じく、入っている間だけ出す */
  exMode: string;
  /** Highlighter 欄（LiteHighlighterBar） */
  highlighter?: ReactNode;
  stats: RefObject<HTMLSpanElement>;
  onFolder(): void;
  onSearch(): void;
  onHighlight(): void;
  thinkMode: boolean;
  onToggleMode(): void;
  onDismiss(): void;
}

export function LiteStatusBar(props: Props) {
  const { vault, message, count, version, productName, exMode, highlighter, onDismiss } = props;
  const [details, setDetails] = useState(false);
  const path = vault ? vault.root + '（' + KIND_LABELS[vault.kind] + '）' : 'フォルダ未選択';
  return (
    <div className="ApplicationStatusBarArea lite-status-bar" role="status" data-key-panel="ToolBar">
      <button className="ApplicationStatusBarArea__mode-indicator" data-tip={productName ?? 'Thinktank Tiny'}
        data-tip-side="right" aria-label="フォルダ設定" onClick={props.onFolder}><Laptop size={14} /></button>
      <div className="ApplicationStatusBarArea__indicator-divider" />
      <button className="ApplicationStatusBarArea__panel-display-mode-btn"
        data-tip={props.thinkMode ? 'Editモードへ切り替え' : 'Thinkモードへ切り替え（Seeds・Harvest）'}
        data-tip-side="right" aria-label={props.thinkMode ? 'Editモードに切り替え' : 'Thinkモードに切り替え'}
        onClick={props.onToggleMode}>{props.thinkMode ? <Columns4 size={14} /> : <Columns2 size={14} />}</button>
      <div className="ApplicationStatusBarArea__indicator-divider" />
      {highlighter}
      {exMode && <span className="lite-status-bar__exmode">[{exMode}]</span>}
      {message && <div className={'lite-notice' + (message.level === 'error' ? ' lite-notice--error' : '')}>
        <span title={message.text}>{message.text}</span>
        {message.reloadFromDisk && <button onClick={message.reloadFromDisk}>保存せず読み直す</button>}
        <button aria-label="知らせを消す" onClick={onDismiss}><X size={12} /></button>
      </div>}
      <span className="lite-stats" ref={props.stats} />
      <div className="ApplicationStatusBarArea__modes">
        <button aria-label="Status" data-tip="Status" aria-expanded={details} className="ApplicationStatusBarArea__mode-btn"
          onClick={() => setDetails(!details)}><Info size={14} /></button>
        <button aria-label="ハイライト入力" data-tip="Highlighter" className="ApplicationStatusBarArea__mode-btn ApplicationStatusBarArea__mode-btn--active"
          onClick={props.onHighlight}><Highlighter size={14} /></button>
        <button aria-label="一覧を検索" data-tip="Search" data-tip-side="left" className="ApplicationStatusBarArea__mode-btn"
          onClick={props.onSearch}><Search size={14} /></button>
      </div>
      {details && <div className="lite-details" onKeyDown={e => { if (e.key === 'Escape') setDetails(false); }}>
        <strong>{productName ?? 'Thinktank Tiny'} {version}　{count} 件</strong>
        <button onClick={() => { setDetails(false); props.onFolder(); }}><FolderOpen size={14} /> {path}</button>
        {message && <span>{message.text}</span>}
      </div>}
    </div>
  );
}
