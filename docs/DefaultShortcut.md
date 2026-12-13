Keyboard Shortcuts

> kfpanel, kfsubpanel, kfuicomp, key, action, description
; フォーカスの3列は Thinktank.KeyFocused.Panel / SubPanel / UIComponent に対応。空欄と * は任意。
; kfpanel は | でパネルを列挙できる。Working* は Working と WorkingSetting に一致する。
; key の先頭の [ExApp] / [ExDate] / [ExOpt] はモード条件。省略した行は通常時に有効。

# アプリケーション モード
*              , *         , *         , Alt+A                   , Application.Status.ExMode:ExApp                      , アプリケーションモード
*              , *         , *         , [ExApp] A               , Application.FocusedPanel.Name:Prev                   , パネル左
*              , *         , *         , [ExApp] Shift+A         , Application.FocusedPanel.Name:Next                   , パネル右
*              , *         , *         , [ExApp] D               , Application.FocusedPanel.Name:Next                   , パネル右

*              , *         , *         , [ExApp] Q               , FocusedPanel.Area.IsOpen:Toggle                      , パネル開閉
*              , *         , *         , [ExApp] Shift+Q         , FocusedPanel.Area.IsOpen:ToggleForEdit               , パネル幅の切替
*              , *         , *         , [ExApp] W               , FocusedPanel.Mode.Name:Prev                          , パネルモード上
*              , *         , *         , [ExApp] S               , FocusedPanel.Mode.Name:Next                          , パネルモード下
*              , *         , *         , [ExApp] E               , FocusedPanel.SubPanel:Focus                          , サブパネルへフォーカス
*              , *         , *         , [ExApp] F               , FocusedPanel.SubPanel.Component:Next                 , サブパネル内の次の部品へ
*              , *         , *         , [ExApp] Shift+F         , FocusedPanel.SubPanel.Component:Prev                 , サブパネル内の前の部品へ

; 設定画面（Config と WorkingSetting の各設定）のセクション。WorkingSetting では下の Working* の N/P より優先する
Thinktank|Seeds|Harvest|WorkingSetting, *Config   , *         , [ExApp] N               , FocusedPanel.Config.Section:Next                     , 設定の次のセクションへ
Thinktank|Seeds|Harvest|WorkingSetting, *Config   , *         , [ExApp] P               , FocusedPanel.Config.Section:Prev                     , 設定の前のセクションへ
Thinktank|Seeds|Harvest|WorkingSetting, *Config   , *         , [ExApp] Enter           , FocusedPanel.Config.Section:Toggle                   , 設定のセクションを開閉

Thinktank|Seeds, Filer     , *         , [ExApp] N               , FocusedPanel.Filter.CursorPos:NextLine               , Think一覧のカーソル下
Thinktank|Seeds, Filer     , *         , [ExApp] P               , FocusedPanel.Filter.CursorPos:PrevLine               , Think一覧のカーソル上
Thinktank|Seeds, Filer     , *         , [ExApp] Enter           , FocusedPanel.Filter.Cursor:Action                    , Think一覧のカーソル開く
Thinktank|Seeds, Filer     , *         , [ExApp] M               , FocusedPanel.Filter.Menu:Prev                        , Think一覧のメニュー左
Thinktank|Seeds, Filer     , *         , [ExApp] Shift+M         , FocusedPanel.Filter.Menu:Next                        , Think一覧のメニュー右
Thinktank|Seeds, Filer     , *         , [ExApp] K               , FocusedPanel.Filter.ContentType:Prev                 , Think一覧のContentType左
Thinktank|Seeds, Filer     , *         , [ExApp] Shift+K         , FocusedPanel.Filter.ContentType:Next                 , Think一覧のContentType右

