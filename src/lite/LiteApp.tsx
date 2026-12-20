/**
 * LiteApp.tsx
 * 簡易版（Thinktank Lite）の画面の組み立て。本体の AppLayout と同じく
 * [Thinktank パネル | Working パネル] を横に並べ、下にステータスバーを置く（Seeds・Harvest・AI は無い）。
 */
import { useCallback, useEffect, useMemo } from 'react';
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
    highlightWord: highlighter.text,
    highlightMatchCase: highlighter.matchCase,
    highlightIsRegex: highlighter.isRegex,
    highlightMatchWidth: highlighter.matchWidth,
  }), [baseSettings, editorOptions, highlighter]);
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

  return (
    <div className="ApplicationContainer lite-app" data-host={host.kind}>
      <div className="ApplicationLayout lite-app__layout">
        <LiteThinktankPanel
          isOpen={c.settings.isListOpen}
          width={c.settings.listWidth}
          view={c.thinktankView}
          onToggle={() => c.updateSettings((s) => ({ ...s, isListOpen: !s.isListOpen }))}
          onResize={(dx) => c.updateSettings((s) => ({ ...s, listWidth: Math.min(800, Math.max(180, s.listWidth + dx)) }))}
          onResizeEnd={() => {}}
          onSetView={c.setThinktankView}
          items={c.metas}
          loading={c.loading}
          filter={c.filter}
          onFilterChange={c.setFilter}
          onFilterCommit={cursor.addToHighlighter}
          search={search}
          visibleTypes={c.settings.visibleTypes}
          onVisibleTypesChange={setVisibleTypes}
          openId={c.doc?.id ?? null}
          onOpen={(id) => { void c.openThink(id); }}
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
        <LiteWorkingPanel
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
          onClose={() => { void c.closeThink(); }}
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
        onDismiss={() => c.setMessage(null)}
      />
    </div>
  );
}
