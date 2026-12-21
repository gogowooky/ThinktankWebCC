/**
 * LiteStatusBar.tsx
 * 画面下のステータスバー。開いているフォルダ・直近の知らせ・件数・版を出す。
 */
import { FolderOpen, X } from 'lucide-react';
import { DEFAULT_PRODUCT_NAME, type VaultInfo, type VaultKind } from '../../host/hostTypes';
import type { LiteMessage } from '../../useLiteController';
import type { ReactNode } from 'react';

const KIND_LABELS: Record<VaultKind, string> = { local: 'ローカル運用', backup: 'バックアップ（閲覧のみ）', plain: '.md フォルダ' };

interface Props {
  vault: VaultInfo | null;
  message: LiteMessage | null;
  count: number;
  version: string;
  /** 製品名。ホスト（hello）が名乗る。省略時は DEFAULT_PRODUCT_NAME */
  productName?: string;
  /** キー操作の拡張モード（ExDate・ExOpt）。本体のステータスバーと同じく、入っている間だけ出す */
  exMode: string;
  /** Highlighter 欄（LiteHighlighterBar） */
  highlighter?: ReactNode;
  onDismiss(): void;
}

export function LiteStatusBar({ vault, message, count, version, productName, exMode, highlighter, onDismiss }: Props) {
  return (
    <div className="lite-status-bar" role="status">
      <span className="lite-status-bar__item lite-status-bar__folder" data-tip={vault?.thinksDir ?? ''}>
        <FolderOpen size={12} />
        {vault ? `${vault.root}（${KIND_LABELS[vault.kind]}）` : 'フォルダ未選択'}
      </span>
      {highlighter}
      <span className={`lite-status-bar__item lite-status-bar__message${message?.level === 'error' ? ' lite-status-bar__message--error' : ''}`}>
        {message?.text ?? ''}
        {message?.reloadFromDisk && (
          <button type="button" onClick={message.reloadFromDisk}>保存せず読み直す</button>
        )}
        {message && (
          <button className="lite-status-bar__dismiss" aria-label="知らせを消す" onClick={onDismiss}><X size={10} /></button>
        )}
      </span>
      {exMode && <span className="lite-status-bar__item lite-status-bar__exmode">[{exMode}]</span>}
      <span className="lite-status-bar__item">{vault ? `${count} 件` : ''}</span>
      <span className="lite-status-bar__item lite-status-bar__version">{productName ?? DEFAULT_PRODUCT_NAME} {version}</span>
    </div>
  );
}
