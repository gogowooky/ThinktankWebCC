/**
 * useLiteCursorOpen.ts
 * カーソル位置の URL・パス・タグを開く処理（本体の DoOnCursorPos:*:Open に当たる）と、
 * linkファイルの用意、Highlighter の状態をまとめる。開く先は簡易版の画面（一覧・エディタ）と、ホストの既定のアプリ。
 */
import { useCallback, useMemo, useRef } from 'react';
import type { EditorJump } from '../utils/editorJump';
import { parseLinkFile, type LinkFile, type LinkSource } from '../utils/linkFormat';
import { buildGoogleRouteUrl, buildWebSearchTagUrl, buildYahooTransferUrl } from '../utils/searchTagUrls';
import { linkTargetKey } from '../../shared/linkTarget';
import { TTShortcutManager } from '../views/TTShortcutManager';
import { CONTENT_TYPES } from '../types';
import type { LiteHost } from './host/hostTypes';
import { metaOfDoc } from './models/LiteVault';
import { getOrCreateLinkThink, linkTagOfResult } from './models/liteLinkFiles';
import { classifyCursorText } from './services/liteCursorTarget';
import { addHighlighterGroup } from './services/liteHighlighter';
import type { LiteHighlighter } from './services/liteSettings';
import type { LiteContentSearch } from './components/LiteThinktankPanel/useLiteContentSearch';
import type { useLiteController } from './useLiteController';

type Controller = ReturnType<typeof useLiteController>;

const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err));

/** [:名前] で始まる行へカーソルを送る（本体の DoOnCursorPos:Anchor:Open と同じ）。見つからなければ false */
function jumpToAnchor(name: string): boolean {
  const editor = TTShortcutManager.instance.activeEditor;
  const model = editor?.getModel?.();
  if (!editor || !model) return false;
  const tag = `[:${name}]`;
  for (let i = 1; i <= model.getLineCount(); i++) {
    if (model.getLineContent(i).trimStart().startsWith(tag)) {
      editor.setPosition({ lineNumber: i, column: 1 });
      editor.revealLineInCenter(i);
      return true;
    }
  }
  return false;
}

