/**
 * cursorPosDispatchAction.ts
 * カーソル位置が URL・パス・タグのどれかを見て、対応する DoOnCursorPos:<種類>:Open へ振り分ける
 * TextEditor.CurrentEditor.DoOnCursorPos。振り分け先は登録した側（本体・簡易版）のものが動く。
 *
 * registerCursorTagOpenActions（cursorTagOpenActions.ts）から呼ばれる。
 */
import type { ActionID } from '../TTAction';
import { TTActions } from '../TTActions';
import { getErrorMessage } from '../../utils/errorMessage';
import type { CursorTextHost } from './actionHosts';
import { classifyTagSubTag } from './cursorTagKind';

export function registerCursorPosDispatchAction(host: CursorTextHost): void {
  const getTextOnCursorSafe = () => host.getTextOnCursorSafe();

  TTActions.Register({
    ActionID: 'TextEditor.CurrentEditor.DoOnCursorPos',
    Description: 'カーソル位置がURL/パス/タグであれば対応するOpenアクションへ分岐実行する',
    Completion: (item) => {
      try {
        const text = getTextOnCursorSafe();
        if (!text) {
          item.Result = 'カーソル位置に対象テキストがありません';
          return;
        }

        let subActionId: ActionID;
        if (text.startsWith('http://') || text.startsWith('https://')) {
          subActionId = 'TextEditor.CurrentEditor.DoOnCursorPos:Url:Open';
        } else if (text.startsWith('[') && text.endsWith(']')) {
          const subTag = classifyTagSubTag(text);
          subActionId = `TextEditor.CurrentEditor.DoOnCursorPos:${subTag}:Open` as ActionID;
        } else {
          subActionId = 'TextEditor.CurrentEditor.DoOnCursorPos:File:Open';
        }

        const res = TTActions.Execute(subActionId, item.Mods);
        if (res instanceof Promise) {
          return res.then(subItem => {
            item.Result = subItem.Result;
          });
        } else {
          item.Result = res.Result;
        }
      } catch (err) {
        item.Result = `[エラー] ${getErrorMessage(err)}`;
      }
    }
  });
}
