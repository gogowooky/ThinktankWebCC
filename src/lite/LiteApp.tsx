/**
 * LiteApp.tsx
 * 簡易版（Thinktank Lite）の画面の組み立て。本体の AppLayout と同じく
 * Edit モードを基本に、Think モードでだけ Seeds・Harvest を読み込む。
 */
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { applyPanelThemeCss } from '../utils/panelTheme';
import type { LiteHost } from './host/hostTypes';
import { LiteThinktankPanel } from './components/LiteThinktankPanel/LiteThinktankPanel';
import { LiteWorkingPanel } from './components/LiteWorkingPanel/LiteWorkingPanel';
import { buildLiteEditorSettings } from './components/LiteWorkingPanel/liteEditorStyles';
import { LiteStatusBar } from './components/LiteLayout/LiteStatusBar';
import { useLiteController } from './useLiteController';
import { useLiteKeyBindings } from './keybindings/useLiteKeyBindings';
import { useLiteContentSearch } from './components/LiteThinktankPanel/useLiteContentSearch';
import { LiteHighlighterBar } from './components/LiteLayout/LiteHighlighterBar';
import { useLiteBindingMemo } from './hooks/useLiteBindingMemo';
import { COLOR_BINDING_MEMO_TITLE, colorStoreOfMemo } from './services/liteColorBinding';
import { addHighlighterGroup } from './services/liteHighlighter';
import { useLiteCursorOpen } from './useLiteCursorOpen';
import { useTooltipFit } from './hooks/useTooltipFit';
import type { ContentType } from '../types';
import '../components/Layout/AppLayout.css';
import './LiteApp.css';
import './liteTooltip.css';

// 本体と同じパネルの色（docs/DefaultColor.md の <Panel>.Theme）を :root に入れる（色のメモを読んだら入れ直す）
applyPanelThemeCss(undefined);
const Seeds = lazy(() => import('./components/LiteSidePanels/LiteSeeds'));
const Harvest = lazy(() => import('./components/LiteSidePanels/LiteHarvest'));

