/**
 * liteCursorActions.ts
 * カーソル位置の URL・パス・タグ、URL・パスの D&D、Highlighter のアクションの登録。
 *
 * 本体の部品をそのまま登録するもの（動きを本体とそろえ、直したら両方に効くように）:
 *   - DoOnCursorPos（種類ごとの :Open への振り分け）・:Menu・DoOnCaretPos・:DeTag・:ReTag（tagEditActions）
 *   - :Url:ToTag・:File:ToTag・:Link:FromTag（linkTagActions）、DDInsert:Menu・:Link・:Tag（editorLinkDropActions）
 *   - CursorPos:*Highlighter（textEditorHighlighterMoveActions）
 * 開く先（ブラウザ・既定のアプリ・Think・一覧の絞り込み）と ToolBar の Highlighter 欄は、簡易版の画面に合わせて作る。
 */
import { TTActions } from '../../views/TTActions';
import { TTShortcutManager } from '../../views/TTShortcutManager';
import type { CursorTextHost, HighlighterHost, LinkTagHost } from '../../views/actions/actionHosts';
import { registerTagEditActions } from '../../views/actions/tagEditActions';
import { registerCursorPosDispatchAction } from '../../views/actions/cursorPosDispatchAction';
import { registerLinkTagActions } from '../../views/actions/linkTagActions';
import { registerEditorLinkDropActions } from '../../views/actions/editorLinkDropActions';
import { registerTextEditorHighlighterMoveActions } from '../../views/actions/textEditorHighlighterMoveActions';
import { parseLinkTag, type LinkFile, type LinkSource } from '../../utils/linkFormat';
import { findTextOnCursor } from '../../utils/textOnCursor';
import type { LiteHighlighter } from '../services/liteSettings';
import { addHighlighterGroup, highlighterWordOfSelection } from '../services/liteHighlighter';

export interface LiteCursorHandlers {
  /** カーソル位置の文字を開く（種類の判別は liteCursorTarget.ts） */
  openText(text: string): void;
  openThink(id: string): void;
  highlighter(): LiteHighlighter;
  updateHighlighter(update: (h: LiteHighlighter) => LiteHighlighter): void;
  focusHighlighter(): void;
  linkTagForSource(source: LinkSource): Promise<string>;
  loadLinkFile(id: string): Promise<LinkFile | null>;
}

/** :Open のうち、簡易版の openText で開くもの（種類の判別は openText の側で行う） */
const OPEN_VIA_TEXT = ['Url', 'File', 'WebSearch', 'GoogleRoute', 'YahooTransfer', 'Think', 'Link', 'Anchor', 'Mail', 'Chat', 'AI'];

function textOnCursor(): string {
  const editor = TTShortcutManager.instance.activeEditor;
  const pos = editor?.getPosition?.();
  const model = editor?.getModel?.();
  if (!pos || !model) return '';
  return findTextOnCursor(model.getLineContent(pos.lineNumber), pos.column);
}

function selectedText(): string {
  const editor = TTShortcutManager.instance.activeEditor;
  const sel = editor?.getSelection?.();
  const model = editor?.getModel?.();
  return sel && model && !sel.isEmpty() ? model.getValueInRange(sel) : '';
}