Thinktank|Seeds|Harvest|WorkingSetting, AIChat    , *         , [ExApp] N               , FocusedPanel.AIChat.CursorPos:NextLine               , AI相談のカーソル下
Thinktank|Seeds|Harvest|WorkingSetting, AIChat    , *         , [ExApp] P               , FocusedPanel.AIChat.CursorPos:PrevLine               , AI相談のカーソル上
Thinktank|Seeds|Harvest|WorkingSetting, AIChat    , *         , [ExApp] Enter           , FocusedPanel.AIChat.Cursor:Action                    , AI相談のカーソル開く

Working*       , *         , *         , [ExApp] N               , WorkingPanel.FocusedPane.PaneNumber:Next             , ペイン次
Working*       , *         , *         , [ExApp] P               , WorkingPanel.FocusedPane.PaneNumber:Prev             , ペイン前
Working*       , *         , *         , [ExApp] Shift+P         , WorkingPanel.FocusedPane.PaneNumber:First            , 最初のペイン
Working*       , *         , *         , [ExApp] Shift+N         , WorkingPanel.FocusedPane.PaneNumber:Last             , 最後のペイン
Working*       , *         , *         , Alt+PageDown            , WorkingPanel.FocusedPane.PaneNumber:Next             , 次のペインへ移動
Working*       , *         , *         , Alt+PageUp              , WorkingPanel.FocusedPane.PaneNumber:Prev             , 前のペインへ移動
Working*       , *         , *         , Shift+Alt+PageUp        , WorkingPanel.FocusedPane.PaneNumber:First            , 最初のペインへ移動
Working*       , *         , *         , Shift+Alt+PageDown      , WorkingPanel.FocusedPane.PaneNumber:Last             , 最後のペインへ移動
Working*       , *         , *         , Shift+F10               , WorkingPanel.FocusedPane.ShowMenu                    , ペインのメニュー表示
Working*       , *         , *         , Shift+LEFT1             , WorkingPanel.FocusedPane.ShowMenu                    , ペインのメニュー表示
Working*       , *         , *         , [ExApp] M               , WorkingPanel.FocusedPane.Mode:Prev                   , ペインモード左
Working*       , *         , *         , [ExApp] Shift+M         , WorkingPanel.FocusedPane.Mode:Next                   , ペインモード右


*              , *         , *         , [ExApp] Z               , ToolBar.Mode.Name:Prev                               , ツールバー左
*              , *         , *         , [ExApp] Shift+Z         , ToolBar.Mode.Name:Next                               , ツールバー右



# Panel>Think一覧 カーソル
Thinktank      , Filer     , *         , Alt+P                   , ThinktankPanel.Filter.CursorPos:PrevLine             , Think一覧のカーソル上
Thinktank      , Filer     , *         , Alt+N                   , ThinktankPanel.Filter.CursorPos:NextLine             , Think一覧のカーソル下
Thinktank      , Filer     , *         , Alt+ArrowUp             , ThinktankPanel.Filter.CursorPos:PrevLine             , Think一覧のカーソル上
Thinktank      , Filer     , *         , Alt+ArrowDown           , ThinktankPanel.Filter.CursorPos:NextLine             , Think一覧のカーソル下
Thinktank      , Filer     , *         , Alt+Enter               , ThinktankPanel.Filter.Cursor:Action                  , Think一覧のカーソル開く
Thinktank      , Filer     , *         , Alt+K                   , ThinktankPanel.Filter.Cursor:ToggleCheck             , Think一覧のカーソルをチェック

Seeds          , Filer     , *         , Alt+P                   , SeedsPanel.Filter.CursorPos:PrevLine                 , Think一覧のカーソル上
Seeds          , Filer     , *         , Alt+N                   , SeedsPanel.Filter.CursorPos:NextLine                 , Think一覧のカーソル下
Seeds          , Filer     , *         , Alt+ArrowUp             , SeedsPanel.Filter.CursorPos:PrevLine                 , Think一覧のカーソル上
Seeds          , Filer     , *         , Alt+ArrowDown           , SeedsPanel.Filter.CursorPos:NextLine                 , Think一覧のカーソル下
Seeds          , Filer     , *         , Alt+Enter               , SeedsPanel.Filter.Cursor:Action                      , Think一覧のカーソル開く
Seeds          , Filer     , *         , Alt+K                   , SeedsPanel.Filter.Cursor:ToggleCheck                 , Think一覧のカーソルをチェック

