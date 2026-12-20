/**
 * LiteTextEditor.tsx
 * 簡易版のテキストエディタ（Monaco）。本体の TextEditorMedia から、本体の状態管理（TTApplication・
 * ショートカット・Action）に依存しない部分だけを持ってきたもの。見出しの折り畳み・装飾・カーソル位置の
 * タグ判定は本体と同じ部品を使う。
 *
 * - Ctrl+S で保存。入力が止まって3秒・フォーカスが外れたとき・別の Think へ移るときにも保存する
 * - 右クリック・Alt+Enter などは、キー割り当ての表（RIGHT1・Alt+Enter の行）で本体と同じアクションを動かす
 * - 一覧の行を落とすと開き、Alt を押しながらだと参照タグを挿入する
 * - Explorer のファイル・ブラウザの URL は、表の LocalFileDrag の行（挿入方法のメニュー、Alt で linkタグ）で挿入する
 */
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import '../../../components/WorkingPanel/media/monacoSetup';
import Editor, { type OnMount } from '@monaco-editor/react';
import type { editor as MonacoEditor, IDisposable } from 'monaco-editor';
import { registerHexColorProvider, registerMarkdownFolding } from '../../../components/WorkingPanel/media/texteditor/editorProviders';
import { applyEditorDecorations } from '../../../components/WorkingPanel/media/texteditor/editorDecorations';
import { getClosedHeadings, getCollapsedStartLines } from '../../../components/WorkingPanel/media/texteditor/editorFolding';
import { FOLDING_HEADER_BG_CLASS, isUnset } from '../../../utils/defaultColor';
import { clientPointToPosition } from '../../../utils/editorDropPosition';
import { jumpPosition, type EditorJump } from '../../../utils/editorJump';
import { TTShortcutManager } from '../../../views/TTShortcutManager';
import { THINK_DRAG_TYPE } from '../../../utils/thinkDrag';
import { dragEventToStr, type ModifierKeysLike } from '../../../utils/keyboardUtils';
import { baseNameOf, isLocalPathTarget } from '../../../utils/linkFormat';
import { formatDroppedPath } from '../../services/liteCursorTarget';
import type { LiteEditorState, LiteThinkDoc } from '../../models/LiteVault';
import { injectLiteEditorStyles, type LiteEditorSettings } from './liteEditorStyles';
import '../../../components/WorkingPanel/media/TextEditorMedia.css';

const AUTO_SAVE_DELAY_MS = 3000;
const DECORATION_DELAY_MS = 120;
const THEME = 'thinktank-lite-markdown';

export interface LiteTextEditorHandle {
  /** 保存待ちの変更があれば保存する（別の Think へ移る前・閉じる前に呼ぶ） */
  flush(): Promise<boolean>;
  version(): number | undefined;
  text(): string;
  reveal(line: number): void;
  getEditorState(): LiteEditorState;
  focus(): void;
}

interface Props {
  doc: LiteThinkDoc;
  readOnly: boolean;
  settings: LiteEditorSettings;
  jump?: EditorJump;
  /** 開いたらエディタにフォーカスを移す */
  autoFocus?: boolean;
  onDirtyChange(dirty: boolean): void;
  onTitleChange(title: string): void;
  /** 保存できたら true。他で更新されていた等で保存しなかったら false。id はこのエディタで開いた Think */
  onSave(id: string, content: string, state: LiteEditorState): Promise<boolean>;
  onOpenThink(id: string): void;
  /** 一覧から Alt+ドロップしたときに挿入する参照タグ */
  thinkTagFor(id: string): Promise<string>;
  resolveDroppedPaths(files: File[]): Promise<string[]>;
  onMessage(text: string): void;
  onStats(text: string): void;
  onDraft?(value: string): void;
  /** 疑似キー（"alt+localfiledrag" など）の行を実行する。行が無ければ false */
  runKey(keyStr: string, mods: string): boolean;
}

interface FoldingModelLike {
  regions?: { length: number };
  onDidChange(listener: () => void): IDisposable;
}

function foldingModelOf(editor: MonacoEditor.IStandaloneCodeEditor): FoldingModelLike | null {
  const contribution = editor.getContribution('editor.contrib.folding') as unknown as { foldingModel?: FoldingModelLike } | null;
  return contribution?.foldingModel ?? null;
}

