/**
 * LiteThinktankPanel.tsx
 * 簡易版の Thinktank パネル（Think 一覧・AI CLI・設定）。本体の ThinktankPanel と同じく
 * 縦型タブバー＋開閉できる Area＋幅を変える Splitter の組で、Area の中身は一覧・AI CLI・設定の3つ。
 * 一覧の上には本体と同じ検索欄（ThinktankSearchBar：コンテンツで絞り込み＋種別ボタン）を置く。
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowDownAZ, CheckSquare, DatabaseZap, FilePlus, Files, LayoutList, ListCheck, ListRestart, Settings, Square, Terminal, Trash2 } from 'lucide-react';
import { ColumnSortDialog } from '../../../components/ThinktankPanel/ColumnSortDialog';
import { FilterSelectDialog } from '../../../components/ThinktankPanel/FilterSelectDialog';
import { ThinktankFilterPanel } from '../../../components/ThinktankPanel/ThinktankFilterPanel';
import { computeDateRange } from '../../../utils/dateUtils';
import { toLocalDate } from '../../../utils/localDateTime';
import type { Preferences } from '../LiteWorkingPanel/LitePreferences';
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
  onSelectionChange?(ids: Set<string>): void;
  isOpen: boolean;
  width: number;
  view: LiteThinktankView;
  preferences: Preferences;
  onMessage(text: string): void;
  onToggle(step: boolean): void;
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

/** タイトル・キーワードと ID に、空白（全角も）で区切ったすべての語を含むものを残す（大文字小文字は区別しない） */
export function filterThinks(items: readonly LiteThinkMeta[], filter: string): LiteThinkMeta[] {
  const words = filter.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...items];
  return items.filter((m) => {
    const hay = `${m.title}\n${m.keywords}\n${m.id}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

export function LiteThinktankPanel(props: Props) {
  const { isOpen, width, view, items, filter, openId, vault, readOnly, search, visibleTypes, onVisibleTypesChange } = props;
  const typeSet = useMemo(() => new Set(visibleTypes), [visibleTypes]);
  const { settings, update } = props.preferences;
  const { listOptions } = settings;
  const { columns, filters, sort } = listOptions;
  const fields = useMemo(() => columns.filter(c => c.visible).map(c => c.field), [columns]);
  const [dialog, setDialog] = useState<'columns' | 'filters' | null>(null);
  const [checked, setChecked] = useState(new Set<string>());
  const { onSelectionChange } = props;
  useEffect(() => onSelectionChange?.(checked), [checked, onSelectionChange]);
  const [only, setOnly] = useState(false);
  const [created, setCreated] = useState('');
  const [createdRange, setCreatedRange] = useState('');
  const [updated, setUpdated] = useState('');
  const [updatedRange, setUpdatedRange] = useState('');
  useEffect(() => {
    if (!dialog) return;
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') setDialog(null); };
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, [dialog]);
  useEffect(() => {
    setChecked(old => {
      if (!old.size) return old;
      const keep = new Set(items.filter(m => old.has(m.id)).map(m => m.id));
      return keep.size === old.size ? old : keep;
    });
  }, [items]);
  const checkRows = useCallback((rows: readonly LiteThinkMeta[], value: boolean) => {
    const next = new Set(checked);
    for (const row of rows) {
      if (value) next.add(row.id);
      else next.delete(row.id);
    }
    setChecked(next);
    if (!next.size) setOnly(false);
  }, [checked]);
  // 通常の更新日降順は Vault で整列済み。チェックやタイトル入力でソートし直さない。
  const ordered = useMemo(() => {
    const rows = search.results ?? items;
    if (!sort.dir || !sort.field || (sort.field === 'UpdatedAt' && sort.dir === 'desc')) return rows;
    const key = ({ Name: 'title', ID: 'id', UpdatedAt: 'updatedAt', ContentType: 'category', Keywords: 'keywords' } as const);
    const field = key[sort.field as keyof typeof key];
    const direction = sort.dir === 'asc' ? 1 : -1;
    const compare = new Intl.Collator('ja', { numeric: true }).compare;
    return [...rows].sort((a, b) => direction * compare(a[field], b[field]));
  }, [items, search.results, sort]);
  const dated = useMemo(() => {
    const from = filters.createdDate && computeDateRange(created, createdRange);
    const modified = filters.updatedDate && computeDateRange(updated, updatedRange);
    let rows = filters.type && typeSet.size !== CONTENT_TYPES.length ? filterByTypes(ordered, typeSet) : ordered;
    if (from) rows = rows.filter(m => {
      const date = m.id.slice(0, 10);
      return date >= from.from && date <= from.to;
    });
    if (modified) rows = rows.filter(m => {
      const date = toLocalDate(m.updatedAt);
      return date >= modified.from && date <= modified.to;
    });
    return rows;
  }, [ordered, typeSet, created, createdRange, updated, updatedRange, filters]);
  const filtered = useMemo(() => filters.title && filter ? filterThinks(dated, filter) : dated, [dated, filter, filters.title]);
  const visible = useMemo(() => only && checked.size ? filtered.filter(m => checked.has(m.id)) : filtered, [only, checked, filtered]);
  const all = useMemo(() => checked.size >= visible.length && visible.length > 0 && visible.every(m => checked.has(m.id)), [checked, visible]);
  const selectTab = (next: LiteThinktankView) => {
    setDialog(null);
    if (isOpen && view === next) props.onToggle(false);
    else props.onSetView(next);
  };
  const toggleType = (t: ContentType) => {
    onVisibleTypesChange(CONTENT_TYPES.filter((x) => (x === t ? !typeSet.has(x) : typeSet.has(x))));
  };
  const folderName = vault ? vault.root.split(/[\\/]/).filter(Boolean).pop() : undefined;

  return (
    <div className="thinktank-panel" data-key-panel="Thinktank">
      <LiteTabBar panelId="thinktank" isOpen={isOpen} onToggle={props.onToggle} bottomLabel={folderName}>
        <LiteTabButton active={view === 'list'} tip="Think一覧" label="ThinktankList" onClick={() => selectTab('list')}>
          <Files size={16} />
        </LiteTabButton>
        <LiteTabButton active={view === 'aicli'} tip="AI CLI" label="ThinktankAiCli" onClick={() => selectTab('aicli')}>
          <Terminal size={16} />
        </LiteTabButton>
        <LiteTabButton active={view === 'folder'} tip="設定" label="Thinktank設定" onClick={() => selectTab('folder')}>
          <Settings size={16} />
        </LiteTabButton>
      </LiteTabBar>
      <PanelArea panelId="thinktank" isOpen={isOpen} width={width}>
        <div className="thinktank-area">
          <div className="panel-title-row thinktank-area__title-row">Thinktank&gt;{VIEW_NAMES[view]}</div>
          {view !== 'list' && <div className="menu-ribbon thinktank-menu-ribbon" />}
          {view === 'list' ? (
            <>
              <div className="menu-ribbon thinktank-menu-ribbon">
                <button className="menu-ribbon__btn menu-ribbon__btn--icon" data-tip="表示更新" aria-label="一覧を読み直す"
                  onClick={props.onReload} disabled={!vault || props.loading}>
                  <ListRestart size={14} className={props.loading ? 'spin' : undefined} />
                </button>
                <button className="menu-ribbon__btn menu-ribbon__btn--icon" data-tip={all ? '全チェックをクリア' : '表示中を全てチェック'}
                  aria-label={all ? '全チェックをクリア' : '表示中を全てチェック'} disabled={!visible.length}
                  onClick={() => all ? checkRows(items, false) : checkRows(visible, true)}>
                  {all ? <CheckSquare size={14} /> : <Square size={14} />}
                </button>
                <button className="menu-ribbon__btn menu-ribbon__btn--icon" data-tip="チェック済みのみ表示" aria-label="チェック済みのみ表示"
                  aria-pressed={only && !!checked.size} disabled={!checked.size} onClick={() => setOnly(!only)}><ListCheck size={14} /></button>
                <button className="menu-ribbon__btn menu-ribbon__btn--icon" data-tip="表示項目とソート" aria-label="表示項目とソート"
                  aria-pressed={dialog === 'columns'} onClick={() => setDialog(dialog === 'columns' ? null : 'columns')}><ArrowDownAZ size={14} /></button>
                <button className="menu-ribbon__btn menu-ribbon__btn--icon" data-tip="フィルター選択" aria-label="フィルター選択"
                  aria-pressed={dialog === 'filters'} onClick={() => setDialog(dialog === 'filters' ? null : 'filters')}><LayoutList size={14} /></button>
                <button className="menu-ribbon__btn menu-ribbon__btn--icon" data-tip="新しいメモ" aria-label="新しいメモ"
                  onClick={props.onNew} disabled={!vault || readOnly}><FilePlus size={14} /></button>
                <button className="menu-ribbon__btn menu-ribbon__btn--icon" data-tip="キャッシュを作り直す（全ファイルを読み直す）"
                  aria-label="キャッシュを作り直す" onClick={props.onRebuild} disabled={!vault || props.loading}>
                  <DatabaseZap size={14} />
                </button>
                <button className="menu-ribbon__btn menu-ribbon__btn--icon menu-ribbon__btn--danger" data-tip="開いている Think を削除（trash へ移す）"
                  aria-label="開いている Think を削除" onClick={props.onTrashOpen} disabled={!openId || readOnly}>
                  <Trash2 size={14} />
                </button>
                <span className="menu-ribbon__spacer" />
                {checked.size > 0 && <span className="thinktank-ribbon__check-count">✓{checked.size}</span>}
                <span className="thinktank-ribbon__count" aria-label="件数">{visible.length}/{items.length}</span>
              </div>
              {props.listProgress && <LiteListProgress progress={props.listProgress} />}
              {dialog === 'columns' && <ColumnSortDialog columns={columns} sort={sort}
                onColumnsChange={next => { if (next.some(c => c.visible)) update({ listOptions: { ...listOptions, columns: next } }); }}
                onSortChange={next => update({ listOptions: { ...listOptions, sort: next } })} onClose={() => setDialog(null)} />}
              {dialog === 'filters' && <FilterSelectDialog visibility={filters}
                onChange={next => {
                  if (!next.content) search.setQuery('');
                  update({ listOptions: { ...listOptions, filters: next } });
                }} onClose={() => setDialog(null)} />}
              <ThinktankFilterPanel historyKey="tiny-title" textValue={filter} onTextChange={props.onFilterChange}
                textLabel="タイトル・ID で絞り込み" clearLabel="絞り込みを消す"
                createdDate={created} onCreatedDateChange={setCreated} createdRange={createdRange} onCreatedRangeChange={setCreatedRange}
                updatedDate={updated} onUpdatedDateChange={setUpdated} updatedRange={updatedRange} onUpdatedRangeChange={setUpdatedRange}
                showTextFilter={filters.title} showCreatedDateFilter={filters.createdDate} showUpdatedDateFilter={filters.updatedDate}
                onSearch={() => props.onFilterCommit?.(filter.trim())} />
              <ThinktankSearchBar
                showContentFilter={filters.content} showTypeFilter={filters.type}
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
                <LiteThoughtsList items={visible} openId={openId} onOpen={props.onOpen} fields={fields} checked={checked}
                  onCheck={checkRows} singleClick={settings.singleClickOpen} onMessage={props.onMessage} />
              </div>
            </>
          ) : view === 'aicli' ? (
            <div className="thinktank-area__body">
              <LiteAiCliView api={props.cliApi} />
            </div>
          ) : (
            <div className="thinktank-area__body">
              <LiteSettingsView preferences={props.preferences} vault={vault} recentRoots={props.recentRoots} onPickFolder={props.onPickFolder} onOpenRoot={props.onOpenRoot} />
            </div>
          )}
        </div>
      </PanelArea>
      {isOpen && <Splitter onResize={props.onResize} onResizeEnd={props.onResizeEnd} />}
    </div>
  );
}
