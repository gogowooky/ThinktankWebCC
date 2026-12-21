/**
 * useLiteController.ts
 * 簡易版の画面全体の状態と操作（本体の TTApplication に当たる、ごく小さなもの）。
 * フォルダを開く・一覧・Think を開く／保存する・戻る／進む、を受け持つ（カーソル位置のタグを開くのは useLiteCursorOpen.ts）。
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { EditorJump } from '../utils/editorJump';
import { captionOfLinkFile, formatLinkTagWithCaption, linkTagOfFile, parseLinkFile } from '../utils/linkFormat';
import type { HostHello, ListProgress, LiteHost } from './host/hostTypes';
import { LiteVault, liteDeviceId, metaOfDoc, type LiteEditorState, type LiteThinkDoc, type LiteThinkMeta } from './models/LiteVault';
import {
  DEFAULT_LITE_SETTINGS, parseLiteSettings, serializeLiteSettings, withRecentRoot, type LiteSettings, type LiteViewMode,
} from './services/liteSettings';
import type { LiteTextEditorHandle } from './components/LiteWorkingPanel/LiteTextEditor';
import type { LiteThinktankView } from './components/LiteThinktankPanel/LiteThinktankPanel';

export interface LiteMessage { text: string; level: 'info' | 'error'; reloadFromDisk?: () => void }

const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err));

export function useLiteController(host: LiteHost) {
  const [hello, setHello] = useState<HostHello | null>(null);
  const [settings, setSettings] = useState<LiteSettings>(DEFAULT_LITE_SETTINGS);
  const [vault, setVault] = useState<LiteVault | null>(null);
  const [metas, setMetas] = useState<LiteThinkMeta[]>([]);
  const [loading, setLoading] = useState(false);
  const [listProgress, setListProgress] = useState<ListProgress | null>(null);
  const [doc, setDoc] = useState<LiteThinkDoc | null>(null);
  // 非表示のタブには本文も Monaco のモデルも保持しない。
  const [tabs, setTabs] = useState<{ id: string; title: string }[]>([]);
  const navigation = useRef(0);
  const [title, setTitle] = useState('');
  const [dirty, setDirty] = useState(false);
  const [jump, setJump] = useState<EditorJump | undefined>(undefined);
  // 新しいメモやリンクから開いたときは、すぐ打てるようエディタにフォーカスを移す（一覧から開いたときは一覧に残す）
  const [focusEditor, setFocusEditor] = useState(false);
  const [editorKey, setEditorKey] = useState(0);
  const [history, setHistory] = useState<{ back: string[]; forward: string[] }>({ back: [], forward: [] });
  const [message, setMessage] = useState<LiteMessage | null>(null);
  const [thinktankView, setThinktankView] = useState<LiteThinktankView>('list');
  const [filter, setFilter] = useState('');
  const editorRef = useRef<LiteTextEditorHandle>(null);
  const docRef = useRef(doc);
  docRef.current = doc;
  const vaultRef = useRef(vault);
  vaultRef.current = vault;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const startedRef = useRef(false);

  const info = useCallback((text: string) => setMessage({ text, level: 'info' }), []);
  const fail = useCallback((text: string) => setMessage({ text, level: 'error' }), []);
  const updateSettings = useCallback((patch: Partial<LiteSettings> | ((s: LiteSettings) => LiteSettings)) => {
    setSettings((s) => (typeof patch === 'function' ? patch(s) : { ...s, ...patch }));
  }, []);

  // 設定は変わるたびに少し待ってから書く（幅のドラッグ中に何度も書かない）
  useEffect(() => {
    if (!startedRef.current) return;
    const timer = setTimeout(() => { void host.saveSettings(serializeLiteSettings(settings)).catch(() => {}); }, 500);
    return () => clearTimeout(timer);
  }, [host, settings]);

  const activeId = doc?.id;
  useEffect(() => {
    const name = hello?.productName ?? 'Thinktank Tiny';
    void host.setTitle(activeId ? `${title || '（無題）'} - ${name}` : name).catch(() => {});
  }, [host, activeId, title, hello?.productName]);

  const flushEditor = useCallback(async () => {
    try {
      return (await editorRef.current?.flush()) ?? true;
    } catch (err) {
      fail(`保存できませんでした: ${errorText(err)}`);
      return false;
    }
  }, [fail]);

  const rebuildingRef = useRef(false);
  const listFailedRef = useRef(false);

  // 進み具合は一覧を作っている間だけ届く。キャッシュが温まっていれば reading が来ないので、何も出さずに済む。
  // scanning は件数が決まる前の短い間なので、再キャッシュを頼んだときだけ見せる（普通の読み込みでは点滅させない）
  useEffect(() => host.onListProgress((p) => {
    if (p.phase === 'scanning' && !rebuildingRef.current) return;
    setListProgress(p);
  }), [host]);

  const reloadList = useCallback(async (target: LiteVault | null = vaultRef.current, rebuild = false) => {
    if (!target) return [];
    setLoading(true);
    rebuildingRef.current = rebuild;
    listFailedRef.current = false;
    try {
      const list = await target.list(rebuild);
      setMetas(list);
      return list;
    } catch (err) {
      listFailedRef.current = true;
      fail(`一覧を読めませんでした: ${errorText(err)}`);
      return [];
    } finally {
      rebuildingRef.current = false;
      setListProgress(null);
      setLoading(false);
    }
  }, [fail]);

  /** キャッシュを捨てて全ファイルを読み直す（キャッシュが古い・壊れたと思うときの手当て） */
  const rebuildList = useCallback(async () => {
    const list = await reloadList(vaultRef.current, true);
    // 失敗の通知（fail）を「作り直しました」で上書きしない
    if (vaultRef.current && !listFailedRef.current) info(`キャッシュを作り直しました（${list.length} 件）`);
  }, [info, reloadList]);

  const showDoc = useCallback((loaded: LiteThinkDoc | null, nextJump?: EditorJump, focus = false) => {
    setDoc(loaded);
    docRef.current = loaded;
    const name = loaded ? loaded.content.split('\n', 1)[0] : '';
    setTitle(name);
    if (loaded) setTabs(previous => {
      const tab = { id: loaded.id, title: name };
      if (!settingsRef.current.showTabs) return [tab];
      return previous.some(t => t.id === tab.id) ? previous.map(t => t.id === tab.id ? tab : t) : [...previous, tab];
    });
    setDirty(false);
    setJump(nextJump);
    setFocusEditor(focus);
    setEditorKey((k) => k + 1);
    updateSettings({ lastOpenId: loaded?.id ?? '' });
  }, [updateSettings]);

  const openThink = useCallback(async (id: string, nextJump?: EditorJump, pushHistory = true, focus = false) => {
    const v = vaultRef.current;
    const request = ++navigation.current;
    if (!v || !await flushEditor() || request !== navigation.current) return false;
    try {
      const version = editorRef.current?.version();
      const loaded = await v.load(id);
      if (request !== navigation.current || vaultRef.current !== v) return false;
      if (version !== undefined && version !== editorRef.current?.version()) {
        info('読み込み中に編集されたため、文書の切り替えを中止しました');
        return false;
      }
      if (!loaded) {
        fail(`Think がありません: ${id}`);
        return false;
      }
      const prev = docRef.current?.id;
      if (pushHistory && prev && prev !== id) setHistory((h) => ({ back: [...h.back, prev].slice(-50), forward: [] }));
      showDoc(loaded, nextJump, focus);
      return true;
    } catch (err) {
      fail(`開けませんでした: ${errorText(err)}`);
      return false;
    }
  }, [fail, flushEditor, info, showDoc]);

  const openVault = useCallback(async (root: string, create = false) => {
    if (!root || !await flushEditor()) return;
    navigation.current++;
    try {
      const vaultInfo = await host.openVault(root, create);
      const machine = hello?.machineName ?? (await host.hello()).machineName;
      const next = new LiteVault(host, vaultInfo, liteDeviceId(machine));
      setVault(next);
      vaultRef.current = next;
      setTabs([]);
      setMetas([]);
      setFilter('');
      showDoc(null);
      setHistory({ back: [], forward: [] });
      updateSettings((s) => withRecentRoot(s, vaultInfo.root));
      setThinktankView('list');
      const list = await reloadList(next);
      info(next.readOnly
        ? `Markdownバックアップを閲覧のみで開きました（${list.length} 件）`
        : `${vaultInfo.root} を開きました（${list.length} 件）`);
      return list;
    } catch (err) {
      fail(`フォルダを開けませんでした: ${errorText(err)}`);
      setThinktankView('folder');
      return null;
    }
  }, [fail, flushEditor, hello, host, info, reloadList, showDoc, updateSettings]);

  // 起動: 前回のフォルダと Think を開き直す
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const h = await host.hello();
        if (cancelled) return;
        setHello(h);
        const loaded = parseLiteSettings(h.settingsText);
        setSettings(loaded);
        settingsRef.current = loaded;
        startedRef.current = true;
        await host.ready();
        if (!loaded.vaultRoot) {
          setThinktankView('folder');
          info('ThinkファイルFolder を選んでください');
          return;
        }
        const list = await openVault(loaded.vaultRoot);
        if (list && loaded.lastOpenId && list.some((m) => m.id === loaded.lastOpenId)) await openThink(loaded.lastOpenId, undefined, false);
        if (h.isMainAppRunning) fail('本体（Thinktank）が起動しています。同じ Think を両方で編集すると、後から保存した側が先の変更を検出して止まります。');
      } catch (err) {
        fail(`起動できませんでした: ${errorText(err)}`);
      }
    })();
    return () => { cancelled = true; };
    // 起動時に一度だけ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [host]);

  const save = useCallback(async (id: string, content: string, state: LiteEditorState): Promise<boolean> => {
    const v = vaultRef.current;
    const current = docRef.current;
    if (!v || !current || v.readOnly) return false;
    // 別の Think へ移った後に、前のエディタが閉じぎわ（フォーカスが外れたとき）に保存しようとすることがある。
    // 前の Think は移る前に flush 済みなので、ここで書くと今開いている Think を前の本文で上書きしてしまう
    if (current.id !== id) return false;
    try {
      let outcome = await v.save(current, content, state);
      if (outcome.kind === 'conflict') {
        const overwrite = window.confirm(
          `${outcome.reason}（${current.id}）。\n\nOK: この内容で上書きする（他の版は trash フォルダに残します）\nキャンセル: 保存しない（編集中の内容はエディタに残ります）`,
        );
        if (!overwrite) {
          setMessage({
            level: 'error', text: `保存していません（${outcome.reason}）。編集中の内容はここに残っています。`,
            reloadFromDisk: async () => {
              if (docRef.current !== current || !window.confirm('書きかけを破棄して、ディスク上の内容を読み直しますか？')) return;
              try {
                const latest = await v.load(id);
                if (docRef.current !== current) return;
                if (!latest) setTabs(old => old.filter(t => t.id !== id));
                showDoc(latest);
                await reloadList(v);
                info(latest ? 'ディスク上の内容を読み直しました' : 'このメモは削除されています');
              } catch (err) {
                fail(`読み直せませんでした: ${errorText(err)}`);
              }
            },
          });
          return false;
        }
        outcome = await v.save(current, content, state, true);
      }
      if (outcome.kind === 'saved') {
        docRef.current = outcome.doc;
        setDoc(outcome.doc);
        // カーソル・折り畳みだけの変更では、一覧を再構築しない。
        if (content !== current.content) {
          const meta = metaOfDoc(outcome.doc);
          if (current.record.title !== meta.title) setTabs(old => old.map(t => t.id === id ? { id, title: meta.title } : t));
          setMetas(list => [meta, ...list.filter(m => m.id !== id)].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
          info(`保存しました（${new Date().toLocaleTimeString()}）`);
        }
      }
      return outcome.kind !== 'conflict';
    } catch (err) {
      fail(`保存できませんでした: ${errorText(err)}`);
      return false;
    }
  }, [fail, info, reloadList, showDoc]);

  /** 本体の thinkRefTag と同じ: linkファイルはリンク先に応じたタグ（Caption 付き）、それ以外は [memo:ID] */
  const thinkTagFor = useCallback(async (id: string): Promise<string> => {
    const meta = metas.find((m) => m.id === id);
    if (meta?.category !== 'links') return `[memo:${id}]`;
    const linkDoc = await vaultRef.current?.load(id);
    const file = linkDoc ? parseLinkFile(linkDoc.content) : null;
    return file ? formatLinkTagWithCaption(linkTagOfFile(file), id, captionOfLinkFile(file)) : `[link:${id}]`;
  }, [metas]);

  const creating = useRef(false);
  const createThink = useCallback(async (title = '', category = 'memo', body = '') => {
    const v = vaultRef.current;
    if (!v || v.readOnly || creating.current) return;
    creating.current = true;
    try {
      if (!await flushEditor() || vaultRef.current !== v) return;
      const id = await v.create(new Set(metas.map((m) => m.id)), title, category, { body });
      if (vaultRef.current !== v) return;
      await reloadList(v);
      if (vaultRef.current !== v) return;
      setFilter('');
      if (await openThink(id, undefined, true, true))
        info(title ? '作成しました（' + title + '）' : '新しいメモを作りました。1行目がタイトルになります');
      return id;
    } catch (err) {
      fail(`作れませんでした: ${errorText(err)}`);
    } finally {
      creating.current = false;
    }
  }, [fail, flushEditor, info, metas, openThink, reloadList]);

  const closeThink = useCallback(async (id = docRef.current?.id) => {
    if (!id) return;
    if (id === docRef.current?.id) {
      const index = tabs.findIndex(t => t.id === id);
      const next = tabs[index + 1] ?? tabs[index - 1];
      if (next) {
        if (!await openThink(next.id)) return;
      } else {
        const request = ++navigation.current;
        if (!await flushEditor() || request !== navigation.current) return;
        setHistory(h => ({ back: [...h.back, id].slice(-50), forward: [] }));
        showDoc(null);
      }
    }
    setTabs(old => old.filter(t => t.id !== id));
  }, [tabs, flushEditor, openThink, showDoc]);

  const trashOpen = useCallback(async () => {
    const v = vaultRef.current;
    const current = docRef.current;
    if (!v || !current) return;
    if (!window.confirm(`「${title || '（無題）'}」を削除しますか？\n（ファイルは消さず、trash フォルダへ移します）`)) return;
    try {
      if (!await flushEditor() || docRef.current?.id !== current.id) return;
      navigation.current++;
      await v.trash(current.id);
      setTabs(old => old.filter(t => t.id !== current.id));
      setHistory(h => ({ back: h.back.filter(id => id !== current.id), forward: h.forward.filter(id => id !== current.id) }));
      setMetas((list) => list.filter((m) => m.id !== current.id));
      if (docRef.current?.id === current.id) {
        showDoc(null);
        const next = tabs.find(t => t.id !== current.id);
        if (next && !await openThink(next.id, undefined, false)) return;
      }
      info(`削除しました（trash へ移しました）: ${current.id}`);
    } catch (err) {
      fail(`削除できませんでした: ${errorText(err)}`);
    }
  }, [fail, info, showDoc, title, tabs, flushEditor, openThink]);

  const goBack = useCallback(async () => {
    const target = history.back[history.back.length - 1];
    if (!target) return;
    const cur = docRef.current?.id;
    if (await openThink(target, undefined, false))
      setHistory((h) => ({ back: h.back.slice(0, -1), forward: cur ? [cur, ...h.forward] : h.forward }));
  }, [history.back, openThink]);

  const goForward = useCallback(async () => {
    const target = history.forward[0];
    if (!target) return;
    const cur = docRef.current?.id;
    if (await openThink(target, undefined, false))
      setHistory((h) => ({ back: cur ? [...h.back, cur] : h.back, forward: h.forward.slice(1) }));
  }, [history.forward, openThink]);

  const setViewMode = useCallback(async (mode: LiteViewMode) => {
    // 表示へ切り替える前に、エディタの変更を保存して最新の本文を表示に渡す
    if (mode === 'preview' && !await flushEditor()) return;
    updateSettings({ viewMode: mode });
  }, [flushEditor, updateSettings]);

  const savePreviewFolding = useCallback(async (closedHeadings: string) => {
    const current = docRef.current;
    if (!current || vaultRef.current?.readOnly) return;
    await save(current.id, current.content, { ...current.editorState, closedHeadings });
  }, [save]);

  const pickFolder = useCallback(async () => {
    const picked = await host.pickFolder(settingsRef.current.vaultRoot).catch((err: unknown) => { fail(errorText(err)); return null; });
    if (picked) await openVault(picked);
  }, [fail, host, openVault]);

  // 閉じる前に保存を済ませ、設定も書いてから閉じてよいと知らせる
  useEffect(() => host.onBeforeClose(() => {
    void (async () => {
      if (!await flushEditor()) return;
      await host.saveSettings(serializeLiteSettings(settingsRef.current)).catch(() => {});
      await host.closeWindow();
    })();
  }), [flushEditor, host]);

  return {
    hello, settings, updateSettings, vault, metas, setMetas, loading, doc, title, setTitle, dirty, setDirty, jump, focusEditor, editorKey,
    tabs, setTabs, history, message, setMessage, info, fail, thinktankView, setThinktankView, filter, setFilter, editorRef,
    listProgress, rebuildList, openVault, reloadList, openThink, save, thinkTagFor, createThink, trashOpen, closeThink,
    goBack, goForward, setViewMode, savePreviewFolding, pickFolder, flushEditor,
  };
}
