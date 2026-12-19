/**
 * LiteThinktankPanel.tsx
 * 簡易版の Thinktank パネル（Think 一覧・AI CLI・設定）。本体の ThinktankPanel と同じく
 * 縦型タブバー＋開閉できる Area＋幅を変える Splitter の組で、Area の中身は一覧・AI CLI・設定の3つ。
 * 一覧の上には本体と同じ検索欄（ThinktankSearchBar：コンテンツで絞り込み＋種別ボタン）を置く。
 */
import { useMemo } from 'react';
import { DatabaseZap, FilePlus, List, RefreshCw, Settings, Terminal, Trash2, X } from 'lucide-react';
import { PanelArea } from '../../../components/Layout/PanelArea';
import { Splitter } from '../../../components/Layout/Splitter';
import { ThinktankSearchBar } from '../../../components/ThinktankPanel/ThinktankSearchBar';
import { CONTENT_TYPES, type ContentType } from '../../../types';
import type { ListProgress, VaultInfo } from '../../host/hostTypes';
import type { LiteThinkMeta } from '../../models/LiteVault';
import { filterByTypes, LITE_SEARCH_LIMIT } from '../../models/liteSearch';
import type { LiteContentSearch } from './useLiteContentSearch';
import { LiteTabBar, LiteTabButton } from '../LiteLayout/LiteTabBar';
import { LiteSettingsView } from './LiteSettingsView';
import { LiteAiCliView, type AiCliApi } from './LiteAiCliView';
import { LiteListProgress } from './LiteListProgress';
import { LiteThoughtsList } from './LiteThoughtsList';
import '../../../components/Layout/MenuRibbon.css';
import '../../../components/ThinktankPanel/ThinktankPanel.css';
import '../../../components/ThinktankPanel/ThinktankArea.css';
import '../../../components/ThinktankPanel/ThinktankMenuRibbon.css';

export type LiteThinktankView = 'list' | 'folder' | 'aicli';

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
  /** タイトルの絞り込みを Enter で確定したとき（本体と同じく、語を Highlighter に足す） */
  onFilterCommit?(filter: string): void;
  search: LiteContentSearch;
  visibleTypes: readonly ContentType[];
  onVisibleTypesChange(types: ContentType[]): void;
  openId: string | null;
  onOpen(id: string): void;
  onNew(): void;
  onReload(): void;
  /** キャッシュを捨てて全ファイルを読み直す */
  onRebuild(): void;
  /** 一覧のキャッシュを作っている間の進み具合（作っていなければ null） */
  listProgress: ListProgress | null;
  onTrashOpen(): void;
  vault: VaultInfo | null;
  readOnly: boolean;
  recentRoots: readonly string[];
  onPickFolder(): void;
  onOpenRoot(root: string, create: boolean): void;
  /** AI CLI の状態・実行（ホストが裏で動かす）。LiteHost をそのまま渡す */
  cliApi: AiCliApi;
}

const VIEW_NAMES: Record<LiteThinktankView, string> = { list: 'Think一覧', folder: '設定', aicli: 'AI CLI' };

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
  const { isOpen, width, view, items, filter, openId, vault, readOnly, search, visibleTypes, onVisibleTypesChange } = props;
  const typeSet = useMemo(() => new Set(visibleTypes), [visibleTypes]);
  // 本体の ThinktankArea と同じ順：検索を確定していれば検索結果、なければ全件 → 種別 → タイトルの絞り込み
  const visible = useMemo(
    () => filterThinks(filterByTypes(search.results ?? items, typeSet), filter),
    [search.results, items, typeSet, filter],
  );
  const toggleType = (t: ContentType) => {
    onVisibleTypesChange(CONTENT_TYPES.filter((x) => (x === t ? !typeSet.has(x) : typeSet.has(x))));
  };
  const folderName = vault ? vault.root.split(/[\\/]/).filter(Boolean).pop() : undefined;

  return (
    <div className="thinktank-panel" data-key-panel="Thinktank">
      <LiteTabBar panelId="thinktank" isOpen={isOpen} onToggle={props.onToggle} bottomLabel={folderName}>
        <LiteTabButton active={view === 'list'} tip="Think一覧" label="ThinktankList" onClick={() => props.onSetView('list')}>
          <List size={16} />
        </LiteTabButton>
        <LiteTabButton active={view === 'aicli'} tip="AI CLI" label="ThinktankAiCli" onClick={() => props.onSetView('aicli')}>
          <Terminal size={16} />
        </LiteTabButton>
        <LiteTabButton active={view === 'folder'} tip="設定" label="Thinktank設定" onClick={() => props.onSetView('folder')}>
          <Settings size={16} />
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
                <button className="menu-ribbon__btn menu-ribbon__btn--icon" data-tip="キャッシュを作り直す（全ファイルを読み直す）"
                  aria-label="キャッシュを作り直す" onClick={props.onRebuild} disabled={!vault || props.loading}>
                  <DatabaseZap size={14} />
                </button>
                <button className="menu-ribbon__btn menu-ribbon__btn--icon" data-tip="開いている Think を削除（trash へ移す）"
                  aria-label="開いている Think を削除" onClick={props.onTrashOpen} disabled={!openId || readOnly}>
                  <Trash2 size={14} />
                </button>
                <span className="menu-ribbon__spacer" />
                <span className="menu-ribbon__label" aria-label="件数">{visible.length}/{items.length}</span>
              </div>
              {props.listProgress && <LiteListProgress progress={props.listProgress} />}
              <div className="lite-search">
                <input
                  className="lite-search__input"
                  value={filter}
                  placeholder="タイトル・ID で絞り込み"
                  aria-label="タイトル・ID で絞り込み"
                  onChange={(e) => props.onFilterChange(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && filter.trim()) props.onFilterCommit?.(filter.trim()); }}
                />
                {filter && (
                  <button className="lite-search__clear" aria-label="絞り込みを消す" onClick={() => props.onFilterChange('')}>
                    <X size={12} />
                  </button>
                )}
              </div>
              <ThinktankSearchBar
                searchQuery={search.query}
                onSearchQueryChange={search.setQuery}
                onSearch={() => { void search.search(); }}
                loading={search.loading}
                visibleTypes={typeSet}
                onToggleType={toggleType}
                onSelectAllTypes={() => onVisibleTypesChange([...CONTENT_TYPES])}
                onClearAllTypes={() => onVisibleTypesChange([])}
              />
              {search.results && (
                <div className="lite-search-result" aria-label="検索結果">
                  「{search.query.trim()}」の検索結果 {search.results.length}件
                  {search.results.length >= LITE_SEARCH_LIMIT && `（先頭${LITE_SEARCH_LIMIT}件）`}
                </div>
              )}
              <div className="thinktank-area__body">
                <LiteThoughtsList items={visible} openId={openId} onOpen={props.onOpen} />
              </div>
            </>
          ) : view === 'aicli' ? (
            <div className="thinktank-area__body">
              <LiteAiCliView api={props.cliApi} />
            </div>
          ) : (
            <div className="thinktank-area__body">
              <LiteSettingsView vault={vault} recentRoots={props.recentRoots} onPickFolder={props.onPickFolder} onOpenRoot={props.onOpenRoot} />
            </div>
          )}
        </div>
      </PanelArea>
      {isOpen && <Splitter onResize={props.onResize} onResizeEnd={props.onResizeEnd} />}
    </div>
  );
}
