import React, { useEffect, useRef, useState } from 'react';
import {
  buildHighlighterGroupRegex,
  lineColumnToOffset,
  offsetToLineColumn,
  parseMarksCsv,
  splitHighlighterGroups,
  splitHighlighterWords,
  type HighlighterOptions,
} from '../../app/editorTextOps.ts';
import { extractLinkMemoSnippet } from '../../app/paneModes.ts';
import type { MonacoEditorBridge, PsccController } from '../../app/psccController.ts';
import { getEditorThemePalette, type EditorThemePalette } from '../../app/styleCss.ts';
import { THINK_DRAG_MIME } from '../../app/thinkListUtils.ts';
import { FloatingTooltipPortal, type FloatingTooltipState } from './FloatingTooltip.tsx';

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
      getEndLineNumber?(idx: number): number;
      isCollapsed(idx: number): boolean;
      toRegion(idx: number): unknown;
    };
    toggleCollapseState(regions: unknown[]): void;
    onDidChange?: (listener: () => void) => { dispose(): void };
  };
  getFoldingModel?: () => Promise<unknown> | null;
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

/** Collapsed region start lines exactly as Monaco currently shows them. */
function readCollapsedLines(editor: StandaloneEditor): Set<number> | null {
  const contrib = editor.getContribution('editor.contrib.folding') as unknown as FoldingContributionLike | null;
  const regions = contrib?.foldingModel?.regions;
  if (!regions) return null;
  const out = new Set<number>();
  for (let i = 0; i < regions.length; i++) {
    if (regions.isCollapsed(i)) out.add(regions.getStartLineNumber(i));
  }
  return out;
}

/** Unfold every collapsed region whose body hides `lineNumber` (original `unfoldRegionsHidingLine`). */
function unfoldRegionsHidingLine(editor: StandaloneEditor, lineNumber: number): void {
  const contrib = editor.getContribution('editor.contrib.folding') as unknown as FoldingContributionLike | null;
  const foldingModel = contrib?.foldingModel;
  const regions = foldingModel?.regions;
  if (!foldingModel || !regions || !regions.getEndLineNumber) return;
  const hiding: unknown[] = [];
  for (let i = 0; i < regions.length; i++) {
    if (
      regions.isCollapsed(i) &&
      regions.getStartLineNumber(i) < lineNumber &&
      lineNumber <= regions.getEndLineNumber(i)
    ) {
      hiding.push(regions.toRegion(i));
    }
  }
  if (hiding.length > 0) foldingModel.toggleCollapseState(hiding);
}

