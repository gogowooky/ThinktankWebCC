import React, { useEffect, useRef } from 'react';
import {
  buildHighlighterGroupRegex,
  lineColumnToOffset,
  offsetToLineColumn,
  parseMarksCsv,
  splitHighlighterGroups,
  splitHighlighterWords,
  type HighlighterOptions,
} from '../../app/editorTextOps.ts';
import type { MonacoEditorBridge, PsccController } from '../../app/psccController.ts';
import { getEditorThemePalette, type EditorThemePalette } from '../../app/styleCss.ts';
import { THINK_DRAG_MIME } from '../../app/thinkListUtils.ts';

type MonacoNamespace = typeof import('monaco-editor');
type StandaloneEditor = import('monaco-editor').editor.IStandaloneCodeEditor;
type DecorationsCollection = import('monaco-editor').editor.IEditorDecorationsCollection;
type ModelDeltaDecoration = import('monaco-editor').editor.IModelDeltaDecoration;

interface MonacoClientBundle {
  monaco: MonacoNamespace;
  applyTheme: (palette: EditorThemePalette) => void;
}

let monacoLoadPromise: Promise<MonacoClientBundle> | null = null;

async function loadMonacoOffline(): Promise<MonacoClientBundle> {
  if (monacoLoadPromise) return monacoLoadPromise;
  monacoLoadPromise = import('./monacoClient.ts').then((mod) => mod.initMonacoOffline());
  return monacoLoadPromise;
}

interface FoldingContributionLike {
  foldingModel?: {
    regions?: {
      length: number;
      getStartLineNumber(idx: number): number;
      isCollapsed(idx: number): boolean;
      toRegion(idx: number): unknown;
    };
    toggleCollapseState(regions: unknown[]): void;
  };
}

interface FindControllerLike {
  getState?: () => {
    isRevealed: boolean;
    isReplaceRevealed: boolean;
    change: (opts: Record<string, unknown>, moveCursor: boolean) => void;
  };
  closeFindWidget?: () => void;
}

function applyFoldedLinesToMonaco(editor: StandaloneEditor, desiredFolded: ReadonlySet<number>): void {
  const contrib = editor.getContribution('editor.contrib.folding') as unknown as FoldingContributionLike | null;
  const foldingModel = contrib?.foldingModel;
  const regions = foldingModel?.regions;
  if (!foldingModel || !regions) return;
  const toToggle: unknown[] = [];
  for (let i = 0; i < regions.length; i++) {
    const startLine = regions.getStartLineNumber(i);
    const shouldCollapse = desiredFolded.has(startLine);
    if (regions.isCollapsed(i) !== shouldCollapse) {
      toToggle.push(regions.toRegion(i));
    }
  }
  if (toToggle.length > 0) {
    foldingModel.toggleCollapseState(toToggle);
  }
}