Thinktank      , Filer     , *         , [ExApp] Alt+P           , ThinktankPanel.Filter.CursorPos:PrevLine             , Think一覧のカーソル上
Thinktank      , Filer     , *         , [ExApp] Alt+P           , ThinktankPanel.Filter.CursorPos:PrevLine             , Think一覧のカーソル上
Thinktank      , Filer     , *         , [ExApp] Alt+N           , ThinktankPanel.Filter.CursorPos:NextLine             , Think一覧のカーソル下
Thinktank      , Filer     , *         , [ExApp] Alt+ArrowUP     , ThinktankPanel.Filter.CursorPos:PrevLine             , Think一覧のカーソル上
Thinktank      , Filer     , *         , [ExApp] Alt+ArrowDown   , ThinktankPanel.Filter.CursorPos:NextLine             , Think一覧のカーソル下
Thinktank      , Filer     , *         , [ExApp] Alt+Enter       , ThinktankPanel.Filter.Cursor:Action                  , Think一覧のカーソル開く
Thinktank      , Filer     , *         , [ExApp] Alt+K           , ThinktankPanel.Filter.Cursor:ToggleCheck             , Think一覧のカーソルをチェック

Seeds          , Filer     , *         , [ExApp] Alt+P           , SeedsPanel.Filter.CursorPos:PrevLine                 , Think一覧のカーソル上
Seeds          , Filer     , *         , [ExApp] Alt+N           , SeedsPanel.Filter.CursorPos:NextLine                 , Think一覧のカーソル下
Seeds          , Filer     , *         , [ExApp] Alt+ArrowUP     , SeedsPanel.Filter.CursorPos:PrevLine                 , Think一覧のカーソル上
Seeds          , Filer     , *         , [ExApp] Alt+ArrowDown   , SeedsPanel.Filter.CursorPos:NextLine                 , Think一覧のカーソル下
Seeds          , Filer     , *         , [ExApp] Alt+Enter       , SeedsPanel.Filter.Cursor:Action                      , Think一覧のカーソル開く
Seeds          , Filer     , *         , [ExApp] Alt+K           , SeedsPanel.Filter.Cursor:ToggleCheck                 , Think一覧のカーソルをチェック

# Editor D&D Thinkファイル,外部URL・ローカルファイル
*              , *         , *         , ThinkFileDrag           , WorkingPanel.DroppedFile.ID:Load                     , Thinkファイルをペインに開く
*              , *         , *         , Alt+ThinkFileDrag       , WorkingPanel.DroppedFile.ID:Insert                   , Thinkファイルを本文に挿入
*              , *         , *         , LocalFileDrag           , TextEditor.CurrentEditor.DDInsert:Menu               , URL・ファイルの挿入方法を選ぶ
*              , *         , *         , Alt+LocalFileDrag       , TextEditor.CurrentEditor.DDInsert:Tag                , URL・ファイルをlinkタグで挿入

# Editor ActionTag
*              , *         , TextEditor, Alt+Enter               , TextEditor.CurrentEditor.DoOnCaretPos                , URL・パス・タグの起動／選択文字のタグ化
*              , *         , TextEditor, Shift+Alt+Enter         , TextEditor.CurrentEditor.DoOnCursorPos:Menu          , URL・パス・タグのメニュー表示
*              , *         , TextEditor, RIGHT1                  , TextEditor.CurrentEditor.DoOnCursorPos               , URL・パス・タグの起動
*              , *         , TextEditor, LEFT2                   , TextEditor.CurrentEditor.DoOnCursorPos:Menu          , URL・パス・タグのメニュー表示

