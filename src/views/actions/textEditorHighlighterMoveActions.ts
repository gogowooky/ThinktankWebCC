/**
 * textEditorHighlighterMoveActions.ts
 * Highlighter検索ヒット間のカーソル移動（TextEditor.CurrentEditor.CursorPos:*Highlighter）の登録。
 * Highlighter の語と条件だけを読むので、簡易版（src/lite/）からも登録できる。
 *
 * registerTextEditorHighlighterToolbarActions（textEditorHighlighterToolbarActions.ts）から呼ばれる。
 */
import type { TTActionItem } from '../TTAction';
import { TTActions } from '../TTActions';
import { TTShortcutManager } from '../TTShortcutManager';
import { getErrorMessage } from '../../utils/errorMessage';
import { findHighlightRanges } from '../../utils/highlightMatches';
import type { HighlighterHost } from './actionHosts';

export function registerTextEditorHighlighterMoveActions(app: HighlighterHost): void {
  /** Highlighter（ToolBar.HighlighterMode.Text）のヒット位置を昇順で返す。 */
  const findHighlighterMatches = (editor: any): any[] =>
    findHighlightRanges(editor, app.WorkingPanel.HighlightWord, {
      matchCase: app.WorkingPanel.HighlightMatchCase,
      isRegex: app.WorkingPanel.HighlightIsRegex,
      matchWidth: app.WorkingPanel.HighlightMatchWidth,
    });

  const moveToHighlighter = (item: TTActionItem, pick: (ranges: any[], editor: any) => any | null): void => {
    try {
      const editor = TTShortcutManager.instance.activeEditor;
      if (!editor) {
        item.Result = '[エディタ未選択]';
        return;
      }
      if (!app.WorkingPanel.HighlightWord.trim()) {
        item.Result = '[Highlighter未設定]';
        return;
      }
      const ranges = findHighlighterMatches(editor);
      if (ranges.length === 0) {
        item.Result = '[ヒットなし]';
        return;
      }
      const target = pick(ranges, editor);
      if (!target) {
        item.Result = '[これ以上ヒットなし]';
        return;
      }
      const newPos = { lineNumber: target.startLineNumber, column: target.startColumn };
      editor.setPosition(newPos);
      editor.revealPositionInCenterIfOutsideViewport(newPos);
      const hitIndex = ranges.findIndex((r: any) =>
        r.startLineNumber === target.startLineNumber && r.startColumn === target.startColumn);
      item.Result = `ヒット${hitIndex + 1}/${ranges.length}（L${newPos.lineNumber}:C${newPos.column}）に移動しました`;
    } catch (err) {
      item.Result = `[エラー] ${getErrorMessage(err)}`;
    }
  };

  const isBefore = (range: any, pos: any): boolean =>
    range.startLineNumber < pos.lineNumber ||
    (range.startLineNumber === pos.lineNumber && range.startColumn < pos.column);

  TTActions.Register({
    ActionID: 'TextEditor.CurrentEditor.CursorPos:PrevHighlighter',
    Description: 'Highlighter検索の前のヒットへ移動する',
    Completion: (item) => moveToHighlighter(item, (ranges, editor) => {
      const pos = editor.getPosition();
      const before = ranges.filter(r => isBefore(r, pos));
      return before.length > 0 ? before[before.length - 1] : null;
    }),
  });

  TTActions.Register({
    ActionID: 'TextEditor.CurrentEditor.CursorPos:NextHighlighter',
    Description: 'Highlighter検索の次のヒットへ移動する',
    Completion: (item) => moveToHighlighter(item, (ranges, editor) => {
      const pos = editor.getPosition();
      return ranges.find(r => !isBefore(r, pos) &&
        !(r.startLineNumber === pos.lineNumber && r.startColumn === pos.column)) ?? null;
    }),
  });

  TTActions.Register({
    ActionID: 'TextEditor.CurrentEditor.CursorPos:FirstHighlighter',
    Description: 'Highlighter検索の先頭ヒットへ移動する',
    Completion: (item) => moveToHighlighter(item, (ranges) => ranges[0]),
  });

  TTActions.Register({
    ActionID: 'TextEditor.CurrentEditor.CursorPos:LastHighlighter',
    Description: 'Highlighter検索の末尾ヒットへ移動する',
    Completion: (item) => moveToHighlighter(item, (ranges) => ranges[ranges.length - 1]),
  });
}
