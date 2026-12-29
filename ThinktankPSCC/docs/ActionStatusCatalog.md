# ThinktankPSCC Action / Status カタログ（自動生成）

この文書はコード側レジストリ（`src/definitions/`）から自動生成した一覧です。起動時にこの文書を解釈することはありません。

## サマリー

- **Action 定義数**: 62件（キーバインディング有: 46件 / 無: 16件）
- **Status 定義数**: 197件（writable: 158件 / persist: 137件 / キーバインディング有: 15件）

## Action 一覧

| ID | タイトル | 説明 | 引数・候補 | バインディング |
|---|---|---|---|---|
| `Application.Date.Step` | 対象日付を移動 | アプリケーションの対象日付を前後へ1日進める／戻す | dir=next\|prev | 無 |
| `ToolBar.Text.Unfocus` | ツールバー入力欄からフォーカスを外す | 指定モードのツールバー入力欄のフォーカスを解除する | mode=search\|highlighter\|command | 無 |
| `ToolBar.Text.Focus` | ツールバー入力欄へフォーカス | 指定モードのツールバー入力欄へフォーカスを移動する | mode=search\|highlighter\|command\|current | 有 (Alt+X) |
| `ToolBar.Text.Clear` | ツールバー入力欄をクリア | 指定モードのツールバー入力欄テキストを空にする | mode=search\|highlighter\|command\|current | 有 (Alt+C) |
| `ToolBar.Text.SetAndFocus` | 選択文字をツールバー入力欄へ設定してフォーカス | エディタの選択テキストをツールバー入力欄へ転記しフォーカスする | mode=search | 有 (Alt+F) |
| `ToolBar.Text.ShowMenu` | ツールバーメニュー表示 | 指定モードのツールバー用メニュー（検索サイト選択等）を表示する | mode=search | 有 (Alt+Enter) |
| `ToolBar.Text.Search` | ツールバー検索実行 | 検索モード入力欄のキーワードで外部検索を実行する | mode=search | 有 (Enter) |
| `ToolBar.Text.AddSelected` | 選択文字をツールバー入力欄へ追加 | エディタの選択文字列をハイライター入力欄へ追加する | mode=highlighter | 有 (Alt+H) |
| `ToolBar.Text.Paste` | ツールバー入力欄へ貼り付け | 現在のツールバー入力欄へクリップボードから貼り付ける | mode=current | 無 |
| `ToolBar.Text.Copy` | ツールバー入力欄をコピー | 現在のツールバー入力欄の内容をクリップボードへコピーする | mode=current | 無 |
| `FocusedPanel.Area.StepOpen` | フォーカスパネルを段階的に開く | フォーカス中パネルの幅を1段階広げる | - | 無 |
| `FocusedPanel.Area.StepClose` | フォーカスパネルを段階的に閉じる | フォーカス中パネルの幅を1段階狭める | - | 無 |
| `FocusedPanel.Area.Toggle` | フォーカスパネル開閉トグル | フォーカス中パネルの開閉または編集用幅を切り替える | position=user\|forEdit | 有 ([ExApp] Q, [ExApp] Shift+Q) |
| `FocusedPanel.Area.SetWidth` | フォーカスパネル幅設定 | フォーカス中パネルの幅を指定プリセットに設定または切替する | preset=initial\|user\|foredit\|toggle | 無 |
| `FocusedPanel.Mode.Cycle` | フォーカスパネルのモード切替 | フォーカス中パネル自身の *.Mode.Name を前後へ切り替える（汎用FocusedPanel.Mode Statusは新設しない） | dir=next\|prev | 有 ([ExApp] W, [ExApp] S) |
| `FocusedPanel.List.Move` | 一覧カーソル移動 | フォーカス中パネルの一覧（Filter / AIChat）でカーソルを上下移動する | list=filter\|aichat, dir=next\|prev | 有 ([ExApp] N, [ExApp] P, Alt+P, Alt+N, Alt+ArrowUp, Alt+ArrowDown, [ExApp] Alt+P, [ExApp] Alt+N, [ExApp] Alt+ArrowUP, [ExApp] Alt+ArrowDown) |
| `FocusedPanel.List.Act` | 一覧カーソル項目を実行 | フォーカス中パネルの一覧カーソル項目を開く／チェック切替する | list=filter\|aichat, action=open\|toggleCheck | 有 ([ExApp] Enter, Alt+Enter, Alt+K, [ExApp] Alt+Enter, [ExApp] Alt+K) |
| `FocusedPanel.List.IconMove` | 一覧アイコン移動 | Filter一覧のContentType／メニューアイコンの選択を前後へ移動する | group=contentType\|menu, dir=next\|prev | 有 ([ExApp] M, [ExApp] Shift+M, [ExApp] K, [ExApp] Shift+K) |
| `FocusedPanel.List.IconAct` | 一覧フォーカスアイコンを実行 | Filter一覧で現在フォーカス中のアイコン操作を実行する | - | 無 |
| `FocusedPanel.SubPanel.Focus` | サブパネルへフォーカス | フォーカス中パネルのサブパネル領域へキーボードフォーカスを移す | - | 有 ([ExApp] E) |
| `FocusedPanel.SubPanel.ComponentMove` | サブパネル内の部品を移動 | サブパネル内のフォーカス対象UI部品を前後へ移動する | dir=next\|prev | 有 ([ExApp] F, [ExApp] Shift+F) |
| `FocusedPanel.Config.SectionMove` | 設定セクションを移動 | 設定画面内のセクションフォーカスを前後へ移動する | dir=next\|prev | 有 ([ExApp] N, [ExApp] P) |
| `FocusedPanel.Config.SectionToggle` | 設定セクション開閉 | 設定画面でフォーカス中のセクションを開閉する | - | 有 ([ExApp] Enter) |
| `WorkingPanel.FocusedPane.ShowMenu` | ペインメニュー表示 | フォーカス中ペインのコンテキストメニューを表示する | - | 有 (Shift+F10, Shift+LEFT1) |
| `WorkingPanel.Pane.Add` | ペインを追加 | Workingパネルに新しいペインを追加する（3ペイン以上・分割方向指定・html表示対応） | kind=editor\|reference\|html, dir?=right\|down | 無 |
| `WorkingPanel.Pane.Close` | ペインを閉じる | フォーカス中のWorkingペインを閉じる | - | 無 |
| `WorkingPanel.Pane.CopyTag` | ペインのタグをコピー | フォーカス中ペインで開いているThinkの参照タグをコピーする | - | 無 |
| `WorkingPanel.Pane.Refocus` | ペインへ再フォーカス | 直前までフォーカスしていたWorkingペインへフォーカスを戻す | - | 有 (Alt+F, Alt+X) |
| `WorkingPanel.Pane.Move` | ペインフォーカス移動 | Workingパネル内のフォーカスを前後ペインへ移動する | dir=next\|prev | 有 ([ExApp] N, [ExApp] P, Alt+PageDown, Alt+PageUp) |
| `WorkingPanel.Pane.Focus` | 指定ペインへフォーカス | 先頭・末尾または1始まりの番号指定でWorkingペインへフォーカスする | index=first\|last\|<number> | 有 ([ExApp] Shift+P, [ExApp] Shift+N, Shift+Alt+PageUp, Shift+Alt+PageDown) |
| `WorkingPanel.Pane.HistoryAct` | ファイル履歴操作 | フォーカス中ペインのファイル履歴へ新規追加または履歴メニューを表示する | action=addNew\|menu | 有 (Shift+Alt+Backspace) |
| `WorkingPanel.DroppedFile.Act` | ドロップファイル処理 | ドロップされたThinkファイルをペインに開くか本文へ挿入する | mode=load\|insert | 有 (ThinkFileDrag, Alt+ThinkFileDrag) |
| `TextEditor.DropInsert` | 外部URL・ファイルドロップ挿入 | ドロップされたURLやローカルファイルをリンク／タグ／メニュー形式で挿入する | mode=link\|menu\|tag | 有 (LocalFileDrag, Alt+LocalFileDrag) |
| `TextEditor.Heading.Level.Step` | 見出しレベル増減 | 現在行の見出し（折り畳み）レベルを1段階上げる／下げる | dir=inc\|dec | 有 (Ctrl+I, Shift+Ctrl+I) |
| `TextEditor.Style.Cycle` | 行頭記号・コメントスタイル切替 | 現在行のコメントまたは箇条書きスタイルを前後へ切り替える | target=comment\|bullet, dir=next\|prev | 有 (Ctrl+/, Shift+Ctrl+?, Ctrl+., Shift+Ctrl+>) |
| `TextEditor.EditText.Undo` | 元に戻す | テキストエディタの直前の編集を元に戻す | - | 有 (Ctrl+Z) |
| `TextEditor.EditText.Redo` | やり直す | テキストエディタの元に戻した編集をやり直す | - | 有 (Ctrl+Y) |
| `TextEditor.EditText.Delete` | カーソル直後の文字を削除 | テキストエディタでカーソル直後の文字または選択範囲を削除する | - | 無 |
| `TextEditor.EditText.EraseBackward` | カーソル左の文字を削除 | テキストエディタでカーソル左側の文字を削除する（Backspace相当） | - | 有 (Ctrl+H) |
| `TextEditor.EditText.Paste` | 貼り付け | クリップボードの内容をテキストエディタへ貼り付ける（Markdown判定付加対応） | format?=plain\|markdown (default: plain) | 有 (Shift+Ctrl+V) |
| `TextEditor.CurrentEditor.ActDefault` | エディタ既定動作へ素通し | キーイベントを横取りせずエディタ本来の既定動作へ委ねる | - | 有 (Ctrl+V, Delete, Backspace, Ctrl+D) |
| `TextEditor.Cursor.Act` | カーソル上要素の種別別アクション | カーソル上のURL・ファイル・タグ等に対して種別と操作を指定して実行する（Mail除く） | kind=menu\|url\|file\|websearch\|tag\|googleroute\|yahootransfer\|think\|link\|linkfile\|chat\|ai\|anchor, verb=menu\|open\|toTag\|deTag\|reTag\|fromTag | 有 (Shift+Alt+Enter, LEFT2) |
| `TextEditor.CurrentEditor.ActOnCursor` | マウスカーソル位置で起動 | マウスカーソル位置のURL・パス・タグを判定して起動する | - | 有 (RIGHT1) |
| `TextEditor.CurrentEditor.ActOnCaret` | キャレット位置で起動／タグ化 | キャレット位置のURL・パス・タグを起動、または選択文字をタグ化する | - | 有 (Alt+Enter) |
| `TextEditor.CurrentEditor.ShowFind` | 検索バーを表示 | テキストエディタの検索UIを表示する | - | 有 (Shift+Ctrl+F) |
| `TextEditor.CurrentEditor.ShowReplace` | 置換バーを表示 | テキストエディタの置換UIを表示する | - | 有 (Shift+Ctrl+H) |
| `TextEditor.Cursor.Move` | カーソル相対移動 | 文字・単語・行・ハイライター単位でカーソルを前後へ移動する | unit=char\|word\|line\|highlighter, dir=next\|prev | 有 (Alt+W, Alt+S, Ctrl+P, Ctrl+N, Ctrl+B, Ctrl+F, Ctrl+ArrowLeft, Ctrl+ArrowRight) |
| `TextEditor.Cursor.MoveTo` | カーソル位置ジャンプ | 行頭・行末・先頭/末尾ハイライターへカーソルを移動する | target=lineStart\|lineEnd\|highlighterFirst\|highlighterLast | 有 (Shift+Alt+W, Shift+Alt+S, Ctrl+A, Ctrl+E) |
| `TextEditor.Cursor.Focus` | エディタカーソルへフォーカス | テキストエディタのカーソル位置へフォーカスを戻す | - | 無 |
| `TextEditor.Heading.Step` | 見出し折り畳みの段階開閉 | カーソル位置の見出し折り畳みを段階的に開く／閉じる | dir=open\|close | 有 (Alt+ArrowRight, Alt+ArrowLeft, Alt+Shift+B, Alt+B) |
| `TextEditor.Heading.Move` | 見出し行へ移動 | 親・兄弟・表示中の前後見出し行へカーソルを移動する | target=parent\|siblingNext\|siblingPrev\|siblingFirst\|siblingLast\|visibleNext\|visiblePrev | 有 (Alt+ArrowUp, Alt+ArrowDown, Alt+Shift+ArrowUp, Alt+Shift+ArrowDown, Alt+P, Alt+N, Alt+Shift+P, Alt+Shift+N, Alt+Ctrl+P, Alt+Shift+Ctrl+P, Alt+Shift+Ctrl+N) |
| `TextEditor.Folding.SetLevel` | 折り畳みレベル一括設定 | 文書全体の折り畳み表示レベルを設定する（none時は先頭見出しへカーソル移動） | level=1\|2\|all\|none | 有 (Alt+Shift+!, Alt+Shift+", Alt+Shift+#, Alt+Shift+$) |
| `TextEditor.Config.Load` | 設定メモを読み込む | KeyBinding / ColorBinding / SearchTag / Dictionary をメモから読み込む | target=keyBinding\|colorBinding\|searchTag\|dictionary | 無 |
| `TextEditor.Config.Reset` | 設定を既定値へ戻す | KeyBinding / ColorBinding / SearchTag / Dictionary を既定値へリセットする | target=keyBinding\|colorBinding\|searchTag\|dictionary | 無 |
| `TextEditor.Config.Save` | 設定メモへ保存 | KeyBinding / ColorBinding / SearchTag / Dictionary をメモへ保存する | target=keyBinding\|colorBinding\|searchTag\|dictionary | 無 |
| `TextEditor.EditDate.Insert` | 日付編集モード開始・日付挿入 | 拡張日付を挿入して日付編集モードを開始する | kind=exDate | 有 (Alt+T) |
| `TextEditor.EditDate.Format.Cycle` | 日付フォーマット切替 | 日付編集モードで日時フォーマットを前後へ切り替える | dir=next\|prev | 有 ([ExDate] T, [ExDate] Shift+T) |
| `TextEditor.EditDate.Weekday.Toggle` | 曜日表示切替 | 日付編集モードで曜日表示のオン／オフを切り替える | - | 有 ([ExDate] W) |
| `TextEditor.EditDate.Time.Toggle` | 時刻表示切替 | 日付編集モードで時刻表示のオン／オフを切り替える | - | 有 ([ExDate] H) |
| `TextEditor.EditDate.Step` | 日付を増減 | 日付編集モードで年・月・週・日を1単位増減する | unit=year\|month\|week\|day, dir=inc\|dec | 有 ([ExDate] Y, [ExDate] Shift+Y, [ExDate] M, [ExDate] Shift+M, [ExDate] D, [ExDate] Shift+D, [ExDate] 7, [ExDate] Shift+') |
| `TextEditor.EditDate.Now.Apply` | 現在日時を適用 | 日付編集モードで現在日時を適用する | - | 有 ([ExDate] N) |
| `TextEditor.EditDate.Reset` | 日付編集を元に戻す | 日付編集モード開始時の状態へ元に戻す | - | 有 ([ExDate] Q) |

## Status 一覧

| ID | タイトル | 説明 | 型 | 候補 / 範囲 | 既定値 | writable | persist | scope | バインディング |
|---|---|---|---|---|---|---|---|---|---|
| `Thinktank.KeyFocused.Panel` | フォーカス中パネル | キーボードフォーカスのあるパネル（cycleのみ適用フック経由で移動を許可） | enum | Thinktank \| Seeds \| WorkingSetting \| Working \| Harvest \| ToolBar \| None | `None` | false | false | app | 有 ([ExApp] A (cycle), [ExApp] Shift+A (cycle), [ExApp] D (cycle)) |
| `Thinktank.KeyFocused.SubPanel` | フォーカス中サブパネル | キーボードフォーカスのあるサブパネル（旧FocusedAreaは廃止し本Statusが正。WorkingではPaneタイトル。cycleのみ適用フック経由で許可） | string | - | `None` | false | false | app | 無 |
| `Thinktank.KeyFocused.UIComponent` | フォーカス中UI部品 | キー入力を受けているUI部品（カード・グラフは除外、DataGridは維持） | enum | Menu \| Dialog \| TextEditor \| MarkdownViewer \| AIChatTextBox \| ThinkFiler \| DataGrid \| Html \| None | `None` | false | false | app | 無 |
| `Thinktank.FocusMemory.SubPanel` | Thinktankフォーカス記憶（サブパネル） | Thinktankパネルを離れた際のサブパネル記憶（再フォーカス時に復元） | string | - | `None` | false | false | app | 無 |
| `Thinktank.FocusMemory.UIComponent` | Thinktankフォーカス記憶（UI部品） | Thinktankパネルを離れた際のUI部品記憶（再フォーカス時に復元） | string | - | `None` | false | false | app | 無 |
| `Seeds.FocusMemory.SubPanel` | Seedsフォーカス記憶（サブパネル） | Seedsパネルを離れた際のサブパネル記憶（再フォーカス時に復元） | string | - | `None` | false | false | app | 無 |
| `Seeds.FocusMemory.UIComponent` | Seedsフォーカス記憶（UI部品） | Seedsパネルを離れた際のUI部品記憶（再フォーカス時に復元） | string | - | `None` | false | false | app | 無 |
| `WorkingSetting.FocusMemory.SubPanel` | Working設定フォーカス記憶（サブパネル） | WorkingSettingパネルを離れた際のサブパネル記憶（再フォーカス時に復元） | string | - | `None` | false | false | app | 無 |
| `WorkingSetting.FocusMemory.UIComponent` | Working設定フォーカス記憶（UI部品） | WorkingSettingパネルを離れた際のUI部品記憶（再フォーカス時に復元） | string | - | `None` | false | false | app | 無 |
| `Working.FocusMemory.PaneTitle` | Workingフォーカス記憶（ペインタイトル） | Workingパネルを離れた際のペインタイトル記憶（閉じていたら先頭ペインへフォールバック） | string | - | `None` | false | false | app | 無 |
| `Working.FocusMemory.UIComponent` | Workingフォーカス記憶（UI部品） | Workingパネルを離れた際のUI部品記憶（再フォーカス時に復元） | string | - | `None` | false | false | app | 無 |
| `Harvest.FocusMemory.SubPanel` | Harvestフォーカス記憶（サブパネル） | Harvestパネルを離れた際のサブパネル記憶（再フォーカス時に復元） | string | - | `None` | false | false | app | 無 |
| `Harvest.FocusMemory.UIComponent` | Harvestフォーカス記憶（UI部品） | Harvestパネルを離れた際のUI部品記憶（再フォーカス時に復元） | string | - | `None` | false | false | app | 無 |
| `ToolBar.FocusMemory.SubPanel` | ToolBarフォーカス記憶（サブパネル） | ToolBarを離れた際のサブパネル記憶（再フォーカス時に復元） | string | - | `None` | false | false | app | 無 |
| `ToolBar.FocusMemory.UIComponent` | ToolBarフォーカス記憶（UI部品） | ToolBarを離れた際のUI部品記憶（再フォーカス時に復元） | string | - | `None` | false | false | app | 無 |
| `Application.CheckedItem.IDs` | チェック済みアイテムID群 | 一覧でチェックされているThink IDのCSV | string | /^(\d{4}-\d{2}-\d{2}-\d{6}(,\d{4}-\d{2}-\d{2}-\d{6})*)?$/ | `""` | false | false | app | 無 |
| `Application.PanelDisplay.Mode` | パネル表示モード | パネル表示モード（Think=全表示, Edit=簡易表示） | enum | Think \| Edit | `Edit` | true | true | app | 無 |
| `Application.Display.Zoom` | 表示倍率 | 表示文字サイズの倍率（％）。50〜200、stepで10刻み増減 | number | 50..200 | `100` | true | true | pc | 無 |
| `Application.Status.ExMode` | 拡張ショートカットモード | 一時拡張ショートカットモード（None / ExApp / ExOpt / ExDate） | enum | None \| ExApp \| ExOpt \| ExDate | `None` | true | false | app | 有 (Alt+A (set), Alt+O (set)) |
| `ToolBar.Mode.Name` | ツールバーモード | ツールバーの表示モード | enum | Status \| Highlighter \| KeyAction \| Command \| Search \| Reminder \| Copyright | `Copyright` | true | true | app | 有 ([ExApp] Z (cycle), [ExApp] Shift+Z (cycle)) |
| `ToolBar.StatusMode.Text` | ステータスバー表示項目 | ステータスバーに表示するStatus IDのCSV | string | - | `ThinktankPanel.Mode.Name,SeedsPanel.Mode.Name,WorkingSettingPanel.Mode.Name` | true | true | pc | 無 |
| `ToolBar.ReminderMode.Text` | リマインダー入力テキスト | ツールバーのリマインダーモード入力テキスト | string | - | `""` | true | false | app | 無 |
| `ToolBar.SearchMode.Text` | 検索モード入力テキスト | ツールバーの外部検索キーワード入力テキスト | string | - | `""` | true | false | app | 無 |
| `ToolBar.SearchMode.Text.SearchID` | 検索サイトID | 外部検索に使用する検索サイトID（旧 ToolBar.SearchMode.Text:SearchID から改名） | string | - | `Google` | true | true | pc | 無 |
| `ToolBar.HighlighterMode.Text` | ハイライター入力テキスト | ツールバーのハイライター入力テキスト | string | - | `""` | true | false | app | 無 |
| `ToolBar.HighlighterMode.Text.AddContentSearchKeywordFlag` | 本文検索キーワード自動ハイライト | コンテンツ絞り込みキーワードをハイライトへ追加する（旧コロン形式から改名） | boolean | true \| false | `true` | true | true | pc | 無 |
| `ToolBar.HighlighterMode.Text.AddTitleSearchKeywordFlag` | タイトル検索キーワード自動ハイライト | タイトル絞り込みキーワードをハイライトへ追加する（旧コロン形式から改名） | boolean | true \| false | `true` | true | true | pc | 無 |
| `ToolBar.HighlighterMode.IsCaseSensitive` | ハイライター大文字小文字区別 | ハイライターで大文字・小文字を区別する | boolean | true \| false | `false` | true | true | pc | 無 |
| `ToolBar.HighlighterMode.IsRegex` | ハイライター正規表現モード | ハイライターで正規表現を使用する | boolean | true \| false | `false` | true | true | pc | 無 |
| `ToolBar.HighlighterMode.IsWidthSensitive` | ハイライター全角半角区別 | ハイライターで全角・半角を区別する | boolean | true \| false | `false` | true | true | pc | 無 |
| `ToolBar.CommandMode.Text` | コマンドライン入力テキスト | ツールバーのコマンドモード入力テキスト | string | - | `""` | true | false | app | 無 |
| `AIChat.ModelNames.Claude` | Claudeモデル一覧 | Claudeで利用するモデルIDのCSV（先頭が選択中） | string | /^[^,]+(,[^,]+)*$/ | `None` | true | true | pc | 無 |
| `AIChat.ModelNames.OpenAI` | OpenAIモデル一覧 | OpenAIで利用するモデルIDのCSV（先頭が選択中） | string | /^[^,]+(,[^,]+)*$/ | `None` | true | true | pc | 無 |
| `AIChat.ModelNames.Gemini` | Geminiモデル一覧 | Geminiで利用するモデルIDのCSV（先頭が選択中） | string | /^[^,]+(,[^,]+)*$/ | `None` | true | true | pc | 無 |
| `AIChat.ModelNames.GNB` | GNBノートブック一覧 | GNBで利用するNotebook IDのCSV（先頭が選択中） | string | /^[^,]+(,[^,]+)*$/ | `None` | true | true | pc | 無 |
| `ThinktankPanel.AIChat.ModelName` | ThinktankパネルAIプロバイダ | ThinktankPanelのAIChatで用いるAIプロバイダ名 | enum | Claude \| OpenAI \| Gemini \| GNB | `Claude` | true | true | pc | 無 |
| `SeedsPanel.AIChat.ModelName` | SeedsパネルAIプロバイダ | SeedsPanelのAIChatで用いるAIプロバイダ名 | enum | Claude \| OpenAI \| Gemini \| GNB | `Claude` | true | true | pc | 無 |
| `WorkingSettingPanel.AIChat.ModelName` | Working設定パネルAIプロバイダ | WorkingSettingPanelのAIChatで用いるAIプロバイダ名 | enum | Claude \| OpenAI \| Gemini \| GNB | `Claude` | true | true | pc | 無 |
| `WorkingPanel.AIChat.ModelName` | WorkingパネルAIプロバイダ | WorkingPanelのAIChatで用いるAIプロバイダ名 | enum | Claude \| OpenAI \| Gemini \| GNB | `Claude` | true | true | pc | 無 |
| `HarvestPanel.AIChat.ModelName` | HarvestパネルAIプロバイダ | HarvestPanelのAIChatで用いるAIプロバイダ名 | enum | Claude \| OpenAI \| Gemini \| GNB | `Claude` | true | true | pc | 無 |
| `ThinktankPanel.Filter.CursorPosID` | Thinktank一覧カーソルID | ThinktankパネルThink一覧のカーソル位置Think ID | string | - | `""` | false | false | app | 無 |
| `ThinktankPanel.Filter.CursorPos` | Thinktank一覧カーソル行 | ThinktankパネルThink一覧のカーソル行番号（1始まり、0=なし） | number | >= 0 | `0` | false | false | app | 無 |
| `ThinktankPanel.Area.OpenWidth` | Thinktankパネル幅モード | ThinktankパネルOpen時の幅プリセット | enum | init \| user \| foredit | `init` | true | true | pc | 無 |
| `ThinktankPanel.Area.UserWidth` | Thinktankパネルユーザー幅 | Splitterドラッグで設定したThinktankパネルの幅（px） | number | 120..1200 | `280` | true | true | pc | 無 |
| `ThinktankPanel.Area.IsOpen` | Thinktankパネル表示 | Thinktankパネルを開いているかどうか | boolean | true \| false | `true` | true | true | pc | 有 (Alt+1 (toggle)) |
| `ThinktankPanel.Mode.Name` | Thinktankパネルモード | Thinktankパネルの表示モード | enum | Filter \| Chat \| Project \| Aiview \| Aichat \| Settings | `Filter` | true | true | app | 無 |
| `ThinktankPanel.CurrentItem.ID` | Thinktank選択項目ID | Thinktankパネルで現在フォーカス中のThink ID | string | /^(\d{4}-\d{2}-\d{2}-\d{6})?$/ | `""` | false | false | app | 無 |
| `ThinktankPanel.Project.ID` | ThinktankプロジェクトID | Thinktankパネルでロード中のプロジェクトThink ID（母集合切替に使用） | string | - | `none` | true | true | vault | 無 |
| `ThinktankPanel.Filter.ContentTypes` | Thinktank一覧表示種別 | Thinktank一覧で表示するContentTypeのCSV | string | - | `memo,aiview,project,table,links,chat,html,skill` | true | true | pc | 無 |
| `ThinktankPanel.Filter.Columns` | Thinktank一覧表示列設定 | Thinktank一覧の列表示と順序（JSON配列） | string | - | `[{"field":"Bundle","visible":false},{"field":"Name","visible":true},{"field":"ID","visible":true},{"field":"UpdatedAt","visible":true},{"field":"ContentType","visible":false},{"field":"Keywords","visible":false},{"field":"RelatedIDs","visible":false}]` | true | true | pc | 無 |
| `ThinktankPanel.Filter.SortField` | Thinktank一覧ソート列 | Thinktank一覧のソート対象フィールド | enum | None \| Bundle \| Name \| ID \| UpdatedAt \| ContentType \| Keywords \| RelatedIDs | `UpdatedAt` | true | true | pc | 無 |
| `ThinktankPanel.Filter.SortOrder` | Thinktank一覧ソート順 | Thinktank一覧のソート方向（asc / desc） | enum | asc \| desc | `desc` | true | true | pc | 無 |
| `ThinktankPanel.Filter.VisibleFields` | Thinktankフィルター欄表示項目 | Thinktank一覧で表示するフィルター欄項目のCSV | string | - | `title,createdDate,updatedDate,content,type` | true | true | pc | 無 |
| `ThinktankPanel.Filter.IsCheckedOnly` | Thinktank一覧チェック済みのみ表示 | Thinktank一覧でチェック済みThinkのみを表示するかどうか | boolean | true \| false | `false` | true | false | app | 無 |
| `ThinktankPanel.Filter.TitleText` | Thinktankタイトル絞り込み | Thinktank一覧のタイトル・キーワード絞り込み文字列 | string | - | `""` | true | false | app | 無 |
| `ThinktankPanel.Filter.ContentText` | Thinktank本文絞り込み | Thinktank一覧の本文全文検索クエリ | string | - | `""` | true | false | app | 無 |
| `ThinktankPanel.Filter.CreatedDate` | Thinktank作成日基準 | Thinktank一覧の作成日フィルター基準日（YYYY-MM-DD） | string | - | `""` | true | false | app | 無 |
| `ThinktankPanel.Filter.CreatedRange` | Thinktank作成日範囲 | Thinktank一覧の作成日フィルター範囲（+Nd/-Nd/+-Nd/@Nd等） | string | - | `""` | true | false | app | 無 |
| `ThinktankPanel.Filter.UpdatedDate` | Thinktank更新日基準 | Thinktank一覧の更新日フィルター基準日（YYYY-MM-DD） | string | - | `""` | true | false | app | 無 |
| `ThinktankPanel.Filter.UpdatedRange` | Thinktank更新日範囲 | Thinktank一覧の更新日フィルター範囲（+Nd/-Nd/+-Nd/@Nd等） | string | - | `""` | true | false | app | 無 |
| `ThinktankPanel.Filter.TitleHistory` | Thinktankタイトルフィルター履歴 | Thinktank一覧のタイトル絞り込み履歴（JSON配列） | string | - | `[]` | true | true | pc | 無 |
| `SeedsPanel.Filter.CursorPosID` | Seeds一覧カーソルID | SeedsパネルThink一覧のカーソル位置Think ID | string | - | `""` | false | false | app | 無 |
| `SeedsPanel.Filter.CursorPos` | Seeds一覧カーソル行 | SeedsパネルThink一覧のカーソル行番号（1始まり、0=なし） | number | >= 0 | `0` | false | false | app | 無 |
| `SeedsPanel.Area.OpenWidth` | Seedsパネル幅モード | SeedsパネルOpen時の幅プリセット | enum | init \| user \| foredit | `init` | true | true | pc | 無 |
| `SeedsPanel.Area.UserWidth` | Seedsパネルユーザー幅 | Splitterドラッグで設定したSeedsパネルの幅（px） | number | 120..1200 | `280` | true | true | pc | 無 |
| `SeedsPanel.Area.IsOpen` | Seedsパネル表示 | Seedsパネルを開いているかどうか | boolean | true \| false | `true` | true | true | pc | 有 (Alt+2 (toggle)) |
| `SeedsPanel.Mode.Name` | Seedsパネルモード | Seedsパネルの表示モード | enum | Filter \| Chat \| Project \| Aiview \| Aichat \| Settings | `Filter` | true | true | app | 無 |
| `SeedsPanel.CurrentItem.ID` | Seeds選択項目ID | Seedsパネルで現在フォーカス中のThink ID | string | /^(\d{4}-\d{2}-\d{2}-\d{6})?$/ | `""` | false | false | app | 無 |
| `SeedsPanel.Project.ID` | SeedsプロジェクトID | Seedsパネルで選択中のプロジェクトThink ID | string | - | `none` | true | true | vault | 無 |
| `SeedsPanel.Filter.ContentTypes` | Seeds一覧表示種別 | Seeds一覧で表示するContentTypeのCSV | string | - | `memo,aiview,project,table,links,chat,html,skill` | true | true | pc | 無 |
| `SeedsPanel.Filter.Columns` | Seeds一覧表示列設定 | Seeds一覧の列表示と順序（JSON配列） | string | - | `[{"field":"Bundle","visible":false},{"field":"Name","visible":true},{"field":"ID","visible":true},{"field":"UpdatedAt","visible":true},{"field":"ContentType","visible":false},{"field":"Keywords","visible":false},{"field":"RelatedIDs","visible":false}]` | true | true | pc | 無 |
| `SeedsPanel.Filter.SortField` | Seeds一覧ソート列 | Seeds一覧のソート対象フィールド | enum | None \| Bundle \| Name \| ID \| UpdatedAt \| ContentType \| Keywords \| RelatedIDs | `UpdatedAt` | true | true | pc | 無 |
| `SeedsPanel.Filter.SortOrder` | Seeds一覧ソート順 | Seeds一覧のソート方向（asc / desc） | enum | asc \| desc | `desc` | true | true | pc | 無 |
| `SeedsPanel.Filter.VisibleFields` | Seedsフィルター欄表示項目 | Seeds一覧で表示するフィルター欄項目のCSV | string | - | `title,createdDate,updatedDate,content,type` | true | true | pc | 無 |
| `SeedsPanel.Filter.IsCheckedOnly` | Seeds一覧チェック済みのみ表示 | Seeds一覧でチェック済みThinkのみを表示するかどうか | boolean | true \| false | `false` | true | false | app | 無 |
| `SeedsPanel.Filter.TitleText` | Seedsタイトル絞り込み | Seeds一覧のタイトル・キーワード絞り込み文字列 | string | - | `""` | true | false | app | 無 |
| `SeedsPanel.Filter.ContentText` | Seeds本文絞り込み | Seeds一覧の本文全文検索クエリ | string | - | `""` | true | false | app | 無 |
| `SeedsPanel.Filter.CreatedDate` | Seeds作成日基準 | Seeds一覧の作成日フィルター基準日（YYYY-MM-DD） | string | - | `""` | true | false | app | 無 |
| `SeedsPanel.Filter.CreatedRange` | Seeds作成日範囲 | Seeds一覧の作成日フィルター範囲（+Nd/-Nd/+-Nd/@Nd等） | string | - | `""` | true | false | app | 無 |
| `SeedsPanel.Filter.UpdatedDate` | Seeds更新日基準 | Seeds一覧の更新日フィルター基準日（YYYY-MM-DD） | string | - | `""` | true | false | app | 無 |
| `SeedsPanel.Filter.UpdatedRange` | Seeds更新日範囲 | Seeds一覧の更新日フィルター範囲（+Nd/-Nd/+-Nd/@Nd等） | string | - | `""` | true | false | app | 無 |
| `SeedsPanel.Filter.TitleHistory` | Seedsタイトルフィルター履歴 | Seeds一覧のタイトル絞り込み履歴（JSON配列） | string | - | `[]` | true | true | pc | 無 |
| `WorkingSettingPanel.Area.OpenWidth` | Working設定パネル幅モード | Working設定パネルOpen時の幅プリセット | enum | init \| user \| foredit | `init` | true | true | pc | 無 |
| `WorkingSettingPanel.Area.UserWidth` | Working設定パネルユーザー幅 | Splitterドラッグで設定したWorking設定パネルの幅（px） | number | 120..1200 | `280` | true | true | pc | 無 |
| `WorkingSettingPanel.Area.IsOpen` | Working設定パネル表示 | Working設定パネルを開いているかどうか | boolean | true \| false | `false` | true | true | pc | 有 (Alt+3 (toggle)) |
| `WorkingSettingPanel.Mode.Name` | Working設定パネルモード | Working設定パネルの表示モード（Think一覧含む、カード・グラフは除外） | enum | Filter \| Panes \| Texteditor \| Chatsetting \| Skillsetting \| Markdown \| Datagrid \| Html \| Aiview \| Aichat \| Chat \| Project | `Panes` | true | true | app | 無 |
| `WorkingPanel.FocusedPane.Mode` | フォーカスペイン表示モード | フォーカス中ペインの表示モード（カード・グラフは除外、html含む） | enum | Working \| Texteditor \| Markdown \| Datagrid \| Html \| Chat | `Working` | true | false | app | 有 ([ExApp] M (cycle), [ExApp] Shift+M (cycle)) |
| `WorkingPanel.FocusedPane.FileHistory` | フォーカスペイン履歴一覧 | フォーカス中ペインの読み込みファイル履歴（古い順・最大30件CSV） | string | - | `""` | false | false | app | 無 |
| `WorkingPanel.FocusedPane.FileHistoryPos` | フォーカスペイン履歴位置 | フォーカス中ペインのファイル履歴現在位置（1始まり・0=なし。派生値だがstepで進めるためwritable、上限はFileHistoryMaxで頭打ち・循環しない） | number | 0..30 | `0` | true | false | app | 有 (Alt+Backspace (step)) |
| `WorkingPanel.FocusedPane.FileHistoryMax` | フォーカスペイン履歴件数 | フォーカス中ペインのファイル履歴件数（最大30） | number | 0..30 | `0` | false | false | app | 無 |
| `WorkingPanel.Panes.Count` | ペイン数 | Workingパネルに表示中のペイン数（3ペイン以上対応） | number | >= 0 | `0` | false | false | app | 無 |
| `WorkingPanel.Panes.Layout` | ペインレイアウト構造 | Workingパネルのペイン分割レイアウト構造（JSON） | string | - | `null` | true | true | pc | 無 |
| `WorkingPanel.Panes.Display` | ペイン表示状態 | 各ペインのロード状態一覧（JSON） | string | - | `[]` | true | true | pc | 無 |
| `WorkingPanel.DroppedFile.ID` | ドロップファイルID | Workingパネル内へドロップされたThinkファイルのID | string | - | `""` | false | false | app | 無 |
| `WorkingPanel.FocusedPane.IsRemoteCopy` | 他PC写し閲覧のみ表示フラグ | フォーカス中ペインが他PC分の写し（閲覧のみ）を表示中であるかどうか | boolean | true \| false | `false` | false | false | app | 無 |
| `WorkingPanel.FocusedPane.ID` | フォーカスペインID | Workingパネルで現在フォーカス中のペインID（例: Pane1） | string | - | `""` | false | false | app | 無 |
| `WorkingPanel.FocusedPane.Kind` | フォーカスペイン種別 | Workingパネルで現在フォーカス中のペイン種別（editor / reference / html） | enum | editor \| reference \| html | `editor` | false | false | app | 無 |
| `WorkingPanel.FocusedPane.Target` | フォーカスペイン対象 | フォーカス中ペインが開いている対象（Think IDまたはVault内HTML相対パス） | string | - | `""` | false | false | app | 無 |
| `WorkingPanel.FocusedPane.Index` | フォーカスペイン番号 | フォーカス中ペインの表示順番号（1始まり、0=なし） | number | >= 0 | `0` | false | false | app | 無 |
| `WorkingPanel.Panes.MaxCount` | 最大ペイン数 | Workingパネルに同時表示できるペインの上限枚数（既定8、1〜16） | number | 1..16 | `8` | true | true | pc | 無 |
| `HarvestPanel.Area.OpenWidth` | Harvestパネル幅モード | HarvestパネルOpen時の幅プリセット | enum | init \| user \| foredit | `init` | true | true | pc | 無 |
| `HarvestPanel.Area.UserWidth` | Harvestパネルユーザー幅 | Splitterドラッグで設定したHarvestパネルの幅（px） | number | 120..1200 | `320` | true | true | pc | 無 |
| `HarvestPanel.Area.IsOpen` | Harvestパネル表示 | Harvestパネルを開いているかどうか | boolean | true \| false | `true` | true | true | pc | 有 (Alt+4 (toggle)) |
| `HarvestPanel.Mode.Name` | Harvestパネルモード | Harvestパネルの表示モード | enum | Chat \| Project \| Aiview \| Aichat \| Settings | `Aiview` | true | true | app | 無 |
| `TextEditor.Bullet.Marks` | 箇条書き行頭記号 | 箇条書きの行頭記号CSV（n番目がTextEditor.Bullet.StyleNに対応） | string | - | `・,-,*,■,●,=,↓,→,[✓]` | true | true | vault | 無 |
| `TextEditor.Bullet.StyleNum` | 箇条書きスタイル登録数 | TextEditor.Bullet.Marksに登録されている記号数 | number | >= 0 | `9` | false | false | app | 無 |
| `TextEditor.Comment.Marks` | コメント行頭記号 | コメントの行頭記号CSV（n番目がTextEditor.Comment.StyleNに対応） | string | - | `>,>>,>>>,;,\|,//` | true | true | vault | 無 |
| `TextEditor.Comment.StyleNum` | コメントスタイル登録数 | TextEditor.Comment.Marksに登録されている記号数 | number | >= 0 | `6` | false | false | app | 無 |
| `TextEditor.CurrentEditor.TextOnCursorPos` | カーソル位置テキスト | 現在のエディタのカーソル位置にあるテキスト | string | - | `""` | false | false | app | 無 |
| `TextEditor.CurrentEditor.CursorPos` | エディタカーソル位置 | 現在のエディタのカーソル文字オフセット | number | >= 0 | `0` | false | false | app | 無 |
| `TextEditor.CurrentFolding.HeadingOffset` | 所属見出し開始オフセット | カーソル位置が属する見出し行の開始文字位置 | number | >= 0 | `0` | false | false | app | 無 |
| `TextEditor.CurrentFolding.HeadingNumber` | 所属見出し番号 | カーソル位置が属する見出し行の番号（例: 1.3.4） | string | - | `None` | false | false | app | 無 |
| `TextEditor.LineNumbers.IsVisible` | 行番号表示 | テキストエディタの行番号を表示する | boolean | true \| false | `false` | true | true | pc | 有 ([ExOpt] L (toggle)) |
| `TextEditor.WordWrap.IsVisible` | 折り返し表示 | テキストエディタの自動折り返しを有効にする | boolean | true \| false | `false` | true | true | pc | 有 ([ExOpt] W (toggle)) |
| `TextEditor.Minimap.IsVisible` | ミニマップ表示 | テキストエディタのミニマップを表示する | boolean | true \| false | `false` | true | true | pc | 有 ([ExOpt] M (toggle)) |
| `TextEditor.FullWidthSpace.IsVisible` | 全角スペース表示 | テキストエディタで全角スペースを可視化する | boolean | true \| false | `false` | true | true | pc | 有 ([ExOpt] F (toggle)) |
| `TextEditor.UnicodeHighlight.IsVisible` | Unicode強調表示 | テキストエディタで紛らわしいUnicode文字を強調表示する | boolean | true \| false | `false` | true | true | pc | 有 ([ExOpt] U (toggle)) |
| `TextEditor.BracketPairColorization.IsVisible` | 括弧ペア色分け表示 | テキストエディタで括弧ペアを色分け表示する | boolean | true \| false | `true` | true | true | pc | 有 ([ExOpt] B (toggle)) |
| `TextEditor.FindOption.IsCaseSensitive` | 検索オプション：大文字小文字区別 | エディタ検索で大文字・小文字を区別する | boolean | true \| false | `false` | true | true | pc | 無 |
| `TextEditor.FindOption.IsWholeWord` | 検索オプション：単語単位 | エディタ検索で単語単位の一致のみ検索する | boolean | true \| false | `false` | true | true | pc | 無 |
| `TextEditor.FindOption.IsRegex` | 検索オプション：正規表現 | エディタ検索で正規表現を使用する | boolean | true \| false | `false` | true | true | pc | 無 |
| `TextEditor.ReplaceOption.IsCasePreserved` | 置換オプション：大文字小文字保持 | エディタ置換で元のテキストの大文字・小文字を保持する | boolean | true \| false | `false` | true | true | pc | 無 |
| `Table.CellContent.Display` | テーブルセル表示方法 | テーブルセルの折り返し表示方法（Line / FitToColumn） | enum | Line \| FitToColumn | `Line` | true | true | pc | 無 |
| `Table.CellContent.Position` | テーブルセル揃え位置 | テーブルセル内の水平位置（Left / Center / Right） | enum | Left \| Center \| Right | `Left` | true | true | pc | 無 |
| `Inbox.PendingItem.Count` | 窓口の未取り込み件数 | ローカル窓口（Inbox）に届いている未取り込みアイテム件数 | number | >= 0 | `0` | false | false | app | 無 |
| `Sync.LocalPC.State` | ローカルPC同期状態 | このPCのローカル正本Vaultに関する同期状態 | enum | idle \| syncing \| synced \| pending \| offline \| error | `idle` | false | false | pc | 無 |
| `App.Vault.Path` | ローカルVaultパス | このPCのローカル正本.mdを格納するVaultフォルダパス（PC固有設定） | string | - | `""` | true | true | pc | 無 |
| `App.Inbox.Path` | ローカル窓口パス | このPCの未取り込み窓口フォルダパス（PC固有設定） | string | - | `""` | true | true | pc | 無 |
| `Vault.Sync.IntervalSeconds` | 同期間隔（秒） | Vault同期のポーリング間隔（秒・Vault固有設定） | number | 5..3600 | `60` | true | true | vault | 無 |
| `Vault.DefaultPane.Kind` | 既定の新規ペイン種別 | Vaultで新規ペインを追加する際の既定種別（Vault固有設定） | enum | editor \| reference \| html | `editor` | true | true | vault | 無 |
| `ThinktankPanel.Border.Style` | Thinktankパネル境界線スタイル | Thinktankパネルの境界線スタイル（独立Status） | style | StyleSpec(fg/bg/attrs) | `inherit` | true | true | pc | 無 |
| `ThinktankPanel.Scrollbar.Style` | Thinktankパネルスクロールバースタイル | Thinktankパネルのスクロールバースタイル（独立Status） | style | StyleSpec(fg/bg/attrs) | `inherit` | true | true | pc | 無 |
| `SeedsPanel.Border.Style` | Seedsパネル境界線スタイル | Seedsパネルの境界線スタイル（独立Status） | style | StyleSpec(fg/bg/attrs) | `inherit` | true | true | pc | 無 |
| `SeedsPanel.Scrollbar.Style` | Seedsパネルスクロールバースタイル | Seedsパネルのスクロールバースタイル（独立Status） | style | StyleSpec(fg/bg/attrs) | `inherit` | true | true | pc | 無 |
| `WorkingSettingPanel.Border.Style` | Working設定パネル境界線スタイル | Working設定パネルの境界線スタイル（独立Status） | style | StyleSpec(fg/bg/attrs) | `inherit` | true | true | pc | 無 |
| `WorkingSettingPanel.Scrollbar.Style` | Working設定パネルスクロールバースタイル | Working設定パネルのスクロールバースタイル（独立Status） | style | StyleSpec(fg/bg/attrs) | `inherit` | true | true | pc | 無 |
| `WorkingPanel.Border.Style` | Workingパネル境界線スタイル | Workingパネルの境界線スタイル（独立Status） | style | StyleSpec(fg/bg/attrs) | `inherit` | true | true | pc | 無 |
| `WorkingPanel.Scrollbar.Style` | Workingパネルスクロールバースタイル | Workingパネルのスクロールバースタイル（独立Status） | style | StyleSpec(fg/bg/attrs) | `inherit` | true | true | pc | 無 |
| `HarvestPanel.Border.Style` | Harvestパネル境界線スタイル | Harvestパネルの境界線スタイル（独立Status） | style | StyleSpec(fg/bg/attrs) | `inherit` | true | true | pc | 無 |
| `HarvestPanel.Scrollbar.Style` | Harvestパネルスクロールバースタイル | Harvestパネルのスクロールバースタイル（独立Status） | style | StyleSpec(fg/bg/attrs) | `inherit` | true | true | pc | 無 |
| `ToolBar.Border.Style` | ツールバー境界線スタイル | ツールバーの境界線スタイル（独立Status） | style | StyleSpec(fg/bg/attrs) | `inherit` | true | true | pc | 無 |
| `ToolBar.Scrollbar.Style` | ツールバースクロールバースタイル | ツールバーのスクロールバースタイル（独立Status） | style | StyleSpec(fg/bg/attrs) | `inherit` | true | true | pc | 無 |
| `TextEditor.Border.Style` | テキストエディタ境界線スタイル | テキストエディタの境界線スタイル（独立Status） | style | StyleSpec(fg/bg/attrs) | `inherit` | true | true | pc | 無 |
| `TextEditor.Scrollbar.Style` | テキストエディタスクロールバースタイル | テキストエディタのスクロールバースタイル（独立Status） | style | StyleSpec(fg/bg/attrs) | `inherit` | true | true | pc | 無 |
| `TextEditor.Underline.Style` | 下線書式スタイル | エディタの下線書式スタイル | style | StyleSpec(fg/bg/attrs) | `attrs=underline` | true | true | pc | 無 |
| `TextEditor.Italic.Style` | 斜体書式スタイル | エディタの斜体書式スタイル | style | StyleSpec(fg/bg/attrs) | `attrs=italic` | true | true | pc | 無 |
| `TextEditor.Strikethrough.Style` | 打消し書式スタイル | エディタの打消し書式スタイル | style | StyleSpec(fg/bg/attrs) | `attrs=strikethrough` | true | true | pc | 無 |
| `TextEditor.Bold.Style` | 太字書式スタイル | エディタの太字書式スタイル | style | StyleSpec(fg/bg/attrs) | `attrs=bold` | true | true | pc | 無 |
| `TextEditor.Text.Style` | 本文スタイル | エディタ本文の文字色・背景色 | style | StyleSpec(fg/bg/attrs) | `fg=#1e1e1e;bg=#f5f5f5` | true | true | pc | 無 |
| `TextEditor.Selection.Theme` | 選択範囲テーマ | エディタ選択範囲の強調色 | style | StyleSpec(fg/bg/attrs) | `fg=#cba8ff` | true | true | pc | 無 |
| `TextEditor.Occurrence.Theme` | 出現箇所テーマ | エディタ同一語出現箇所の強調色 | style | StyleSpec(fg/bg/attrs) | `fg=#ccffdd` | true | true | pc | 無 |
| `TextEditor.FoldingHeader.Theme` | 折り畳み行テーマ | 折り畳まれた見出し行の背景色 | style | StyleSpec(fg/bg/attrs) | `fg=#ffddff` | true | true | pc | 無 |
| `TextEditor.Url.Style` | URLスタイル | エディタ内URLの表示スタイル | style | StyleSpec(fg/bg/attrs) | `fg=#0000ff;attrs=underline` | true | true | pc | 無 |
| `TextEditor.Filepath.Style` | ファイルパススタイル | エディタ内ファイルパスの表示スタイル | style | StyleSpec(fg/bg/attrs) | `attrs=underline` | true | true | pc | 無 |
| `TextEditor.Tag.Style` | タグスタイル | エディタ内アクションタグの表示スタイル | style | StyleSpec(fg/bg/attrs) | `fg=#4ba402ff;attrs=bold\|underline` | true | true | pc | 無 |
| `TextEditor.Bullet.Style1` | 箇条書きスタイル1 | 箇条書き1番目のスタイル | style | StyleSpec(fg/bg/attrs) | `inherit` | true | true | pc | 無 |
| `TextEditor.Bullet.Style2` | 箇条書きスタイル2 | 箇条書き2番目のスタイル | style | StyleSpec(fg/bg/attrs) | `inherit` | true | true | pc | 無 |
| `TextEditor.Bullet.Style3` | 箇条書きスタイル3 | 箇条書き3番目のスタイル | style | StyleSpec(fg/bg/attrs) | `fg=#cc2222` | true | true | pc | 無 |
| `TextEditor.Bullet.Style4` | 箇条書きスタイル4 | 箇条書き4番目のスタイル | style | StyleSpec(fg/bg/attrs) | `fg=#000000;attrs=underline` | true | true | pc | 無 |
| `TextEditor.Bullet.Style5` | 箇条書きスタイル5 | 箇条書き5番目のスタイル | style | StyleSpec(fg/bg/attrs) | `fg=#000000;attrs=underline` | true | true | pc | 無 |
| `TextEditor.Bullet.Style6` | 箇条書きスタイル6 | 箇条書き6番目のスタイル | style | StyleSpec(fg/bg/attrs) | `fg=#cccc22` | true | true | pc | 無 |
| `TextEditor.Bullet.Style7` | 箇条書きスタイル7 | 箇条書き7番目のスタイル | style | StyleSpec(fg/bg/attrs) | `fg=#000000;attrs=bold` | true | true | pc | 無 |
| `TextEditor.Bullet.Style8` | 箇条書きスタイル8 | 箇条書き8番目のスタイル | style | StyleSpec(fg/bg/attrs) | `attrs=underline` | true | true | pc | 無 |
| `TextEditor.Bullet.Style9` | 箇条書きスタイル9 | 箇条書き9番目のスタイル | style | StyleSpec(fg/bg/attrs) | `attrs=bold` | true | true | pc | 無 |
| `TextEditor.Comment.Style1` | コメントスタイル1 | コメント1番目のスタイル | style | StyleSpec(fg/bg/attrs) | `fg=#bbddbb` | true | true | pc | 無 |
| `TextEditor.Comment.Style2` | コメントスタイル2 | コメント2番目のスタイル | style | StyleSpec(fg/bg/attrs) | `fg=#bbbbdd` | true | true | pc | 無 |
| `TextEditor.Comment.Style3` | コメントスタイル3 | コメント3番目のスタイル | style | StyleSpec(fg/bg/attrs) | `fg=#ddbbbb` | true | true | pc | 無 |
| `TextEditor.Comment.Style4` | コメントスタイル4 | コメント4番目のスタイル | style | StyleSpec(fg/bg/attrs) | `fg=#bbbbbb` | true | true | pc | 無 |
| `TextEditor.Comment.Style5` | コメントスタイル5 | コメント5番目のスタイル | style | StyleSpec(fg/bg/attrs) | `fg=#ffaaaa` | true | true | pc | 無 |
| `TextEditor.Comment.Style6` | コメントスタイル6 | コメント6番目のスタイル | style | StyleSpec(fg/bg/attrs) | `fg=#ffaaaa` | true | true | pc | 無 |
| `TextEditor.Highlighter.Style1` | ハイライタースタイル1 | ハイライター1番目のスタイル | style | StyleSpec(fg/bg/attrs) | `bg=#fff0b3` | true | true | pc | 無 |
| `TextEditor.Highlighter.Style2` | ハイライタースタイル2 | ハイライター2番目のスタイル | style | StyleSpec(fg/bg/attrs) | `bg=#ffb3b3` | true | true | pc | 無 |
| `TextEditor.Highlighter.Style3` | ハイライタースタイル3 | ハイライター3番目のスタイル | style | StyleSpec(fg/bg/attrs) | `bg=#b3e0ff` | true | true | pc | 無 |
| `TextEditor.Highlighter.Style4` | ハイライタースタイル4 | ハイライター4番目のスタイル | style | StyleSpec(fg/bg/attrs) | `bg=#b3ffb3` | true | true | pc | 無 |
| `TextEditor.Highlighter.Style5` | ハイライタースタイル5 | ハイライター5番目のスタイル | style | StyleSpec(fg/bg/attrs) | `bg=#e6b3ff` | true | true | pc | 無 |
| `TextEditor.Highlighter.Style6` | ハイライタースタイル6 | ハイライター6番目のスタイル | style | StyleSpec(fg/bg/attrs) | `bg=#e620ff` | true | true | pc | 無 |
| `TextEditor.Heading.Style1` | 見出しスタイル1 | 見出しレベル1のスタイル | style | StyleSpec(fg/bg/attrs) | `fg=#569cd6;attrs=bold\|underline` | true | true | pc | 無 |
| `TextEditor.Heading.Style2` | 見出しスタイル2 | 見出しレベル2のスタイル | style | StyleSpec(fg/bg/attrs) | `fg=#4ec9b0;attrs=bold\|underline` | true | true | pc | 無 |
| `TextEditor.Heading.Style3` | 見出しスタイル3 | 見出しレベル3のスタイル | style | StyleSpec(fg/bg/attrs) | `fg=#ce9178;attrs=bold\|underline` | true | true | pc | 無 |
| `TextEditor.Heading.Style4` | 見出しスタイル4 | 見出しレベル4のスタイル | style | StyleSpec(fg/bg/attrs) | `fg=#dcdcaa;attrs=bold\|underline` | true | true | pc | 無 |
| `TextEditor.Heading.Style5` | 見出しスタイル5 | 見出しレベル5のスタイル | style | StyleSpec(fg/bg/attrs) | `fg=#c586c0;attrs=bold\|underline` | true | true | pc | 無 |
| `TextEditor.Heading.Style6` | 見出しスタイル6 | 見出しレベル6のスタイル | style | StyleSpec(fg/bg/attrs) | `fg=#569cd6;attrs=bold\|underline` | true | true | pc | 無 |
| `TextEditor.Indent.Style1` | インデントスタイル1 | TAB1個行のスタイル | style | StyleSpec(fg/bg/attrs) | `inherit` | true | true | pc | 無 |
| `TextEditor.Indent.Style2` | インデントスタイル2 | TAB2個行のスタイル | style | StyleSpec(fg/bg/attrs) | `inherit` | true | true | pc | 無 |
| `TextEditor.Indent.Style3` | インデントスタイル3 | TAB3個行のスタイル | style | StyleSpec(fg/bg/attrs) | `inherit` | true | true | pc | 無 |
| `TextEditor.Indent.Style4` | インデントスタイル4 | TAB4個行のスタイル | style | StyleSpec(fg/bg/attrs) | `inherit` | true | true | pc | 無 |
| `TextEditor.Indent.Style5` | インデントスタイル5 | TAB5個行のスタイル | style | StyleSpec(fg/bg/attrs) | `inherit` | true | true | pc | 無 |
| `TextEditor.Indent.Style6` | インデントスタイル6 | TAB6個以上行のスタイル | style | StyleSpec(fg/bg/attrs) | `inherit` | true | true | pc | 無 |
| `Thinktank.Theme` | Thinktankパネルテーマ | Thinktankパネルの基礎色と背景色 | style | StyleSpec(fg/bg/attrs) | `fg=#1d618f;bg=#ffffff` | true | true | pc | 無 |
| `Seeds.Theme` | Seedsパネルテーマ | Seedsパネルの基礎色と背景色 | style | StyleSpec(fg/bg/attrs) | `fg=#873960;bg=#ffffff` | true | true | pc | 無 |
| `Working.Theme` | Workingパネルテーマ | Workingパネルの基礎色と背景色 | style | StyleSpec(fg/bg/attrs) | `fg=#382830;bg=#ffffff` | true | true | pc | 無 |
| `Harvest.Theme` | Harvestパネルテーマ | Harvestパネルの基礎色と背景色 | style | StyleSpec(fg/bg/attrs) | `fg=#324f46;bg=#ffffff` | true | true | pc | 無 |
| `ToolBar.Theme` | ToolBarテーマ | ツールバーの基礎色と文字色 | style | StyleSpec(fg/bg/attrs) | `fg=#2d2d2d;bg=#ffffff` | true | true | pc | 無 |
| `FocusingBorder.Theme` | スプリッター強調テーマ | パネル間ボーダーのホバー・ドラッグ強調色 | style | StyleSpec(fg/bg/attrs) | `fg=#5cbeff` | true | true | pc | 無 |
| `DDGhost.Divided.Theme` | D&D分割ゴーストテーマ | ペイン分割ドロップ時のゴースト色 | style | StyleSpec(fg/bg/attrs) | `fg=#00aa00` | true | true | pc | 無 |
| `DDGhost.Added.Theme` | D&D追加ゴーストテーマ | ペイン追加ドロップ時のゴースト色 | style | StyleSpec(fg/bg/attrs) | `fg=#00aa55` | true | true | pc | 無 |
| `DDGhost.Replaced.Theme` | D&D置換ゴーストテーマ | ペイン置換ドロップ時のゴースト色 | style | StyleSpec(fg/bg/attrs) | `fg=#0055aa` | true | true | pc | 無 |