# Editor/ToolBar SearchMode 外部検索関連
*              , *         , TextEditor, Alt+F                   , ToolBar.SearchMode.Text:SetAndFocus                  , 選択文字を検索欄へ
ToolBar        , Search    , *         , Enter                   , ToolBar.SearchMode.Text:Search                       , キーワード検索
ToolBar        , Search    , *         , Alt+Enter               , ToolBar.SearchMode.Text:ShowMenu                     , 検索サイトを選ぶ
ToolBar        , Search    , *         , Alt+F                   , WorkingPanel.FocusedPane.PaneNumber:ReFocus          , ペインへ戻る

# Editor/ToolBar Highlighter ハイライト関連
*              , *         , TextEditor, Alt+X                   , ToolBar.HighlighterMode.Text:Focus                   , Highlighter欄へ
*              , *         , TextEditor, Alt+H                   , ToolBar.HighlighterMode.Text:AddSelected             , 選択文字をHighlighterに追加
ToolBar        , *         , *         , Alt+C                   , ToolBar.CurrentMode.Text:Clear                       , ツールバー入力欄をクリア
ToolBar        , Highlighter, *         , Alt+X                   , WorkingPanel.FocusedPane.PaneNumber:ReFocus          , ペインへ戻る
ToolBar        , *         , *         , Alt+X                   , WorkingPanel.FocusedPane.PaneNumber:ReFocus          , ペインへ戻る

*              , *         , TextEditor, Alt+W                   , TextEditor.CurrentEditor.CursorPos:PrevHighlighter   , Highlighter前
*              , *         , TextEditor, Alt+S                   , TextEditor.CurrentEditor.CursorPos:NextHighlighter   , Highlighter次
*              , *         , TextEditor, Shift+Alt+W             , TextEditor.CurrentEditor.CursorPos:FirstHighlighter  , Highlighter先頭
*              , *         , TextEditor, Shift+Alt+S             , TextEditor.CurrentEditor.CursorPos:LastHighlighter   , Highlighter末尾

# Editor カーソル
*              , *         , TextEditor, Ctrl+P                  , TextEditor.CurrentEditor.CursorPos:PrevLine          , 1行上
*              , *         , TextEditor, Ctrl+N                  , TextEditor.CurrentEditor.CursorPos:NextLine          , 1行下
*              , *         , TextEditor, Ctrl+B                  , TextEditor.CurrentEditor.CursorPos:PrevWord          , 1ワード前
*              , *         , TextEditor, Ctrl+F                  , TextEditor.CurrentEditor.CursorPos:NextWord          , 1ワード後
*              , *         , TextEditor, Ctrl+ArrowLeft          , TextEditor.CurrentEditor.CursorPos:PrevWord          , 1ワード前
*              , *         , TextEditor, Ctrl+ArrowRight         , TextEditor.CurrentEditor.CursorPos:NextWord          , 1ワード後

*              , *         , TextEditor, Ctrl+A                  , TextEditor.CurrentEditor.CursorPos:LineStart+        , 行頭に移動→全選択
*              , *         , TextEditor, Ctrl+E                  , TextEditor.CurrentEditor.CursorPos:LineEnd+          , 行末尾に移動→全選択


# Editor ファイル履歴
; *            , *         , TextEditor, Shift+Alt+Backspace     , WorkingPanel.FocusedPane.FileHistory:Next            , ファイル履歴を進む
*              , *         , TextEditor, Alt+Backspace           , WorkingPanel.FocusedPane.FileHistory:Prev            , ファイル履歴を戻る
*              , *         , TextEditor, Shift+Alt+Backspace     , WorkingPanel.FocusedPane.FileHistory:Menu            , ファイル履歴のメニュー表示

# Editor 編集
*              , *         , TextEditor, Shift+Ctrl+F            , TextEditor.CurrentEditor.ShowFind                    , 検索を表示
*              , *         , TextEditor, Shift+Ctrl+H            , TextEditor.CurrentEditor.ShowReplace                 , 置換を表示
*              , *         , TextEditor, Shift+Ctrl+V            , TextEditor.EditText.PasteMarkdown                    , ペースト（Markdown判定付加）
*              , *         , TextEditor, Ctrl+V                  , TextEditor.CurrentEditor.DefaultAction               , エディタ既定の動作

