import * as monaco from 'monaco-editor';
import EditorWorker from 'monaco-editor/editor/editor.worker?worker';
import { toFoldingRanges } from '../../app/markdownRenderer.ts';
import type { EditorThemePalette } from '../../app/styleCss.ts';

let initialized = false;
let lastThemeSignature = '';

const DEFAULT_PALETTE: EditorThemePalette = {
  isDark: false,
  background: '#f5f5f5',
  foreground: '#1e1e1e',
  selectionBackground: '#cba8ff',
  occurrenceBackground: '#ccffdd',
  foldingHeaderBackground: '#ffddff',
};

export function applyMonacoEditorTheme(palette: EditorThemePalette): void {
  const sig = `${palette.isDark ? 1 : 0}|${palette.background}|${palette.foreground}|${palette.selectionBackground}|${palette.occurrenceBackground}|${palette.foldingHeaderBackground}`;
  if (sig === lastThemeSignature) return;
  lastThemeSignature = sig;

  const isDark = palette.isDark;
  monaco.editor.defineTheme('pscc-editor-theme', {
    base: isDark ? 'vs-dark' : 'vs',
    inherit: true,
    rules: [],
    colors: {
      'editor.background': palette.background,
      'editor.foreground': palette.foreground,
      'editorLineNumber.foreground': isDark ? '#7d88a2' : '#8b909d',
      'editorLineNumber.activeForeground': isDark ? '#d8e0f0' : '#2c3040',
      'editor.selectionBackground': palette.selectionBackground,
      'editor.inactiveSelectionBackground': palette.selectionBackground,
      'editor.selectionHighlightBackground': palette.occurrenceBackground,
      'editor.wordHighlightBackground': palette.occurrenceBackground,
      'editor.lineHighlightBackground': isDark ? '#ffffff0d' : '#00000008',
      'editor.foldBackground': palette.foldingHeaderBackground,
      'editorGutter.background': palette.background,
    },
  });
  monaco.editor.setTheme('pscc-editor-theme');
}

/**
 * Initialize bundled offline Monaco Editor (zero CDN dependencies, local Web Worker).
 * Dynamically imported from MonacoEditorView inside useEffect so Node SSR tests stay fast and clean.
 */
export function initMonacoOffline(): { monaco: typeof monaco; applyTheme: typeof applyMonacoEditorTheme } {
  if (!initialized) {
    initialized = true;
    const win = window as unknown as {
      MonacoEnvironment?: { getWorker: () => Worker };
      monaco?: typeof monaco;
    };
    win.MonacoEnvironment = {
      getWorker: () => new EditorWorker(),
    };
    win.monaco = monaco;

    applyMonacoEditorTheme(DEFAULT_PALETTE);

    monaco.languages.registerFoldingRangeProvider('markdown', {
      provideFoldingRanges(model) {
        return toFoldingRanges(model.getValue()).map((r) => ({
          start: r.start,
          end: r.end,
          kind: monaco.languages.FoldingRangeKind.Region,
        }));
      },
    });
  }
  return { monaco, applyTheme: applyMonacoEditorTheme };
}