function buildEditorDecorations(
  monaco: MonacoNamespace,
  model: import('monaco-editor').editor.ITextModel,
  opts: {
    showFullWidthSpace: boolean;
    bulletMarks: readonly string[];
    commentMarks: readonly string[];
    highlighterText: string;
    highlighterOptions: HighlighterOptions;
  },
): ModelDeltaDecoration[] {
  const out: ModelDeltaDecoration[] = [];
  const lineCount = model.getLineCount();

  const commentCandidates = [...opts.commentMarks].sort((a, b) => b.length - a.length);
  const bulletCandidates = [...opts.bulletMarks].sort((a, b) => b.length - a.length);

  const hlMatchers = splitHighlighterGroups(opts.highlighterText)
    .map((g, groupIndex) => {
      const words = splitHighlighterWords(g);
      const regex = buildHighlighterGroupRegex(words, opts.highlighterOptions);
      return regex ? { regex, groupIndex } : null;
    })
    .filter((m): m is { regex: RegExp; groupIndex: number } => m !== null);

  for (let line = 1; line <= lineCount; line++) {
    const content = model.getLineContent(line);

    const headingMatch = content.match(/^(\s{0,3})(#{1,6})\s/);
    if (headingMatch) {
      const level = headingMatch[2].length;
      out.push({
        range: new monaco.Range(line, 1, line, content.length + 1),
        options: {
          isWholeLine: true,
          inlineClassName: `pscc-ed-h${level}`,
          minimap: { color: '#56a8ff', position: monaco.editor.MinimapPosition.Inline },
        },
      });
    } else {
      const trimmed = content.replace(/^[ \t\u3000]*/, '');
      const commentMark = commentCandidates.find(
        (m) => trimmed.startsWith(`${m} `) || trimmed === m || trimmed.startsWith(`${m}\t`),
      );
      if (commentMark) {
        const idx = opts.commentMarks.indexOf(commentMark) + 1;
        out.push({
          range: new monaco.Range(line, 1, line, content.length + 1),
          options: { isWholeLine: true, inlineClassName: `pscc-ed-comment pscc-ed-comment-${Math.min(6, idx)}` },
        });
      } else {
        const bulletMark = bulletCandidates.find((m) => trimmed.startsWith(`${m} `) || trimmed.startsWith(`${m}\t`));
        if (bulletMark) {
          const idx = Math.max(1, Math.min(9, opts.bulletMarks.indexOf(bulletMark) + 1));
          out.push({
            range: new monaco.Range(line, 1, line, content.length + 1),
            options: { isWholeLine: true, inlineClassName: `pscc-ed-bullet pscc-ed-bullet-${idx}` },
          });
        } else {
          const tabLead = content.match(/^\t+/);
          if (tabLead) {
            const level = Math.min(6, tabLead[0].length);
            out.push({
              range: new monaco.Range(line, 1, line, content.length + 1),
              options: { isWholeLine: true, inlineClassName: `pscc-ed-indent-${level}` },
            });
          }
        }
      }
    }

    if (opts.showFullWidthSpace) {
      const fwsRe = /\u3000/g;
      let m: RegExpExecArray | null;
      while ((m = fwsRe.exec(content)) !== null) {
        out.push({
          range: new monaco.Range(line, m.index + 1, line, m.index + 2),
          options: { inlineClassName: 'pscc-ed-fws' },
        });
      }
    }

    for (const { regex, groupIndex } of hlMatchers) {
      regex.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = regex.exec(content)) !== null) {
        if (m[0].length === 0) {
          regex.lastIndex += 1;
          continue;
        }
        out.push({
          range: new monaco.Range(line, m.index + 1, line, m.index + 1 + m[0].length),
          options: {
            inlineClassName: `pscc-ed-hl-${(groupIndex % 6) + 1}`,
            minimap: { color: '#f0b849', position: monaco.editor.MinimapPosition.Inline },
          },
        });
      }
    }

    // URL decoration
    const urlRe = /https?:\/\/[^\s"'<>)\]]+/g;
    let urlM: RegExpExecArray | null;
    while ((urlM = urlRe.exec(content)) !== null) {
      out.push({
        range: new monaco.Range(line, urlM.index + 1, line, urlM.index + 1 + urlM[0].length),
        options: { inlineClassName: 'pscc-ed-url' },
      });
    }

    // Tag `[...]` decoration
    const tagRe = /\[([^\]]+)\]/g;
    let tagM: RegExpExecArray | null;
    while ((tagM = tagRe.exec(content)) !== null) {
      out.push({
        range: new monaco.Range(line, tagM.index + 1, line, tagM.index + 1 + tagM[0].length),
        options: { inlineClassName: 'pscc-ed-tag' },
      });
    }

    // Inline bold / underline / strikethrough
    const boldRe = /\*\*([^*]+)\*\*/g;
    let bM: RegExpExecArray | null;
    while ((bM = boldRe.exec(content)) !== null) {
      out.push({
        range: new monaco.Range(line, bM.index + 1, line, bM.index + 1 + bM[0].length),
        options: { inlineClassName: 'pscc-ed-bold' },
      });
    }
    const ulRe = /__([^_]+)__/g;
    let uM: RegExpExecArray | null;
    while ((uM = ulRe.exec(content)) !== null) {
      out.push({
        range: new monaco.Range(line, uM.index + 1, line, uM.index + 1 + uM[0].length),
        options: { inlineClassName: 'pscc-ed-underline' },
      });
    }
    const delRe = /~~([^~]+)~~/g;
    let dM: RegExpExecArray | null;
    while ((dM = delRe.exec(content)) !== null) {
      out.push({
        range: new monaco.Range(line, dM.index + 1, line, dM.index + 1 + dM[0].length),
        options: { inlineClassName: 'pscc-ed-strike' },
      });
    }
  }

  return out;
}

