/**
 * liteEditorActions.ts
 * 簡易版のエディタで使うアクション（TTActions）の登録。
 * カーソル移動・見出し移動・折り畳み・日付・行頭文字・コメント・Markdown貼り付けは、本体の
 * views/actions/textEditor*Actions.ts をそのまま登録する（動きを本体とそろえ、直したら両方に効くように）。
 * 本体では他の部品（ツールバー・ペイン・UI状態）に頼るもの（Undo/Redo・検索・ファイル履歴・
 * エディタのオプション）だけ、簡易版の中で同じ ActionID に作る。
 */
import type { ExModeHost, TextMarksHost } from '../../views/actions/actionHosts';
import { TTActions } from '../../views/TTActions';
import { TTShortcutManager } from '../../views/TTShortcutManager';
import { registerTextEditorCursorMoveActions } from '../../views/actions/textEditorCursorMoveActions';
import { registerTextEditorCurrentFoldingActions } from '../../views/actions/textEditorCurrentFoldingActions';
import { registerTextEditorFoldingHeadingActions } from '../../views/actions/textEditorFoldingActions';
import { registerTextEditorHeadingNavActions } from '../../views/actions/textEditorHeadingNavActions';
import { registerTextEditorDateActions } from '../../views/actions/textEditorDateActions';
import { registerTextEditorBulletActions, registerTextEditorCommentActions } from '../../views/actions/textEditorStyleActions';
import { registerTextEditorPasteActions } from '../../views/actions/textEditorPasteActions';
import { DEFAULT_MARKS } from '../../utils/defaultColor';
import { findTextOnCursor } from '../../utils/textOnCursor';
import type { LiteEditorOptions } from '../services/liteSettings';

/** エディタの表示オプションのうち、[ExOpt] のキーで切り替えるもの */
export type LiteEditorToggle = keyof LiteEditorOptions;

export interface LiteActionHandlers {
  openText(text: string): void;
  back(): void;
  forward(): void;
  toggleEditorOption(option: LiteEditorToggle): void;
  setExMode(mode: string, modKey: string): void;
  clearExMode(): void;
}

let handlers: LiteActionHandlers | null = null;
let installed = false;

function editor() {
  return TTShortcutManager.instance.activeEditor;
}

function editorFocused(): boolean {
  return !!document.activeElement?.closest('.monaco-editor');
}

function trigger(handlerId: string): string {
  const e = editor();
  if (!e || !editorFocused()) return '[エディタ未フォーカス]';
  e.trigger('keyboard', handlerId, {});
  return handlerId;
}

const TOGGLES: Record<string, LiteEditorToggle> = {
  LineNumbers: 'lineNumbers',
  WordWrap: 'wordWrap',
  Minimap: 'minimap',
  FullWidthSpace: 'showFullWidthSpace',
  UnicodeHighlight: 'unicodeHighlight',
  BracketPairColorization: 'bracketPairColorization',
};

function registerLiteOwnActions(): void {
  const simple = (actionId: string, run: () => string) => TTActions.Register({
    ActionID: actionId,
    Description: actionId,
    Completion: (item) => { item.Result = run(); },
  });

  simple('TextEditor.EditText.Undo', () => trigger('undo'));
  simple('TextEditor.EditText.Redo', () => trigger('redo'));
  simple('TextEditor.EditText.Delete', () => trigger('deleteRight'));
  simple('TextEditor.EditText.Backspace', () => trigger('deleteLeft'));
  simple('TextEditor.CurrentEditor.ShowFind', () => trigger('actions.find'));
  simple('TextEditor.CurrentEditor.ShowReplace', () => trigger('editor.action.startFindReplaceAction'));

  simple('TextEditor.CurrentEditor.DoOnCaretPos', () => {
    const e = editor();
    const model = e?.getModel();
    const pos = e?.getPosition();
    if (!model || !pos) return '[位置なし]';
    handlers?.openText(findTextOnCursor(model.getLineContent(pos.lineNumber), pos.column));
    return '開く';
  });

  simple('WorkingPanel.FocusedPane.FileHistory:Prev', () => { handlers?.back(); return '戻る'; });
  simple('WorkingPanel.FocusedPane.FileHistory:Next', () => { handlers?.forward(); return '進む'; });

  TTActions.Register({
    ActionID: 'Application.Status.ExMode:ExOpt',
    Description: 'エディタオプションモード',
    Completion: (item) => { handlers?.setExMode('ExOpt', item.Mods ?? ''); item.Result = 'ExOpt'; },
  });

  // 表の [ExOpt] 行は ":Toggle"、本体の既定（Ctrl+Shift+L 等）は ":toggle" と書くので両方を受ける
  for (const [name, option] of Object.entries(TOGGLES)) {
    for (const verb of ['Toggle', 'toggle']) {
      simple(`TextEditor.${name}.IsVisible:${verb}`, () => { handlers?.toggleEditorOption(option); return option; });
    }
  }
}

/** アクションを一度だけ登録し、画面側の処理（開く・戻る・表示の切り替え・ExMode）をつなぐ。 */
export function installLiteEditorActions(next: LiteActionHandlers): void {
  handlers = next;
  if (installed) return;
  installed = true;
  // 本体の登録関数は、実行時に読む部分だけを型（views/actions/actionHosts.ts）で受け取る
  const exMode: ExModeHost = {
    Status: {
      SetExMode: (name, modKey) => handlers?.setExMode(name, modKey),
      ClearExMode: () => handlers?.clearExMode(),
    },
  };
  const marks: TextMarksHost = {
    WorkingPanel: { TextEditor: { Bullet: { Marks: DEFAULT_MARKS.Bullet }, Comment: { Marks: DEFAULT_MARKS.Comment } } },
  };
  registerTextEditorCursorMoveActions();
  registerTextEditorCurrentFoldingActions();
  registerTextEditorFoldingHeadingActions();
  registerTextEditorHeadingNavActions();
  registerTextEditorDateActions(exMode);
  registerTextEditorBulletActions(marks);
  registerTextEditorCommentActions(marks);
  registerTextEditorPasteActions();
  registerLiteOwnActions();
}