/** Minimal single-range diff (common prefix / suffix) between two LF strings. */
function computeSingleRangeDiff(
  oldText: string,
  newText: string,
): { start: number; oldEnd: number; insert: string } {
  const maxPrefix = Math.min(oldText.length, newText.length);
  let p = 0;
  while (p < maxPrefix && oldText.charCodeAt(p) === newText.charCodeAt(p)) p++;
  let s = 0;
  const maxSuffix = Math.min(oldText.length, newText.length) - p;
  while (
    s < maxSuffix &&
    oldText.charCodeAt(oldText.length - 1 - s) === newText.charCodeAt(newText.length - 1 - s)
  ) {
    s++;
  }
  return { start: p, oldEnd: oldText.length - s, insert: newText.slice(p, newText.length - s) };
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
  readonly selectionVersion?: number;
  readonly onChange: (nextValue: string, caretPos?: number, selectionEnd?: number) => void;
  readonly onSelectionChange?: (caretPos: number, selectionEnd: number) => void;
  readonly onFocus?: () => void;
  readonly onThinkDrop?: (thinkid: string, altKey: boolean, insertOffset: number) => void;
  readonly onExternalDrop?: (
    targets: readonly string[],
    mods: { ctrlKey: boolean; altKey: boolean; shiftKey: boolean; metaKey: boolean },
    insertOffset: number,
  ) => void;
  readonly onExternalUrlDrop?: (url: string, altKey: boolean) => void;
  /**
   * Identity of the loaded document (e.g. thinkid). When it changes the model is fully replaced
   * (fresh undo stack); otherwise external value changes are applied as minimal undoable edits so
   * caret, scroll, folding and Monaco undo history are preserved (original app used executeEdits).
   */
  readonly docKey?: string;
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
  selectionVersion = 0,
  onChange,
  onSelectionChange,
  onFocus,
  onThinkDrop,
  onExternalDrop,
  onExternalUrlDrop,
  docKey,
}: MonacoEditorViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<StandaloneEditor | null>(null);
  const monacoRef = useRef<MonacoNamespace | null>(null);
  const applyThemeRef = useRef<((palette: EditorThemePalette) => void) | null>(null);
  const decorationsRef = useRef<DecorationsCollection | null>(null);
  const foldedDecorationsRef = useRef<DecorationsCollection | null>(null);
  const decorationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressChangeRef = useRef(false);
  const [caretLinkTip, setCaretLinkTip] = useState<FloatingTooltipState | null>(null);
  const lastReportedSelectionRef = useRef<{ caret: number; anchor: number }>({ caret: -1, anchor: -1 });
  const lastAppliedSelectionVersionRef = useRef<number>(selectionVersion);
  const lastDocKeyRef = useRef<string | undefined>(docKey);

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

  const refreshFoldedDecorations = useRef(() => {
    const monaco = monacoRef.current;
    const editor = editorRef.current;
    const collection = foldedDecorationsRef.current;
    if (!monaco || !editor || !collection) return;
    const collapsed = readCollapsedLines(editor);
    if (!collapsed || collapsed.size === 0) {
      collection.set([]);
      return;
    }
    const palette = getEditorThemePalette(controller.store);
    const minimap = palette.foldingHeaderBackground
      ? { color: palette.foldingHeaderBackground, position: monaco.editor.MinimapPosition.Inline }
      : undefined;
    const decos: ModelDeltaDecoration[] = [];
    for (const line of collapsed) {
      decos.push({
        range: new monaco.Range(line, 1, line, 1),
        options: {
          isWholeLine: true,
          className: 'pscc-ed-folding-header',
          minimap,
        },
      });
    }
    collection.set(decos);
  });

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
    refreshFoldedDecorations.current();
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
    let foldingWaitTimer: ReturnType<typeof setTimeout> | null = null;

    void loadMonacoOffline().then(({ monaco, applyTheme }) => {
      if (disposed || !containerRef.current) return;
      monacoRef.current = monaco;
      applyThemeRef.current = applyTheme;
      applyTheme(getEditorThemePalette(controller.store));

      const lineHeight = Math.max(16, Math.round(fontSize * (20 / 13)));
      const initialLf = value.replace(/\r\n/g, '\n');
      lastDocKeyRef.current = docKey;
      const editor = monaco.editor.create(containerRef.current, {
        value: initialLf,
        language,
        theme: 'pscc-editor-theme',
        readOnly,
        automaticLayout: true,
        contextmenu: false,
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
        matchBrackets: bracketPairColorizationVisible ? 'always' : 'never',
        unicodeHighlight: {
          ambiguousCharacters: unicodeHighlightVisible,
          invisibleCharacters: unicodeHighlightVisible,
          nonBasicASCII: false,
        },
        scrollBeyondLastLine: false,
        renderWhitespace: 'none',
        tabSize: 2,
        multiCursorModifier: 'alt',
        multiCursorMergeOverlapping: true,
        multiCursorPaste: 'spread',
        multiCursorLimit: 1000,
        columnSelection: false,
      });

      editor.getModel()?.setEOL(monaco.editor.EndOfLineSequence.LF);

      editorRef.current = editor;
      decorationsRef.current = editor.createDecorationsCollection([]);
      foldedDecorationsRef.current = editor.createDecorationsCollection([]);

      // Apply initial caret/selection
      const initCaretLC = offsetToLineColumn(initialLf, caretPos);
      const initAnchorLC = offsetToLineColumn(initialLf, selectionEnd);
      lastReportedSelectionRef.current = { caret: caretPos, anchor: selectionEnd };
      editor.setSelection(new monaco.Selection(initAnchorLC.line, initAnchorLC.column, initCaretLC.line, initCaretLC.column));

      refreshDecorations.current();

      // Attach live folding listener so gutter clicks, edits, and actions stay in sync with controller
      const attachFoldingListener = (tries = 0) => {
        if (disposed || !editor.getModel()) return;
        const contrib = editor.getContribution('editor.contrib.folding') as unknown as FoldingContributionLike | null;
        const foldingModel = contrib?.foldingModel;
        if (foldingModel?.onDidChange) {
          const initialDesired = controller.getPaneFoldedLines(bridgeId);
          if (initialDesired.size > 0) {
            applyFoldedLinesToMonaco(editor, initialDesired);
          }
          refreshFoldedDecorations.current();
          disposables.push(
            foldingModel.onDidChange(() => {
              const collapsed = readCollapsedLines(editor);
              if (collapsed) {
                controller.syncPaneFoldedLinesFromEditor(bridgeId, collapsed);
              }
              refreshFoldedDecorations.current();
            }),
          );
          return;
        }
        if (tries < 20) {
          foldingWaitTimer = setTimeout(() => attachFoldingListener(tries + 1), 40);
        }
      };
      const contrib = editor.getContribution('editor.contrib.folding') as unknown as FoldingContributionLike | null;
      const fmPromise = contrib?.getFoldingModel?.();
      if (fmPromise && typeof fmPromise.then === 'function') {
        void fmPromise.then(() => attachFoldingListener(0));
      } else {
        attachFoldingListener(0);
      }

      disposables.push(
        editor.onDidChangeModelContent(() => {
          if (suppressChangeRef.current) return;
          const model = editor.getModel();
          if (!model) return;
          const nextVal = model.getValue(monaco.editor.EndOfLinePreference.LF);
          const sel = editor.getSelection();
          let caretOff: number | undefined;
          let anchorOff: number | undefined;
          if (sel) {
            caretOff = model.getOffsetAt({
              lineNumber: sel.positionLineNumber,
              column: sel.positionColumn,
            });
            anchorOff = model.getOffsetAt({
              lineNumber: sel.selectionStartLineNumber,
              column: sel.selectionStartColumn,
            });
            lastReportedSelectionRef.current = { caret: caretOff, anchor: anchorOff };
          }
          callbacksRef.current.onChange(nextVal, caretOff, anchorOff);
          scheduleDecorations.current();
        }),
      );

      // Link hover / caret tooltip: when cursor or caret is on a Link reference or `# Link` target, show first 50 chars under `# メモ`
      const resolveLinkMemoAtPosition = async (
        model: import('monaco-editor').editor.ITextModel,
        position: { lineNumber: number; column: number },
      ): Promise<string | null> => {
        const lineText = model.getLineContent(position.lineNumber);
        const col0 = position.column - 1;
        // 1. Check if cursor/caret is on a `[title:thinkid]` or `[thinkid]` reference tag to a `links` Think
        const tagRe = /\[([^\]]+)\]/g;
        let m: RegExpExecArray | null;
        while ((m = tagRe.exec(lineText)) !== null) {
          const start = m.index;
          const end = start + m[0].length;
          if (col0 >= start && col0 <= end) {
            const inner = m[1];
            const idMatch = /(\d{4}-\d{2}-\d{2}-\d{6}(?:-[A-Za-z0-9_-]+)?)/.exec(inner);
            if (idMatch) {
              const tip = await controller.getLinkMemoTooltip(idMatch[1]);
              if (tip) return tip;
            }
          }
        }
        // 2. Check if cursor/caret is on the link target line directly under `# Link` in the current document
        const fullText = model.getValue(monaco.editor.EndOfLinePreference.LF);
        const allLines = fullText.split('\n');
        let inLink = false;
        let linkTargetLine = -1;
        for (let i = 0; i < allLines.length; i++) {
          const trimmed = allLines[i].trim();
          if (/^#\s+Link\b/i.test(trimmed)) {
            inLink = true;
            continue;
          }
          if (inLink) {
            if (trimmed.startsWith('#')) break;
            if (trimmed) {
              linkTargetLine = i + 1;
              break;
            }
          }
        }
        if (linkTargetLine === position.lineNumber) {
          return extractLinkMemoSnippet(fullText, 50);
        }
        return null;
      };

      disposables.push(
        monaco.languages.registerHoverProvider('markdown', {
          async provideHover(model, position) {
            if (model !== editor.getModel()) return null;
            const memo = await resolveLinkMemoAtPosition(model, position);
            if (!memo) return null;
            return {
              contents: [{ value: memo }],
            };
          },
        }),
      );

      disposables.push(
        editor.onDidChangeCursorSelection((e) => {
          if (suppressChangeRef.current) return;
          const model = editor.getModel();
          if (!model) return;
          const caretOff = model.getOffsetAt({
            lineNumber: e.selection.positionLineNumber,
            column: e.selection.positionColumn,
          });
          const anchorOff = model.getOffsetAt({
            lineNumber: e.selection.selectionStartLineNumber,
            column: e.selection.selectionStartColumn,
          });
          const last = lastReportedSelectionRef.current;
          if (last.caret === caretOff && last.anchor === anchorOff) return;
          lastReportedSelectionRef.current = { caret: caretOff, anchor: anchorOff };
          callbacksRef.current.onSelectionChange?.(caretOff, anchorOff);
          void resolveLinkMemoAtPosition(model, {
            lineNumber: e.selection.positionLineNumber,
            column: e.selection.positionColumn,
          }).then((memo) => {
            if (disposed || !containerRef.current) return;
            if (memo) {
              containerRef.current.setAttribute('data-link-memo-tip', memo);
              const domNode = editor.getDomNode();
              const vis = editor.getScrolledVisiblePosition({
                lineNumber: e.selection.positionLineNumber,
                column: e.selection.positionColumn,
              });
              if (domNode && vis) {
                const rect = domNode.getBoundingClientRect();
                const absTop = rect.top + vis.top;
                const placeBelow = absTop < 44;
                setCaretLinkTip({
                  text: memo,
                  left: rect.left + vis.left,
                  top: placeBelow ? absTop + vis.height + 12 : absTop - 10,
                  placement: placeBelow ? 'below' : 'above',
                });
              }
            } else {
              containerRef.current.removeAttribute('data-link-memo-tip');
              setCaretLinkTip(null);
            }
          });
        }),
      );

      disposables.push(
        editor.onDidBlurEditorText(() => {
          setCaretLinkTip(null);
        }),
      );

      disposables.push(
        editor.onDidFocusEditorText(() => {
          callbacksRef.current.onFocus?.();
        }),
      );

      // Mouse positioning for RIGHT1 and LEFT2 bindings (matching original TextEditorMedia / LiteTextEditor)
      disposables.push(
        editor.onMouseDown((e) => {
          const pos = e.target.position;
          if (!pos) return;
          if (e.event.rightButton) {
            editor.setPosition(pos);
            return;
          }
          if (
            e.event.leftButton &&
            e.event.detail === 2 &&
            controller.willHandleMouseInput('dblclick', {
              ctrlKey: e.event.ctrlKey,
              altKey: e.event.altKey,
              shiftKey: e.event.shiftKey,
              metaKey: e.event.metaKey,
            })
          ) {
            // Keep caret collapsed on the double-clicked URL / path / tag instead of word-selecting a fragment
            e.event.preventDefault();
            editor.setPosition(pos);
          }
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
          refreshFoldedDecorations.current();
        },
        revealOffset(offset) {
          const model = editor.getModel();
          if (!model) return;
          const lc = offsetToLineColumn(model.getValue(monaco.editor.EndOfLinePreference.LF), offset);
          suppressChangeRef.current = true;
          try {
            lastReportedSelectionRef.current = { caret: offset, anchor: offset };
            editor.setPosition({ lineNumber: lc.line, column: lc.column });
            editor.revealPositionInCenterIfOutsideViewport({ lineNumber: lc.line, column: lc.column });
          } finally {
            suppressChangeRef.current = false;
          }
        },
        focus() {
          editor.focus();
        },
        undo() {
          editor.trigger('keyboard', 'undo', null);
        },
        redo() {
          editor.trigger('keyboard', 'redo', null);
        },
        runCursorCommand(command) {
          editor.trigger('keyboard', command, null);
          const pos = editor.getPosition();
          const model = editor.getModel();
          if (!pos || !model) return null;
          editor.revealPosition(pos);
          return model.getOffsetAt(pos);
        },
        unfoldLine(lineNumber) {
          unfoldRegionsHidingLine(editor, lineNumber);
          refreshFoldedDecorations.current();
        },
        foldAll() {
          editor.trigger('tt', 'editor.foldAll', {});
          refreshFoldedDecorations.current();
        },
        unfoldAll() {
          editor.trigger('tt', 'editor.unfoldAll', {});
          refreshFoldedDecorations.current();
        },
      };

      controller.registerEditorBridge(bridgeId, bridge);
    });

    return () => {
      disposed = true;
      if (foldingWaitTimer !== null) {
        clearTimeout(foldingWaitTimer);
        foldingWaitTimer = null;
      }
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
      foldedDecorationsRef.current = null;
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

  // Sync dynamic Monaco light/dark theme when TextEditor.Text.Style / Selection / Occurrence / FoldingHeader change
  useEffect(() => {
    if (!applyThemeRef.current) return;
    applyThemeRef.current(getEditorThemePalette(controller.store));
    refreshFoldedDecorations.current();
  }, [controller, styleVersion]);

  // Sync external value changes:
  // - New document (`docKey` changed) -> replace model via `setValue` (fresh undo stack & folding).
  // - Same document (Action edits: Ctrl+I, Ctrl+/, Ctrl+., ExDate, Tag conversion, Drop) -> minimal
  //   `executeEdits` diff so folding, scroll position, and Monaco undo stack remain intact.
  useEffect(() => {
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    const model = editor?.getModel();
    if (!editor || !monaco || !model) return;
    const lfValue = value.replace(/\r\n/g, '\n');
    const currentLf = model.getValue(monaco.editor.EndOfLinePreference.LF);
    const isDocSwitch = docKey !== lastDocKeyRef.current;
    lastDocKeyRef.current = docKey;

    if (currentLf !== lfValue || isDocSwitch) {
      suppressChangeRef.current = true;
      try {
        lastReportedSelectionRef.current = { caret: caretPos, anchor: selectionEnd };
        const caretLC = offsetToLineColumn(lfValue, caretPos);
        const anchorLC = offsetToLineColumn(lfValue, selectionEnd);

        if (isDocSwitch) {
          model.setEOL(monaco.editor.EndOfLineSequence.LF);
          model.setValue(lfValue);
          applyFoldedLinesToMonaco(editor, controller.getPaneFoldedLines(bridgeId));
        } else {
          const diff = computeSingleRangeDiff(currentLf, lfValue);
          const startPos = model.getPositionAt(diff.start);
          const endPos = model.getPositionAt(diff.oldEnd);
          editor.pushUndoStop();
          editor.executeEdits('pscc-action', [
            {
              range: new monaco.Range(startPos.lineNumber, startPos.column, endPos.lineNumber, endPos.column),
              text: diff.insert,
              forceMoveMarkers: true,
            },
          ]);
          editor.pushUndoStop();
        }

        editor.setSelection(new monaco.Selection(anchorLC.line, anchorLC.column, caretLC.line, caretLC.column));
        editor.revealPositionInCenterIfOutsideViewport({ lineNumber: caretLC.line, column: caretLC.column });
        lastAppliedSelectionVersionRef.current = selectionVersion;
      } finally {
        suppressChangeRef.current = false;
      }
      refreshDecorations.current();
    }
    // Intentionally omit caretPos/selectionEnd/selectionVersion so typing in Monaco never re-runs model sync.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bridgeId, controller, docKey, value]);

  // Sync caret / selection ONLY when explicitly pushed from controller actions (`selectionVersion` increments).
  // Never overwrite Monaco's live cursor during normal typing or cursor key navigation.
  useEffect(() => {
    if (selectionVersion === lastAppliedSelectionVersionRef.current) return;
    lastAppliedSelectionVersionRef.current = selectionVersion;
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    const model = editor?.getModel();
    if (!editor || !monaco || !model) return;
    const curSel = editor.getSelection();
    const text = model.getValue(monaco.editor.EndOfLinePreference.LF);
    const curCaret = curSel
      ? model.getOffsetAt({ lineNumber: curSel.positionLineNumber, column: curSel.positionColumn })
      : 0;
    const curAnchor = curSel
      ? model.getOffsetAt({ lineNumber: curSel.selectionStartLineNumber, column: curSel.selectionStartColumn })
      : 0;
    if (curCaret !== caretPos || curAnchor !== selectionEnd) {
      suppressChangeRef.current = true;
      try {
        const caretLC = offsetToLineColumn(text, caretPos);
        const anchorLC = offsetToLineColumn(text, selectionEnd);
        lastReportedSelectionRef.current = { caret: caretPos, anchor: selectionEnd };
        editor.setSelection(new monaco.Selection(anchorLC.line, anchorLC.column, caretLC.line, caretLC.column));
        editor.revealPositionInCenterIfOutsideViewport({ lineNumber: caretLC.line, column: caretLC.column });
      } finally {
        suppressChangeRef.current = false;
      }
    }
  }, [selectionVersion, caretPos, selectionEnd]);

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
      matchBrackets: bracketPairColorizationVisible ? 'always' : 'never',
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

  const computeDropOffset = (clientX: number, clientY: number): number => {
    const editor = editorRef.current;
    const monaco = monacoRef.current;
    const model = editor?.getModel();
    if (editor && monaco && model) {
      const target = editor.getTargetAtClientPoint(clientX, clientY);
      if (target?.position) {
        return lineColumnToOffset(
          model.getValue(monaco.editor.EndOfLinePreference.LF),
          target.position.lineNumber,
          target.position.column,
        );
      }
    }
    return caretPos;
  };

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
    if (readOnly) return;
    if (types.includes('Files') || types.includes('text/uri-list')) {
      e.preventDefault();
      e.stopPropagation();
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
        onThinkDrop(thinkId, true, computeDropOffset(e.clientX, e.clientY));
      }
      return;
    }

    if (readOnly) return;

    const mods = {
      ctrlKey: e.ctrlKey,
      altKey: e.altKey,
      shiftKey: e.shiftKey,
      metaKey: e.metaKey,
    };

    // 1. OS local file / folder drop (Explorer / Finder `dataTransfer.files`)
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const paths: string[] = [];
      for (let i = 0; i < e.dataTransfer.files.length; i++) {
        const f = e.dataTransfer.files[i] as File & { path?: string };
        const p = f.path?.trim() || f.name?.trim();
        if (p) paths.push(p);
      }
      if (paths.length > 0) {
        e.preventDefault();
        e.stopPropagation();
        const dropOffset = computeDropOffset(e.clientX, e.clientY);
        if (onExternalDrop) {
          onExternalDrop(paths, mods, dropOffset);
        } else if (onExternalUrlDrop) {
          onExternalUrlDrop(paths[0], e.altKey);
        }
        return;
      }
    }

    // 2. Browser URL / URI list drop
    const uris = (e.dataTransfer.getData('text/uri-list') ?? '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'));
    if (uris.length > 0) {
      e.preventDefault();
      e.stopPropagation();
      const dropOffset = computeDropOffset(e.clientX, e.clientY);
      if (onExternalDrop) {
        onExternalDrop(uris, mods, dropOffset);
      } else if (onExternalUrlDrop) {
        onExternalUrlDrop(uris[0], e.altKey);
      }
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
    >
      <FloatingTooltipPortal tip={caretLinkTip} />
    </div>
  );
});