*              , *         , TextEditor, Ctrl+Z                  , TextEditor.EditText.Undo                             , 編集を元に戻す
*              , *         , TextEditor, Ctrl+Y                  , TextEditor.EditText.Redo                             , 編集をやり直す
*              , *         , TextEditor, Delete                  , TextEditor.CurrentEditor.DefaultAction               , エディタ既定の動作
*              , *         , TextEditor, Backspace               , TextEditor.CurrentEditor.DefaultAction               , エディタ既定の動作
*              , *         , TextEditor, Ctrl+D                  , TextEditor.CurrentEditor.DefaultAction               , エディタ既定の動作
*              , *         , TextEditor, Ctrl+H                  , TextEditor.EditText.Backspace                        , カーソル左の文字を削除

*              , *         , TextEditor, Ctrl+I                  , TextEditor.FoldingHeading.IncLevel                   , 折り畳みレベルを上げる
*              , *         , TextEditor, Shift+Ctrl+I            , TextEditor.FoldingHeading.DecLevel                   , 折り畳みレベルを下げる

*              , *         , TextEditor, Ctrl+/                  , TextEditor.Bullet.NextStyle                          , 行頭文字を次に変更
*              , *         , TextEditor, Shift+Ctrl+?            , TextEditor.Bullet.PrevStyle                          , 行頭文字を前に変更

*              , *         , TextEditor, Ctrl+.                  , TextEditor.Comment.NextStyle                         , コメント文字を次に変更
*              , *         , TextEditor, Shift+Ctrl+>            , TextEditor.Comment.PrevStyle                         , コメント文字を前に変更


# Editor カーソル 折畳行
*              , *         , TextEditor, Alt+ArrowRight          , TextEditor.CurrentFolding.Heading:OpenStepwise       , 折畳行をStepOpen
*              , *         , TextEditor, Alt+ArrowLeft           , TextEditor.CurrentFolding.Heading:CloseStepwise      , 折畳行をStepClose
*              , *         , TextEditor, Alt+ArrowUp             , TextEditor.CurrentFolding.Heading:VisiblePrev        , 折畳行を前移動
*              , *         , TextEditor, Alt+ArrowDown           , TextEditor.CurrentFolding.Heading:VisibleNext        , 折畳行を後移動
*              , *         , TextEditor, Alt+Shift+ArrowUp       , TextEditor.CurrentFolding.Heading:SiblingFirst       , 最初の兄弟折畳行へ移動
*              , *         , TextEditor, Alt+Shift+ArrowDown     , TextEditor.CurrentFolding.Heading:SiblingLast        , 最後の兄弟折畳行へ移動
*              , *         , TextEditor, Alt+Shift+B             , TextEditor.CurrentFolding.Heading:OpenStepwise       , 折畳行をStepOpen
*              , *         , TextEditor, Alt+B                   , TextEditor.CurrentFolding.Heading:CloseStepwise      , 折畳行をStepClose
*              , *         , TextEditor, Alt+P                   , TextEditor.CurrentFolding.Heading:VisiblePrev        , 折畳行を前移動
*              , *         , TextEditor, Alt+N                   , TextEditor.CurrentFolding.Heading:VisibleNext        , 折畳行を後移動
*              , *         , TextEditor, Alt+Shift+P             , TextEditor.CurrentFolding.Heading:SiblingFirst       , 最初の兄弟折畳行へ移動
*              , *         , TextEditor, Alt+Shift+N             , TextEditor.CurrentFolding.Heading:SiblingLast        , 最後の兄弟折畳行へ移動
*              , *         , TextEditor, Alt+Ctrl+P              , TextEditor.CurrentFolding.Heading:Parent             , 親折畳行へ移動

