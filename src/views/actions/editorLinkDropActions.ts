/**
 * editorLinkDropActions.ts
 * テキストエディタへの URL・パスの D&D（TextEditor.CurrentEditor.DDInsert:*）のアクション。
 * ドロップの情報は TTShortcutManager.setPendingTextEditorDrop() で渡し、linkファイルの用意は host に任せるので、
 * 簡易版（src/lite/）からも登録できる。
 *
 * registerEditorDropActions（editorDropActions.ts）から呼ばれる。
 */
import type { TTActionItem } from '../TTAction';
import { TTActions } from '../TTActions';
import { TTShortcutManager } from '../TTShortcutManager';
import { showDefaultMenu } from '../../utils/defaultMenu';
import { getErrorMessage } from '../../utils/errorMessage';
import type { LinkTagHost } from './actionHosts';

export function registerEditorLinkDropActions(host: Pick<LinkTagHost, 'linkTagForSource'>): void {
  const linkTagForSource = (source: Parameters<LinkTagHost['linkTagForSource']>[0]) => host.linkTagForSource(source);

  const consumeTextEditorDrop = (item: TTActionItem) => {
    const ctx = TTShortcutManager.instance.consumePendingTextEditorDrop();
    if (!ctx) item.Result = '[ドロップ情報なし]';
    return ctx;
  };

  TTActions.Register({
    ActionID: 'TextEditor.CurrentEditor.DDInsert:Menu',
    Description: 'D&Dされた外部URLまたはパスの挿入方法をメニューから選ぶ',
    Completion: async (item) => {
      const ctx = consumeTextEditorDrop(item);
      if (!ctx) return;
      const menuName = 'LINK.D&D';
      const actionId = await showDefaultMenu(menuName, ctx.editor.getDomNode?.() ?? null, `${menuName}: ${ctx.target}`);
      if (!actionId) {
        ctx.editor.focus();
        item.Result = 'キャンセルしました';
        return;
      }
      TTShortcutManager.instance.setPendingTextEditorDrop(ctx);
      const selected = await TTActions.Execute(actionId);
      item.Result = selected.Result;
      item.Allow = selected.Allow;
    },
  });

  TTActions.Register({
    ActionID: 'TextEditor.CurrentEditor.DDInsert:Link',
    Description: 'D&DされたURLまたはパスをそのままテキストとして挿入する',
    Completion: (item) => {
      const ctx = consumeTextEditorDrop(item);
      if (!ctx) return;
      // パスは本文中でもlinkファイルの # Link と同じ引用形式に統一する。
      // URLは従来どおり引用符を付けず、そのまま挿入する。
      const insertion = ctx.kind === 'path' ? `"${ctx.target.replace(/"/g, '""')}"` : ctx.target;
      ctx.editor.executeEdits('external-drop-link', [{ range: ctx.range, text: insertion, forceMoveMarkers: true }]);
      ctx.editor.focus();
      item.Result = `Insert: ${insertion}`;
    },
  });

  TTActions.Register({
    ActionID: 'TextEditor.CurrentEditor.DDInsert:Tag',
    Description: 'D&DされたURLまたはパスのlinkファイルを作成し、参照タグを挿入する',
    Completion: async (item) => {
      const ctx = consumeTextEditorDrop(item);
      if (!ctx) return;
      try {
        const tag = await linkTagForSource({
          target: ctx.target,
          title: ctx.title,
          ...(ctx.pageTitle ? { pageTitle: ctx.pageTitle } : {}),
          ...(ctx.isDirectory !== undefined ? { isDirectory: ctx.isDirectory } : {}),
        });
        ctx.editor.executeEdits('external-drop-tag', [{ range: ctx.range, text: tag, forceMoveMarkers: true }]);
        ctx.editor.focus();
        item.Result = `Insert: ${tag}`;
      } catch (err) {
        item.Result = `[エラー] ${getErrorMessage(err)}`;
      }
    },
  });
}