export function useLiteCursorOpen(host: LiteHost, c: Controller, search: LiteContentSearch) {
  const { info, fail, updateSettings, setFilter, setThinktankView, openThink, vault, metas, setMetas, hello } = c;
  const highlighterInputRef = useRef<HTMLInputElement>(null);
  const metasRef = useRef(metas);
  metasRef.current = metas;
  const settingsRef = useRef(c.settings);
  settingsRef.current = c.settings;
  // 同じリンク先を続けて渡されても（作っている途中でも）linkファイルを1件だけ作る（本体と同じ）
  const pendingLinks = useRef(new Map<string, Promise<string>>());

  const highlighter = useCallback(() => settingsRef.current.highlighter, []);
  const updateHighlighter = useCallback((update: (h: LiteHighlighter) => LiteHighlighter) => {
    updateSettings((s) => ({ ...s, highlighter: update(s.highlighter) }));
  }, [updateSettings]);
  const addToHighlighter = useCallback((word: string) => {
    updateHighlighter((h) => ({ ...h, text: addHighlighterGroup(h.text, word) }));
  }, [updateHighlighter]);

  /** 行き先が検索語なら、開く前に Highlighter をその語にする（本体の openThinkAtTarget と同じ） */
  const openThinkAt = useCallback(async (id: string, jump?: EditorJump) => {
    if (jump?.kind === 'search') updateHighlighter((h) => ({ ...h, text: jump.word }));
    await openThink(id, jump, true, true);
  }, [openThink, updateHighlighter]);

  const showList = useCallback(() => {
    updateSettings((s) => ({ ...s, isListOpen: true }));
    setThinktankView('list');
  }, [setThinktankView, updateSettings]);

  const openExternal = useCallback(async (target: string, label = target) => {
    await host.openExternal(target);
    info(`開きました: ${label}`);
  }, [host, info]);

  const loadLinkFile = useCallback(async (id: string): Promise<LinkFile | null> => {
    const doc = await vault?.load(id);
    return doc ? parseLinkFile(doc.content) : null;
  }, [vault]);

  const openText = useCallback(async (text: string) => {
    const target = classifyCursorText(text);
    try {
      switch (target.kind) {
        case 'think':
          await openThinkAt(target.id, target.jump);
          return;
        case 'linkThink': {
          const file = await loadLinkFile(target.id);
          if (file) await openExternal(file.link);
          else await openThink(target.id, undefined, true, true);
          return;
        }
        case 'external':
          await openExternal(target.target);
          return;
        case 'webSearch': {
          const built = await buildWebSearchTagUrl(target.text);
          if ('error' in built) info(built.error);
          else await openExternal(built.url, `WebSearch [${built.label}]`);
          return;
        }
        case 'route': {
          const built = target.service === 'GoogleRoute' ? buildGoogleRouteUrl(target.arg) : buildYahooTransferUrl(target.arg);
          if ('error' in built) info(built.error);
          else await openExternal(built.url, `${target.service} [${built.label}]`);
          return;
        }
        case 'titleFilter':
          showList();
          setFilter(target.value);
          if (target.allTypes) updateSettings((s) => ({ ...s, visibleTypes: [...CONTENT_TYPES] }));
          info(target.allTypes ? `全種別を対象に [${target.value}] でタイトル検索しました` : `タグ [${target.value}] でタイトル検索しました`);
          return;
        case 'contentSearch':
          showList();
          await search.search(target.value);
          info(`コンテンツ [${target.value}] で検索しました`);
          return;
        case 'anchorJump':
          info(jumpToAnchor(target.name) ? `アンカー [:${target.name}] へ移動しました` : `アンカー [:${target.name}] が見つかりませんでした`);
          return;
        case 'anchorHighlight':
          updateHighlighter((h) => ({ ...h, text: target.name }));
          info(`Highlighter を [${target.name}] に設定しました`);
          return;
        case 'unsupported':
          info(target.message);
      }
    } catch (err) {
      fail(errorText(err));
    }
  }, [fail, info, loadLinkFile, openExternal, openThink, openThinkAt, search, setFilter, showList, updateHighlighter, updateSettings]);

  const linkTagForSource = useCallback((source: LinkSource): Promise<string> => {
    if (!vault) return Promise.reject(new Error('フォルダを開いていません'));
    if (vault.readOnly) return Promise.reject(new Error('このフォルダは閲覧専用です（Markdownバックアップ）。'));
    const key = linkTargetKey(source.target);
    const pending = pendingLinks.current.get(key);
    if (pending) return pending;
    const run = (async () => {
      const result = await getOrCreateLinkThink(host, vault, metasRef.current, source, hello?.machineName ?? '');
      if (result.created) {
        const doc = await vault.load(result.id);
        if (doc) {
          const meta = metaOfDoc(doc);
          metasRef.current = [meta, ...metasRef.current];
          setMetas((list) => [meta, ...list.filter((m) => m.id !== meta.id)]);
        }
      }
      return linkTagOfResult(result, source);
    })();
    pendingLinks.current.set(key, run);
    const release = () => { if (pendingLinks.current.get(key) === run) pendingLinks.current.delete(key); };
    run.then(release, release);
    return run;
  }, [hello, host, setMetas, vault]);

  const focusHighlighter = useCallback(() => {
    const input = highlighterInputRef.current;
    input?.focus();
    input?.select();
  }, []);

  return useMemo(() => ({
    openText, openThinkAt, loadLinkFile, linkTagForSource, highlighter, updateHighlighter, addToHighlighter,
    focusHighlighter, highlighterInputRef,
  }), [openText, openThinkAt, loadLinkFile, linkTagForSource, highlighter, updateHighlighter, addToHighlighter, focusHighlighter]);
}