function parseLines(closedHeadings: string | undefined): number[] {
  return (closedHeadings ?? '').split(',').map((s) => parseInt(s.trim(), 10)).filter((n) => Number.isFinite(n) && n > 0);
}

export const LiteTextEditor = forwardRef<LiteTextEditorHandle, Props>(function LiteTextEditor(props, ref) {
  const { doc, readOnly, settings } = props;
  const editorRef = useRef<MonacoEditor.IStandaloneCodeEditor | null>(null);
  const monacoRef = useRef<Parameters<OnMount>[1] | null>(null);
  const savedValueRef = useRef(doc.content);
  const savedStateRef = useRef<LiteEditorState>(doc.editorState);
  const propsRef = useRef(props);
  propsRef.current = props;
  const autoSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const decorationTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savingRef = useRef<Promise<boolean> | null>(null);
  const disposables = useRef<IDisposable[]>([]);
  const decorations = useRef<MonacoEditor.IEditorDecorationsCollection | null>(null);
  const foldedDecorations = useRef<MonacoEditor.IEditorDecorationsCollection | null>(null);
  const [dropHint, setDropHint] = useState<string | null>(null);

  const currentState = useCallback((): LiteEditorState => {
    const editor = editorRef.current;
    if (!editor) return savedStateRef.current;
    const pos = editor.getPosition();
    return {
      closedHeadings: getClosedHeadings(editor),
      ...(pos ? { caret: { lineNumber: pos.lineNumber, column: pos.column } } : {}),
    };
  }, []);

  const save = useCallback(async (): Promise<boolean> => {
    const editor = editorRef.current;
    if (!editor || propsRef.current.readOnly) return true;
    if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    if (savingRef.current) return savingRef.current;
    const run = (async () => {
      // 遅いディスクへの保存中に追加入力されても、最後の入力まで保存してから移動する。
      do {
        const value = editor.getValue();
        const state = currentState();
        if (!await propsRef.current.onSave(propsRef.current.doc.id, value, state)) return false;
        savedValueRef.current = value;
        savedStateRef.current = state;
      } while (editor.getModel() && editor.getValue() !== savedValueRef.current);
      propsRef.current.onDirtyChange(false);
      return true;
    })();
    savingRef.current = run;
    try {
      return await run;
    } finally {
      if (savingRef.current === run) savingRef.current = null;
    }
  }, [currentState]);

  useImperativeHandle(ref, () => ({
    flush: save,
    version: () => editorRef.current?.getModel()?.getVersionId(),
    text: () => editorRef.current?.getValue() ?? propsRef.current.doc.content,
    reveal: line => {
      const editor = editorRef.current;
      editor?.setPosition({ lineNumber: line, column: 1 });
      editor?.revealLineInCenter(line);
      editor?.focus();
    },
    getEditorState: currentState,
    focus: () => editorRef.current?.focus(),
  }), [save, currentState]);

  const updateDecorations = useCallback(() => {
    applyEditorDecorations(editorRef.current, decorations.current, propsRef.current.settings);
  }, []);

  const updateFoldedDecorations = useCallback(() => {
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    if (!editor || !monaco || !foldedDecorations.current) return;
    const style = propsRef.current.settings.foldingHeaderStyle;
    const minimap = style && !isUnset(style.Color) ? { color: style.Color, position: monaco.editor.MinimapPosition.Inline } : undefined;
    foldedDecorations.current.set(getCollapsedStartLines(editor).map((line) => ({
      range: new monaco.Range(line, 1, line, 1),
      options: { isWholeLine: true, className: FOLDING_HEADER_BG_CLASS, minimap },
    })));
  }, []);

  const handleMount: OnMount = useCallback((editor, monaco) => {
    editorRef.current = editor;
    // 行・列・文字数はモデルから取得し、カーソル移動で一覧を再描画しない。
    let frame = 0;
    const updateStats = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const model = editor.getModel();
        const pos = editor.getPosition();
        if (model && pos) propsRef.current.onStats(`${pos.lineNumber} 行 ${pos.column} 列　${model.getLineCount()} 行 / ${model.getValueLength()} 文字`);
      });
    };
    updateStats();
    disposables.current.push(editor.onDidChangeCursorPosition(updateStats), editor.onDidChangeModelContent(updateStats),
      { dispose: () => { cancelAnimationFrame(frame); propsRef.current.onStats(''); } });
    monacoRef.current = monaco;
    registerMarkdownFolding(monaco);
    registerHexColorProvider(monaco);
    decorations.current = editor.createDecorationsCollection();
    foldedDecorations.current = editor.createDecorationsCollection();

    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => { void save(); });
    // 右クリックした位置へカーソルを送る。開く処理は、続く contextmenu を表の RIGHT1 の行が受ける
    disposables.current.push(editor.onMouseDown((e) => {
      if (!e.event.rightButton || !e.target.position) return;
      editor.setPosition(e.target.position);
    }));
    disposables.current.push(editor.onDidBlurEditorText(() => { void save(); }));
    // キー割り当てのアクション（本体の textEditor*Actions）は、このエディタを相手に動く
    TTShortcutManager.instance.setActiveEditor(editor);
    disposables.current.push(editor.onDidFocusEditorText(() => TTShortcutManager.instance.setActiveEditor(editor)));

    // 開いてすぐ打てるように（折り畳みの計算を待たない。空のメモは見出しが無く、計算の知らせが来ないことがある）
    if (propsRef.current.autoFocus) editor.focus();

    // 折り畳み範囲が計算されてから、保存されていた畳み・カーソル・行き先を戻す
    let restored = false;
    const restore = () => {
      // 待つ間に別の Think へ移ってエディタが閉じていたら何もしない
      if (restored || !editor.getModel()) return;
      restored = true;
      const lines = parseLines(savedStateRef.current.closedHeadings);
      if (lines.length > 0) editor.trigger('lite', 'editor.fold', { selectionLines: lines.map((l) => l - 1) });
      const target = propsRef.current.jump ? jumpPosition(editor, propsRef.current.jump) : null;
      const caret = target ?? savedStateRef.current.caret;
      if (caret) {
        editor.setPosition(caret);
        editor.revealPositionInCenter(caret);
      }
      // 復元待ちの間に検索欄やチャットなどに移った場合は入力先を奪わない。
      if ((target || propsRef.current.autoFocus) && document.activeElement === document.body) editor.focus();
    };
    let tries = 0;
    const waitFolding = () => {
      if (!editor.getModel()) return;
      const model = foldingModelOf(editor);
      if (!model) {
        // 折り畳みが使えない場合でも、カーソルの復元だけは行う
        if (tries++ < 40) setTimeout(waitFolding, 50);
        else restore();
        return;
      }
      disposables.current.push(model.onDidChange(() => updateFoldedDecorations()));
      if (model.regions && model.regions.length > 0) {
        restore();
        return;
      }
      const once = model.onDidChange(() => { once.dispose(); restore(); });
      disposables.current.push(once);
      // 見出しの無い Think では折り畳み範囲が空のまま知らせが来ないことがあるので、少し待ってカーソルだけでも戻す
      setTimeout(restore, 500);
    };
    waitFolding();
    updateDecorations();
  }, [save, updateDecorations, updateFoldedDecorations]);

  useEffect(() => {
    const monaco = monacoRef.current;
    injectLiteEditorStyles(settings);
    monaco?.editor.defineTheme(THEME, themeOf(settings));
    monaco?.editor.setTheme(THEME);
    updateDecorations();
  }, [settings, updateDecorations]);

  useEffect(() => () => {
    const manager = TTShortcutManager.instance;
    if (editorRef.current && manager.activeEditor === editorRef.current) manager.setActiveEditor(null);
    if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    if (decorationTimer.current) clearTimeout(decorationTimer.current);
    disposables.current.forEach((d) => d.dispose());
    disposables.current = [];
  }, []);

  const handleChange = useCallback((value: string | undefined) => {
    const v = value ?? '';
    propsRef.current.onDraft?.(v);
    const dirty = v !== savedValueRef.current;
    propsRef.current.onDirtyChange(dirty);
    propsRef.current.onTitleChange(v.split('\n', 1)[0]?.replace(/\r$/, '') ?? '');
    if (decorationTimer.current) clearTimeout(decorationTimer.current);
    decorationTimer.current = setTimeout(updateDecorations, DECORATION_DELAY_MS);
    if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    if (dirty && !propsRef.current.readOnly) autoSaveTimer.current = setTimeout(() => { void save(); }, AUTO_SAVE_DELAY_MS);
  }, [save, updateDecorations]);

  // ── D&D ─────────────────────────────────────────────────────────────
  const dropKind = (e: React.DragEvent): 'think' | 'files' | 'url' | null => {
    const types = e.dataTransfer.types;
    if (types.includes(THINK_DRAG_TYPE)) return 'think';
    if (readOnly) return null;
    if (types.includes('Files')) return 'files';
    if (types.includes('text/uri-list')) return 'url';
    return null;
  };

  const handleDragOver = (e: React.DragEvent) => {
    const kind = dropKind(e);
    if (!kind) return;
    e.preventDefault();
    e.stopPropagation();
    const insertsTag = kind === 'think' && e.altKey && !readOnly;
    e.dataTransfer.dropEffect = kind === 'think' && !insertsTag ? 'copy' : 'link';
    if (kind !== 'think' || insertsTag) {
      // 挿入する位置にカーソルを送って見せる（本体の Alt+Think ドロップと同じ）
      const editor = editorRef.current;
      const pos = editor ? clientPointToPosition(editor, e.clientX, e.clientY) : null;
      if (editor && pos) editor.setPosition(pos);
    }
    setDropHint(kind === 'think'
      ? (insertsTag ? 'ドロップで参照タグを挿入' : 'ドロップで開く（Alt: 参照タグを挿入）')
      : 'ドロップで挿入（挿入方法を選ぶ・Alt: linkタグ）');
  };

  const insertAt = (clientX: number, clientY: number, text: string) => {
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    if (!editor || !monaco) return;
    const pos = clientPointToPosition(editor, clientX, clientY) ?? editor.getPosition();
    if (!pos) return;
    editor.executeEdits('lite-drop', [{ range: new monaco.Range(pos.lineNumber, pos.column, pos.lineNumber, pos.column), text, forceMoveMarkers: true }]);
    editor.focus();
  };

  /**
   * URL・パス1つのドロップを、表の LocalFileDrag の行（本体と同じ DDInsert:Menu / Alt で DDInsert:Tag）で挿入する。
   * 行が無ければ false（呼び出し側がそのまま挿入する）
   */
  const runLinkDrop = (clientX: number, clientY: number, target: string, mods: ModifierKeysLike): boolean => {
    const editor = editorRef.current;
    if (!editor) return false;
    const pos = clientPointToPosition(editor, clientX, clientY) ?? editor.getPosition();
    if (!pos) return false;
    const range = { startLineNumber: pos.lineNumber, startColumn: pos.column, endLineNumber: pos.lineNumber, endColumn: pos.column };
    const isPath = isLocalPathTarget(target);
    const manager = TTShortcutManager.instance;
    manager.setActiveEditor(editor);
    manager.setPendingTextEditorDrop({ target, title: isPath ? baseNameOf(target) : urlTitle(target), kind: isPath ? 'path' : 'url', editor, range });
    // アクションは受け取った情報をすぐ読み取ってから非同期の処理（メニュー・linkファイルの用意）に入る
    const keyStr = dragEventToStr('LocalFileDrag', mods);
    const ran = propsRef.current.runKey(keyStr, keyStr.split('+').slice(0, -1).join('+') || '-');
    manager.setPendingTextEditorDrop(null);
    return ran;
  };

  const handleDrop = async (e: React.DragEvent) => {
    const kind = dropKind(e);
    setDropHint(null);
    if (!kind) return;
    e.preventDefault();
    e.stopPropagation();
    const { clientX, clientY, altKey } = e;
    const mods: ModifierKeysLike = { ctrlKey: e.ctrlKey, altKey: e.altKey, shiftKey: e.shiftKey, metaKey: e.metaKey };
    if (kind === 'think') {
      const id = e.dataTransfer.getData(THINK_DRAG_TYPE);
      if (!id) return;
      if (altKey && !readOnly) insertAt(clientX, clientY, await propsRef.current.thinkTagFor(id));
      else propsRef.current.onOpenThink(id);
      return;
    }
    if (kind === 'files') {
      const files = Array.from(e.dataTransfer.files);
      try {
        const paths = await propsRef.current.resolveDroppedPaths(files);
        if (paths.length === 1 && runLinkDrop(clientX, clientY, paths[0], mods)) return;
        if (paths.length > 0) insertAt(clientX, clientY, paths.map(formatDroppedPath).join('\n'));
        else propsRef.current.onMessage('ファイルのパスを取得できませんでした');
      } catch (err) {
        propsRef.current.onMessage(`ファイルのパスを取得できませんでした: ${err instanceof Error ? err.message : String(err)}`);
      }
      return;
    }
    const url = e.dataTransfer.getData('text/uri-list').split(/\r?\n/).find((l) => l && !l.startsWith('#'));
    if (url && !runLinkDrop(clientX, clientY, url, mods)) insertAt(clientX, clientY, url);
  };

  const options = useMemo((): MonacoEditor.IStandaloneEditorConstructionOptions => ({
    minimap: { enabled: settings.minimap },
    fontSize: settings.fontSize,
    lineHeight: Math.round(settings.fontSize * 1.45),
    lineNumbers: settings.lineNumbers ? 'on' : 'off',
    wordWrap: settings.wordWrap ? 'on' : 'off',
    scrollBeyondLastLine: false,
    readOnly,
    domReadOnly: readOnly,
    fontFamily: "'JetBrains Mono', 'Consolas', 'Courier New', monospace",
    padding: { top: 10, bottom: 10 },
    renderLineHighlight: 'line',
    smoothScrolling: true,
    folding: true,
    showFoldingControls: 'always',
    foldingHighlight: false,
    // 右クリックはタグを開くのに使う（本体の RIGHT1）
    contextmenu: false,
    // ドロップは上の D&D 処理で受ける（Monaco 標準の文字列挿入と二重にしない）
    dropIntoEditor: { enabled: false },
    unicodeHighlight: { ambiguousCharacters: settings.unicodeHighlight, invisibleCharacters: settings.unicodeHighlight },
    bracketPairColorization: { enabled: settings.bracketPairColorization },
    occurrencesHighlight: 'singleFile',
  }), [settings, readOnly]);

  return (
    <div
      className="text-editor-media lite-text-editor"
      onDragOverCapture={handleDragOver}
      onDragLeave={() => setDropHint(null)}
      onDropCapture={(e) => { void handleDrop(e); }}
    >
      <Editor
        defaultValue={doc.content}
        language="markdown"
        theme={THEME}
        beforeMount={(monaco) => { monaco.editor.defineTheme(THEME, themeOf(settings)); }}
        onMount={handleMount}
        onChange={handleChange}
        loading={<div className="text-editor-media__loading">エディタ読み込み中…</div>}
        options={options}
      />
      {dropHint && (
        <div className="text-editor-media__drop-overlay">
          <span className="text-editor-media__drop-label">{dropHint}</span>
        </div>
      )}
    </div>
  );
});

/** URL から linkファイルの仮のタイトル（本体の linkTagActions と同じく、パスの最後の部分かホスト名） */
function urlTitle(url: string): string {
  try {
    const u = new URL(url);
    const last = u.pathname.split('/').filter(Boolean).pop();
    return last ? decodeURIComponent(last) : u.hostname;
  } catch {
    return url;
  }
}

function themeOf(settings: LiteEditorSettings): MonacoEditor.IStandaloneThemeData {
  return {
    // 本体と同じ土台（vs-dark の上に地色・文字色を明示して明るい地にする）
    base: 'vs-dark',
    inherit: true,
    rules: [{ token: '', foreground: settings.foreground.replace('#', '') }],
    colors: {
      'editor.background': settings.background,
      'editor.foreground': settings.foreground,
      'editor.selectionBackground': settings.selectionBackground,
      'editor.inactiveSelectionBackground': settings.selectionBackground,
      'editor.wordHighlightBackground': settings.occurrenceBackground,
      'editor.wordHighlightStrongBackground': settings.occurrenceBackground,
      'editor.selectionHighlightBackground': settings.occurrenceBackground,
    },
  };
}
