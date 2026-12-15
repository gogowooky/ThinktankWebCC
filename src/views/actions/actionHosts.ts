/**
 * actionHosts.ts
 * アクションの登録関数が、実行時に読む TTApplication の部分だけを書いた型。
 * TTApplication はそのまま満たし、簡易版（src/lite/）は同じ形の小さなものを渡して本体のアクションを登録する。
 * 登録関数が新しく項目を読むようになったら、ここに足す（足さないと型チェックで気づける）。
 */
import type { LinkFile, LinkSource } from '../../utils/linkFormat';

/** ExMode（ExDate など）に入る・出る */
export interface ExModeHost {
  Status: { SetExMode(name: string, modKey: string): void; ClearExMode(): void };
}

/** 行頭文字・コメント記号の並び（WorkingPanel.TextEditor.*.Marks） */
export interface TextMarksHost {
  WorkingPanel: { TextEditor: { Bullet: { Marks: string }; Comment: { Marks: string } } };
}

/** Highlighter の語と照合の条件（ToolBar.HighlighterMode.*） */
export interface HighlighterHost {
  WorkingPanel: {
    readonly HighlightWord: string;
    readonly HighlightMatchCase: boolean;
    readonly HighlightIsRegex: boolean;
    readonly HighlightMatchWidth: boolean;
  };
}

/** カーソル位置の URL・パス・タグの文字（cursorContentHelpers の getTextOnCursorSafe と同じ） */
export interface CursorTextHost {
  getTextOnCursorSafe(): string;
}

/** linkファイルを用意して参照タグにする・Linkタグから linkファイルを読む（cursorContentHelpers と同じ） */
export interface LinkTagHost {
  linkTagForSource(source: LinkSource): Promise<string>;
  linkFileOnCursor(): Promise<{ thinkId: string; file: LinkFile } | string>;
}
