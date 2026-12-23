import * as monaco from 'monaco-editor';
import EditorWorker from 'monaco-editor/editor/editor.worker?worker';
import { toFoldingRanges } from '../../app/markdownRenderer.ts';

let initialized = false;

/**
 * Initialize bundled offline Monaco Editor (zero CDN dependencies, local Web Worker).
 * Dynamically imported from MonacoEditorView inside useEffect so Node SSR tests stay fast and clean.
 */
export function initMonacoOffline(): typeof monaco {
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

    monaco.editor.defineTheme('pscc-dark', {
      base: 'vs-dark',
      inherit: true,
      rules: [],
      colors: {
        'editor.background': '#141822',
        'editor.foreground': '#e6ebf5',
        'editorLineNumber.foreground': '#68738d',
        'editorLineNumber.activeForeground': '#b8c4de',
        'editor.selectionBackground': '#3d5a8a88',
        'editor.lineHighlightBackground': '#1e263866',
      },
    });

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
  return monaco;
}
