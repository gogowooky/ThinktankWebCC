/**
 * useLiteKeyBindings.ts
 * 簡易版のエディタのキー割り当てを動かす（アクションの登録・キーの受け付け・ExMode の表示・
 * ThinktankKeyBinding メモの反映）。
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { LiteThinkMeta, LiteVault } from '../models/LiteVault';
import type { LiteSettings } from '../services/liteSettings';
import { useLiteBindingMemo } from '../hooks/useLiteBindingMemo';
import { installLiteEditorActions, type LiteActionHandlers, type LiteEditorToggle } from './liteEditorActions';
import { createLiteKeyDispatcher, KEY_BINDING_MEMO_TITLE, loadLiteShortcuts, type LiteKeyDispatcher } from './liteKeyBindings';

type CursorHandlers = Omit<LiteActionHandlers, 'back' | 'forward' | 'toggleEditorOption' | 'setExMode' | 'clearExMode'>;

interface Options extends CursorHandlers {
  vault: LiteVault | null;
  metas: LiteThinkMeta[];
  /** 今の表示オプション（既定に設定の上書きを重ねたもの）。切り替えはこの値を反転させる */
  currentOption(option: LiteEditorToggle): boolean;
  back(): void;
  forward(): void;
  updateSettings(patch: (s: LiteSettings) => LiteSettings): void;
  /** アクションの結果（タグを外した・linkタグにした など）を下の帯に出す */
  onResult(text: string): void;
}

function isLiteEditorTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  // Monaco の検索欄で打つ文字まで、エディタの割り当て（Ctrl+H など）に取られないようにする
  if (target.closest('.find-widget')) return false;
  return !!target.closest('.lite-text-editor .monaco-editor');
}

// カーソル移動などの結果は毎回出すとうるさいので、タグ・D&D・Highlighter の操作の結果だけを出す
const REPORTED_ACTION_RE = /DoOnCursorPos|DoOnCaretPos|DDInsert|Highlighter/;

export interface LiteKeyBindings {
  exMode: string;
  /** 疑似キー（"alt+localfiledrag" など）の行を実行する。行が無ければ false */
  runKey(keyStr: string, mods: string): boolean;
}

export function useLiteKeyBindings(options: Options): LiteKeyBindings {
  const [exMode, setExMode] = useState('');
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const dispatcherRef = useRef<LiteKeyDispatcher | null>(null);

  useEffect(() => {
    const report = (actionId: string, result: string) => {
      if (result && REPORTED_ACTION_RE.test(actionId)) optionsRef.current.onResult(result);
    };
    const dispatcher = createLiteKeyDispatcher(isLiteEditorTarget, setExMode, report);
    dispatcherRef.current = dispatcher;
    const o = () => optionsRef.current;
    installLiteEditorActions({
      openText: (text) => o().openText(text),
      openThink: (id) => o().openThink(id),
      back: () => o().back(),
      forward: () => o().forward(),
      toggleEditorOption: (option) => {
        const next = !o().currentOption(option);
        o().updateSettings((s) => ({ ...s, editorOptions: { ...s.editorOptions, [option]: next } }));
      },
      setExMode: (mode, modKey) => dispatcher.setExMode(mode, modKey),
      clearExMode: () => dispatcher.clearExMode(),
      highlighter: () => o().highlighter(),
      updateHighlighter: (update) => o().updateHighlighter(update),
      focusHighlighter: () => o().focusHighlighter(),
      linkTagForSource: (source) => o().linkTagForSource(source),
      loadLinkFile: (id) => o().loadLinkFile(id),
    });
    dispatcher.setShortcuts(loadLiteShortcuts());
    return () => {
      dispatcher.dispose();
      dispatcherRef.current = null;
    };
  }, []);

  // 本体の TextEditor.KeyBinding.Load と同じく、ThinktankKeyBinding メモの行で既定を上書きする
  const memo = useLiteBindingMemo(options.vault, options.metas, KEY_BINDING_MEMO_TITLE);
  useEffect(() => {
    dispatcherRef.current?.setShortcuts(loadLiteShortcuts(memo ?? undefined));
  }, [memo]);

  const runKey = useCallback((keyStr: string, mods: string) => dispatcherRef.current?.runKey(keyStr, mods) ?? false, []);
  return { exMode, runKey };
}
