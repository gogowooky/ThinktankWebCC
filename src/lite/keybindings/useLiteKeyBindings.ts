/**
 * useLiteKeyBindings.ts
 * 簡易版のエディタのキー割り当てを動かす（アクションの登録・キーの受け付け・ExMode の表示・
 * ThinktankKeyBinding メモの反映）。
 */
import { useEffect, useRef, useState } from 'react';
import type { LiteThinkMeta, LiteVault } from '../models/LiteVault';
import type { LiteSettings } from '../services/liteSettings';
import { installLiteEditorActions, type LiteEditorToggle } from './liteEditorActions';
import { createLiteKeyDispatcher, KEY_BINDING_MEMO_TITLE, loadLiteShortcuts, type LiteKeyDispatcher } from './liteKeyBindings';

interface Options {
  vault: LiteVault | null;
  metas: LiteThinkMeta[];
  /** 今の表示オプション（既定に設定の上書きを重ねたもの）。切り替えはこの値を反転させる */
  currentOption(option: LiteEditorToggle): boolean;
  openText(text: string): void;
  back(): void;
  forward(): void;
  updateSettings(patch: (s: LiteSettings) => LiteSettings): void;
}

function isLiteEditorTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  // Monaco の検索欄で打つ文字まで、エディタの割り当て（Ctrl+H など）に取られないようにする
  if (target.closest('.find-widget')) return false;
  return !!target.closest('.lite-text-editor .monaco-editor');
}

export function useLiteKeyBindings(options: Options): string {
  const [exMode, setExMode] = useState('');
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const dispatcherRef = useRef<LiteKeyDispatcher | null>(null);

  useEffect(() => {
    const dispatcher = createLiteKeyDispatcher(isLiteEditorTarget, setExMode);
    dispatcherRef.current = dispatcher;
    installLiteEditorActions({
      openText: (text) => optionsRef.current.openText(text),
      back: () => optionsRef.current.back(),
      forward: () => optionsRef.current.forward(),
      toggleEditorOption: (option) => {
        const next = !optionsRef.current.currentOption(option);
        optionsRef.current.updateSettings((s) => ({ ...s, editorOptions: { ...s.editorOptions, [option]: next } }));
      },
      setExMode: (mode, modKey) => dispatcher.setExMode(mode, modKey),
      clearExMode: () => dispatcher.clearExMode(),
    });
    dispatcher.setShortcuts(loadLiteShortcuts());
    return () => {
      dispatcher.dispose();
      dispatcherRef.current = null;
    };
  }, []);

  // 本体の TextEditor.KeyBinding.Load と同じく、ThinktankKeyBinding メモの行で既定を上書きする
  const memo = options.metas.find((m) => m.title.trim().toLowerCase() === KEY_BINDING_MEMO_TITLE.toLowerCase());
  const memoId = memo?.id;
  const memoVersion = memo?.updatedAt;
  const { vault } = options;
  useEffect(() => {
    const dispatcher = dispatcherRef.current;
    if (!dispatcher) return;
    if (!vault || !memoId) {
      dispatcher.setShortcuts(loadLiteShortcuts());
      return;
    }
    let cancelled = false;
    void vault.load(memoId).then((doc) => {
      if (cancelled || !doc) return;
      dispatcher.setShortcuts(loadLiteShortcuts(doc.content));
    }).catch(() => {
      if (!cancelled) dispatcher.setShortcuts(loadLiteShortcuts());
    });
    return () => { cancelled = true; };
  }, [vault, memoId, memoVersion]);

  return exMode;
}
