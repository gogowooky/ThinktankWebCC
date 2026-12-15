/**
 * LiteThinktankPanel.tsx
 * 簡易版の Thinktank パネル（Think 一覧とフォルダの設定）。本体の ThinktankPanel と同じく
 * 縦型タブバー＋開閉できる Area＋幅を変える Splitter の組で、Area の中身は一覧と設定の2つだけ。
 */
import { useMemo } from 'react';
import { FilePlus, FolderOpen, List, RefreshCw, Trash2, X } from 'lucide-react';
import { PanelArea } from '../../../components/Layout/PanelArea';
import { Splitter } from '../../../components/Layout/Splitter';
import type { VaultInfo } from '../../host/hostTypes';
import type { LiteThinkMeta } from '../../models/LiteVault';
import { LiteTabBar, LiteTabButton } from '../LiteLayout/LiteTabBar';
import { LiteFolderView } from './LiteFolderView';
import { LiteThoughtsList } from './LiteThoughtsList';
import '../../../components/Layout/MenuRibbon.css';
import '../../../components/ThinktankPanel/ThinktankPanel.css';
import '../../../components/ThinktankPanel/ThinktankArea.css';
import '../../../components/ThinktankPanel/ThinktankMenuRibbon.css';

export type LiteThinktankView = 'list' | 'folder';

interface Props {
  isOpen: boolean;
  width: number;
  view: LiteThinktankView;
  onToggle(): void;
  onResize(deltaX: number): void;
  onResizeEnd(): void;
  onSetView(view: LiteThinktankView): void;
  items: readonly LiteThinkMeta[];
  loading: boolean;
  filter: string;
  onFilterChange(filter: string): void;
  openId: string | null;
  onOpen(id: string): void;
  onNew(): void;
  onReload(): void;
  onTrashOpen(): void;
  vault: VaultInfo | null;
  readOnly: boolean;
  recentRoots: readonly string[];
  onPickFolder(): void;
  onOpenRoot(root: string, create: boolean): void;
}

const VIEW_NAMES: Record<LiteThinktankView, string> = { list: 'Think一覧', folder: 'フォルダ' };

/** タイトルと ID に、空白（全角も）で区切ったすべての語を含むものを残す（大文字小文字は区別しない） */
export function filterThinks(items: readonly LiteThinkMeta[], filter: string): LiteThinkMeta[] {
  const words = filter.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...items];
  return items.filter((m) => {
    const hay = `${m.title}\n${m.id}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

export function LiteThinktankPanel(props: Props) {
  const { isOpen, width, view, items, filter, openId, vault, readOnly } = props;
  const visible = useMemo(() => filterThinks(items, filter), [items, filter]);
  const folderName = vault ? vault.root.split(/[\\/]/).filter(Boolean).pop() : undefined;

  return (
    <div className="thinktank-panel" data-key-panel="Thinktank">
      <LiteTabBar panelId="thinktank" isOpen={isOpen} onToggle={props.onToggle} bottomLabel={folderName}>
        <LiteTabButton active={view === 'list'} tip="Think一覧" label="ThinktankList" onClick={() => props.onSetView('list')}>
          <List size={16} />
        </LiteTabButton>
        <LiteTabButton active={view === 'folder'} tip="フォルダ" label="ThinktankFolder" onClick={() => props.onSetView('folder')}>
          <FolderOpen size={16} />
        </LiteTabButton>
      </LiteTabBar>
      <PanelArea panelId="thinktank" isOpen={isOpen} width={width}>
        <div className="thinktank-area">
          <div className="panel-title-row thinktank-area__title-row">Thinktank&gt;{VIEW_NAMES[view]}</div>
          {view === 'list' ? (
            <>
              <div className="menu-ribbon thinktank-menu-ribbon">
                <button className="menu-ribbon__btn menu-ribbon__btn--icon" data-tip="新しいメモ" aria-label="新しいメモ"
                  onClick={props.onNew} disabled={!vault || readOnly}>
                  <FilePlus size={14} />
                </button>
                <button className="menu-ribbon__btn menu-ribbon__btn--icon" data-tip="一覧を読み直す" aria-label="一覧を読み直す"
                  onClick={props.onReload} disabled={!vault}>
                  <RefreshCw size={14} className={props.loading ? 'spin' : undefined} />
                </button>
                <button className="menu-ribbon__btn menu-ribbon__btn--icon" data-tip="開いている Think を削除（trash へ移す）"
                  aria-label="開いている Think を削除" onClick={props.onTrashOpen} disabled={!openId || readOnly}>
                  <Trash2 size={14} />
                </button>
                <span className="menu-ribbon__spacer" />
                <span className="menu-ribbon__label" aria-label="件数">{visible.length}/{items.length}</span>
              </div>
              <div className="lite-search">
                <input
                  className="lite-search__input"
                  value={filter}
                  placeholder="タイトル・ID で絞り込み"
                  aria-label="タイトル・ID で絞り込み"
                  onChange={(e) => props.onFilterChange(e.target.value)}
                />
                {filter && (
                  <button className="lite-search__clear" aria-label="絞り込みを消す" onClick={() => props.onFilterChange('')}>
                    <X size={12} />
                  </button>
                )}
              </div>
              <div className="thinktank-area__body">
                <LiteThoughtsList items={visible} openId={openId} onOpen={props.onOpen} />
              </div>
            </>
          ) : (
            <div className="thinktank-area__body">
              <LiteFolderView vault={vault} recentRoots={props.recentRoots} onPickFolder={props.onPickFolder} onOpenRoot={props.onOpenRoot} />
            </div>
          )}
        </div>
      </PanelArea>
      {isOpen && <Splitter onResize={props.onResize} onResizeEnd={props.onResizeEnd} />}
    </div>
  );
}