export function registerLiteCursorActions(get: () => LiteCursorHandlers | null): void {
  const cursorText: CursorTextHost = { getTextOnCursorSafe: textOnCursor };
  const links: LinkTagHost = {
    linkTagForSource: async (source) => {
      const h = get();
      if (!h) throw new Error('フォルダを開いていません');
      return h.linkTagForSource(source);
    },
    linkFileOnCursor: async () => {
      const tag = parseLinkTag(textOnCursor());
      if (!tag) return 'カーソル位置のテキストがLinkタグではありません';
      const file = await get()?.loadLinkFile(tag.thinkId);
      return file ? { thinkId: tag.thinkId, file } : `linkファイル [${tag.thinkId}] にリンク先が書かれていないか、見つかりません`;
    },
  };
  const none: LiteHighlighter = { text: '', matchCase: false, isRegex: false, matchWidth: false };
  const hl = () => get()?.highlighter() ?? none;
  const highlighter: HighlighterHost = {
    WorkingPanel: {
      get HighlightWord() { return hl().text; },
      get HighlightMatchCase() { return hl().matchCase; },
      get HighlightIsRegex() { return hl().isRegex; },
      get HighlightMatchWidth() { return hl().matchWidth; },
    },
  };

  registerCursorPosDispatchAction(cursorText);
  registerTagEditActions(cursorText);
  registerLinkTagActions(links);
  registerEditorLinkDropActions(links);
  registerTextEditorHighlighterMoveActions(highlighter);

  for (const kind of OPEN_VIA_TEXT) {
    TTActions.Register({
      ActionID: `TextEditor.CurrentEditor.DoOnCursorPos:${kind}:Open`,
      Description: 'カーソル位置の URL・パス・タグを開く（簡易版）',
      Completion: (item) => {
        const text = textOnCursor();
        if (!text) { item.Result = 'カーソル位置に対象テキストがありません'; return; }
        // 結果は openText が下の帯に出す
        get()?.openText(text);
        item.Result = '';
      },
    });
  }

  TTActions.Register({
    ActionID: 'TextEditor.CurrentEditor.DoOnCursorPos:LinkFile:Open',
    Description: 'Linkタグが指す linkファイル自体を開く',
    Completion: (item) => {
      const tag = parseLinkTag(textOnCursor());
      if (!tag) { item.Result = 'カーソル位置のテキストがLinkタグではありません'; return; }
      get()?.openThink(tag.thinkId);
      item.Result = '';
    },
  });

  // ── ToolBar の Highlighter 欄（本体の textEditorHighlighterToolbarActions のうち、簡易版にある欄の分）──
  TTActions.Register({
    ActionID: 'ToolBar.HighlighterMode.Text:AddSelected',
    Description: '選択テキストをHighlighter検索語に追加する',
    Completion: (item) => {
      const word = highlighterWordOfSelection(selectedText() || window.getSelection()?.toString() || '');
      if (!word) { item.Result = '[選択テキストなし]'; return; }
      const h = get();
      if (!h) return;
      if (addHighlighterGroup(h.highlighter().text, word) === h.highlighter().text) {
        item.Result = `登録済み: ${word}`;
        return;
      }
      h.updateHighlighter((cur) => ({ ...cur, text: addHighlighterGroup(cur.text, word) }));
      item.Result = `Highlighterに追加: ${word}`;
    },
  });

  TTActions.Register({
    ActionID: 'ToolBar.HighlighterMode.Text:Focus',
    Description: 'Highlighter欄にフォーカスする',
    Completion: (item) => { get()?.focusHighlighter(); item.Result = ''; },
  });

  TTActions.Register({
    ActionID: 'ToolBar.HighlighterMode.Text:Clear',
    Description: 'Highlighter欄をクリアする',
    Completion: (item) => {
      get()?.updateHighlighter((cur) => ({ ...cur, text: '' }));
      item.Result = 'Highlighterをクリアしました';
    },
  });

  const toggle = (id: string, key: 'matchCase' | 'isRegex' | 'matchWidth', label: string) => TTActions.Register({
    ActionID: `ToolBar.HighlighterMode.${id}:Toggle`,
    Description: `Highlighterの${label}を切り替える`,
    Completion: (item) => {
      const h = get();
      if (!h) return;
      const next = !h.highlighter()[key];
      h.updateHighlighter((cur) => ({ ...cur, [key]: next }));
      item.Result = `${label}: ${next ? 'ON' : 'OFF'}`;
    },
  });
  toggle('MatchCase', 'matchCase', '大文字小文字区別');
  toggle('IsRegex', 'isRegex', '正規表現モード');
  toggle('MatchWidth', 'matchWidth', '全角半角区別');
}