export function LiteApp({ host }: { host: LiteHost }) {
  const c = useLiteController(host);
  // 本体の TextEditor.ColorBinding.Load と同じく、ThinktankColorBinding メモの色で既定を上書きする
  const colorMemo = useLiteBindingMemo(c.vault, c.metas, COLOR_BINDING_MEMO_TITLE);
  const colorStore = useMemo(() => colorStoreOfMemo(colorMemo), [colorMemo]);
  useEffect(() => { applyPanelThemeCss(colorStore); }, [colorStore]);
  // URL／path のリンク色は、編集欄の URL と同じ色（TextEditor.Url.Style）にそろえる
  useEffect(() => {
    const color = colorStore?.['TextEditor.Url.Style']?.Color;
    document.documentElement.style.setProperty('--lite-url-color', color && color !== 'undefined' ? color : '#0000ff');
  }, [colorStore]);
  useTooltipFit();
  const baseSettings = useMemo(() => buildLiteEditorSettings(colorStore), [colorStore]);
  const { editorOptions, highlighter } = c.settings;
  const editorSettings = useMemo(() => ({
    ...baseSettings,
    ...editorOptions,
    fontSize: c.settings.fontSize,
    highlightWord: highlighter.text,
    highlightMatchCase: highlighter.matchCase,
    highlightIsRegex: highlighter.isRegex,
    highlightMatchWidth: highlighter.matchWidth,
  }), [baseSettings, editorOptions, highlighter, c.settings.fontSize]);
  const readOnly = c.vault?.readOnly ?? true;
  const { setMessage, updateSettings, info } = c;
  const onSearchError = useCallback((text: string) => setMessage({ text, level: 'error' }), [setMessage]);
  // 本体の useContentSearch と同じく、コンテンツで絞り込んだ語を Highlighter に足す
  const onContentSearch = useCallback((query: string) => {
    updateSettings((s) => ({ ...s, highlighter: { ...s.highlighter, text: addHighlighterGroup(s.highlighter.text, query) } }));
  }, [updateSettings]);
  const search = useLiteContentSearch({
    host, vaultKey: c.vault, metas: c.metas, onError: onSearchError, beforeSearch: c.flushEditor, onSearch: onContentSearch,
  });
  const cursor = useLiteCursorOpen(host, c, search);
  const keys = useLiteKeyBindings({
    vault: c.vault,
    metas: c.metas,
    currentOption: (option) => editorSettings[option],
    openText: (text) => { void cursor.openText(text); },
    openThink: (id) => { void c.openThink(id, undefined, true, true); },
    back: () => { void c.goBack(); },
    forward: () => { void c.goForward(); },
    updateSettings: c.updateSettings,
    highlighter: cursor.highlighter,
    updateHighlighter: cursor.updateHighlighter,
    focusHighlighter: cursor.focusHighlighter,
    linkTagForSource: cursor.linkTagForSource,
    loadLinkFile: cursor.loadLinkFile,
    onResult: info,
  });
  const setVisibleTypes = useCallback(
    (visibleTypes: ContentType[]) => updateSettings((s) => ({ ...s, visibleTypes })),
    [updateSettings],
  );

  const stats = useRef<HTMLSpanElement>(null);
  const [selection, setSelection] = useState<Set<string> | null>(null);
  const [projectId, setProjectId] = useState('');
  const [seedsOpen, setSeedsOpen] = useState(false);
  const [harvestOpen, setHarvestOpen] = useState(false);
  const [hasHarvest, setHasHarvest] = useState(false);
  const think = c.settings.thinkMode;
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    if (!think) return;
    const narrow = window.matchMedia('(max-width: 1130px)');
    const resize = () => {
      setCompact(narrow.matches);
      if (narrow.matches && seedsOpen && harvestOpen) setSeedsOpen(false);
    };
    resize();
    narrow.addEventListener('change', resize);
    return () => narrow.removeEventListener('change', resize);
  }, [think, seedsOpen, harvestOpen]);
  const listCovered = think && compact && (seedsOpen || harvestOpen);
  useEffect(() => { setProjectId(''); }, [c.vault]);
  const sideProps = {
    vault: c.vault, items: c.metas, doc: c.doc, projectId, editor: editorSettings,
    create: c.createThink, openThink: c.openThink, message: c.info,
    openText: (text: string) => { void cursor.openText(text); },
  };
  const openSide = (side: 'seeds' | 'harvest', open: boolean) => {
    if (side === 'seeds') setSeedsOpen(open);
    else {
      setHarvestOpen(open);
      if (open) setHasHarvest(true);
    }
    if (open && window.innerWidth <= 1130) {
      if (side === 'seeds') setHarvestOpen(false);
      else setSeedsOpen(false);
    }
  };
  const preferences = {
    settings: c.settings,
    editor: editorSettings,
    update: (patch: Partial<typeof c.settings>) => {
      if (patch.showTabs === false) c.setTabs(old => old.filter(t => t.id === c.doc?.id));
      updateSettings(patch);
    },
  };
  const showView = (view: typeof c.thinktankView) => {
    if (listCovered) { setSeedsOpen(false); setHarvestOpen(false); }
    c.setThinktankView(view);
    if (!c.settings.isListOpen) updateSettings({ isListOpen: true });
  };
  const toggleList = (step = false) => updateSettings(s =>
    step && s.isListOpen && s.listWidth > 200
      ? { ...s, listWidth: Math.max(200, s.listWidth - 100) }
      : { ...s, isListOpen: !s.isListOpen });
  const focusColumn = (target: EventTarget) => {
    if (!(target instanceof Element)) return;
    const column = target.closest<HTMLElement>('[data-key-panel]')?.dataset.keyPanel;
    if (column && document.body.dataset.focusColumn !== column) document.body.dataset.focusColumn = column;
  };
  return (
    <div className="ApplicationContainer lite-app" data-host={host.kind}
      onFocusCapture={e => focusColumn(e.target)} onPointerDownCapture={e => focusColumn(e.target)}
      onKeyDownCapture={e => {
        if (e.defaultPrevented || !e.ctrlKey || e.altKey || e.nativeEvent.isComposing) return;
        const key = e.key.toLowerCase();
        if (key === 'w' && c.doc) {
          e.preventDefault();
          void c.closeThink();
        } else if (key === 'tab' && c.tabs.length > 1) {
          e.preventDefault();
          const index = c.tabs.findIndex(t => t.id === c.doc?.id);
          const next = (index + (e.shiftKey ? -1 : 1) + c.tabs.length) % c.tabs.length;
          void c.openThink(c.tabs[next].id, undefined, true, true);
        }
      }}>
      <div className="ApplicationLayout lite-app__layout" data-think={think}
        data-sides={think ? Number(seedsOpen) + Number(harvestOpen) : 0}>
        <LiteThinktankPanel
          key={c.vault?.info.root ?? ''}
          preferences={preferences}
          onSelectionChange={think ? setSelection : undefined}
          onMessage={info}
          isOpen={c.settings.isListOpen && !listCovered}
          width={c.settings.listWidth}
          view={c.thinktankView}
          onToggle={listCovered ? () => showView(c.thinktankView) : toggleList}
          onResize={(dx) => c.updateSettings((s) => ({ ...s, listWidth: Math.min(800, Math.max(180, s.listWidth + dx)) }))}
          onResizeEnd={() => {}}
          onSetView={showView}
          items={c.metas}
          loading={c.loading}
          filter={c.filter}
          onFilterChange={c.setFilter}
          onFilterCommit={cursor.addToHighlighter}
          search={search}
          visibleTypes={c.settings.visibleTypes}
          onVisibleTypesChange={setVisibleTypes}
          openId={c.doc?.id ?? null}
          onOpen={c.openThink}
          onNew={() => { void c.createThink(); }}
          onReload={() => { void c.reloadList(); }}
          onRebuild={() => { void c.rebuildList(); }}
          listProgress={c.listProgress}
          onTrashOpen={() => { void c.trashOpen(); }}
          vault={c.vault?.info ?? null}
          readOnly={readOnly}
          recentRoots={c.settings.recentRoots}
          onPickFolder={() => { void c.pickFolder(); }}
          onOpenRoot={(root, create) => { void c.openVault(root, create); }}
          cliApi={host}
        />
        {think && <Suspense fallback={null}>
          <Seeds key={c.vault?.info.root} {...sideProps} checked={selection} selectProject={setProjectId}
            expanded={seedsOpen} setExpanded={value => openSide('seeds', value)}
            width={c.settings.seedsWidth} resize={seedsWidth => updateSettings({ seedsWidth })} />
        </Suspense>}
        <LiteWorkingPanel
          key={'working-' + (c.vault?.info.root ?? '')}
          vault={c.vault}
          items={c.metas}
          openDocument={c.openThink}
          doc={c.doc}
          editorKey={c.editorKey}
          editorRef={c.editorRef}
          title={c.title}
          dirty={c.dirty}
          readOnly={readOnly}
          viewMode={c.settings.viewMode}
          settings={editorSettings}
          jump={c.jump}
          focusEditor={c.focusEditor}
          canBack={c.history.back.length > 0}
          canForward={c.history.forward.length > 0}
          onBack={() => { void c.goBack(); }}
          onForward={() => { void c.goForward(); }}
          preferences={preferences}
          tabs={c.tabs}
          onClose={id => { void c.closeThink(id); }}
          onStats={text => { if (stats.current) stats.current.textContent = text; }}
          onFlush={() => { void c.flushEditor(); }}
          onCreate={() => {
            if (!c.vault) showView('folder');
            else if (readOnly) showView('list');
            else void c.createThink();
          }}
          onSetViewMode={(mode) => { void c.setViewMode(mode); }}
          onDirtyChange={c.setDirty}
          onTitleChange={c.setTitle}
          onSave={c.save}
          onOpenText={(text) => { void cursor.openText(text); }}
          onOpenThink={(id) => { void c.openThink(id); }}
          thinkTagFor={c.thinkTagFor}
          resolveDroppedPaths={(files) => host.droppedFiles(files)}
          onMessage={c.info}
          runKey={keys.runKey}
          onPreviewClosedHeadings={(closed) => { void c.savePreviewFolding(closed); }}
        />
        {(think || hasHarvest) && <Suspense fallback={null}>
          <Harvest key={c.vault?.info.root} {...sideProps} host={host} visible={think}
            currentText={() => c.editorRef.current?.text() ?? c.doc?.content ?? ''}
            expanded={think && harvestOpen} setExpanded={value => openSide('harvest', value)}
            width={c.settings.harvestWidth} resize={harvestWidth => updateSettings({ harvestWidth })} />
        </Suspense>}
      </div>
      <LiteStatusBar
        vault={c.vault?.info ?? null}
        message={c.message}
        count={c.metas.length}
        version={c.hello?.version ?? ''}
        productName={c.hello?.productName}
        exMode={keys.exMode}
        highlighter={(
          <LiteHighlighterBar
            inputRef={cursor.highlighterInputRef}
            value={highlighter}
            onChange={cursor.updateHighlighter}
            onLeave={() => c.editorRef.current?.focus()}
          />
        )}
        stats={stats}
        onFolder={() => showView('folder')}
        thinkMode={think}
        onToggleMode={() => updateSettings({ thinkMode: !think })}
        onHighlight={cursor.focusHighlighter}
        onSearch={() => {
          showView('list');
          const options = c.settings.listOptions;
          if (!options.filters.title) updateSettings({ listOptions: { ...options, filters: { ...options.filters, title: true } } });
          requestAnimationFrame(() => document.querySelector<HTMLInputElement>('.unified-filter-text-input')?.focus());
        }}
        onDismiss={() => c.setMessage(null)}
      />
    </div>
  );
}
