/**
 * LiteApp.tsx
 * 簡易版（Thinktank Lite）の画面の組み立て。本体の AppLayout と同じく
 * [Thinktank パネル | Working パネル] を横に並べ、下にステータスバーを置く（Seeds・Harvest・AI は無い）。
 */
import { useCallback, useMemo } from 'react';
import { applyPanelThemeCss } from '../utils/panelTheme';
import type { LiteHost } from './host/hostTypes';
import { LiteThinktankPanel } from './components/LiteThinktankPanel/LiteThinktankPanel';
import { LiteWorkingPanel } from './components/LiteWorkingPanel/LiteWorkingPanel';
import { buildLiteEditorSettings } from './components/LiteWorkingPanel/liteEditorStyles';
import { LiteStatusBar } from './components/LiteLayout/LiteStatusBar';
import { useLiteController } from './useLiteController';
import { useLiteKeyBindings } from './keybindings/useLiteKeyBindings';
import { useLiteContentSearch } from './components/LiteThinktankPanel/useLiteContentSearch';
import type { ContentType } from '../types';
import '../components/Layout/AppLayout.css';
import './LiteApp.css';

// 本体と同じパネルの色（docs/DefaultColor.md の <Panel>.Theme）を :root に入れる
applyPanelThemeCss(undefined);

export function LiteApp({ host }: { host: LiteHost }) {
  const c = useLiteController(host);
  const baseSettings = useMemo(() => buildLiteEditorSettings(), []);
  const editorOptions = c.settings.editorOptions;
  const editorSettings = useMemo(() => ({ ...baseSettings, ...editorOptions }), [baseSettings, editorOptions]);
  const exMode = useLiteKeyBindings({
    vault: c.vault,
    metas: c.metas,
    currentOption: (option) => editorSettings[option],
    openText: (text) => { void c.openText(text); },
    back: () => { void c.goBack(); },
    forward: () => { void c.goForward(); },
    updateSettings: c.updateSettings,
  });
  const readOnly = c.vault?.readOnly ?? true;
  const { setMessage, updateSettings } = c;
  const onSearchError = useCallback((text: string) => setMessage({ text, level: 'error' }), [setMessage]);
  const search = useLiteContentSearch({
    host, vaultKey: c.vault, metas: c.metas, onError: onSearchError, beforeSearch: c.flushEditor,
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
          search={search}
          visibleTypes={c.settings.visibleTypes}
          onVisibleTypesChange={setVisibleTypes}
          openId={c.doc?.id ?? null}
          onOpen={(id) => { void c.openThink(id); }}
          onNew={() => { void c.createThink(); }}
          onReload={() => { void c.reloadList(); }}
          onTrashOpen={() => { void c.trashOpen(); }}
          vault={c.vault?.info ?? null}
          readOnly={readOnly}
          recentRoots={c.settings.recentRoots}
          onPickFolder={() => { void c.pickFolder(); }}
          onOpenRoot={(root, create) => { void c.openVault(root, create); }}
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
          onOpenText={(text) => { void c.openText(text); }}
          onOpenThink={(id) => { void c.openThink(id); }}
          thinkTagFor={c.thinkTagFor}
          resolveDroppedPaths={(files) => host.droppedFiles(files)}
          onMessage={c.info}
          onPreviewClosedHeadings={(closed) => { void c.savePreviewFolding(closed); }}
        />
      </div>
      <LiteStatusBar
        vault={c.vault?.info ?? null}
        message={c.message}
        count={c.metas.length}
        version={c.hello?.version ?? ''}
        exMode={exMode}
        onDismiss={() => c.setMessage(null)}
      />
    </div>
  );
}
