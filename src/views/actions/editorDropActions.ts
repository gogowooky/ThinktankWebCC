/**
 * editorDropActions.ts
 * テキストエディタへの URL・パスの D&D（中身は editorLinkDropActions.ts）と、Thinkファイルの D&D（Pane への Load・タグ挿入）のアクション。
 *
 * registerTextEditorCursorContentActions（textEditorCursorContentActions.ts）から順に呼ばれる。
 */
import type { TTApplication } from '../TTApplication';
import { TTActions } from '../TTActions';
import { TTShortcutManager } from '../TTShortcutManager';
import { cursorContentHelpers } from './cursorContentHelpers';
import { registerEditorLinkDropActions } from './editorLinkDropActions';

export function registerEditorDropActions(app: TTApplication): void {
  const helpers = cursorContentHelpers(app);
  const { thinkRefTag } = helpers;

  registerEditorLinkDropActions(helpers);

  // ── ThinkFileDrag（D&D）─────────────────────────────────────────────────
  // 疑似キー ThinkFileDrag / Alt+ThinkFileDrag（docs/DefaultShortcut.md）の実行先。
  // ペイロード（ThinkID・配置先）は TTShortcutManager.setPendingThinkDrop() で
  // 事前にセットされ、consumePendingThinkDrop() で一度だけ読み取る。
  const contentTypeToMediaType = (contentType: string): import('../../types').MediaType => {
    switch (contentType) {
      case 'html': return 'html';
      case 'markdown': return 'markdown';
      case 'bundle': return 'datagrid';
      case 'table': return 'datagrid';
      case 'chat': return 'chat';
      default: return 'texteditor';
    }
  };

  TTActions.Register({
    ActionID: 'WorkingPanel.DroppedFile.ID:Load',
    Description: 'ドロップされたThinkファイルをPaneにLoadする',
    Completion: (item) => {
      const ctx = TTShortcutManager.instance.consumePendingThinkDrop();
      if (!ctx) {
        item.Result = '[ドロップ情報なし]';
        return;
      }
      app.WorkingPanel.DroppedFileID = ctx.thinkId;
      const think = app.Models.Vault.GetThink(ctx.thinkId);
      const mediaType = think ? contentTypeToMediaType(think.ContentType) : 'texteditor';
      const title = think?.Name ?? ctx.thinkId;

      if (ctx.kind === 'load-replace') {
        const area = app.WorkingPanel.GetArea(ctx.areaId);
        if (!area) { item.Result = `[Pane未検出] ${ctx.areaId}`; return; }
        area.OpenThink(ctx.thinkId, mediaType, title);
        item.Result = `Load（差し替え）: ${title}`;
        return;
      }
      if (ctx.kind !== 'load-place') {
        item.Result = '[不正なドロップ情報]';
        return;
      }

      if (ctx.overlayType === 'add') {
        if (ctx.dir === 'left') app.WorkingPanel.AddToLeft(ctx.thinkId, mediaType, title);
        else if (ctx.dir === 'right') app.WorkingPanel.AddToRight(ctx.thinkId, mediaType, title);
        else if (ctx.dir === 'up') app.WorkingPanel.AddToTop(ctx.thinkId, mediaType, title);
        else app.WorkingPanel.AddToBottom(ctx.thinkId, mediaType, title);
      } else {
        if (ctx.areaId) app.WorkingPanel.FocusArea(ctx.areaId);
        if (ctx.dir === 'left') app.WorkingPanel.AddLeft(ctx.thinkId, mediaType, title);
        else if (ctx.dir === 'right') app.WorkingPanel.AddRight(ctx.thinkId, mediaType, title);
        else if (ctx.dir === 'up') app.WorkingPanel.AddAbove(ctx.thinkId, mediaType, title);
        else app.WorkingPanel.AddBelow(ctx.thinkId, mediaType, title);
      }
      item.Result = `Load（新規Pane・${ctx.dir}）: ${title}`;
    },
  });

  TTActions.Register({
    ActionID: 'WorkingPanel.DroppedFile.ID:Insert',
    Description: 'ドロップされたThinkファイルを [memo:{ID}] タグ（skillファイルは [skill:{ID}]、linkファイルは [gdrive:{ID}] 等のLinkタグ）としてコンテンツ内に挿入する',
    Completion: (item) => {
      const ctx = TTShortcutManager.instance.consumePendingThinkDrop();
      const editor = TTShortcutManager.instance.activeEditor;
      if (!ctx) { item.Result = '[ドロップ情報なし]'; return; }
      app.WorkingPanel.DroppedFileID = ctx.thinkId;
      if (!editor) { item.Result = '[エディタ未選択]'; return; }
      // 本文の読込を待つ間にキャレットが動いても、ドロップ時点の位置へ入れる
      const sel = editor.getSelection();
      const insert = (text: string) => {
        editor.executeEdits('think-drop', [{ range: sel, text, forceMoveMarkers: true }]);
        editor.focus();
        item.Result = `Insert: ${text}`;
      };
      return thinkRefTag(ctx.thinkId).then(insert);
    },
  });
}