*              , *         , TextEditor, Alt+Shift+!             , TextEditor.CurrentEditor.Folding:CloseAll            , 全折畳行をClose
*              , *         , TextEditor, Alt+Shift+""""          , TextEditor.CurrentEditor.Folding:OpenLv1             , レベル1の折畳行をOpen
*              , *         , TextEditor, Alt+Shift+#             , TextEditor.CurrentEditor.Folding:OpenLv2             , レベル2の折畳行をOpen
*              , *         , TextEditor, Alt+Shift+$             , TextEditor.CurrentEditor.Folding:OpenAll             , 全折畳行をOpen

*              , *         , TextEditor, Alt+Shift+Ctrl+P        , TextEditor.CurrentFolding.Heading:SiblingPrev        , 前の兄弟折畳行へ移動
*              , *         , TextEditor, Alt+Shift+Ctrl+N        , TextEditor.CurrentFolding.Heading:SiblingNext        , 次の兄弟折畳行へ移動


# Editor 日付 編集モード
*              , *         , TextEditor, Alt+T                   , TextEditor.EditDate.InsertExDate                     , 日付編集モード開始
*              , *         , TextEditor, [ExDate] Y              , TextEditor.EditDate.IncYear                          , 年を増やす
*              , *         , TextEditor, [ExDate] Shift+Y        , TextEditor.EditDate.DecYear                          , 年を減らす
*              , *         , TextEditor, [ExDate] M              , TextEditor.EditDate.IncMonth                         , 月を増やす
*              , *         , TextEditor, [ExDate] Shift+M        , TextEditor.EditDate.DecMonth                         , 月を減らす
*              , *         , TextEditor, [ExDate] D              , TextEditor.EditDate.IncDay                           , 日を増やす
*              , *         , TextEditor, [ExDate] Shift+D        , TextEditor.EditDate.DecDay                           , 日を減らす
*              , *         , TextEditor, [ExDate] 7              , TextEditor.EditDate.IncWeek                          , 週を増やす
*              , *         , TextEditor, [ExDate] Shift+'        , TextEditor.EditDate.DecWeek                          , 週を減らす
*              , *         , TextEditor, [ExDate] T              , TextEditor.EditDate.ChangeFormat                     , 日時フォーマット切替
*              , *         , TextEditor, [ExDate] Shift+T        , TextEditor.EditDate.ChangeFormat                     , 日時フォーマット切替・逆
*              , *         , TextEditor, [ExDate] W              , TextEditor.EditDate.ToggleWeekday                    , 曜日表示On/Off
*              , *         , TextEditor, [ExDate] H              , TextEditor.EditDate.ToggleTime                       , 時間表示On/Off
*              , *         , TextEditor, [ExDate] N              , TextEditor.EditDate.SetNow                           , 現在日時に設定
*              , *         , TextEditor, [ExDate] Q              , TextEditor.EditDate.Reset                            , 元に戻す

# Editor オプション　モード 
*              , *         , TextEditor, Alt+O                   , Application.Status.ExMode:ExOpt                      , エディタオプションモード
*              , *         , TextEditor, [ExOpt] L               , TextEditor.LineNumbers.IsVisible:Toggle              , 行番号On/Off
*              , *         , TextEditor, [ExOpt] W               , TextEditor.WordWrap.IsVisible:Toggle                 , 折返しOn/Off
*              , *         , TextEditor, [ExOpt] M               , TextEditor.Minimap.IsVisible:Toggle                  , ミニマップOn/Off
*              , *         , TextEditor, [ExOpt] F               , TextEditor.FullWidthSpace.IsVisible:Toggle           , 全角スペース表示On/Off
*              , *         , TextEditor, [ExOpt] U               , TextEditor.UnicodeHighlight.IsVisible:Toggle         , エラー文字強調On/Off
*              , *         , TextEditor, [ExOpt] B               , TextEditor.BracketPairColorization.IsVisible:Toggle  , 括弧強調On/Off