export interface MonacoEditorViewProps {
  readonly bridgeId: string;
  readonly controller: PsccController;
  readonly value: string;
  readonly language?: 'markdown' | 'html';
  readonly readOnly?: boolean;
  readonly fontSize: number;
  readonly lineNumbersVisible: boolean;
  readonly wordWrapVisible: boolean;
  readonly minimapVisible: boolean;
  readonly fullWidthSpaceVisible: boolean;
  readonly unicodeHighlightVisible: boolean;
  readonly bracketPairColorizationVisible: boolean;
  readonly highlighterText: string;
  readonly highlighterOptions: HighlighterOptions;
  readonly styleVersion?: number;
  readonly caretPos: number;
  readonly selectionEnd: number;
  readonly onChange: (nextValue: string) => void;
  readonly onSelectionChange?: (caretPos: number, selectionEnd: number) => void;
  readonly onFocus?: () => void;
  readonly onThinkDrop?: (thinkid: string, altKey: boolean, insertOffset: number) => void;
  readonly onExternalUrlDrop?: (url: string, altKey: boolean) => void;
}

export const MonacoEditorView = React.memo(function MonacoEditorView({
  bridgeId,
  controller,
  value,
  language = 'markdown',
  readOnly = false,
  fontSize,
  lineNumbersVisible,
  wordWrapVisible,
  minimapVisible,
  fullWidthSpaceVisible,
  unicodeHighlightVisible,
  bracketPairColorizationVisible,
  highlighterText,
  highlighterOptions,
  styleVersion = 0,
  caretPos,
  selectionEnd,
  onChange,
  onSelectionChange,
  onFocus,
  onThinkDrop,
  onExternalUrlDrop,
}: MonacoEditorViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<StandaloneEditor | null>(null);
  const monacoRef = useRef<MonacoNamespace | null>(null);
  const applyThemeRef = useRef<((palette: EditorThemePalette) => void) | null>(null);
  const decorationsRef = useRef<DecorationsCollection | null>(null);
  const decorationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressChangeRef = useRef(false);
  const lastReportedSelectionRef = useRef<{ start: number; end: number }>({ start: -1, end: -1 });

  const callbacksRef = useRef({ onChange, onSelectionChange, onFocus });
  callbacksRef.current = { onChange, onSelectionChange, onFocus };

  const decoOptsRef = useRef({
    showFullWidthSpace: fullWidthSpaceVisible,
    highlighterText,
    highlighterOptions,
  });
  decoOptsRef.current = {
    showFullWidthSpace: fullWidthSpaceVisible,
    highlighterText,
    highlighterOptions,
  };

  const refreshDecorations = useRef(() => {
    if (decorationTimerRef.current !== null) {
      clearTimeout(decorationTimerRef.current);
      decorationTimerRef.current = null;
    }
    const monaco = monacoRef.current;
    const editor = editorRef.current;
    const collection = decorationsRef.current;
    const model = editor?.getModel();
    if (!monaco || !model || !collection) return;
    const bulletMarks = parseMarksCsv(controller.store.getString('TextEditor.Bullet.Marks'));
    const commentMarks = parseMarksCsv(controller.store.getString('TextEditor.Comment.Marks'));
    const decos = buildEditorDecorations(monaco, model, {
      showFullWidthSpace: decoOptsRef.current.showFullWidthSpace,
      bulletMarks,
      commentMarks,
      highlighterText: decoOptsRef.current.highlighterText,
      highlighterOptions: decoOptsRef.current.highlighterOptions,
    });
    collection.set(decos);
  });

  const scheduleDecorations = useRef(() => {
    if (decorationTimerRef.current !== null) {
      clearTimeout(decorationTimerRef.current);
    }
    decorationTimerRef.current = setTimeout(() => {
      decorationTimerRef.current = null;
      refreshDecorations.current();
    }, 120);
  });

  // Mount Monaco Editor once per bridgeId on the client
  useEffect(() => {
    let disposed = false;
    const host = containerRef.current;
    if (!host) return;

    const disposables: Array<{ dispose(): void }> = [];

    void loadMonacoOffline().then(({ monaco, applyTheme }) => {
      if (disposed || !containerRef.current) return;
      monacoRef.current = monaco;
      applyThemeRef.current = applyTheme;
      applyTheme(getEditorThemePalette(controller.store));

      const lineHeight = Math.max(16, Math.round(fontSize * (20 / 13)));
      const initialLf = value.replace(/\r\n/g, '\n');
      const editor = monaco.editor.create(containerRef.current, {
        value: initialLf,
        language,
        theme: 'pscc-editor-theme',
        readOnly,
        automaticLayout: true,
        fontSize,
        lineHeight,
        fontFamily: "'JetBrains Mono', 'Consolas', 'Courier New', monospace",
        padding: { top: 10, bottom: 10 },
        lineNumbers: lineNumbersVisible ? 'on' : 'off',
        wordWrap: wordWrapVisible ? 'on' : 'off',
        minimap: { enabled: minimapVisible },
        folding: true,
        foldingStrategy: 'auto',
        foldingHighlight: false,
        showFoldingControls: 'always',
        smoothScrolling: true,
        bracketPairColorization: { enabled: bracketPairColorizationVisible },
        unicodeHighlight: {
          ambiguousCharacters: unicodeHighlightVisible,
          invisibleCharacters: unicodeHighlightVisible,
          nonBasicASCII: false,
        },
        scrollBeyondLastLine: false,
        renderWhitespace: 'none',
        tabSize: 2,
      });

      editor.getModel()?.setEOL(monaco.editor.EndOfLineSequence.LF);

      editorRef.current = editor;
      decorationsRef.current = editor.createDecorationsCollection([]);
      refreshDecorations.current();

      disposables.push(
        editor.onDidChangeModelContent(() => {
          if (suppressChangeRef.current) return;
          const model = editor.getModel();
          if (!model) return;
          const nextVal = model.getValue(monaco.editor.EndOfLinePreference.LF);
          callbacksRef.current.onChange(nextVal);
          scheduleDecorations.current();
        }),
      );

      disposables.push(
        editor.onDidChangeCursorSelection((e) => {
          if (suppressChangeRef.current) return;
          const model = editor.getModel();
          if (!model) return;
          const startOff = model.getOffsetAt({
            lineNumber: e.selection.startLineNumber,
            column: e.selection.startColumn,
          });
          const endOff = model.getOffsetAt({
            lineNumber: e.selection.endLineNumber,
            column: e.selection.endColumn,
          });
          const last = lastReportedSelectionRef.current;
          if (last.start === startOff && last.end === endOff) return;
          lastReportedSelectionRef.current = { start: startOff, end: endOff };
          callbacksRef.current.onSelectionChange?.(startOff, endOff);
        }),
      );

      disposables.push(
        editor.onDidFocusEditorText(() => {
          callbacksRef.current.onFocus?.();
        }),
      );

      const applyFindOptions = () => {
        const findCtrl = editor.getContribution('editor.contrib.findController') as unknown as FindControllerLike | null;
        const state = findCtrl?.getState?.();
        if (!state) return;
        state.change(
          {
            matchCase: controller.store.getBoolean('TextEditor.FindOption.IsCaseSensitive'),
            wholeWord: controller.store.getBoolean('TextEditor.FindOption.IsWholeWord'),
            isRegex: controller.store.getBoolean('TextEditor.FindOption.IsRegex'),
            preserveCase: controller.store.getBoolean('TextEditor.ReplaceOption.IsCasePreserved'),
          },
          false,
        );
      };

      const bridge: MonacoEditorBridge = {
        showFind() {
          const findCtrl = editor.getContribution('editor.contrib.findController') as unknown as FindControllerLike | null;
          const state = findCtrl?.getState?.();
          if (state?.isRevealed && !state.isReplaceRevealed) {
            findCtrl?.closeFindWidget?.();
            return;
          }
          void editor.getAction('actions.find')?.run();
          applyFindOptions();
        },
        showReplace() {
          const findCtrl = editor.getContribution('editor.contrib.findController') as unknown as FindControllerLike | null;
          const state = findCtrl?.getState?.();
          if (state?.isRevealed && state.isReplaceRevealed) {
            findCtrl?.closeFindWidget?.();
            return;
          }
          void editor.getAction('editor.action.startFindReplaceAction')?.run();
          applyFindOptions();
        },
        setFoldedLines(lines) {
          applyFoldedLinesToMonaco(editor, lines);
        },
        revealOffset(offset) {
          const model = editor.getModel();
          if (!model) return;
          const lc = offsetToLineColumn(model.getValue(monaco.editor.EndOfLinePreference.LF), offset);
          suppressChangeRef.current = true;
          try {
            lastReportedSelectionRef.current = { start: offset, end: offset };
            editor.setPosition({ lineNumber: lc.line, column: lc.column });
            editor.revealPositionInCenterIfOutsideViewport({ lineNumber: lc.line, column: lc.column });
          } finally {
            suppressChangeRef.current = false;
          }
        },
        focus() {
          editor.focus();
        },
      };

      controller.registerEditorBridge(bridgeId, bridge);
    });

    return () => {
      disposed = true;
      if (decorationTimerRef.current !== null) {
        clearTimeout(decorationTimerRef.current);
        decorationTimerRef.current = null;
      }
      for (const d of disposables) d.dispose();
      controller.registerEditorBridge(bridgeId, null);
      if (editorRef.current) {
        editorRef.current.dispose();
        editorRef.current = null;
      }
      decorationsRef.current = null;
    };
    // Mount once per bridgeId
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bridgeId, controller]);

  // Switch model language in-place without recreating editor
  useEffect(() => {
    const monaco = monacoRef.current;
    const model = editorRef.current?.getModel();
    if (!monaco || !model) return;
    if (model.getLanguageId() !== language) {
      monaco.editor.setModelLanguage(model, language);
    }
  }, [language]);

  // Sync dynamic Monaco light/dark theme when TextEditor.Text.Style / Selection / Occurrence change
  useEffect(() => {
    if (!applyThemeRef.current) return;
    applyThemeRef.current(getEditorThemePalette(controller.store));
  }, [controller, styleVersion]);

  // Sync external value changes (e.g. Action edits, Ctrl+I, Undo/Redo, ExDate stepping, opening another Think)
  useEffect(() => {
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    const model = editor?.getModel();
    if (!editor || !monaco || !model) return;
    const lfValue = value.replace(/\r\n/g, '\n');
    if (model.getValue(monaco.editor.EndOfLinePreference.LF) !== lfValue) {
      suppressChangeRef.current = true;
      try {
        lastReportedSelectionRef.current = { start: caretPos, end: selectionEnd };
        model.setEOL(monaco.editor.EndOfLineSequence.LF);
        model.setValue(lfValue);
        const startLC = offsetToLineColumn(lfValue, caretPos);
        const endLC = offsetToLineColumn(lfValue, selectionEnd);
        editor.setSelection(new monaco.Range(startLC.line, startLC.column, endLC.line, endLC.column));
        editor.revealPositionInCenterIfOutsideViewport({ lineNumber: startLC.line, column: startLC.column });
      } finally {
        suppressChangeRef.current = false;
      }
      refreshDecorations.current();
    }
  }, [value, caretPos, selectionEnd]);

  // Sync caret / selection pushed from controller actions
  useEffect(() => {
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    const model = editor?.getModel();
    if (!editor || !monaco || !model) return;
    const curSel = editor.getSelection();
    const text = model.getValue(monaco.editor.EndOfLinePreference.LF);
    const curStart = curSel ? model.getOffsetAt({ lineNumber: curSel.startLineNumber, column: curSel.startColumn }) : 0;
    const curEnd = curSel ? model.getOffsetAt({ lineNumber: curSel.endLineNumber, column: curSel.endColumn }) : 0;
    if (curStart !== caretPos || curEnd !== selectionEnd) {
      suppressChangeRef.current = true;
      try {
        const startLC = offsetToLineColumn(text, caretPos);
        const endLC = offsetToLineColumn(text, selectionEnd);
        lastReportedSelectionRef.current = { start: caretPos, end: selectionEnd };
        editor.setSelection(new monaco.Range(startLC.line, startLC.column, endLC.line, endLC.column));
        editor.revealPositionInCenterIfOutsideViewport({ lineNumber: startLC.line, column: startLC.column });
      } finally {
        suppressChangeRef.current = false;
      }
    }
  }, [value, caretPos, selectionEnd]);

  // Sync live Monaco editor options
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.updateOptions({
      readOnly,
      fontSize,
      lineHeight: Math.max(16, Math.round(fontSize * (20 / 13))),
      lineNumbers: lineNumbersVisible ? 'on' : 'off',
      wordWrap: wordWrapVisible ? 'on' : 'off',
      minimap: { enabled: minimapVisible },
      bracketPairColorization: { enabled: bracketPairColorizationVisible },
      unicodeHighlight: {
        ambiguousCharacters: unicodeHighlightVisible,
        invisibleCharacters: unicodeHighlightVisible,
        nonBasicASCII: false,
      },
    });
  }, [
    readOnly,
    fontSize,
    lineNumbersVisible,
    wordWrapVisible,
    minimapVisible,
    unicodeHighlightVisible,
    bracketPairColorizationVisible,
  ]);

  // Refresh decorations when highlighter, full-width space, or bullet/comment style settings change
  useEffect(() => {
    refreshDecorations.current();
  }, [fullWidthSpaceVisible, highlighterText, highlighterOptions, styleVersion]);

  const handleDragOver = (e: React.DragEvent) => {
    const types = e.dataTransfer.types;
    if (types.includes(THINK_DRAG_MIME)) {
      // Allow bubbling to WorkingPanel so split/add/replace ghosts & drops are handled centrally.
      e.preventDefault();
      if (e.altKey) {
        e.dataTransfer.dropEffect = 'link';
      }
      return;
    }
    if (types.includes('text/uri-list')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = e.altKey ? 'link' : 'copy';
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    const thinkId = e.dataTransfer.getData(THINK_DRAG_MIME);
    if (thinkId) {
      // Only intercept Alt+ThinkFileDrag here so we can compute exact Monaco drop offset for tag insertion.
      // Normal ThinkFileDrag must bubble up to WorkingPanel for pane split / add / replace.
      if (e.altKey && onThinkDrop) {
        e.preventDefault();
        e.stopPropagation();
        let offset = caretPos;
        const editor = editorRef.current;
        const model = editor?.getModel();
        if (editor && model) {
          const target = editor.getTargetAtClientPoint(e.clientX, e.clientY);
          if (target?.position) {
            offset = lineColumnToOffset(model.getValue(), target.position.lineNumber, target.position.column);
          }
        }
        onThinkDrop(thinkId, true, offset);
      }
      return;
    }

    const uri = e.dataTransfer.getData('text/uri-list')?.split(/\r?\n/).find((l) => l && !l.startsWith('#'));
    if (uri && onExternalUrlDrop) {
      e.preventDefault();
      e.stopPropagation();
      onExternalUrlDrop(uri, e.altKey);
    }
  };

  return (
    <div
      ref={containerRef}
      className="pscc-monaco-host"
      data-focus-primary="true"
      data-monaco-bridge-id={bridgeId}
      tabIndex={-1}
      onDragEnter={handleDragOver}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    />
  );
});
