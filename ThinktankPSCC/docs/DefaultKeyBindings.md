ThinktankPSCC Default KeyBindings

> panel, subPanel, uiComponent, key, operation, description
; フォーカス条件3列は Thinktank.KeyFocused.Panel / SubPanel / UIComponent に対応。空欄と * は任意。
; key の先頭 [ExApp] / [ExDate] / [ExOpt] はモード条件。省略行は通常モード。
; operation は Action式（ActionID key=value ...）または Status変更式（set / toggle / cycle / step）。

*, *, *, Alt+A, set Application.Status.ExMode ExApp, アプリケーションモード
*, *, *, [ExApp] A, cycle Thinktank.KeyFocused.Panel prev, パネル左
*, *, *, [ExApp] Shift+A, cycle Thinktank.KeyFocused.Panel next, パネル右
*, *, *, [ExApp] D, cycle Thinktank.KeyFocused.Panel next, パネル右
*, *, *, [ExApp] Q, FocusedPanel.Area.Toggle position=user, パネル開閉
*, *, *, [ExApp] Shift+Q, FocusedPanel.Area.Toggle position=forEdit, パネル幅の切替
*, *, *, [ExApp] W, FocusedPanel.Mode.Cycle dir=prev, パネルモード上
*, *, *, [ExApp] S, FocusedPanel.Mode.Cycle dir=next, パネルモード下
*, *, *, [ExApp] E, FocusedPanel.SubPanel.Focus, サブパネルへフォーカス
*, *, *, [ExApp] F, FocusedPanel.SubPanel.ComponentMove dir=next, サブパネル内の次の部品へ
*, *, *, [ExApp] Shift+F, FocusedPanel.SubPanel.ComponentMove dir=prev, サブパネル内の前の部品へ
Thinktank|Seeds|Harvest|WorkingSetting, *Config, *, [ExApp] N, FocusedPanel.Config.SectionMove dir=next, 設定の次のセクションへ
Thinktank|Seeds|Harvest|WorkingSetting, *Config, *, [ExApp] P, FocusedPanel.Config.SectionMove dir=prev, 設定の前のセクションへ
Thinktank|Seeds|Harvest|WorkingSetting, *Config, *, [ExApp] Enter, FocusedPanel.Config.SectionToggle, 設定のセクションを開閉
Thinktank|Seeds, Filer, *, [ExApp] N, FocusedPanel.List.Move list=filter dir=next, Think一覧のカーソル下
Thinktank|Seeds, Filer, *, [ExApp] P, FocusedPanel.List.Move list=filter dir=prev, Think一覧のカーソル上
Thinktank|Seeds, Filer, *, [ExApp] Enter, FocusedPanel.List.Act list=filter action=open, Think一覧のカーソル開く
Thinktank|Seeds, Filer, *, [ExApp] M, FocusedPanel.List.IconMove group=menu dir=prev, Think一覧のメニュー左
Thinktank|Seeds, Filer, *, [ExApp] Shift+M, FocusedPanel.List.IconMove group=menu dir=next, Think一覧のメニュー右
Thinktank|Seeds, Filer, *, [ExApp] K, FocusedPanel.List.IconMove group=contentType dir=prev, Think一覧のContentType左
Thinktank|Seeds, Filer, *, [ExApp] Shift+K, FocusedPanel.List.IconMove group=contentType dir=next, Think一覧のContentType右
Thinktank|Seeds|Harvest|WorkingSetting, AIChat, *, [ExApp] N, FocusedPanel.List.Move list=aichat dir=next, AI相談のカーソル下
Thinktank|Seeds|Harvest|WorkingSetting, AIChat, *, [ExApp] P, FocusedPanel.List.Move list=aichat dir=prev, AI相談のカーソル上
Thinktank|Seeds|Harvest|WorkingSetting, AIChat, *, [ExApp] Enter, FocusedPanel.List.Act list=aichat action=open, AI相談のカーソル開く
Working*, *, *, [ExApp] N, WorkingPanel.Pane.Move dir=next, ペイン次
Working*, *, *, [ExApp] P, WorkingPanel.Pane.Move dir=prev, ペイン前
Working*, *, *, [ExApp] Shift+P, WorkingPanel.Pane.Focus index=first, 最初のペイン
Working*, *, *, [ExApp] Shift+N, WorkingPanel.Pane.Focus index=last, 最後のペイン
Working*, *, *, Alt+PageDown, WorkingPanel.Pane.Move dir=next, 次のペインへ移動
Working*, *, *, Alt+PageUp, WorkingPanel.Pane.Move dir=prev, 前のペインへ移動
Working*, *, *, Shift+Alt+PageUp, WorkingPanel.Pane.Focus index=first, 最初のペインへ移動
Working*, *, *, Shift+Alt+PageDown, WorkingPanel.Pane.Focus index=last, 最後のペインへ移動
Working*, *, *, Shift+F10, WorkingPanel.FocusedPane.ShowMenu, ペインのメニュー表示
Working*, *, *, Shift+LEFT1, WorkingPanel.FocusedPane.ShowMenu, ペインのメニュー表示
Working*, *, *, [ExApp] M, cycle WorkingPanel.FocusedPane.Mode prev, ペインモード左
Working*, *, *, [ExApp] Shift+M, cycle WorkingPanel.FocusedPane.Mode next, ペインモード右
*, *, *, [ExApp] Z, cycle ToolBar.Mode.Name prev, ツールバー左
*, *, *, [ExApp] Shift+Z, cycle ToolBar.Mode.Name next, ツールバー右
Thinktank, Filer, *, Alt+P, FocusedPanel.List.Move list=filter dir=prev, Think一覧のカーソル上
Thinktank, Filer, *, Alt+N, FocusedPanel.List.Move list=filter dir=next, Think一覧のカーソル下
Thinktank, Filer, *, Alt+ArrowUp, FocusedPanel.List.Move list=filter dir=prev, Think一覧のカーソル上
Thinktank, Filer, *, Alt+ArrowDown, FocusedPanel.List.Move list=filter dir=next, Think一覧のカーソル下
Thinktank, Filer, *, Alt+Enter, FocusedPanel.List.Act list=filter action=open, Think一覧のカーソル開く
Thinktank, Filer, *, Alt+K, FocusedPanel.List.Act list=filter action=toggleCheck, Think一覧のカーソルをチェック
Seeds, Filer, *, Alt+P, FocusedPanel.List.Move list=filter dir=prev, Think一覧のカーソル上
Seeds, Filer, *, Alt+N, FocusedPanel.List.Move list=filter dir=next, Think一覧のカーソル下
Seeds, Filer, *, Alt+ArrowUp, FocusedPanel.List.Move list=filter dir=prev, Think一覧のカーソル上
Seeds, Filer, *, Alt+ArrowDown, FocusedPanel.List.Move list=filter dir=next, Think一覧のカーソル下
Seeds, Filer, *, Alt+Enter, FocusedPanel.List.Act list=filter action=open, Think一覧のカーソル開く
Seeds, Filer, *, Alt+K, FocusedPanel.List.Act list=filter action=toggleCheck, Think一覧のカーソルをチェック
Thinktank, Filer, *, [ExApp] Alt+P, FocusedPanel.List.Move list=filter dir=prev, Think一覧のカーソル上
Thinktank, Filer, *, [ExApp] Alt+N, FocusedPanel.List.Move list=filter dir=next, Think一覧のカーソル下
Thinktank, Filer, *, [ExApp] Alt+ArrowUP, FocusedPanel.List.Move list=filter dir=prev, Think一覧のカーソル上
Thinktank, Filer, *, [ExApp] Alt+ArrowDown, FocusedPanel.List.Move list=filter dir=next, Think一覧のカーソル下
Thinktank, Filer, *, [ExApp] Alt+Enter, FocusedPanel.List.Act list=filter action=open, Think一覧のカーソル開く
Thinktank, Filer, *, [ExApp] Alt+K, FocusedPanel.List.Act list=filter action=toggleCheck, Think一覧のカーソルをチェック
Seeds, Filer, *, [ExApp] Alt+P, FocusedPanel.List.Move list=filter dir=prev, Think一覧のカーソル上
Seeds, Filer, *, [ExApp] Alt+N, FocusedPanel.List.Move list=filter dir=next, Think一覧のカーソル下
Seeds, Filer, *, [ExApp] Alt+ArrowUP, FocusedPanel.List.Move list=filter dir=prev, Think一覧のカーソル上
Seeds, Filer, *, [ExApp] Alt+ArrowDown, FocusedPanel.List.Move list=filter dir=next, Think一覧のカーソル下
Seeds, Filer, *, [ExApp] Alt+Enter, FocusedPanel.List.Act list=filter action=open, Think一覧のカーソル開く
Seeds, Filer, *, [ExApp] Alt+K, FocusedPanel.List.Act list=filter action=toggleCheck, Think一覧のカーソルをチェック
*, *, *, ThinkFileDrag, WorkingPanel.DroppedFile.Act mode=load, Thinkファイルをペインに開く
*, *, *, Alt+ThinkFileDrag, WorkingPanel.DroppedFile.Act mode=insert, Thinkファイルを本文に挿入
*, *, *, LocalFileDrag, TextEditor.DropInsert mode=menu, URL・ファイルの挿入方法を選ぶ
*, *, *, Alt+LocalFileDrag, TextEditor.DropInsert mode=tag, URL・ファイルをlinkタグで挿入
*, *, TextEditor, Alt+Enter, TextEditor.CurrentEditor.ActOnCaret, URL・パス・タグの起動／選択文字のタグ化
*, *, TextEditor, Shift+Alt+Enter, TextEditor.Cursor.Act kind=menu verb=menu, URL・パス・タグのメニュー表示
*, *, TextEditor, RIGHT1, TextEditor.CurrentEditor.ActOnCursor, URL・パス・タグの起動
*, *, TextEditor, LEFT2, TextEditor.Cursor.Act kind=menu verb=menu, URL・パス・タグのメニュー表示
*, *, TextEditor, Alt+F, ToolBar.Text.SetAndFocus mode=search, 選択文字を検索欄へ
ToolBar, Search, *, Enter, ToolBar.Text.Search mode=search, キーワード検索
ToolBar, Search, *, Alt+Enter, ToolBar.Text.ShowMenu mode=search, 検索サイトを選ぶ
ToolBar, Search, *, Alt+F, WorkingPanel.Pane.Refocus, ペインへ戻る
*, *, TextEditor, Alt+X, ToolBar.Text.Focus mode=highlighter, Highlighter欄へ
*, *, TextEditor, Alt+H, ToolBar.Text.AddSelected mode=highlighter, 選択文字をHighlighterに追加
ToolBar, *, *, Alt+C, ToolBar.Text.Clear mode=current, ツールバー入力欄をクリア
ToolBar, Highlighter, *, Alt+X, WorkingPanel.Pane.Refocus, ペインへ戻る
ToolBar, *, *, Alt+X, WorkingPanel.Pane.Refocus, ペインへ戻る
*, *, TextEditor, Alt+W, TextEditor.Cursor.Move unit=highlighter dir=prev, Highlighter前
*, *, TextEditor, Alt+S, TextEditor.Cursor.Move unit=highlighter dir=next, Highlighter次
*, *, TextEditor, Shift+Alt+W, TextEditor.Cursor.MoveTo target=highlighterFirst, Highlighter先頭
*, *, TextEditor, Shift+Alt+S, TextEditor.Cursor.MoveTo target=highlighterLast, Highlighter末尾
*, *, TextEditor, Ctrl+P, TextEditor.Cursor.Move unit=line dir=prev, 1行上
*, *, TextEditor, Ctrl+N, TextEditor.Cursor.Move unit=line dir=next, 1行下
*, *, TextEditor, Ctrl+B, TextEditor.Cursor.Move unit=word dir=prev, 1ワード前
*, *, TextEditor, Ctrl+F, TextEditor.Cursor.Move unit=word dir=next, 1ワード後
*, *, TextEditor, Ctrl+ArrowLeft, TextEditor.Cursor.Move unit=word dir=prev, 1ワード前
*, *, TextEditor, Ctrl+ArrowRight, TextEditor.Cursor.Move unit=word dir=next, 1ワード後
*, *, TextEditor, Ctrl+A, TextEditor.Cursor.MoveTo target=lineStart, 行頭に移動→全選択
*, *, TextEditor, Ctrl+E, TextEditor.Cursor.MoveTo target=lineEnd, 行末尾に移動→全選択
*, *, TextEditor, Alt+Backspace, step WorkingPanel.FocusedPane.FileHistoryPos -1, ファイル履歴を戻る
*, *, TextEditor, Shift+Alt+Backspace, WorkingPanel.Pane.HistoryAct action=menu, ファイル履歴のメニュー表示
*, *, TextEditor, Shift+Ctrl+F, TextEditor.CurrentEditor.ShowFind, 検索を表示
*, *, TextEditor, Shift+Ctrl+H, TextEditor.CurrentEditor.ShowReplace, 置換を表示
*, *, TextEditor, Shift+Ctrl+V, TextEditor.EditText.Paste format=markdown, ペースト（Markdown判定付加）
*, *, TextEditor, Ctrl+V, TextEditor.CurrentEditor.ActDefault, エディタ既定の動作
*, *, TextEditor, Ctrl+Z, TextEditor.EditText.Undo, 編集を元に戻す
*, *, TextEditor, Ctrl+Y, TextEditor.EditText.Redo, 編集をやり直す
*, *, TextEditor, Delete, TextEditor.CurrentEditor.ActDefault, エディタ既定の動作
*, *, TextEditor, Backspace, TextEditor.CurrentEditor.ActDefault, エディタ既定の動作
*, *, TextEditor, Ctrl+D, TextEditor.CurrentEditor.ActDefault, エディタ既定の動作
*, *, TextEditor, Ctrl+H, TextEditor.EditText.EraseBackward, カーソル左の文字を削除
*, *, TextEditor, Ctrl+I, TextEditor.Heading.Level.Step dir=inc, 折り畳みレベルを上げる
*, *, TextEditor, Shift+Ctrl+I, TextEditor.Heading.Level.Step dir=dec, 折り畳みレベルを下げる
*, *, TextEditor, Ctrl+/, TextEditor.Style.Cycle target=bullet dir=next, 行頭文字を次に変更
*, *, TextEditor, Shift+Ctrl+?, TextEditor.Style.Cycle target=bullet dir=prev, 行頭文字を前に変更
*, *, TextEditor, Ctrl+., TextEditor.Style.Cycle target=comment dir=next, コメント文字を次に変更
*, *, TextEditor, Shift+Ctrl+>, TextEditor.Style.Cycle target=comment dir=prev, コメント文字を前に変更
*, *, TextEditor, Alt+ArrowRight, TextEditor.Heading.Step dir=open, 折畳行をStepOpen
*, *, TextEditor, Alt+ArrowLeft, TextEditor.Heading.Step dir=close, 折畳行をStepClose
*, *, TextEditor, Alt+ArrowUp, TextEditor.Heading.Move target=visiblePrev, 折畳行を前移動
*, *, TextEditor, Alt+ArrowDown, TextEditor.Heading.Move target=visibleNext, 折畳行を後移動
*, *, TextEditor, Alt+Shift+ArrowUp, TextEditor.Heading.Move target=siblingFirst, 最初の兄弟折畳行へ移動
*, *, TextEditor, Alt+Shift+ArrowDown, TextEditor.Heading.Move target=siblingLast, 最後の兄弟折畳行へ移動
*, *, TextEditor, Alt+Shift+B, TextEditor.Heading.Step dir=open, 折畳行をStepOpen
*, *, TextEditor, Alt+B, TextEditor.Heading.Step dir=close, 折畳行をStepClose
*, *, TextEditor, Alt+P, TextEditor.Heading.Move target=visiblePrev, 折畳行を前移動
*, *, TextEditor, Alt+N, TextEditor.Heading.Move target=visibleNext, 折畳行を後移動
*, *, TextEditor, Alt+Shift+P, TextEditor.Heading.Move target=siblingFirst, 最初の兄弟折畳行へ移動
*, *, TextEditor, Alt+Shift+N, TextEditor.Heading.Move target=siblingLast, 最後の兄弟折畳行へ移動
*, *, TextEditor, Alt+Ctrl+P, TextEditor.Heading.Move target=parent, 親折畳行へ移動
*, *, TextEditor, Alt+Shift+!, TextEditor.Folding.SetLevel level=none, 全折畳行をClose
*, *, TextEditor, "Alt+Shift+""", TextEditor.Folding.SetLevel level=1, レベル1の折畳行をOpen
*, *, TextEditor, Alt+Shift+#, TextEditor.Folding.SetLevel level=2, レベル2の折畳行をOpen
*, *, TextEditor, Alt+Shift+$, TextEditor.Folding.SetLevel level=all, 全折畳行をOpen
*, *, TextEditor, Alt+Shift+Ctrl+P, TextEditor.Heading.Move target=siblingPrev, 前の兄弟折畳行へ移動
*, *, TextEditor, Alt+Shift+Ctrl+N, TextEditor.Heading.Move target=siblingNext, 次の兄弟折畳行へ移動
*, *, TextEditor, Alt+T, TextEditor.EditDate.Insert kind=exDate, 日付編集モード開始
*, *, TextEditor, [ExDate] Y, TextEditor.EditDate.Step unit=year dir=inc, 年を増やす
*, *, TextEditor, [ExDate] Shift+Y, TextEditor.EditDate.Step unit=year dir=dec, 年を減らす
*, *, TextEditor, [ExDate] M, TextEditor.EditDate.Step unit=month dir=inc, 月を増やす
*, *, TextEditor, [ExDate] Shift+M, TextEditor.EditDate.Step unit=month dir=dec, 月を減らす
*, *, TextEditor, [ExDate] D, TextEditor.EditDate.Step unit=day dir=inc, 日を増やす
*, *, TextEditor, [ExDate] Shift+D, TextEditor.EditDate.Step unit=day dir=dec, 日を減らす
*, *, TextEditor, [ExDate] 7, TextEditor.EditDate.Step unit=week dir=inc, 週を増やす
*, *, TextEditor, [ExDate] Shift+', TextEditor.EditDate.Step unit=week dir=dec, 週を減らす
*, *, TextEditor, [ExDate] T, TextEditor.EditDate.Format.Cycle dir=next, 日時フォーマット切替
*, *, TextEditor, [ExDate] Shift+T, TextEditor.EditDate.Format.Cycle dir=prev, 日時フォーマット切替・逆
*, *, TextEditor, [ExDate] W, TextEditor.EditDate.Weekday.Toggle, 曜日表示On/Off
*, *, TextEditor, [ExDate] H, TextEditor.EditDate.Time.Toggle, 時間表示On/Off
*, *, TextEditor, [ExDate] N, TextEditor.EditDate.Now.Apply, 現在日時に設定
*, *, TextEditor, [ExDate] Q, TextEditor.EditDate.Reset, 元に戻す
*, *, TextEditor, Alt+O, set Application.Status.ExMode ExOpt, エディタオプションモード
*, *, TextEditor, [ExOpt] L, toggle TextEditor.LineNumbers.IsVisible, 行番号On/Off
*, *, TextEditor, [ExOpt] W, toggle TextEditor.WordWrap.IsVisible, 折返しOn/Off
*, *, TextEditor, [ExOpt] M, toggle TextEditor.Minimap.IsVisible, ミニマップOn/Off
*, *, TextEditor, [ExOpt] F, toggle TextEditor.FullWidthSpace.IsVisible, 全角スペース表示On/Off
*, *, TextEditor, [ExOpt] U, toggle TextEditor.UnicodeHighlight.IsVisible, エラー文字強調On/Off
*, *, TextEditor, [ExOpt] B, toggle TextEditor.BracketPairColorization.IsVisible, 括弧強調On/Off
*, *, *, Alt+1, toggle ThinktankPanel.Area.IsOpen, Thinktankパネル開閉（閉じたパネル再オープン）
*, *, *, Alt+2, toggle SeedsPanel.Area.IsOpen, Seedsパネル開閉（閉じたパネル再オープン）
*, *, *, Alt+3, toggle WorkingSettingPanel.Area.IsOpen, Working設定パネル開閉（閉じたパネル再オープン）
*, *, *, Alt+4, toggle HarvestPanel.Area.IsOpen, Harvestパネル開閉（閉じたパネル再オープン）
