# 更新履歴

<!-- git-update スキルが、変更と同じコミットでこの直下へ新しい順に追記する（版は package.json、コミット番号は git log で分かる）。 -->
<!-- デプロイ完了後は、該当バージョンに公開日（JST）・対象コミット・公開先・結果を追記する。 -->
### v2.7.85 feat(pscc): ルートproject特別扱い廃止・Projectビュー設定切替統合・Metadata表示モード追加

- 日付: 2027-01-02

- ルート `Thinktank` project の特別扱いを廃止し、初期状態を project 未選択（Thinktank は Vault 名表示・全 Think 対象、Seeds/Harvest は空表示）へ変更して選択解除で未選択へ戻せるよう整理。
- `AbstractProjectView` に TextEditor と設定値ビュー（`SeedsSettingsView`）の切替・新規作成／選択解除アイコンを統合。
- Working Pane および Project エディタに `showMetadata` / `rawMetadataText` による Metadata 表示モード（Shift+クリック切替）を追加し、関連 UI・テスト群を更新。

### v2.7.84 chore: git-update時にThinktankPSCCのversionも同期更新するよう変更

- 日付: 2027-01-02

- `.agent/skills/git-update/SKILL.md` と `.claude/skills/git-update/SKILL.md` を更新し、`git-update` 実行時にルートと `ThinktankPSCC` の `package.json`・`package-lock.json` を同じバージョンへ同期更新する手順に変更。
- `ThinktankPSCC/package.json`・`ThinktankPSCC/package-lock.json` のバージョンを本体と同じ `2.7.84` に同期。

### v2.7.83 feat(pscc): Monacoマルチカーソル・リンクTooltip・selectionVersion同期とカテゴリ/フォーマット解析改善

- 日付: 2027-01-02

- `MonacoEditorView` に `selectionVersion` ベースのカーソル同期、マルチカーソル設定、およびカーソル位置リンク先のメモ抜粋フローティングツールチップ表示を追加。
- `paneModes.ts` / `htmlSanitizer.ts` / `mdFormat.ts` を更新し、カテゴリ表記の整理（`aioutput`・`tool` 等）と、`page`（タイトル行付き生HTML）・`table`（タイトル行除外）・`chat`（モデル名プレフィックス）の解析を改善。
- `ThinkListItem` / `OpenThinkDoc` に `projectIds`・`parentId` を追加し、関連UI（`PanelChrome`・`ThinkListPanel` 等）およびテスト群を更新。

### v2.7.82 feat(pscc): ToolBarドローワー刷新・フローティングツールチップ・パネル配色プリセット・ビルド情報バー追加

- 日付: 2027-01-02

- `ToolBarDrawers.tsx` を新設して `KeyBindingsDrawer`（キー単位グループ化・未登録アクション表示）と `StatusesDrawer` を整理し、ToolBar から Command モードを廃止、`FloatingTooltip.tsx` によるポータル型フローティングツールチップを導入。
- `panelColorPresets.ts` を追加してパネル配色プリセット（Default / Ocean / Forest / Warm / User）の切替・編集UIを実装。
- `buildInfo.ts` と `vite.config.ts` でビルド時のリポジトリ・ブランチ・更新日・版情報を Copyright バーへ自動埋め込みするよう対応。
- Working 設定タブから `Skill設定`・`Html設定` を整理し、`ThinktankPSCC/tests/thinktank-ui-drawer-settings.test.ts` ほか関連テストを更新。

### v2.7.81 feat(pscc): Thinktankルートproject導入・Think一覧2行レイアウト/列分離・Working空状態UI整備

- 日付: 2027-01-01

- Thinktank パネルの初期 project としてルート `Thinktank` project（未存在時は自動作成・全 Think 対象）を導入し、縦パネルバーのタイトル表示および `Ctrl+Shift`/`Shift` クリックによる段階開閉を整備。
- Think一覧で `CreatedAt`（`yyyy-MM-dd`）と `ID`、`UpdatedAt` と `UpdatedID` を分離してソート候補へ追加し、先頭表示列を1行目・残りを2行目に描画するレイアウトへ変更。
- `Working > Think一覧` で Pane が0件のときは Pane・ツールバーを非表示にして空状態ヒントと全 Think 種別の新規作成ボタンを表示するよう改善し、Working 設定画面の操作整理・`Project外` 表記統一・0ペイン閉鎖対応を実施。
- `ThinktankPSCC/tests/thinktank-ui-drawer-settings.test.ts` を中心に関連テストを更新。

### v2.7.80 feat: 縦パネルバーのVault/Projectタイトル表示とThink一覧の除外・削除ボタン統一

- 日付: 2026-12-31

- Thinktank・Seeds の Think一覧リボン双方に「projectから除外 (`ListX`)」と「削除 (`Trash2`)」を揃え、共通の除外処理 `src/utils/excludeFromProject.ts` を切り出し（project無設定時は除外ボタンを無効化）。
- `src/utils/vaultDisplayName.ts` を追加し、Thinktank 縦パネルバーに project 名（無設定時はローカル Vault Directory 名 / `vault.VaultName`）を表示、Seeds・Harvest 縦パネルバーにも `SeedsPanel.ProjectID` の project 名を表示するよう更新。
- 縦パネルバー表示のテスト `src/components/Layout/PanelTabBarTitles.test.tsx` と、Thinktank・Seeds 各 Think一覧の除外・削除テストを追加。

### v2.7.79 feat(pscc): Think一覧のproject作成をドローワーへ移動・Seeds除外ボタンをアイコン化

- 日付: 2026-12-31

- Thinktank > Think一覧の「チェックアイテムからprojectを作成」ボタンを横リボンからメニュードローワー内（`.pscc-list-drawer-actions`）へ移動。
- Seeds > Think一覧の「除外」ボタンのテキスト表示を `ListX` SVG アイコンに変更。
- `tests/thinktank-ui-drawer-settings.test.ts` にドローワー配置・Seeds除外アイコンの検証を追加（全119テスト通過）。

### v2.7.78 feat(pscc): Thinktank設定セクション開閉化・配置入替・Think一覧メニュードローワー化・フィルターアイコン変更

- 日付: 2026-12-31

- 「Thinktank > 設定」の `Vault`・`ローカル AI CLI`・`パネルAI`・`表示` セクションを開閉式（`ThinktankConfig` 状態連動）にし、`ローカル AI CLI` と `表示` の配置を入れ替え（`Vault → ローカル AI CLI → パネルAI → 表示`）。
- Think一覧サブパネル（`ThinkListPanel`）の横メニュー先頭にドローワー開閉ボタンを設置し、「新規作成」「表示更新」「フィルター選択」「表示項目とソート」の各内容をドローワー内へ集約。
- Think一覧サブパネルのタイトル・キーワードフィルターアイコンを `標`、コンテンツフィルターアイコンを `記` に変更（`tests/thinktank-ui-drawer-settings.test.ts` 追加、全119テスト通過）。

### v2.7.77 fix(pscc): Ctrl+I行頭#*カーソル移動・Think一覧UI改善・Memo一括チェック修正・新規種別判定

- 日付: 2026-12-31

- `TextEditor.Heading.Level.Step dir=inc`（`Ctrl+I`）で行頭 `#*` 範囲にカーソルがある場合は、最後の `#` の直後のスペースの右（スペースが無い場合はスペースを補完）へ移動するよう修正（行頭 `#*` より後ろは行・列を維持）。
- Think一覧サブパネルの種別フィルターTooltipをカスタム `data-tip`（アイコン上側・左右端 `top-start`/`top-end` 揃え）へ変更し、各パネル縦MenuBarの `Project`/`AIView`/`AIChat` を文字バッジ（`P`/`AI`/`C`）へ統一、Think一覧リボンの「Vaultフォルダを開く」を削除。
- `Application.CheckedItem.IDs`（および `CurrentItem.ID`）の正規表現制約を緩和し、非日付形式や連番付きIDを含む Memo 単一フィルター時でも「表示中をすべてチェック」が正常に動作するよう修正。
- Think一覧サブパネルの「新規Thinkを作成」に種別判定（単一フィルター種別 → フォーカス中ファイル種別 → `memo`）を実装（`tests/keybinding-fidelity-audit.test.ts`・`tests/heading-fold-and-level.test.ts` 更新、全117テスト通過）。

### v2.7.76 fix(pscc): キーバインド・アクション挙動の正本準拠化とCtrl+Iカーソル固定

- 日付: 2026-12-29

- `MonacoEditorView` の外部値同期を最小範囲の `executeEdits` 差分反映へ切り替え、`foldingModel.onDidChange` による折畳双方向同期と Monaco 標準 `undo`/`redo` 委譲を実装（アクション実行時の折畳解除・スクロール飛び・1文字単位Undoを解消）。
- `Ctrl+I`（`TextEditor.Heading.Level.Step dir=inc`）のカーソル行・列固定化（見出し行頭は直上に `# ` 追加、見出し行中盤はレベル+1、非見出し行は任意列で見出し化）を実装。
- マウス操作バインド（`RIGHT1`・`LEFT2`・`Shift+LEFT1`）、`Ctrl+A`/`Ctrl+E` の3段階動作（行端→文書端→全選択）、全角/句読点対応の単語移動・Monaco行移動、見出し移動フォールバック（`siblingFirst`→親 / `siblingLast`→親の次兄弟 / Lv1の`parent`不移動）および折畳レベル設定時のカーソル退避を正本準拠へ修正。
- `LocalFileDrag` の `LINK.D&D` メニューと OS ローカルファイルドロップ対応、`Alt+T` 選択中挿入、`[ExOpt] B` の `matchBrackets` 連動、`WordWrap` 初期値 `false`、折畳行背景色、Project サブパネル Monaco 連携、IME 時 JIS 記号キー復元を追加（`tests/keybinding-fidelity-audit.test.ts` 追加、全116テスト通過）。

### v2.7.75 feat(pscc): 全キーバインド実装・見出し折畳み/レベル操作改善・10秒自動保存・Linkファイルタグ連携

- 日付: 2026-12-28

- 未実装だった残り21件のキー操作（`TextEditor.EditDate.*` 7種と `[ExDate]` モード、Markdown見出し階層補正ペースト `Shift+Ctrl+V`、AIChat履歴選択 `[ExApp] N/P/Enter`、カーソルメニュー `TextEditor.Cursor.Act`）を実装し、全154/154キーバインドを有効化（`src/app/editDateOps.ts`・`tests/all-bindings-implemented.test.ts` 追加）。
- 見出し折畳み（Close）時に「自見出しの子孫→自見出し→兄弟見出しの子孫→兄弟見出し→親見出し」の順で閉じるよう変更し、見出し行頭 `Ctrl+I` での新規見出し挿入・それ以外の位置でのレベル増・`Shift+Ctrl+I` でのレベル減、および Windows 環境での Monaco CRLF/LF オフセットずれを修正。
- Working Pane の編集・Undo/Redo 後に10秒間無操作で自動保存するデバウンス自動保存機能（手動保存・Pane閉鎖時のタイマー解除および非同期書込競合保護付き）を実装。
- URL・ローカルパス・Google系URLのタグ化時に `category: links` のLinkファイルを作成・再利用し、7種タグ（`gmail` / `gdrive` / `gphoto` / `gnb` / `file` / `dir` / `link`）への置換・展開・起動・D&D挿入を行う正本準拠フローを実装（`src/app/linkFormat.ts`・`tests/link-file-tags.test.ts`・`tests/heading-fold-and-level.test.ts` 追加、全111テスト通過）。

### v2.7.74 feat(pscc): 段階D-1 ローカル AI CLI 接続・AIChat 単発相談・CLI 状態確認

- 日付: 2026-12-25

- PowerShell 5.1 ホスト層にローカル AI CLI 実行ランナーを追加（`host/HostCli.ps1`・`host/HostCliWorker.ps1`・`host/HostCliJobs.ps1`、`Window.ps1` の `cliStatus` / `cliLoginCheck` / `cliRun` / `cliCancel` ルート、UTF-8 BOM＋CRLF 準拠、APIキー不要・隔離サンドボックス実行）。
- `src/app/aiCli.ts`・`src/app/hostAdapter.ts`・`src/app/psccController.ts` に Claude Code / Codex / Antigravity（NDJSON `stream-json` 解析） / Gemini Notebook（状態確認専用）の状態確認・ログイン確認・ストリーミング単発相談・中断・`chat` Think 保存（正本 `## <質問>` 形式）を実装。
- `AiPanelShell.tsx` の AIChat 画面に CLI 状態バッジ・ログイン確認・Bundle コンテキスト添付トグル・ストリーミング表示・中断・Chat保存を接続し、Thinktank / Harvest 設定画面へ「ローカル AI CLI」状態一覧を追加（`tests/stageD-ai-cli.test.ts` 追加、全94テスト通過）。

### v2.7.73 fix(pscc): Windows PowerShell 5.1 キャッシュ読込時の TryGetValue [ref] 例外を修正

- 日付: 2026-12-25

- `host/VaultFiles.ps1` で2回目以降の起動時（キャッシュ存在時）に `$cache.TryGetValue($id, [ref]$cachedEntry)` が Windows PowerShell 5.1 で型不一致例外を起こし一覧取得が中断していた不具合を修正（`Hashtable.ContainsKey` 方式＋`.md` 厳密一致＋Base64 デコード保護へ変更）。
- `host/Bridge.ps1` の `[Uri]::TryCreate` 用 `[ref]` 変数を `[Uri]` 型宣言し、`host/Window.ps1` のバックグラウンド Runspace スクリプトからヒアストリングを除去（`tiny/host/` と同じ行配列連結方式へ統一）、`host/VaultSearch.ps1` にも `.md` 厳密判定を追加。
- Think 一覧読込中の「Think一覧を読み込み中…」表示と、エラー通知トーストの自動消去抑止を追加し、PowerShell 5.1 互換性の静的回帰テストを `tests/ps1-host-integrity.test.ts` へ追加（全86テスト通過）。

### v2.7.72 fix(pscc): ThinkファイルのPaneエリアD&D分割表示と3種ゴースト（置換/分割/追加）出し分け

- 日付: 2026-12-25

- Working領域へのThinkファイルD&Dを3種ゴーストへ明確に分離: Paneタイトルバー（`.pscc-pane-header`）へのD&D時のみ置換ゴースト（`--ddghost-replaced`）を表示して内容置換、Working外縁15%では追加ゴースト（`--ddghost-added`）を表示してルート端へ新規Pane追加、Pane本文エリアでは分割ゴースト（`--ddghost-divided`）を表示して4方向へ分割するように修正。
- `MonacoEditorView` が非AltのThinkドロップを置換として横取りしていた不具合を解消し、ドラッグシールド＋`onDragEnter`＋タイトルバー直接ハンドラにより、Monacoエディタ・HTML iframe・スプリッター上でも取りこぼしなく分割・追加・置換できるよう改善。
- `PsccController` / `paneLayout.ts` に `strategy: 'replace' | 'split' | 'add'` と `movePaneToEdge` を追加し、新規分割・追加時にThink種別に応じた既定表示モード（`Html`/`Datagrid`/`Chat`/`Texteditor`）で開くよう対応（ユニットテスト5件追加、全85テスト通過）。

### v2.7.71 fix(pscc): [ExApp]正本準拠化・Working>Think一覧縦タブ化・種別別表示モード・大規模Vault高速化

- 日付: 2026-12-25

- `[ExApp]` 正本準拠修正: Windows日本語IME（`Process`/229）やmacOS Option文字を `e.code` で解決し、`Alt+A` 起動・`Alt` 離上メニュー抑止・閉パネル含むパネル巡回・`[ExApp] Q` 開閉フォーカス維持・Working内 `[ExApp] W/S` 切替・セクション0件時の `N/P` フォールスルー・DOMフォーカス同期を復旧。
- `Working>Think一覧` 縦並びタブ化: Working上部の横並びタブを置かず、`Working>Pane設定` の上に `Working>Think一覧`（`Filter`）を追加し、縦並びタブで切替・未保存 `●` 表示・`×` 閉じ確認・D&D・キーボード操作に対応。
- 種別ごとの表示モード出し分け: `memo` / `aiview`（閲覧専用） / `skill` / `html` / `links`（リンク先表示） / `project` / `table`（DataGrid） / `chat` ごとに元アプリ準拠のモード切替とビュー表示を実装（`Card` / `Graph` 除外は維持）。
- 6,000件規模 Vault 向け高速化: PowerShell ホストのバックグラウンド Runspace 非同期化＋`EnumerateFiles`＋ローカルメタデータキャッシュ＋バッチ `readThinks`＋HTML走査からの `thinks/` 除外、および Controller/UI の即時一覧表示・高速ソート・キャッシュ分離・初回仮想スクロール常時有効化を実装。

### v2.7.70 fix(pscc): 元UI(TTWebCC261207NoHarness)忠実化・ボタン接続・動作高速化

- 日付: 2026-12-24

- スタイル忠実化: 元UIのカラーシステム・WCAGコントラスト文字色・縦タブ・リボン・スプリッター・フォントスケール・Markdown見出し配色を移植し、開発用仮文言を除去。
- ボタン接続・フォーカス修正: クリック時の論理/DOMフォーカス分離、`Shift+クリック` 開閉、Harvest設定・WorkingSetting各タブの接続、ポップオーバー自動閉鎖とIME変換中の誤発火防止を追加。
- 体感遅延の改善: `runBatched()` によるEmit集約、ステータス永続化と本文検索のデバウンス、保存・新規作成のO(1)一覧反映、`getSnapshot()`キャッシュとMonaco最適化を導入。
- 2026-12-24判断点3件を反映: 狭幅時の自動パネル幅調整/折畳（`resolveResponsivePanelLayout`）、Workingペインヘッダーのアイコン化、パネル背景の無地8%ティント維持（回帰テスト追加）。

### v2.7.69 fix(tiny): 起動時の表示を Thinktank Tiny に修正

- 日付: 2026-12-21

- 起動時の「Thinktank Lite を起動しています…」を「Thinktank Tiny を起動しています…」に修正（`src/lite/index.html`。ブラウザのタブ名も同様）。
- `hostTypes.ts` の製品名の注記を、実際の既定（Thinktank Tiny）に合わせた。ウィンドウタイトルとステータスバーの既定名は、取り込んだ変更（v2.7.67）で既に Tiny になっている。
- 確認: typecheck・eslint・vitest・e2e。Windows 実機は未確認。
- 見本の Think「Thinktank Lite の使い方」（ブラウザ見本のサンプル本文）は、今回は変えていない（変更可）。

### v2.7.68 docs: Tiny 本体化の段階0（機能の仕分け案と現状調査）の資料を追加

- 日付: 2026-12-21

- 新しい本体（Tiny）の正本をローカルの `.md` ファイルとする決定（T1）と、データ件数・種別・キー操作・MCP／外部道具の移行見込みを整理した `docs/261220/Tiny本体化_段階0_機能の仕分け.md` を追加。
- 現行アプリの機能と Tiny の実装を突き合わせ、「必須」「あとで」「やめる」の仕分け案と段階1以降で作る順番の案をまとめた。
- 仕分け確定のために確かめる質問項目（Q1〜Q5）と段階0の残作業を記録。

### v2.7.67 feat(tiny): Edit 画面の操作・設定を拡充し、Think モード（Seeds・Harvest）と分割参照ペインを追加

- 日付: 2026-12-20

- Edit 画面: 一覧の表示項目・ソート・フィルター選択（作成日・更新日など）・チェック操作・右クリックとキー操作、複数件の文書タブ（`Ctrl+Tab` / `Ctrl+W`）、Working の Pane 設定・TextEditor 設定、ステータスバーの情報表示（位置・行数・文字数・フォルダ情報）を追加。
- Think モード（左下のボタンで切替、使用時に遅延読込）: Seeds パネル（プロジェクトの対象・参照の絞り込みとチェックした資料からの新規プロジェクト作成）と Harvest パネル（AIView 閲覧、AI CLI を使った AIChat・本文挿入・回答や会話の保存・中止）を追加（`src/lite/components/LiteSidePanels/`）。
- Working の分割表示と参照ペイン（`LiteReferencePane.tsx`）: エディタを1つに保ったまま左右・上下に分割し、追従／ピン固定・編集先の交換と5つの参照形式（Markdown・テキスト・見出し・データ表・差分）に対応。
- 単体テスト・E2E テスト（`tiny/e2e/edit-mode.spec.ts`、`think-mode.spec.ts`）と使い方説明（`tiny/README.md`）を追加。

### v2.7.66 feat(tiny): 開発フォルダから zip なしで直接起動できるようにする（npm run tiny:run）

- `npm run tiny:run` を追加。開発サーバー（vite）の画面を、開発フォルダの本物の PowerShell ホストで表示する。画面を直して保存すると自動で差し替わり、毎回のビルド・zip・展開が要らない。
- `npm run tiny:run -- --dist` は、画面だけビルドして（`release-tiny/ThinktankTiny/web`）開発フォルダのホストで起動する。WebView2 SDK が無い初回だけ、`tiny:build` を一度走らせる。
- ホストに `-DevUrl` を追加（`ThinktankTiny.ps1` / `Window.ps1`）。`http://localhost` / `127.0.0.1` だけ受け付け、画面の出どころ以外へは移らず、その出どころ以外からの依頼も受けない（配布時の仮想ホストと同じ扱い）。`-DevUrl` を付けないときの動作は変えていない。
- `tiny/README.md` に起動方法の節を追加。
- 確認: ps1 の構文（pwsh のパーサ）、`-DevUrl` の判定（localhost 以外を拒否）、開発サーバーの起動と応答、`tiny-run.mjs` の構文と非 Windows での案内。**Windows 実機での起動は未確認**（WebView2 が開発サーバーの画面に接続し、ホストと通信できるか）。
- 仮の設計（変更可）: ポートは 5174 固定（使用中なら止まる）／ホストの窓は隠さず、エラーを見られるよう呼び出した窓につなぐ。

### v2.7.65 feat(tiny): 設定と AI CLI の表示をそろえ、リンクの色の決まりとツールチップのはみ出し対策を追加

- AI CLI: 見出しのバッジで分かる「ログイン済みです。」「確認しています…」の本文を省き、カードの高さを縮めた。
- 「Thinktank>設定」と「Thinktank>AI CLI」を同じ作り（開閉する見出し＋中身、行間 6px・共通の余白）にそろえた（`LiteSettingsCommon.css`）。見出し右のアイコンは見出しの高さを広げないよう小さくした。明るいパネルで読めなかった入力欄・実行結果の文字色（淡い色）も、読める色に直した。
- 設定の「開く」「新規作成」を、枠なしのリンクにした。
- リンクの色の決まり（`liteLinks.css`）: アクションを起こすもの（動作確認・ログ消去・中止・開く・新規作成）は地の文字色＋下線、URL や path を指すもの（ダウンロード・ログイン・最近開いたフォルダ）は URL 用の文字色＋下線。URL 色は編集欄と同じ `TextEditor.Url.Style`（既定 #0000ff）に従う。
- ツールチップ（`data-tip`）が、右端・上端のアイコンでパネルや設定画面の枠に切られていたので、ホバー／フォーカス時に見える範囲を測り、中央・左揃え・右揃え・折り返し（左右）と上／下（上下）を選んで、パネルの内側に収めるようにした（`useTooltipFit.ts`、`liteTooltip.css`）。本体のツールチップと、縦型タブバーの横出しはそのまま。
- e2e に、ログイン済み本文の省略・リンクの色と下線・ツールチップの位置の確認を追加（35 件通過）。Windows 実機は未確認。
- 仮の設計（変更可）: AI CLI のカードどうしの間隔は 14px／URL 色は編集欄と同じ色を使う／ツールチップは見える範囲に収まらないときだけ折り返す。

### v2.7.64 feat(tiny): AI CLI の操作をリンク化し、ログ消去と見出しの折りたたみを追加

- 日付: 2026-12-20

- 「動作確認」を枠つきボタンから、ダウンロード／ログインと同じ枠なしの文字リンクに変更。実行中の「中止」も同じリンクに揃えた。
- 動作確認のログ（実行結果）が出ている間は、「動作確認」の代わりに「ログ消去」リンクを表示。押すと出力と実行状態を消し、「動作確認」に戻る。実行中は消せない（先に「中止」）。
- 「ローカルの AI CLI」の見出しを、本体の設定と同じ開閉できる見出し（▼/▶）にした。折りたたんでも状態確認と実行は裏で続き、開くと元の表示に戻る。「状態を調べ直す」は見出しの中にあっても開閉を起こさない。
- e2e に「ログ消去」と折りたたみの確認を追加（33 件通過）。Windows 実機は未確認。
- 仮の設計（変更可）: 折りたたみの状態は画面を離れると開いた状態に戻る（保存しない）／ログ消去は実行が終わったあとだけ。

### v2.7.63 feat(tiny): 一覧キャッシュの再作成ボタンと、作成中の進行度表示を追加（一覧は裏の Runspace で作る）

- 日付: 2026-12-19

- Think 一覧のリボンに「キャッシュを作り直す」ボタンを追加。キャッシュを捨てて全ファイルを読み直す（キャッシュが古い・壊れたと思うときの手当て）。「一覧を読み直す」は従来どおり差分だけを見る。完了すると「キャッシュを作り直しました（N 件）」を出す。
- キャッシュを作っている間の進行度を、一覧の上に「キャッシュを作成中… 1,234 / 5,000 件（25%）」と棒で表示。準備（ファイルを数える）→ 読み込み n/N → 保存の順。キャッシュが温まっていて読み直すファイルが無いときは何も出さない。
- 進行度を出せるよう、一覧の取得を UI スレッドから専用の裏 Runspace（`HostList.ps1`）へ移した。依頼 `listThinks` は裏で処理して後から返信し、進み具合は `listProgress` イベントで流す（25 件ごと）。依頼は順番どおり 1 件ずつ処理し、処理中にフォルダを切り替えたときは古い一覧を返さずエラーにする。裏の Runspace が使えないときは従来の同期処理へ切り替える。
- 読み込みに失敗したファイルは、古い内容を一覧に残さないようキャッシュから外すようにした。
- `LiteHost` の `listThinks(rebuild?)` と `onListProgress(handler)` を追加（webview2・mock・fs の各ホスト）。
- 確認: Linux の pwsh で 5000 件の一覧を使い、進行度の単調増加・同期版と同じ結果・再作成で全件を読み直すこと・2 件の依頼が順に返ること・フォルダ切替時のエラー・裏が使えないときの切替を確認。画面は e2e（32 件）で確認。Windows 実機（PowerShell 5.1）はまだ未確認。
- 仮の設計（変更可）: 準備中の表示は再作成のときだけ出す／進行度の更新は 25 件ごと・画面への反映は 80ms ごと／ボタンの位置と文言。

### v2.7.62 feat(tiny): AI CLI との連携を非同期の裏実行にし、CLI の呼び名とログイン判定を本体に合わせる

- 日付: 2026-12-19

- ホストに AI CLI の裏実行を追加（`HostCliJobs.ps1` / `HostCliWorker.ps1`）。RunspacePool で CLI プロセスを動かし、UI スレッドは待たない。依頼 `cliRun` はすぐ jobId を返し、出力は `cliOutput`、終了は `cliDone` のイベントで流す。`cliCancel` で孫プロセスごと止める（Windows は `taskkill /T`）。タイムアウト 10 分・出力 200 万字・同時 3 件の上限つき。
- ログイン確認を、推測のファイル有無から、本体と同じ「CLI の確認コマンド」（`claude auth status` / `codex login status` / `agy models` / `nlm login --check`）に変更。CLI ごとに並列で走らせ、できた順に画面へ反映する（遅い CLI を待たない）。結果は 60 秒だけホスト側で覚える。
- 訂正: Antigravity のコマンドは `agy`、Gemini Notebook は `nlm`（前版は `antigravity` と Gemini CLI を仮置きしていた）。ログイン URL は本体の値に揃えた。
- 安全面: 起動できるのはホストの表にある CLI だけ。プロンプトは引数でなく標準入力（UTF-8）で渡し、CLI は空の専用フォルダ（`cli-sandbox`）で動かす。引数は表の固定値のみ。
- 画面: AI CLI の各カードに「動作確認」（テスト送信）と「中止」、出力の逐次表示を追加。Antigravity の NDJSON は本体と同じ規則で最終応答だけを出す（`cliOutput.ts`、単体テスト付き）。
- `LiteHost` に `cliLoginCheck` / `cliRun` / `cliCancel` / `onCliEvent` を追加（webview2・mock・fs の各ホスト）。`cliStatus` は在/不在だけを速く返す形に変更。
- 検証: Linux の pwsh で偽 CLI を使い、並列確認・ストリーミング・日本語 stdin・中止・タイムアウト・拒否・同時上限を確認。e2e 30 件（AI CLI 5 件を追加）・単体 55 件 green。Windows 実機（`.cmd` 経由の起動、`taskkill /T`、実際の各 CLI）は未確認。

### v2.7.61 perf(tiny): Think 一覧をキャッシュ＋差分更新にして数千件でも速く開く

- 日付: 2026-12-19

- 一覧取得（listThinks）が、毎回 全 .md を開いて先頭を読んでいたのをやめた。「パス＋更新時刻＋サイズ」が前回と同じファイルは開かず、前回の先頭部分を使い回し、変わった/増えたファイルだけ読む（消えたものはキャッシュから外す）。
- 前回の結果はデータフォルダ（`listcache\<フォルダ別>.txt`）に保存し、次の起動でも使う。起動直後の一覧が主な効き先。保存形式は C# の JSON 部品に頼らない行テキスト（base64）。壊れていたら捨てて読み直す。
- 列挙は `DirectoryInfo.EnumerateFiles`（更新時刻とサイズが列挙結果に付く）にし、1件ずつの stat/open をなくした。
- 5000 件で元の実装と結果が完全一致することを Linux の pwsh で確認（初回=元と同等、2回目以降は約 1/4。ウイルス対策・同期フォルダ上の Windows ではさらに差が出る見込み）。
- `build-tiny` の BOM 検査を、起動スクリプト1本から全 `host/*.ps1` に広げた。
- changeable: 更新時刻とサイズが同じまま中身だけ変わったファイルは検出できない（全文検索の本文キャッシュと同じ割り切り）。

### v2.7.60 feat(tiny): 「Thinktank>AI CLI」を追加し、各 AI CLI の状態を出す

- 日付: 2026-12-17

- Thinktank パネルに「AI CLI」タブ（端末アイコン）を追加。Antigravity・Codex・Claude Code・Gemini の在/不在とログイン状態を本体の設定（`tt-settings-*`）と同じ見た目で並べる。
- 未インストールなら「ダウンロード」リンク、インストール済みなら「ログイン済み／未ログイン／不明」を出し、未ログイン・不明にはログイン手引きと「ログイン」リンクを出す（リンクは `openExternal`）。
- ホストに `cliStatus` 依頼を追加（`tiny/host/HostCli.ps1`）。CLI 本体は起動せず、PATH 上のコマンドの有無と既知の認証ファイルの有無だけで判断する。
- 表示名・ダウンロード/ログイン URL は `src/lite/components/.../aiCliDefs.ts`、コマンド名・認証ファイルの場所は `HostCli.ps1` で変更できる。確証の薄い既定値あり（Antigravity のコマンド名、各 CLI の認証ファイルの場所は実機で要確認）。
- `LiteHost` に `cliStatus()` を追加（webview2 / mock / fs の各ホストに実装）。typecheck・lint・e2e 全 25 件 green。

### v2.7.59 feat(tiny): 「Thinktank>フォルダ」を「Thinktank>設定」に変える

- 日付: 2026-12-17

- サブパネル名を「フォルダ」→「設定」に変更。縦型タブのアイコンもフォルダ（FolderOpen）から歯車（Settings）に変更。
- 旧「ThinkファイルFolder」画面を、本体の `ThinktankSettingsView` と同じ見た目（開閉できる節＋`tt-settings-*` のフィールド）に作り替え、「ThinkファイルFolder」を設定の一項目として配置。将来の設定項目もここに足す。
- `LiteFolderView.tsx` を `LiteSettingsView.tsx` に改名（本体の設定 CSS を流用。テーマ変数は `src/index.css` 経由で lite でも有効）。
- 内部の view キー（`'folder'`）とフォルダを開く／選ぶ／新規作成の機能は据え置き。typecheck・e2e 全 25 件 green。

### v2.7.58 refactor: C# 版 lite を廃し tiny に一本化する

- 日付: 2026-12-17

- lite の製品部分を削除: `lite/host/*.cs`（C# ホスト）・`ThinktankLite.ps1/.cmd`・`lite/README.md`・`scripts/build-lite.mjs`・npm の `lite:*` スクリプト・`ThinktankTiny.ps1` の `release-lite` フォールバック。
- lite の画面自動テスト `lite/e2e/` を `tiny/e2e/` へ移設（npm `tiny:test:e2e`）。Linux + Chromium で全 25 件 pass を確認。
- 追加: `tiny:dev`。tiny に `.gitattributes`（*.cmd を CRLF 固定、lite から継承）。
- 画面ソース（`src/lite`）と `vite.lite.config.ts` は履歴の都合でファイル名を据え置き、中身は tiny が使う。ソース実行時は `release-tiny/ThinktankTiny` を参照。
- 配布済み tiny はこの変更の影響を受けない（自己完結）。typecheck・`npm run tiny:build`・e2e すべて green。

### v2.7.57 fix(tiny): ステータスバーの製品名を「Thinktank Tiny」にする

- 日付: 2026-12-17

- 画面右下の表記が tiny でも「Thinktank Lite」のままだったのを修正。
- 画面は lite と共用なので文字列直書きは避け、製品名をホストの `hello` から受け取る形に変更。`HostHello.productName`（任意）を追加し、tiny のホストだけ "Thinktank Tiny" を名乗る。未設定なら "Thinktank Lite"（lite の C# ホストは変更不要）。

### v2.7.56 feat(tiny): 全文検索を同一プロセス内で非同期化し、本文キャッシュで差分更新する

- 日付: 2026-12-16

- 検索を裏の Runspace で実行し、完了を UI スレッドのタイマーで拾って応答。重い検索でも画面が固まらない（一覧・保存は従来どおり UI スレッド）。
- `Get-ThinkBodyMatchesCached` を追加。frontmatter を除いた小文字本文を更新時刻＋バイト数つきで覚え、変わっていないファイルは読み直さない。2回目以降が速い。消えたファイルのキャッシュは掃除。
- 依頼は FIFO で1件ずつ処理し、必ず元の id に応答（画面側の待ちを宙吊りにしない）。初期化・投入に失敗したら同期検索へフォールバック（最悪でも従来と同等）。
- 別プロセスのサーバーは立てない（起動を速くはせず、IPC と生死管理が増えるだけのため）。キャッシュ・結果は `[hashtable]::Synchronized` で裏スレッドと共有し、1件ずつ走らせて競合を避ける。
- pwsh で検証: キャッシュ版が Select-String 版と同じ結果になること、Runspace 経由の実行経路で結果が合うこと。WinForms タイマー→WebView2 応答は Windows で要確認。

### v2.7.55 feat(tiny): リリースビルド `npm run tiny:build` を追加

- 日付: 2026-12-16

- `scripts/build-tiny.mjs` と `npm run tiny:build` を追加。lite の `release-lite` と同じ方式で `release-tiny/ThinktankTiny/` を組み立てる（web は vite ビルド、host は BOM 付き ps1、lib は WebView2 SDK を nuget から取得）。
- 配布 cmd は必ず CRLF 化。`--zip` で `release-tiny/ThinktankTiny-<version>.zip`、`--no-sdk` で SDK 非同梱も可。
- host ps1 の UTF-8 BOM をビルド時に検査（無ければ失敗）。5.1 の CP932 誤読による起動失敗を二度と作り込まないため。
- `release-tiny/` を .gitignore に追加（release-lite と同じ扱い）。

### v2.7.54 fix(tiny): 言語モード警告の here-string を廃し、encoding に左右されない文字列配列にする

- 日付: 2026-12-16

- 起動時の `@" … "@`（here-string）を、普通の文字列配列 + `-join` に置き換え。
- here-string は BOM の有無など encoding が揺れると終端 `"@` の認識が壊れやすく、「終端記号 "@ がありません」を誘発する。BOM 付与（v2.7.53）に加え、構文自体を堅くする二重の対策。
- 当該メッセージは ASCII のみに変更し、万一の文字化けでも解析に影響しないようにした。

### v2.7.53 fix(tiny): ps1 を UTF-8 BOM 付きにして Windows PowerShell 5.1 の解析失敗を修正

- 日付: 2026-12-16

- tiny が 5.1 で「文字列に終端記号 "@ がありません」で起動できなかった不具合を修正。
- 原因: tiny の ps1 が BOM 無しだった。Windows PowerShell 5.1 は BOM 無しの .ps1 を UTF-8 ではなく ANSI（日本語環境では CP932）として読むため、UTF-8 の日本語が化け、here-string の終端が壊れていた（pwsh 7 は UTF-8 既定なので再現しなかった）。
- 対処: tiny/host の全 ps1（Window / Bridge / VaultFiles / VaultSearch / ThinktankTiny）を UTF-8 BOM 付きに統一。lite の ps1 と同じ。

### v2.7.52 fix(tiny): WebView2 DLL の MOTW（ダウンロード印）を念のため外す

- 日付: 2026-12-16

- Windows 診断で、zip 由来の MOTW が付いた WebView2 DLL を file ロードすると 0x80131515 になることを確認（FullLanguage なので SAC 全面封鎖ではない）。
- 本体はバイト書き写しで `%LOCALAPPDATA%` に写すため元から MOTW は付かないが、将来コピー方式に変えても安全なよう、写した後に `Unblock-File` を掛ける保険を追加。

### v2.7.51 fix(tiny): 制約言語モードで無言終了せず、必ず理由をログに残す

- 日付: 2026-12-16

- tiny が起動直後に黒画面だけ出して無言で消え、`last-error.txt` も残らない不具合を修正。
- 原因: Smart App Control / WDAC / AppLocker で PowerShell が ConstrainedLanguage のとき、`[IO.Path]::…` など .NET 呼び出しが try/catch に入る前に落ちていた（しかも隠しウィンドウで不可視）。
- 対処: .NET を一切呼ぶ前に cmdlet とプロパティ参照だけで言語モードを判定し、`boot.txt`（言語モード記録）と、FullLanguage でないときは `last-error.txt`（理由と対処）を必ず書いてから終了する。
- 重複していた `$dataDir` 定義と、到達不能になった旧・言語モードチェックを整理。

### v2.7.50 feat(tiny): lite2 を tiny に改名し、PowerShell だけで動く版の残り（ウィンドウ・橋渡し・ファイル）を書く

- 日付: 2026-12-16

- lite2 → tiny に改名。C# を一切コンパイルしないので、署名の無い DLL が無く SAC/WDAC に止められない。
- lite の C# ホストを PowerShell へ移植: Window.ps1（WebView2 ウィンドウ）・Bridge.ps1（依頼の受付）・VaultFiles.ps1（.md/.support.json の読み書き）。上書きは P/Invoke の代わりに [IO.File]::Replace。
- 画面と WebView2 DLL は当面 lite のビルド結果を共用。起動は host\ThinktankTiny.ps1（署名済み DLL を読むだけ）。
- データ層（判定・一覧・読み書き・ゴミ箱・退避・索引・検索）は pwsh で lite の C# と同じ結果になることを検証。ウィンドウ表示は Windows で要確認。

### v2.7.49 feat(lite2): PowerShell だけで動く版の全文検索を試作（Select-String で絞り込み）

- 日付: 2026-12-16

- lite2 は、署名の無い DLL を作らないので SAC を根本から避けられる案。まず全文検索の部品だけを作った。
- `lite2/host/VaultSearch.ps1`: lite の LiteBodySearch.cs と同じ結果（本文に各語があるか、frontmatter 除外、Ordinal・小文字化、安全な ID のみ）を返す。
- Select-String でどれかの語を含むファイルに絞り、その少数だけを読んで精査する二段構え。
- ウィンドウ・橋渡し・書き込みは未着手（Windows が要るため未検証）。

### v2.7.48 fix(lite): スマート アプリ コントロール／WDAC で起動できない（0x800711C7）のを直す

- 日付: 2026-12-16

- 起動時にコンパイルした DLL を、ファイルからではなくバイト列で読み込むようにした（署名の無い DLL のファイル読み込みがアプリ制御で止められるため）。
- バイト列で読んだ DLL は WebView2 の DLL を自力で見つけられないので、見つけ方を先に登録する入口 `LiteBoot.cs` を足した。
- README に、この挙動と、アプリ制御がコンパイル自体を止める環境では起動できないことを追記した。

### v2.7.47 docs: 本体を軽くする候補3点を docs/nextaction.md に記録

- 日付: 2026-12-15

- 索引の書き直しを Web 版を使う時だけにする案（今の動き・重い理由・確かめること）。
- 全文検索の本文を、起動時ではなく最初の検索時に読む案。
- Vault 全体への通知を、変わった Think だけへの通知に絞る案。

### v2.7.46 fix(lite): Google ドライブ上やダウンロードした zip から展開した配布フォルダで起動できない（0x80131515）のを直す

- 日付: 2026-12-15

- WebView2 SDK の DLL を、起動時に `%LOCALAPPDATA%\ThinktankLite\lib\<版>` へ中身だけ書き写し、そこから読むようにした。
- 中身が同じなら書き写さない（2回目以降の起動を遅くしない）。
- README に理由と置き場所を追記した。

### v2.7.45 feat(lite): 簡易版に Highlighter・色設定メモ・タグのメニューと操作・link タグの D&D・検索タグを取り入れる

- 日付: 2026-12-15

- 下の帯に Highlighter 欄を追加（本体と同じ書き方・オプション・Alt+X/H/W/S）。全文検索とタイトル絞り込みの語を足す。設定に残す。
- Vault の「ThinktankColorBinding」メモで、パネルとエディタの色を本体と同じ形式で上書きする。
- 右クリック・ダブルクリック・Shift+Alt+Enter を本体のキー表で振り分け、タグのメニュー・DeTag/ReTag・:ToTag/:FromTag・検索タグ・経路・見出しへの移動・`[kw:]` 検索を使えるようにした。
- Explorer のファイル・URL のドロップは本体の DDInsert（メニュー・Alt で link タグ）を使い、link ファイルを本体と同じ形式で作る。
- 新機能の画面テスト（`lite/e2e/cursor.spec.ts`）と、link ファイルを本体の VaultEngine で読む単体テストを追加。

### v2.7.44 refactor: エディタのアクションが読むアプリの部分を型で定め、簡易版からも登録できるよう分ける

- 日付: 2026-12-15

- アクションの登録関数が実行時に読む TTApplication の部分だけを型にした（`src/views/actions/actionHosts.ts`）。使わない引数は外した。
- Highlighter のヒット移動・URL/パスの D&D・DoOnCursorPos の振り分け・タグの種類の判別を、それぞれ別のファイルに分けた（動作は変えない）。
- 検索タグから URL を作る処理を `buildWebSearchTagUrl`（`src/utils/searchTagUrls.ts`）にまとめた。
- 簡易版は TTApplication に見せかけた値を渡すのをやめ、型付きの値で本体のアクションを登録する。

### v2.7.43 feat: ローカルの Think ファイルを閲覧・編集・全文検索できる Windows 用簡易版 Thinktank Lite を追加

- 日付: 2026-12-15

- PowerShell と WebView2（C# ホスト）で動く Windows 用簡易版 Thinktank Lite（`lite/host/`、`src/lite/`）を追加。
- Think 一覧・種別絞り込み・全文検索・Monaco エディタ（見出し折り畳み・リンクタグ・D&D・本体共通のキー割り当て）・Markdown 表示を備える。
- ローカル運用フォルダ（本体と同じ保存形式・競合検知）と `.md` フォルダの閲覧・編集、`vault_ver2/` バックアップの閲覧専用表示に対応。
- 配布ビルド（`npm run lite:build`、`scripts/build-lite.mjs`、`vite.lite.config.ts`）、単体・E2E テスト（`lite/e2e/`）、使い方（`lite/README.md`）を追加。

### v2.7.42 feat: Seeds・WorkingSetting・Harvest に背景絵を敷き、設定の GAS 欄を1節にまとめる

- 日付: 2026-12-14

- Seeds・WorkingSetting・Harvest に、種まき・水やり・収穫のサークル絵を濃さ20%で敷いた。直径はアプリの高さの 3/4、中心は各パネルの右から 1/3・縦は中央で全パネルそろえた。白地・濃い地のどちらの中身でも見え、操作は素通しする（`src/assets/panelBg/`、`src/index.css`）。
- Thinktank>設定の「リンクタイトル取得（GAS）」節を「GAS」に改め、その中に「リンクタイトル取得」「GOOGLE WORKSPACE連携」の2枠を置いた。
- ExApp にサブパネルへのフォーカス・部品間・設定セクション間の移動を加えた。
- Thinktank>設定>AIモデルから GNB の Notebook ID 欄・タイトル表示と Local 項を外した。
- `docs/status-action` の Status 表記を整理した（current・type・candidates・key 行の廃止、default 行を起動時の初期値に）。

### v2.7.41 docs: status-action 仕様の key 表記を整え、全体像と将来像の HTML 資料を追加

- 日付: 2026-12-13

- `docs/status-action/`（`04_Panel_Focused.md`〜`08_Panel_Harvest.md`）の説明文にあった `key:の意味` を `keyの意味` に改め、項目行（`key:`）と紛れないようにした。
- Thinktank の構成図・4つのパネル・AI の手順書と道具・今後の開発順序を1ページにまとめた説明資料 `docs/261212/全体像と将来像.html` を追加。
- あわせて直前の変更（Thinktank>設定の AIモデル・Default AI・モード切替の表記簡素化）を含む版を v2.7.41 とする。

### v2.7.40 feat: Working に「Skill設定」サブパネルを置き、TextEditor設定の「Skill」をそちらへ移す

- 日付: 2026-12-12

- Working の縦タブの Chat設定の下に「Skill設定」（Working>Skill設定）を加えた。中は「Skill」項（新規・SKILL.md の読み込み・書き出し）。
- TextEditor設定から「Skill」項を外した。
- サブパネルの切り替え・Status `WorkingSettingPanel.Mode.Name`（`Skillsetting`）・キー割り当て用の名前（`SkillConfig`）に加えた。
- 単体テスト・E2E・skillファイル仕様・方針 §11・`docs/status-action/01_Application.md` を更新。

### v2.7.39 feat: AI が MCP で Think を書き換える前に、書き換え前の版をスナップショットに残す

- 日付: 2026-12-12

- `thinktank_update_think` の書き換えの前に、種類を問わず版を残す（方針 D16）。AIChat・Skill・ハーネス・PC連携・きなこのどれでも同じ。
- ローカル運用モードは PC が保存の直前に、Firestore が正本のときは画面が Firestore へ反映する直前に、今の版を残す。
- タイトル行しかない Think は残さない。残せなくても書き換えは止めない。アプリが行う書き込み（project への追加・ページの写し）では残さない。
- 単体テストを追加。方針 §7・§12、全体像を更新。

### v2.7.38 feat: Gemini Notebook を操作する MCP の道具を加える（一覧・詳細・作成・ソースの追加・生成）

- 日付: 2026-12-11

- MCP の道具 `thinktank_notebook_list`・`_get`・`_create`・`_add_source`・`_generate`（`electron/notebook/`）。nlm を通して NotebookLM を操作する。削除・共有はしない。
- ソースの追加: 本文・Think・Drive の文書は制限しない。Web の URL は人が作った linkファイルの ID でだけ受け付ける（方針 D25）。
- Notebook を作ると、その linkファイル（`[gnb:ID]`）を作って project の # 対象 に加える。生成物の既定の言語は日本語（`NOTEBOOKLM_HL=ja`）。
- nlm は1回10〜20秒かかるため、Notebook の道具だけ MCP の中継を58秒待つ。単体テストを追加し、利用者の PC の nlm で作成から生成まで確かめた。

### v2.7.37 fix: Working への D&D のゴーストを破線にそろえ、Pane タイトルへの D&D は Replaced の色にする

- 日付: 2026-12-09
- デプロイ日: 2026-12-09（JST）
- デプロイ対象コミット: 3e2ccc3
- 公開先: [Firebase Hosting / thinktankweb-483408](https://thinktankweb-483408.web.app)
- デプロイ結果: 公開 URL の HTTP 200 と配信 JavaScript の SHA-256 がビルド成果物と一致することを確認。Windows 用 `Thinktank Setup 2.7.37.exe`（約100MB）を作成し、配布メタデータの SHA-512 と照合した。

- Pane の上に落として分割するとき（Divided）のゴーストを、実線から破線にした（色・太さは変えない）。
- Pane タイトルへの D&D（Think の置き換え・Pane の入れ替え）で Pane 全体に出すゴーストを、Divided の色から `DDGhost.Replaced.Theme.Color` の破線に変えた。
- E2E の期待値を更新。

### v2.7.36 feat: linkファイルのリンク先の Web ページを読む MCP の道具を加え、前に読んだときとの違いを返す

- 日付: 2026-12-09

- MCP の道具 `thinktank_web_read_page`: linkファイルの ID を渡すと、リンク先のページを Electron で取り、本文の文字（見出し・箇条・リンクの形を残す）を返す。
- 読めるのは人が作った linkファイルの http(s) のリンク先だけ。URL の直接指定と、AI が作った・リンク先を変えた linkファイルは受け付けない（Vault の内容を URL で外へ送らせないため）。
- 取った本文は linkファイルごとの「ページの写し」（memo）にアプリが保存し、前に読んだときから増えた行・消えた行を返す。定刻の実行（書き換え不可）でも更新を見分けられる。
- 単体テストを追加。方針（§10・§12）・全体像を更新。

### v2.7.35 feat: project をロードしていなくても「この Skill を実行」で Skill を実行できるようにする

- 日付: 2026-12-08

- Seeds で project をロードしていなければ、どの project にも属さずに Skill を実行する（project の材料は渡さず、作った Think はどの project にも加えない）。
- その記録は chat「Skillタイトル｜実行記録」に残す（どの project の # AIView にも載せない。2回目以降も同じ chat）。
- 単体テスト・E2E・仕様を更新。

### v2.7.34 feat: Working の Skill の Pane に「この Skill を実行」ボタンを加え、Seeds の project で今すぐ実行する

- 日付: 2026-12-08

- skillファイルを開いた Pane のリボンに「この Skill を実行」を出す。対象は Seeds でロードしている project で、確かめてから実行する。
- project 未ロード・Skill の編集未保存・PC版でない・実行中のときは押せず、理由を出す。終わったら記録の chat を開くかを聞く。
- 同じ project で同じ Skill を重ねて実行しない（定刻と手動の両方）。
- タグのコピー・本文への挿入の説明に `[skill:ID]` を加えた。単体テスト・E2E・仕様を更新。

### v2.7.33 feat: project の # setting に書いた定刻に、ハーネスを通さず Skill を実行する

- 日付: 2026-12-08

- `# setting` に「定刻: 毎日 08:00 [skill:ID]」と書くと、その時刻にこの project でその Skill を実行する（PC版、アプリを開いている間）。
- AI には Skill の手順と project の材料の一覧を渡す。新しい Think の作成だけを許し、既存の Think の書き換えは許さない。
- AI が作った Think を `# 対象` に加え、依頼と返答（失敗も）を `# AIView` の chat（projectタイトル｜Skillタイトル）に残す。
- `[skill:ID]` のある定刻の行はハーネスの起動に使わない。Skill ファイルを本文へドロップすると `[skill:ID]` が入る。
- 単体テストを追加。project ファイル仕様（§6.6.1）・方針（§10・§11）・Skill 仕様・全体像を更新。

### v2.7.32 feat: AI に渡す手順書の種別 skill を加え、SKILL.md を読み込み・書き出しできるようにする

- 日付: 2026-12-08

- Think の種別に `skill` を加えた（1行目タイトル、2行目から SKILL.md のまま。仕様は `docs/261207/skillファイル仕様.md`）。
- Working の TextEditor 設定に「Skill」項を加え、新規作成・SKILL.md の読み込み・SKILL.md への書き出しができる。
- 一覧のアイコン・種別の絞り込み・`[skill:ID]` の参照タグに対応した。新しい Skill はロード中の project には加えない。
- 方針に D21〜D24（4つの目標・作る順番・Notebook の扱い・skill 種別）と §10・§11 を追加。
- 書式の単体テストと、Skill を作って保存する E2E（`e2e/skill.spec.ts`）を追加。

### v2.7.31 feat: 版の比較・戻しを Working で開いたどのファイルでも使えるようにし、# 参照 を project の材料に含める

- 日付: 2026-12-07

- Working の Pane の「スナップショットを保存」「版の比較」を、AIWork 以外（memo・table・html など）でも出す。ローカル運用モードでも使える。
- table は比較で列ヘッダーを2行目に出し、戻すときは列ヘッダー（colheader）も戻す。保存していない編集があるときは戻さない。
- 版の処理を `src/services/thinkVersions.ts` に移した（`aiWorkVersions.ts` は元の名前で公開し続ける）。
- `# 参照` を project の材料に含め、AIView の要約の対象にも入れる。
- 版の比較と戻しの E2E（`e2e/versions.spec.ts`）と単体テストを追加。方針（D14・D20）と仕様を更新。

### v2.7.30 feat: スナップショットを版ごとに複数残し（上限つき）、project に # 参照 を加える

- 日付: 2026-12-07

- スナップショットの残し方を `shared/snapshotPolicy.ts` にまとめ、Firestore とローカル運用モードで揃えた（同じ内容は重ねない・1つの Think に20件まで・最古の1件は残す）。
- ローカル運用モードも版ごとに別ファイルで残す（`snapshots/<thinkid>/<日時>_<乱数>.json`、旧 `current.json` も読む）。各版に `snapshotId` を付けた。
- project ファイルに `# 参照` を追加。所属は1つだけ（`# 対象`）とし、ほかの project に所属する Think は所属を移さずに `# 参照` に載せる。
- Seeds へのドロップは、ほかの project に所属する Think を自動で `# 参照` へ入れる。Think一覧に `# 参照` も並べ、「除外」は両方から外す。
- 仕様（`docs/261030/projectファイル仕様.md` §3.1）と方針（`docs/261207/NoHarness開発方針.md` D18・D19）を更新。テストを追加。

### v2.7.29 fix: 初めての週次の見直しは、最も古いハーネス記録から7日以上たってから始める

- 日付: 2026-12-07

- 初めての週次の見直し（`maybeRunWeeklyReview`）は、ハーネスの最も古い記録（`firstActivityDate`）から7日以上たってから始めるように変更（使い始めの最初の project 直後に見直しの AI が動き出さないようにした）。
- `harnessReview.test.ts` に使い始めからの経過日数の境界テストを追加し、相談から project を作る E2E（`e2e/intake.spec.ts`）でも週次の改善が始まらないことを確認。
- `docs/261030/projectファイル仕様.md` の週次の見直しの起動条件を更新。

### v2.7.28 feat: linkタグを作るとき、# Link が同じ既存の linkファイルを必ず使う

- 日付: 2026-12-07

- 未読込の linkファイルは控え（linkTarget）で候補を絞って本文の # Link で確かめ、控えが古いものを取り違えないようにした。
- # Link を書き換えて保存したとき（画面・AI の更新とも）、控えも合わせて保存する。
- 同じリンク先が続けて来ても（GAS へのタイトル問い合わせの待ち中でも）、linkファイルは1件だけ作る。
- AI（MCP）の thinktank_create_think（category=links）も、同じ # Link があれば作らず既存を返す（reused: true）。
- リンク先の読み方と比べ方を shared/linkTarget.ts にまとめ、画面と AI で同じものを使う。テストを追加。

### v2.7.27 feat: AIセッションタグ [gemini:xxx] [claude:xxx] [chatgpt:xxx] [gnb:xxx] を追加

- 日付: 2026-12-07

- 値が名前なら Dictionary（ai_settings.<AI>.sessionid、GNB は notebookid）で ID を引き、そのセッション／Notebook を開く。ID の形式ならそのまま開く。URL・それ以外はトップページを開く。
- [gemini:>] [gnb:>] は効かない ?q= をやめ、質問をクリップボードに入れてからトップを開く（入力欄に Ctrl+V で貼り付ける）。
- 値が ThinkID でない [gnb:語] を、Web検索ではなく AIタグとして扱う。
- 解析と開き先の決定を src/utils/aiTag.ts に分け、仕様を docs/261207/AIセッションタグ仕様.md に書く。テストを追加。

### v2.7.26 feat: ハーネスでない project の AIChat から相談へ入れるようにし、相談の e2e と手順を整える

- 日付: 2026-12-06
- デプロイ日: 2026-12-06（JST）
- デプロイ対象コミット: 31ba9d0
- 公開先: [Firebase Hosting / thinktankweb-483408](https://thinktankweb-483408.web.app)
- デプロイ結果: 公開 URL の HTTP 200 と配信 JavaScript の SHA-256 がビルド成果物と一致することを確認。Windows 用 `Thinktank Setup 2.7.26.exe`（約100MB）を作成し、配布メタデータの SHA-512 と照合した。

- ハーネスでない project の AIChat に「AI と相談して、新しい project を作る」ボタンを出し、押すと project を外して相談にする。ハーネスの AIChat のリボンにも「新しい相談」を置く。
- e2e/intake.spec.ts を追加。ai:conversation を差し替え、相談 → 選択肢 → 案のカード → 作成 → 最初の実行までを確かめる。
- ハーネス動作チェック手順（小）を、projectファイルを開かずに相談から始める形に書き直す。
- project仕様書 §6.8 に相談への入口と確かめ方を追記し、計画書の状態を Phase 1・2・3 実装済みにする。

### v2.7.25 feat: 走り出した project の変更を、会話からの提案と承認で行う

- 日付: 2026-12-06

- ハーネスの AI が応答の JSON の projectEdits で、名前・やりたいこと・できあがりの目安・進め方・守ること・材料の追加と削除・定期実行の変更を提案する。本人の発言の引用が今回の発言に含まれるものだけを採る。
- AIChat に「project の変更の提案」を出し、承認するとアプリが projectファイルの該当する欄を書き換え、decision と chat に残す。
- 欄を書き換える関数を src/utils/projectEditFormat.ts に分け、承認・書き込みは harnessProjectEditApply.ts に置く（読み込みの循環を避けるため）。
- project仕様書に §6.9 を追加し、計画書の状態を更新。テストを追加。

### v2.7.24 feat: project が無い AIChat を「相談」にし、案のカードから project を作って始める

- 日付: 2026-12-06

- project をロードしていない Thinktank / Seeds の AIChat に相談の画面（IntakeChatPanel）を出す。聞き取りの選択肢はボタンで答えられる。
- AI の案をカードで見せる（名前・やりたいこと・できあがりの目安・守ること・材料・定期実行・最初に頼むこと）。外した項目も知らせる。
- 「この内容で始める」で project を作ってロードし、最初の依頼でハーネスを始める。リボンの「相談をやめる」で相談をやり直せる。
- project仕様書に §6.8（相談から project を作る）を追加し、画面のテストを追加。

### v2.7.23 feat: 相談から project を作るエンジンを追加（聞き取り・案の確認・project の作成）

- 日付: 2026-12-06

- 相談の1往復（harnessIntake）: AI が聞き取り役になり、応答の JSON で聞きたいこと（intake）と project の案（projectDraft）を返す。会話は「新しい相談｜chat」に残し、案は chat の metadata に置く。
- 案の確認と作成（harnessIntakeCreate）: 無い材料・使えない種別・読めない定刻・候補に無い見通しを外し、root の下に projectファイルを作って # 規約・# 条件・# 対象・# setting へ書き分ける。相談の chat をその project の chat として引き継ぐ。
- MCP の RecordingMcpHost に allowCreate: false を足し、相談中は既存 Think の更新も新規作成も拒否する（読むだけ）。
- 計画書（docs/261206/相談からproject作成_計画.md）とテストを追加。

### v2.7.22 feat: AI が html の Think を作れるようにし、ハーネスに # 対象 の書き換えを許す

- 日付: 2026-12-06

- MCP の thinktank_create_think で category: html を受け付ける（これまでは memo になっていた）。project の # 対象 に [html:ID] で載る。
- ハーネスの書き込み許可（writableIds）に、# 対象 に直接載った Think のうち project・chat 以外を加える。依頼文の対象一覧で「（書き換え可）」と示し、書き換え前にスナップショットを残す。
- チーム実行の担当は従来どおり書き換え不可。画面で未保存の編集中の Think も従来どおり保護する。
- project仕様書 §6 を更新し、テストを追加。

### v2.7.21 feat: AIView の要約も # setting の AI を使い、スクロールバーの背景をパネルに揃える

- 日付: 2026-12-06

- 現状要約・進捗要約・実績要約の AI CLI とモデルを、ハーネスと同じく `# setting` の「AI:」「モデル:」→ パネルの Default AI の順に決める（これまでは PC 側の既定の AI CLI だった）。GNB・Local のときは従来どおり PC 側の既定に任せる。
- 決め方を `resolveProjectAi`（harnessRoles）にまとめ、ハーネスの実行と要約で共用する。
- 全パネルのスクロールバーの溝と角を透明にし、背景をパネルの背景色に揃える。
- project仕様書 §5 に要約の AI の決め方を追記し、ハーネス動作チェック手順（小）（docs/261206）を追加。

### v2.7.20 feat: AIChatのハーネス表示を専用部品に分け、CLI実行とMarkdown表示を調整

- 日付: 2026-12-06

- ハーネスのAIラベル・チャットメッセージを専用コンポーネント(HarnessAiLabel / HarnessChatMessage)に分離し、AiChatPanelのスタイルを追加。
- AI CLIのコマンド生成・実行処理(cliCommand / cliExecution)と、ハーネス実行(harnessRun / harnessLoop)を調整。
- TextEditorMedia・markdownSanitize・AbstractViewを修正し、関連テストを追加。
- project仕様書を更新し、ハーネス動作チェック手順(docs/261205)を追加。

### v2.7.19 feat: Panel の AIChat の入力欄を Pane と同じにし、送信ボタンを廃止

- 日付: 2026-12-05

- AIChat のメッセージ入力欄を共通の部品（ChatComposer）にまとめ、Panel の AIChat（AIハーネス）と Pane の AIChat で同じ入力欄を使う。
- Enter で送信、Shift+Enter で改行（日本語入力の変換中の Enter では送らない）。Panel で使っていた Ctrl+Enter での送信はやめた。
- 送信ボタンは Panel・Pane とも廃止。入力欄は1行から始まって行数に合わせて伸び、欄の最下行に状態を出す（Panel は待機中にその Panel の AI、作業中は「AI が作業中です…」。Pane は従来どおり中断の操作・待機の文言・AI 種別）。

### v2.7.18 feat: # 現在の状況 を # status に戻し、# 見通し の候補を入力ガイドで示す

- 日付: 2026-12-05

- ハーネスの項目 `# 現在の状況` を `# status` に戻した。`# 現在の状況` と書かれたファイルも読み、書き込むときに `# status` へ直す。画面の表示は「現在地（status）」。
- 新規作成する projectファイルの `# 見通し` に、6候補（ビジョン／エリア／テーマ／タスク／アクション／未設定）を並べた入力ガイドを入れる。書き換えるまでは「未設定」として読む。
- 位置づけのスライドで AIWork ファイルを「AIWorkファイル: 名前」と書き、項目の表を並べ替えできる Excel（docs/261205/ハーネスの項目一覧.xlsx）でも渡す。
- projectファイル仕様 §1・§2・§6・§7 を更新。

### v2.7.17 feat: projectファイルの2行目を「=」30個にし、# ノートブック名 を廃止する

- 日付: 2026-12-05

- 新規作成する projectファイルの2行目を `=` 30個にした（Linkファイルと同じ）。`=` 1個の既存ファイルもそのまま読む。
- `# ノートブック名` を廃止し、新規作成時に書かないようにした。既存ファイルに残る見出しは読まず、消しもしない。
- projectファイル仕様 §1・§7 を更新。

### v2.7.16 feat: ハーネスの見出しを # 現在の状況・# role・# setting に改名し、受け取りの形と選択肢のボタンを加える

- 日付: 2026-12-05

- 見出しを改名: `# status` → `# 現在の状況`、`# 役割` → `# role`、`# 設定` → `# setting`。旧名も同じ項目として読み、AIWork の参照を書き込むときに新名へ直す。役割の AIWork のタイトル「役割 | 名前」は変えない。
- 受け取りの形: AIChat の返答を、アプリが「【結論】【成果物】【判断してほしいこと】【次の行動】」の4項目に整え、AI の返答はその後ろに「詳細」として添える。AI には harness の JSON に conclusion・question・choices・next を課題の言葉で書かせる。
- 成果物は必ず `# 対象` に: 既定の規約に「成果物は Think として残す」を加え、実行で作られた Think（AIWork・chat・project 以外）をアプリが `# 対象` に載せる。
- 選択肢: 判断してほしいことに選択肢があれば、AIChat の最後の返答の下にボタンを出し、押すとその答えを送る。完了の確認では「完了にする」を足し、押すと AI を呼ばずに状態を「完了」にする。
- AIView サブパネル: ハーネスの project では `# 現在の状況` を既定で表示し、要約へ切り替えられる。
- projectファイル仕様 §6・§6.7・§7、ハーネス計画書、位置づけのスライドを更新。

### v2.7.15 feat: ハーネスの INBOX を廃止し、# AI議論 を # AIView に改名、# 条件 から # 設定 を分ける

- 日付: 2026-12-05

- projectファイルの `# AI議論` を `# AIView` に改名。旧名も読み、chat を書き足すときに新名へ直す。
- AI CLI・モデル・定刻を `# 条件` から新しい `# 設定` に分けた。`# 設定` が無い旧形式の projectファイルと役割は `# 条件` の設定を読む。`# 条件` は AI に渡す前提だけにした。
- INBOX（書き手がいなかった AIWork）を廃止。root に作らず、INDEX・点検・文脈から外した。既存の `# INBOX` は読まず、消しもしない。
- projectファイル仕様 §6・§7、ハーネス計画書を更新。

### v2.7.14 test: Electron 版の画面を操作する自動テスト（E2E）を加え、CI で毎回動かす

- 日付: 2026-11-30

- e2e/: Electron 版をローカル運用モードで画面なし起動し、一覧の表示・ダブルクリックで開く・D&D で Pane を追加・Pane の入れ替え・編集の保存（.md に書かれること）を確かめる。`npm run build` のあと `npm run test:e2e`。
- テストの設定とデータは一時フォルダに置く。main.cjs に環境変数 TT_USER_DATA_DIR（設定の置き場所の変更）を加え、普段使いの %APPDATA%\thinktank に触れないようにした。
- CI に「E2E (Electron)」の段を加えた。Pane の入れ替え処理をわざと壊すと、そのテストが失敗することを確認した。
- @playwright/test 1.65.1 を開発用に加えた。claude.md に「テスト」の節を加えた。

### v2.7.13 chore: 版の記録をビルド時に自動で埋め、記録だけのコミットをなくす

- 日付: 2026-11-30

- 画面に出す版・コミット番号・日時・メッセージを、ビルドの時点で package.json と git から自動で埋め込む（scripts/buildInfo.mjs）。コミットしていない変更を含むビルドはコミット番号に + が付く。
- copyright.txt は名前と権利者だけにした。版は package.json だけで管理し、`npm version patch --no-git-tag-version` で上げる。
- git-update スキルを「版を上げる → CHANGELOG に追記 → 変更と一緒に1回コミット」の手順にし、ファイル名を SKILL.md にした（クラウドのセッションでも読み込まれる）。
- claude.md に「版の管理」の節を加えた。

### v2.7.12 docs: claude.md にファイルの大きさの決まり（500行を超えたら分ける）を加える

- 日付: 2026-11-30
- コミット番号: be05e35

- claude.md に「ファイルの大きさ」の節を加えた。1ファイルが500行を超えたら役割ごとに分け、新しい機能は既存の大きなファイルに足さず新しいファイルに置く。
- 分けるときは動作・公開名・呼び出し側を変えず、機能の修正と同じコミットにしない。いま500行を超えているファイルは、大きく手を入れるときに分割を検討する。

### v2.7.11 test: Windows の改行（CRLF）でも status-action の読み込みテストが通るようにする

- 日付: 2026-11-30
- コミット番号: 6cf5b0a

- Windows では docs/status-action/*.md が CRLF で取り出され、v2.7.10 の記録にある statusActionBinding のテスト1件が失敗していた。行の分割を \r?\n にして直した。
- アプリの読み込み（Status の初期値・Action の説明）は元から CRLF に対応しており、動作は変わらない。CRLF に変えた状態でテストが通ることを確認した。

### v2.7.10 feat: ショートカットをKeyFocusの3条件で判定し、見出しの段階的展開を兄弟まで広げる

- 日付: 2026-11-29
- コミット番号: 136828b
- デプロイ日: 2026-11-29（JST）
- デプロイ対象コミット: 49c033c（更新記録を含む）
- 公開先: [Firebase Hosting / thinktankweb-483408](https://thinktankweb-483408.web.app)
- デプロイ結果: 公開 URL の HTTP 200 と配信 JavaScript の SHA-256 がビルド成果物と一致することを確認。Windows 用 `Thinktank Setup 2.7.10.exe`（約100MB）を作成した。

- ショートカット: DefaultShortcut.md を6列（kfpanel・kfsubpanel・kfuicomp・key・action・description）にし、Thinktank.KeyFocused.* の3条件で割り当てを判定する。モード条件は key の先頭に [ExApp] などで書く。旧5列のメモも読み込める。
- 見出し: TextEditor.CurrentFolding.Heading:OpenStepwise は、配下がすべて開いていれば兄弟を開き、次に兄弟の子孫を最上位レベルから1段ずつ開く（frontmatter は除く）。
- DefaultShortcut.md の長い説明を簡潔にし、[ExApp] N/P の上下が逆だった説明を直した。
- 型チェック成功。ビュー系テストは136件中135件成功（statusActionBinding の1件は 20_Others.md の改行コード CRLF による既存の失敗）。

### v2.7.9 refactor: 大きなファイルの分割（第1〜3弾）とCI・テストの復旧

- 日付: 2026-11-29
- コミット番号: 4966093（16ebffc〜4966093）

- CI: package-lock.json を package.json と揃え、9/17 以降止まっていた CI（型チェック・lint・テスト・ビルド）を復旧した。テストは CPU の半分で並列に動かす（約90秒→約47秒）。
- 不具合: ローカル運用で同じ Think を同じミリ秒に続けて削除すると、trash/ の前の退避を上書きしていたのを直した。
- 更新履歴を README.md から CHANGELOG.md へ移し、PCごとの許可設定（settings.local.json）を追跡対象から外した。
- 分割（動作は変えていない）: TTFocusedPanelActions・textEditorCursorContentActions・main.cjs（electron/ipc/）・WorkingPanel・aiCliRunner（electron/aiCli/）・mcpProtocol（shared/mcp/）・vaultEngine（electron/vault/）・FirestoreStorageBackend・TTVault を役割ごとのファイルに分け、Status・Action の仕様書を docs/status-action/ の領域ごとのファイルにした。
- 作業中の KeyFocus（Thinktank.KeyFocused.* の Status。未完成）を含む。テスト163ファイル・1062件成功。

### v2.7.8 feat: ハーネス実行時間計測とAIChat参照開閉・検索条件欄へのThink D&D・ExMode短縮表記の廃止

- 日付: 2026-11-28
- コミット番号: 33a24ed

ハーネスループの各段階（開始・記録準備・版の確認・文脈組み立て・AI依頼・検証・追記依頼・担当分担・終了）の実時間と、PC側の AI CLI 実行内訳（CLI検出・実行枠待ち・起動準備・CLI実行・MCPツールごとの回数/失敗数/累計・最長時間）を計測し、project ごとに保持するようにした。AIChat サブパネルの「直近の実行時間」で内訳を確認して JSON で保存でき、`npm run perf:harness` で集計・複数ファイルの差分比較ができる。AIChat の会話・現在地・日次一覧・共有ボード・改善提案に含まれる `[aiwork:ID]` などの参照タグをクリックすると、まだ一覧に載っていない Think でもストレージから1件読み込んで Working に開く（`TTVault.GetOrLoadThink`）。Think一覧の行を検索条件欄（タイトル・作成日・更新日・コンテンツ検索）へ D&D すると、入る値のゴーストを出したうえで対応する条件を反映し、タイトル・コンテンツ検索はその場で検索を確定する（更新日フィルタの判定もローカル日付に修正）。あわせて `ExMode:ExApp`・`ExMode:ExOpt`・`ExMode:None` の短縮表記を廃止して `Application.Status.ExMode:*` に統一し、`Thinktank_Status-Action-Binding.md` に `Thinktank.KeyFocused.*` の Status 仕様を追記した。型チェック成功、全テスト159ファイル・1050件成功。

### v2.7.7 feat: AIハーネスの定刻起動とGoogle Workspace連携（GAS）を追加する

- 日付: 2026-11-24
- コミット番号: fab7449

projectファイルの `# 条件` に `定刻: 毎日 08:00` などと書くと、PC版が未着手・待機のハーネス project を自動で起動する（過ぎた定刻は当日中に最新の1件だけ実行。書式の誤りは点検で知らせる）。使う AI CLI とモデルはパネルの Default AI で決め、`# 条件` の `AI:`・`モデル:` があれば優先する。利用者自身の GAS を通して、Gmail・カレンダー・ToDo の読み取りと Google ドライブの読み書きを行う MCP ツール7種と設定欄を加えた（手順は docs/261123/GAS_GoogleWorkspace連携.md）。設定の「最新モデルを取得」は API キーなしで各 CLI から候補を集める。新規 project のテンプレートに入力ガイド・`# 規約`・`# ノートブック名` を置き、目的別プロンプトの見出しをやめた。親の下に出る子 project を一覧のルートに重ねて出さない。エディタのフォーカスの記録がずれて文字入力が捨てられる不具合を直した。型チェック成功、テスト1018件中1014件成功・4件失敗（AiChatPanel 1件・AbstractView 2件・mcpServer 1件。いずれも今回の変更前の引数・テンプレート・ツール一覧を期待している）。実際の GAS・AI CLI での動作は未確認。

### v2.7.6 feat: AIハーネスの週次の改善を追加し、役割を AIWork にする（Phase 5）

- 日付: 2026-11-23
- コミット番号: f294fe0
- デプロイ日: 2026-11-23（JST）
- デプロイ対象コミット: 439ccc3（更新記録を含む）
- 公開先: [Firebase Hosting / thinktankweb-483408](https://thinktankweb-483408.web.app)
- デプロイ結果: 公開 URL の HTTP 200 と配信 JavaScript の SHA-256 がビルド成果物と一致することを確認。Windows 用 `Thinktank Setup 2.7.6.exe` を作成し、配布メタデータの SHA-512 と照合した。exe はウイルス対策などが展開中の Electron を掴んで名前の付け替えが失敗したため、`--config.electronDist=node_modules/electron/dist`（同じ 42.10.1）で作った。

記事「自分の代わりに動くAgentへ」のハーネスを取り入れる計画（docs/261122/AIハーネス実装計画.md）の Phase 0〜5 を実装した（89d385b〜f294fe0）。projectファイルに `# 規約` と log・status・decision・board・PROFILE・INDEX・INBOX・projects・styles・knowledge・doctor・役割 の項目を置き、AIView ファイルを AIWork と呼ぶ（新しいタグは `[aiwork:ID]`、`[aiview:ID]` も読む）。状態を「進行中」にして保存するか、AIChat サブパネルで発言すると AI CLI がループで作業し、判断が要ると「待機」にして chat で聞く。書き込みは log・status・decision に限り、記録が無ければ一度だけ追加で依頼する。「今後は」の訂正と週次の改善案は承認制で PROFILE・styles・knowledge・規約へ書き、INDEX はアプリが作る。点検（doctor）は7日ごとに参照・字数・鮮度・原本・INDEX・ログインを調べる。まとめ役は担当（「役割 | 名前」の AIWork）に分担を任せ、報告を共有ボードで検証する。AIWork の書き換え前には自動でスナップショットを残し、版の比較で戻せる。あわせて、AI CLI が応答なしで失敗したときの説明（未ログイン・使えないモデル）と、ThinkファイルのD&Dで新しいPaneが開かない不具合を直した。テスト992件成功・型チェック成功（実際の AI CLI での受け入れ試験は未実施）。

### v2.7.5 feat: Firestoreの手動スナップショットを複数世代保存する

- 日付: 2026-11-22
- コミット番号: d6ef7b6
- デプロイ日: 2026-11-22（JST）
- デプロイ対象コミット: ea9863d（更新記録を含む）
- 公開先: [Firebase Hosting / thinktankweb-483408](https://thinktankweb-483408.web.app)
- デプロイ結果: 公開 URL の HTTP 200 と配信 JavaScript の SHA-256 がビルド成果物と一致することを確認。Windows 用 `Thinktank Setup 2.7.5.exe` を作成し、配布メタデータの SHA-512 と照合した。

Firestore モードでは Working のカメラボタンを押すたびに、保存済みの Think を新しいスナップショットとして追加できる。同じ Think の過去の世代と旧形式で保存したスナップショットも履歴に残り、差分表示では直近の保存分を使う。PC 版には、指定フォルダーの Think を Firestore に上書きコピーする機能も含めた。HTTP 経由の MCP は localhost で待ち受ける。旧リンクタグ `[path:ID]` と `[links:ID]` の読み取り互換を終了した。

### v2.7.4 fix: GPhotoのlinkファイルのタイトルとCaptionを撮影日「yyyy年MM月dd日撮影」にする

- 日付: 2026-11-20
- コミット番号: c281902

GPhoto の linkファイルの Caption を、1行目のタイトルと同じ「yyyy年MM月dd日撮影」にした（旧: yyyy-MM-dd(撮影場所)）。ブラウザからのドラッグの HTML は <a> のテキストを優先していたため、サムネイルに日付以外の文字が入る・日付の説明が子要素に付く場合に撮影日を取れなかった。GPhoto では HTML 全体の aria-label・title・alt から撮影日の入った説明を探すようにし、「5 Mar 2024」形式も読み、ありえない月日は採用しない。linkファイル仕様と AI CLI 向けの links 書式説明も更新。linkFormat・WorkingMenuRibbon のテスト53件成功、型検査成功（実際の Googleフォトからのドラッグは未確認）。

### v2.7.3 feat: Pane入れ替えD&D・ProjectのTree表示・字下げ色・linkファイルのリンク先表示

- 日付: 2026-11-15
- コミット番号: db86de6
- デプロイ日: 2026-11-15（JST）
- デプロイ対象コミット: 0470cfa（更新記録を含む）
- 公開先: [Firebase Hosting / thinktankweb-483408](https://thinktankweb-483408.web.app)
- デプロイ結果: 成功。公開URLのHTTP 200と、配信JavaScriptが公開用ビルドと一致することを確認。PC版インストーラー `release/Thinktank Setup 2.7.3.exe` も作成。

WorkingPanel で Pane タイトルを別の Pane タイトルへ D&D すると、表示位置の選択ではなく両 Pane の内容を入れ替えるようにした。タイトルへの D&D（他パネルの DataGrid からの Think・リンクを含む）では、ゴーストを対象 Pane 全体に出す。ToolBar.HighlighterMode.Text:AddSelected 実行時は ToolBar を Highlighter 表示に切り替え、フォーカスは選択元に残す。dir/file タグの後ろの「Folder:」「File:」を省き（Caption には判定用に残す）、GPhoto の linkファイルのタイトルを「yyyy年MM月dd日撮影」にした。TextEditor に行頭の TAB の数ごとの文字色（TextEditor.Indent.Style1..6、設定「字下げ色」。既定は色なし、Bullet/Comment 行には付けない）を追加。Think一覧は種別が Project だけのとき、各 Project の下に本文で含む Project を字下げして Tree 表示し（開閉・←/→、同じ Project が複数行に出てもカーソルは行で決める CurrentItemRow を追加）、linkファイルは表示モードを TextEditor/Markdown/リンク先表示の3つにして、リンク先表示では # Link の https ページを Pane 内に埋め込む（GDrive/Docs は /preview に変換、PC版は CSP に frame-src https: を足し、埋め込んだページの応答から X-Frame-Options と frame-ancestors を外す）。既定ショートカットの AddSelected を Alt+H に変更。型検査成功、全テスト920件成功（画面での手動確認は未実施）。

### v2.7.2 feat: きなこ連携トークン中継（専用アカウントのIDトークンをDrive経由で受け渡し）・Firestoreルールのきなこ例外

- 日付: 2026-11-12
- コミット番号: 5170b5f
- デプロイ日: 2026-11-12（JST）
- デプロイ対象コミット: 05b9024（更新記録を含む）
- 公開先: [Firebase Hosting / thinktankweb-483408](https://thinktankweb-483408.web.app)
- デプロイ結果: 成功。公開URLのHTTP 200と、配信JavaScriptが公開用ビルドと一致することを確認。

外部 AI エージェント（きなこ）が専用 Firebase ユーザーとして Firestore に接続するための認証基盤を追加した。PC版がきなこ専用アカウントでサインインし（legacy v3 の verifyPassword。パスワードは保存せず、残すのはリフレッシュトークンだけ）、有効期限1時間の ID トークンを Google Drive の `Thinktank/kinako-relay/token-<deviceId>.json` へ一時ファイル＋リネームで書き出す。書き出しは Firestore モードかつ PC連携 ON の間だけで、60秒ごとに期限を確認して更新し、PC連携 OFF・切断でファイルを削除する。設定に「きなこ連携（認証）」（接続・切断・有効期限表示）を追加。firestore.rules は、きなこ専用 uid に所有者ツリー配下の relayRequests（chunks 含む）と thinks（snapshots 含む）だけを許可する例外を追加し、Rules test API で325件の評価を確認のうえデプロイ済み。あわせて Shift+LEFT1 で FocusedPane メニューを開く既定ショートカットを追加。型検査成功、全テスト910件成功（Electron を起動しての接続・Drive 書き出しの手動確認は未実施）。

### v2.6.17 feat: FocusedPaneメニュー（Shift+F10）・Paneの参照タグコピー・同種ファイルの新規作成

- 日付: 2026-11-08
- コミット番号: 5203ad4
- デプロイ日: 2026-11-08（JST）
- デプロイ対象コミット: 57e81df（更新記録を含む）
- 公開先: [Firebase Hosting / thinktankweb-483408](https://thinktankweb-483408.web.app)
- デプロイ結果: 成功。公開URLのHTTP 200と、配信JavaScriptが公開用ビルドと一致することを確認。

WorkingPanel.FocusedPane.ShowMenu を追加し、DefaultMenu.md の FocusedPane メニューをTextEditorではキャレット直下に表示するようにした（Workingフォーカス中のShift+F10）。WorkingPanel.FocusedPane.PaneNumber:Copy でPaneのThinkファイルの参照タグ（linkファイルはCaption付きLinkタグ、他は [memo:ID]）をクリップボードへコピー、WorkingPanel.FocusedPane.FileHistory:AddNew で表示中と同じ種別のファイルを新規作成して同じPaneに開けるようにした。メニュー部品に表示位置の座標指定を追加し、Thinkドロップのタグ生成を共通化。型検査成功、関連テスト338件成功（メニューの画面表示は未ログインのため未確認）。

### v2.6.16 feat: Ctrl+Eで隠れた文書末の見出しを展開、Splitter追従改善、最初/最後のPane移動、強調設定

- 日付: 2026-11-08
- コミット番号: a18b06e
- デプロイ日: 2026-11-08（JST）
- デプロイ対象コミット: 2a1303a（更新記録を含む）
- 公開先: [Firebase Hosting / thinktankweb-483408](https://thinktankweb-483408.web.app)
- デプロイ結果: 成功。公開URLのHTTP 200と、配信JavaScriptが公開用ビルドと一致することを確認。

Ctrl+E（CursorPos:LineEnd+）で文書末へ移動するとき、文書末が折畳で隠れていれば文書末を含む見出し（祖先を含む）をすべて開くようにした。WorkingのSplitterは移動量を最新の比率に足し込み、Splitter幅を除いた長さで計算してカーソルに追従させた（両側の内部比率は維持）。WorkingPanel.FocusedPane.PaneNumber:First / Last を追加し、ExApp（Shift+P / Shift+N）とWorkingフォーカス中（Alt+PageUp/PageDown、Shift+Alt+PageUp/PageDown）のショートカットを登録。Working>TextEditor設定の表示設定の下に「強調」欄を追加し、太字・下線・打消・斜体の B/I/U/S・文字色・背景色を設定できるようにした。型検査成功、関連テスト成功。強調欄はブラウザ版で表示と切替を確認（Ctrl+EとSplitterは未ログインのため画面では未確認）。

### v2.6.15 feat: カーソル位置のURL・パスのタグ化とLinkタグのリンク先への置換

- 日付: 2026-11-08
- コミット番号: 4729467
- デプロイ日: 2026-11-08（JST）
- デプロイ対象コミット: 6a57b12（更新記録を含む）
- 公開先: [Firebase Hosting / thinktankweb-483408](https://thinktankweb-483408.web.app)
- デプロイ結果: 成功。公開URLのHTTP 200と、配信JavaScriptが公開用ビルドと一致することを確認。

DoOnCursorPos:Url:ToTag / File:ToTag を追加し、カーソル位置のURL・ファイルパスのlinkファイルを用意（同じリンク先は再利用、GDrive・GMailはGASで名前・件名を取得）して Caption 付きの参照タグに置き換えるようにした。DoOnCursorPos:Link:FromTag を追加し、Linkタグ（直後のCaptionを含む）をリンク先のURL・引用符付きパスに戻せるようにした。PC版ではフォルダ判定用IPC（system:isDirectory）で [file:ID] / [dir:ID] を区別する。DefaultMenu.md の Url / File / Link メニューに項目を追加し、Status-Action-Binding.md に実装内容を記載。型検査成功、関連テスト333件成功（アプリ上での操作は未確認）。

### v2.6.14 feat: linkファイルのCaption・GAS経由のタイトル取得と同一リンク再利用、起動高速化と不要コード整理

- 日付: 2026-11-08
- コミット番号: 56ec6eb
- デプロイ日: 2026-11-08（JST）
- デプロイ対象コミット: f23a01e（更新記録を含む）
- 公開先: [Firebase Hosting / thinktankweb-483408](https://thinktankweb-483408.web.app)
- デプロイ結果: 成功。公開URLのHTTP 200と、配信JavaScriptが公開用ビルドと一致することを確認。

linkファイルに # Caption 項を追加し、作成時にGDriveのファイル名・GMailの件名・Googleフォトの撮影日（yyyy-MM-dd）・File:/Folder:+名前・ページタイトル（不明ならAffiliation）を設定。gmail/gdrive/link/file/dir タグの後ろにCaptionを挿入し、パスのタグを [file:ID]/[dir:ID] に分割（[path:ID] は読み取り互換）。同じリンク先のlinkファイルがあれば再利用し、2行目は = 30個とした。利用者自身のGoogle Apps Script（scripts/gas/linkTitle.gs、docs/261108/GASリンクタイトル取得.md）にGDrive名・GMail件名を問い合わせる設定画面と処理を追加（新形式のGMail URLの復元を含む）。あわせてThink一覧の前回キャッシュ表示、エディタの遅延読込、画面用ライブラリのdevDependencies移動、廃止済みのDrive正本・ローカル中継・ChatApiService等の削除を含む。型検査成功、全738テスト成功。設定画面はブラウザ版で表示と入力チェックを確認（GASへの実際の問い合わせは未確認）。

### v2.6.13 perf: 起動時の白フラッシュ抑制・検索ウォームアップ遅延とエディタ装飾の最適化

- 日付: 2026-11-06
- コミット番号: 7590c3c

アプリ起動時にウィンドウ背景色を統一して白画面フラッシュを抑制し、初期表示と競合しないよう全文検索のウォームアップ処理を遅延実行するように改善。TextEditorの正規表現キャッシュと装飾処理を最適化し、起動・処理時間計測ログ（perfLog）を導入。

### v2.6.12 chore: PC版インストーラーを2.6.12で作り直し、導入手順を記す

- 日付: 2026-11-03
- コミット番号: b174116
- デプロイ日: 2026-11-03（JST）
- デプロイ対象コミット: 56abe01（更新記録を含む）
- 公開先: [Firebase Hosting / thinktankweb-483408](https://thinktankweb-483408.web.app)
- デプロイ結果: 成功。公開URLのHTTP 200と、配信JavaScriptが公開用ビルドと一致することを確認。

ローカル運用モードを含むPC版のインストーラー `release/Thinktank Setup 2.6.12.exe` を作り直した。exe にテストファイルを含めないようにし、起動時の自己診断（`TT_SELFTEST=1`）に運用モードを出すようにした。README に PC版の作成と導入（ローカル運用モードへの切り替え、設定の保存先）を記した。作ったexeをローカル運用モードで起動し、`app://` から画面が出て ThinkファイルFolder（thinks/・snapshots/・trash/・system/）が作られることを確認。
### v2.6.11 feat: PC版にローカル運用モードを追加する

- 日付: 2026-11-03
- コミット番号: c2f25a7
- デプロイ日: 2026-11-03（JST）
- デプロイ対象コミット: 2dcb9dc（更新記録を含む）
- 公開先: [Firebase Hosting / thinktankweb-483408](https://thinktankweb-483408.web.app)
- デプロイ結果: 成功。公開URLのHTTP 200と、配信JavaScriptが公開用ビルドと一致することを確認。

Firebaseに接続せず、指定したThinkファイルFolderの `.md` を正本として使える「ローカル運用モード」を追加した（設定 > モード切替、再起動で反映）。フォルダは thinks/・snapshots/・trash/・system/ に分け、上書き・削除前の版を trash/ に日時付きで残してクラウド同期フォルダでも消失しないようにした。Firestore⇔ThinkファイルFolder の移行（新しい方を残す）と、モード切替時の画面側一時保存の消去を備える。詳細は `docs/261103/ローカル運用モード.md`。

あわせて、Markdownバックアップの取り込み・書き出し・書戻しに「○ / ○件」の進み具合を表示し、開発時の再起動ボタンでViteまで止まる問題（`scripts/dev-electron.mjs` で解消）と、別端末の索引が古いメモに誤った更新日を付けていると起動のたびにG:の約4,000件を読み直して数分固まる問題を直した。

### v2.6.10 chore: package.json のバージョンを記録上のバージョンに揃える

- 日付: 2026-11-03
- コミット番号: db672f4

package.json と package-lock.json の version が 2.6.1 のまま残り、copyright.txt・更新履歴の版と食い違っていたため、今回の版 2.6.10 に揃えた（electron-builder はこの値をインストーラー名とexeのバージョン情報に使う）。このバージョンには、未記録だった 969340d（未ログイン時にThink一覧の場所へログイン案内を表示）と 202cea3（ログイン案内の文言をスマホにも合う表現に修正）も含まれる。`npm run electron:package` でのWindowsインストーラー作成が成功することを確認。

### v2.6.9 fix: メニューの項目を選べない問題と会話の中断・表示を修正

- 日付: 2026-11-01
- コミット番号: 50bd03c
- デプロイ日: 2026-11-01（JST）
- デプロイ対象コミット: 9150480（更新記録を含む）
- 公開先: [Firebase Hosting / thinktankweb-483408](https://thinktankweb-483408.web.app)
- デプロイ結果: 成功。公開URLのHTTP 200と、配信JavaScriptが公開用ビルドと一致することを確認。

ツリーメニューで、マウスを載せるたびに行を作り直していたため click が起きず最後の項目を選べなかった問題を修正（強調だけを付け替える）。会話の「中断」が効かなかった問題を修正し、応答を待たずに止めてPC版は実行中のAI CLIをプロセスごと止める（ai:cancel、Windowsの.cmdラッパーはtaskkill /T）。送信の失敗・中断の知らせはクリック・次の入力・時間（中断は5秒）で消えてAI種別の表示に戻る。AI CLIへの指示にシェル・ファイル操作は使えずVaultはMCPで取得する旨を追加し、Antigravityが許可されない操作で止まったときは日本語で理由を伝える。型検査成功、全761テスト成功。codexで中断時にプロセスが止まることを確認。Antigravityは利用上限のため実機未確認。

### v2.6.8 feat: プロジェクトとAIViewのサブパネルを再編し、AI CLIによるプロジェクト要約とChatごとのAI設定を追加

- 日付: 2026-11-01
- コミット番号: 7f57333

各パネルのサブパネルを再編。Thinktank/Seeds>プロジェクトはロードしたprojectファイルをTextEditorだけで表示し（root・新規・クリア、右端のTextEditorアイコンはShift+クリックでYAML＋本文）、Think一覧はロード中のproject配下だけを表示して種別がprojectのみのとき状態・見通しフィルターを出す。4パネルにAIView・AIChatを追加し、AIViewの現状要約（Thinktank/Seeds）・進捗要約（Working）・実績要約（Harvest）はAI CLIがMCPで # AIまとめ の先頭のAIViewファイルへ「# [日付] ○○要約」「(モデル名)」の日報形式で追記する（作成状況はリボン直下に表示）。AI CLIにThinktank MCPが渡っていなかった問題を修正（codex・claude・Antigravity）。projectファイルに parentProjectid（最初の親を保持）、# 対象 の「*」（全ファイル）、目的別の3つのプロンプト見出しを追加。Working>Chat設定（新規chatファイル）を追加し、Chatの送信の右にAI種別（メニューで選択）・GNBのNotebook名（Dictionaryから選択）・webリンクを表示、chatファイルのmetadataに provider / model / notebookid を保存。Thinktank>設定>パネルAIを「Default AI」に改名、DefaultDictionary.yaml の文法エラーを修正。型検査成功、全751テスト成功。AI CLIによるAIViewファイルへの書き込みはcodexで確認、Electron版での通しの確認は未実施。

### v2.6.7 feat: projectファイルに見通し・AIまとめ・AI議論を設け、LocalDirDragをLocalFileDragへ統合

- 日付: 2026-10-30
- コミット番号: e8594af

projectファイルの書式を「見通し / 状態 / 対象 / プロンプト / 条件 / AIまとめ / AI議論」に改め、最終評価日・出力先・評価内容・評価日時を廃止。# 対象 には各種タグ・URL・パスを並べ、links Thinkは [link:ID] で載せる（[links:ID] は廃止し読み取りのみ互換、既存の詳しいLinkタグ名は更新時も保持）。# AIまとめ の [aiview:ID]、# AI議論 の [chat:ID] はDoOnCursorPosでThinkを開き、# 対象 へは重複させない。MCPからのProject紐づけも同じタグ名に統一。ディレクトリD&D用のLocalDirDragを廃止しLocalFileDragへ統合。仕様書 docs/261030/projectファイル仕様.md を追加。型検査成功、全672テスト成功。画面での動作確認は未実施。

### v2.6.6 feat: linkファイルを1リンク1ファイルの新書式にし参照タグとD&D挿入を追加

- 日付: 2026-10-30
- コミット番号: 1d41dc7

links種別Thinkファイル（linkファイル）を1件のURL/パスにつき1ファイルとし、「タイトル / = / # Link / # Affiliation / # Abstract」の新書式に変更。書式とタグ名判定（gmail/gdrive/gphoto/gnb/path/link）を linkFormat.ts に集約し、旧箇条書き書式は読み取りのみ互換とした。本文の [gdrive:ID] 等のLinkタグからリンク先を開く・linkファイルへジャンプするアクションと、linkファイルのAlt+ドロップでのタグ挿入、本文へのURL/パスD&D時の挿入方法メニューを追加。各パネルのプロジェクトサブパネルのTextEditor/Markdown表示対応とエディタ設定の共通化も含む。仕様書 docs/261030/linkファイル仕様.md を追加。型検査成功、全664テスト成功。ブラウザ版でD&Dによる新書式ファイル作成とタグからのジャンプを確認（Firestoreへの実保存は未ログインのため未確認）。

### v2.6.5 perf: バックアップ同期を非同期化し外部リンクをブラウザで開く

- 日付: 2026-10-28
- コミット番号: 043a8e1
- デプロイ日: 2026-10-28（JST）
- デプロイ対象コミット: f514d89（更新記録を含む）
- 公開先: [Firebase Hosting / thinktankweb-483408](https://thinktankweb-483408.web.app)
- デプロイ結果: 成功。公開URLのHTTP 200と、配信JavaScriptが公開用ビルドと一致することを確認。

DiscussパネルをWorkingパネルへ改名し、関連する画面、アクション、設定、状態キー、文書、テストを新名称へ統一。旧Discuss名で保存された設定との互換性を維持し、合流後に残った参照も修正した。Firestoreの一覧取得ではElectron向けMarkdownバックアップ同期を画面表示後に非同期実行し、ローカル索引を一括比較して不要な全件読み込みを削減。Electron内の外部HTTP/HTTPSリンクは既定ブラウザで開き、Googleログイン画面のみアプリ内に残すようにした。型検査、対象24テスト、本番ビルドが成功。Lintはエラー0（既存警告120件）。全体テストは608件成功し、Googleループバック認証3件のみ実行環境のlocalhost接続制限で失敗。

### v2.6.4 feat: Thinktank MCPサーバー連携を追加

- 日付: 2026-10-28
- コミット番号: 1e0ff7f

ThinktankをMCPサーバーとしてAI CLIへ公開し、検索・一覧・レコード取得・Project文脈取得・Think作成／更新・昇格候補登録の7ツールとリソース参照を追加。stdioサーバーとElectron親プロセスのNamed Pipeブリッジを実装し、AI CLIごとのサンドボックスへMCP設定を注入した。既存Thinkの更新は楽観ロックと編集中判定で保護し、MCP経由の変更をFirestore正本と画面上のVaultへ同期反映する。型検査、lint、本番ビルド、MCP関連13テストが成功し、全体テストは603件成功（Googleループバック認証3件のみサンドボックスのlocalhost接続制限で失敗）。

### v2.6.3 feat: AI対話の並列処理と競合リトライ、ハイライト表記統一、データ接続設定の分離

- 日付: 2026-10-27
- コミット番号: de8f37d

AI CLI実行（`aiCliRunner.cjs`）の実行ごと独立サンドボックス化と同時実行セマフォ（最大4並列）を導入し、中継エージェント（`relayAgent.cjs`）の並列ディスパッチ化および会話・昇格候補保存（`ConversationService.ts`）の直列化キュー＋楽観ロック自動リトライを追加。データ接続設定を `FirebaseSettingsPanel` と `GoogleDriveSettingsPanel` に分離し、ハイライトパターン（`highlighterPattern.ts`）や検索ハイライト、エディタ装飾の整理、スナップショット・差分比較機能などを反映。

### v2.6.2 feat: abstract種別と概要サブパネルを追加し、各パネルのメニューと設定画面を整理

- 日付: 2026-10-20
- コミット番号: 7a580bd
- デプロイ日: 2026-10-20（JST）
- デプロイ対象コミット: c383b13（更新記録を含む）
- 公開先: [Firebase Hosting / thinktankweb-483408](https://thinktankweb-483408.web.app)
- デプロイ結果: 成功。公開URLのHTTP 200と、配信JavaScriptが公開用ビルドと一致することを確認。

Think種別のwebtextを廃止してabstract（概要）を追加し、tableとchatのアイコンを変更。4パネルにサブパネル「概要」を追加し、「会話履歴」を「対話」に改名。Seedsの「分析」サブパネルを廃止し、Discuss>Pane設定のアイコンを変更。Thinktank>設定は「アクション」「概要のAI設定」「データ接続」「Vault」の構成に整理し、データ接続の操作をアイコンボタン中心にした。エリア開閉ボタンのShift+クリックを設定の全セクションに連動させ、Shift+右クリックに段階的な開閉（FocusedPanel.Area.OpenStepwise / CloseStepwise）を割り当てた。Bundleの固定IDリスト化、AI CLIのantigravity対応、MarkdownバックアップのFirestore取り込みなど作業中だった変更も含む。テスト584件が成功。

### v2.6.1 refactor: 起動をdev:electronへ統一し常駐relayを廃止

- 日付: 2026-10-19
- コミット番号: 7a02ef4
- デプロイ日: 2026-10-19（JST）
- デプロイ対象コミット: 9a1f549（更新記録を含む）
- 公開先: [Firebase Hosting / thinktankweb-483408](https://thinktankweb-483408.web.app)
- デプロイ結果: 成功。公開URLのHTTP 200と、配信JavaScriptが公開用ビルドと一致することを確認。

`electron:dev`を`dev:electron`へ改名し、`relay:start`と`dev:web-relay`、常駐エージェントの起動スクリプトを廃止。Viteの8080プロキシとWeb版AIのlocalhostフォールバックを削除し、AI提供側をElectron版、Web版の通信をFirestoreリアルタイム中継に統一した。起動手順を更新。関連テスト10件と本番ビルドが成功。

### v2.6.0 feat: Firestore正本とPC連携モード

- 日付: 2026-10-19
- コミット番号: e750c7b

Thinkファイルの正本をFirestoreへ集約し、外部資料はGoogle Drive、ローカルMarkdownはバックアップとして役割を分離。設定画面に既定OFFの「PC連携モード」を追加し、Electron版はAI CLI提供側、Web版は接続側としてログインと接続状態を明確化した。AI CLI依頼・応答の監視は定期ポーリングからFirestoreリアルタイムリスナーへ変更し、重複実行を防ぐ原子的claimを追加。アプリ版を2.6.0へ更新。

### v2.5.3 fix: Electron 版の中継役が画面の Firebase ログインを受け取り、端末 id を分け、Firestore に届いたときだけオンライン表示する

- 日付: 2026-10-19
- コミット番号: d4e254c

v2.5.2 以降の変更（56a47a8〜d4e254c）をまとめて記録する。Electron 版の中継役：画面で Firebase にログインすると refresh token を IPC（relay:setFirebaseSession）でメインプロセスの中継役に渡し、起動時に画面側のログインを引き継ぐ。中継役は保存済みの設定で有効なら起動時に待ち受けを再開する。端末 id は VaultEngine が一元管理し、常駐エージェントは `agent_<PC名>_<乱数>` に（既存の Electron 版の `pc_<PC名>` は Web 版の宛先設定のため維持）。ハートビートは端末ごとの `devices/{deviceId}` にも書き、設定画面の「オンライン」は Firestore への書き込みに成功した時刻だけで判断し、ログイン状態と失敗の理由を表示する。Web 版は宛先の端末自身のハートビートで生存を確かめる。DataGrid設定に「表示」セクション（折返し・左寄・中央寄・右寄）と Table.CellContent.Display / Position のアクションを追加。移行用スクリプト（bq-to-local など）、旧 Vault 書き込み（mdFormat / vaultSave / vaultWrite を VaultEngine に統合）、local モード（LocalStorageBackend）、BigQuery の依存、古い設計文書（docs/ 64 件）を削除。テスト 564件成功。型チェックは local モード削除の残り（ApplicationStatusBarArea など 4 ファイル・6 件）で失敗が残る。実機の Electron で中継役が Firestore に届くことは未確認。変更: 130ファイル（+995 / -7207行）。

### v2.5.2 refactor: Express（server/）と Cloud Run を廃止し、残る機能を Electron IPC・ブラウザ側へ移す

- 日付: 2026-10-18
- コミット番号: a242630

Express（server/・dist-server/）を廃止し、残っていた機能を移すか廃止した。記録の契約（会話・思考支援・到達状態・外部連携・サブ課題など）を server/contracts から shared/contracts/ へ移動。検索タグは docs/DefaultSearchTag.md をビルド時に取り込む形にし（src/utils/defaultSearchTags.ts）、ローカルファイル起動は IPC system:openPath（electron/openPath.cjs で実行ファイル・UNC・相対パスを拒否してから shell.openPath）に置き換えた（ブラウザ版は「PC版のみ」と表示）。到達状態・外部連携（NotebookLM 連携記録）・思考支援・会話の履歴と保存は、Electron は IPC、ブラウザは読み込み済み Vault＋StorageManager で読み書きするよう統一（src/services/bundleMetadataStore.ts）。外部連携は Electron でも使えるようになり、ブラウザ経路の保存では本文未読込の Think を先に読み込んで本文の消失を防ぐ。AI モデル一覧は静的カタログ（AI_MODEL_CATALOG）にした。Agent・File Search・ExportToLocal・サーバー同期は UI ごと廃止。Electron のローカルサーバー起動と共有キーを廃止し、パッケージ版は常に app://thinktank/ から配信、TT_SELFTEST は IPC を検証する形に変更。Dockerfile・.dockerignore・deploy.ps1/.bat・rotate-keys.ps1、package.json の dev/server:dev/start/build:server/deploy と express・multer・googleapis・ws 等の依存、中継エージェントの未使用互換ルートを削除。CLAUDE.md を新構成に合わせて更新。型チェック成功、テスト 562件成功、vite build 成功、Electron セルフテスト（app://thinktank、5506件）成功。変更: 155ファイル（+1214 / -7304行）。

### v2.5.1 refactor: Express から BigQuery を削除し、Firebase ログイン連携と中継エージェントのループバック待ち受けを追加

- 日付: 2026-10-18
- コミット番号: 8318aa3

Express（server/）から BigQueryService と /api/bq ルートを削除し、思考支援・会話・進行状況・外部連携・File Search・エージェントの各ルートが使う保存先型を server/services/vaultStore.ts に切り出した（既定は「保存先なし」を返す）。ソース全体から BigQuery を思わせる名前を除去：BigQueryStorageBackend → LocalRelayStorageBackend、API パス /api/bq → /api/vault（画面側・中継エージェント・Electron）、Web 版データ接続先の内部値 'bigquery' → 'local'、「BigQuery同期」「BigQueryモードで利用できます」などの文言、設定画面の BigQuery 保存先表示、関連コメント。中継エージェント（scripts/run-relay-agent.mjs）は認証なしで Vault の読み書きと AI CLI 実行を受けるため、LAN から届かないよう 127.0.0.1 のみで待ち受けるよう変更。Firebase Auth（Google アクセストークンを交換）で Firestore 中継をユーザーごとに分離し、firestore.rules・firebase.json・.firebaserc・Hosting デプロイスクリプト（npm run firebase:deploy）を追加、中継エージェントのログイン画面（/relay-login）とトークン共有を追加。.firebase/ を .gitignore に追加。型チェック成功、テスト 649件成功。変更: 69ファイル（+1609 / -1081行）。

### v2.5.0 feat: Drive 正本 Vault エンジン・AI CLI 実行・Firebase 中継の初期実装を追加

- 日付: 2026-10-16
- コミット番号: 71e5af0

v2.1.19 以降の変更（bf4c378〜71e5af0）をまとめて記録する。Drive 正本・AI CLI・Firebase 中継への構成変更の初期実装。shared/ に PC 版・Web 版共通の純粋ロジック（Vault 形式バージョン1の .md / .support.json 読み書き、検索索引、衝突検知、プロンプト組立、回答検証、中継プロトコルと AES-256-GCM 暗号化、ドメインプロファイル、業務管理操作）を追加し、scripts/build-electron-shared.mjs で CJS にビルドして electron/main.cjs から読み込む。メインプロセスに vaultEngine（vault_ver2 への保存、trash 移動、楽観ロック、端末別シャード索引、Drive for desktop の衝突コピー検出）、aiCliRunner（claude / codex / gemini の自動検出と設定隔離実行）、relayAgent（中継役 PC として Web 版からの検索・差分・本文・AI 依頼を処理）を追加し、storage / vault / profile / ai / relay の IPC を整備。src/platform/ に機能一覧（capabilities）と Web 版の DriveApiStorageBackend・FirestoreRelayClient・GoogleAuthService・IndexedDbVaultCache を追加。業務管理（情報の昇格レビュー PromotionReview、Program Gate の ProgramOperationsPanel、OperationsService）とドメインプロファイル・クラウド中継の設定パネルを追加（.thinktank/prompts/ に clinical-trial / elderly-support の標準プロファイル）。BigQuery→Vault 変換・検証ツール（scripts/convert-vault）と中継エージェント起動スクリプト（npm run relay:start）を追加。docs/261016/ に最終案の設計メモ・変換検証レポート・業務管理構想案などを追加。shared のテスト 8件成功。変更: 55ファイル（+11931 / -243行）。

### v2.1.19 docs: Drive 正本・AI CLI・Firebase 中継への構成変更の設計メモを追加

- 日付: 2026-10-16
- コミット番号: fb380ac

v2.1.18 以降の変更（6ff450f〜fb380ac）をまとめて記録する。構成変更の設計メモ docs/ARCHITECTURE_DRIVE_FIREBASE.md を追加（構想段階・未実装）：データの正本を BigQuery から Google Drive 上の Thought ごとの .md に移し、思考支援データは <thinkid>.support.json に分ける。AI は PC 版アプリからローカルの AI CLI を隔離して実行し、PC ブラウザの Web 版からは Firebase（Firestore）経由でエンドツーエンド暗号化して PC 版アプリに中継する（携帯は AI なし）。Express・BigQuery・Cloud Run・IAP は廃止し、PC 版はメインプロセスとカスタムプロトコル、Web 版は Firebase Hosting の静的 SPA にする。他人への配布を前提とし、最大の検証課題は Drive の drive.file 権限で見える範囲。見出し番号の判定を折畳と同じ collectHeadings に揃え、コードフェンス内の # 行を見出しとして数えないよう修正（テスト追加）。DefaultShortcut.md の Editor/ToolBar の節を SearchMode / Highlighter 別に整理。関連テスト 1件成功。変更: 5ファイル（+414 / -33行）。

### v2.1.18 docs: DefaultMenu.md の Think メニューに DeTag / ReTag を追加

- 日付: 2026-10-14
- コミット番号: e00f497

v2.1.17 以降の変更（4e27abc〜e00f497）をまとめて記録する。TextEditor.CurrentEditor.DoOnCursorPos:Menu のメニューを docs/DefaultMenu.md から作るようにした（カーソル位置の種類 Url / File / WebSearch / GoogleRoute / YahooTransfer / Think / Mail / Chat / AI / Anchor をメニュー名とし、ID 列の ActionID を実行。ActionID の接頭辞でアクションを集める方式を廃止）。文字選択中は「タグ挿入」メニューで選択文字をタグで囲むように修正（選択文字が消えていた。DoOnCaretPos と処理を共通化）。タグの種類によらない共通アクション DoOnCursorPos:DeTag（[ID:値] を値だけにする）／ReTag（タグ挿入メニューでタグを付け替える）を追加。Action の説明を Thinktank_Status-Action-Binding.md の description から取るようにし（コード側より優先）、md の Action 節から key 行を削除、description の無かった22節に現在の説明を記載。型チェック成功、関連テスト 206件成功。変更: 8ファイル（+303 / -274行）。

### v2.1.17 docs: Status-Action-Binding.md のパネル別セクション整理と DefaultColor.md の注記

- 日付: 2026-10-13
- コミット番号: cff5d22

v2.1.16 以降の変更（70e011f〜cff5d22）をまとめて記録する。ToolBar の Translate（翻訳）モードを Search（キーワード検索）モードに改めた（モード名 Search、フォーカス名 ToolBar.Search、ID は ToolBar.SearchMode.Text*。旧名の保存値は読込時に読み替え）。Search モードに Clear / Focus / Unfocus、SetAndFocus（選択テキストがあれば設定し、選択が無くても入力欄へフォーカス。Alt+F）、Search（SearchID の検索サイトで入力テキストを外部ブラウザに開く。Enter）、ShowMenu（DefaultMenu.md の「Keyword検索」メニューで検索サイトを選んで検索。Alt+Enter）を追加し、Status ToolBar.SearchMode.Text:SearchID（既定 Google）を入力欄の左に KeyAction の FOCUS 値と同じ見た目で表示する。GoogleRoute / YahooTransfer の URL 組み立てをタグと共通化。Highlighter / Command / Search の入力欄アクションを共通の登録関数に集約。画面下端で開いたメニューが画面外にはみ出さないよう、ルートメニューを高さぶん持ち上げる。Alt+Think の D&D 中に挿入位置プレビューが折り畳みで隠れた行へカーソルを送り、TextEditor の折り畳みが開いていた不具合を修正（utils/editorDropPosition.ts に分離しテスト追加）。DefaultShortcut.md の ToolBar 行の列ずれ修正、Status-Action-Binding.md のパネル別セクション整理。型チェック成功、関連テスト 123件成功。変更: 17ファイル（+605 / -369行）。

### v2.1.16 feat: 選択・出現・折畳の色を .Theme.Color へ移し、選択範囲を出現より手前に表示

- 日付: 2026-10-13
- コミット番号: b69d4fb

TextEditor.(Selection|Occurrence|FoldingHeader).* を TextEditor.(Selection|Occurrence|FoldingHeader).Theme.* へ改名し、背景色を BgColor から Color へ移した（docs/DefaultColor.md・設定画面の色見本・エディタのテーマ・折り畳み行／ミニマップの色を追従）。旧名の保存値と旧形式で書き戻された ThinktankColorBinding メモは読込時に新しい名前へ読み替え、Color と BgColor を入れ替える。選択範囲と出現（wordHighlight / selectionHighlight）が重なった部分は選択の色を手前に表示する（.view-overlays を重ね順の単位にして、選択の色が文字を隠さないようにした）。タグ挿入などの DefaultMenu 系メニューは ESC でどの階層からでも全体を閉じる。TextEditor.(KeyBinding|ColorBinding|SearchTag).Save を Thinktank_Status-Action-Binding.md に登録し、DefaultShortcut.md に DoOnCaretPos（Ctrl+T）を追加。型チェック成功、関連テスト 18ファイル・113件成功。変更: 16ファイル（+154 / -85行）。

### v2.1.15 fix: Electron保存の書込境界・画面の寿命管理・Bundle解決cacheなどC2〜C7の不具合を修正

- 日付: 2026-10-13
- コミット番号: e2228f0

docs/261013 のリファクタリング事前調査の残り C2〜C7 を実施した（詳細は docs/261013/リファクタリング実施結果_C.md）。C2: Electron の保存・削除・同期を同じファイルロック・一時ファイル・rename の書込境界に集約し、同期中のローカル変更を上書きしないようにした。C3: 購読を dispose で解除し、6画面の draft と離脱警告を Vault 単位の store へ集約。reset 後に古い非同期処理が反映されない寿命判定を追加。C4: Bundle の同期・非同期解決を共通化し、検索 cache を世代で照合。C5: 巻戻し・Mail など未実装アクションに利用不可の理由と disabled 表示を追加。C6: テストの一時保存先と worker 数を共通 runner（scripts/run-tests.mjs）で固定し、Lint のエラーを0件に。C7: Thinktank の表示モード補正と全文検索の古い応答の扱いを修正。全回帰テスト 110ファイル・769件成功（並行実行時に vaultWrites のテスト1件がまれに失敗することを確認）。変更: 72ファイル（+3031 / -760行）。

### v2.1.14 refactor: 残りの共通化（A3〜A8）と旧AI・未使用コードの整理（B3〜B5）を実施

- 日付: 2026-10-13
- コミット番号: 5de1975

docs/261013 のリファクタリング事前調査の残り A3〜A8・B3〜B5 を実施した（詳細は docs/261013/リファクタリング実施結果_残りAB.md）。A3: 4パネルの共有チェック・開閉・AI選択を panelBehavior に共通化。A4: Discuss の8方向挿入を InsertArea に集約。A5: Think 作成5経路を _createThink に集約。A6: JSON応答・HTTPエラー読取を共通化し、型・validator 10ファイルを server/contracts へ分離。A7: Bundle の読込・版確認・CAS を BundleRepository に、会話保存の共通処理を conversationPersistence に集約。A8: 設定定義を領域別 registry へ、Discuss設定を5種別UIへ、DataGrid・TextEditor を責務別ファイルへ分割（TTUIStateManager 1,717→622行、DiscussSettingArea 1,227→55行、DataGridMedia 1,041→38行、TextEditorMedia 1,173→786行）。B3: 旧コレクションCSV APIなど未使用コードを削除。B4: 旧AI・SSEコードと専用テスト13ファイルを docs/legacy-ai へ隔離し、旧SDK3種を依存から整理。B5: 空の VectorStoreService を除去。全回帰テスト 101ファイル・664件成功。変更: 163ファイル（+8366 / -7747行）。

### v2.1.13 refactor: 検索フィルターUIとSplitterを共通化し、未使用コンポーネントと同期URL既定値を整理

- 日付: 2026-10-13
- コミット番号: adcae11

docs/261013 のリファクタリング事前調査の候補から、C1 → B1 → B2 → A1 → A2 を実施した（詳細は docs/261013/リファクタリング実施結果.md）。C1: StorageManager / ElectronStorageBackend の同期URL既定値を廃止し、Electron main が起動したサーバーの実ポートを使えるようにした。B1: 現行入口から参照されない DiscussPanelRibbon / HarvestChat / ThinktankAiView / ThoughtsFilter（TSX・CSS 計8ファイル）を削除。B2: SupportChat の空の保存・スクロールRef、未使用Props、不要な state・コールバックを整理。A1: Thinktank / Seeds の検索バー・フィルターパネル・共通CSSを components/Filters に集約し、全文検索処理を useContentSearch に抽出。A2: 縦横 Splitter のドラッグ処理を軸指定の useSplitterDrag に抽出。テストは92ファイル・610件すべて成功。変更: 46ファイル（+1351 / -2338行）。

### v2.1.12 feat: DefaultMenu.mdから作る汎用メニューとDoOnCaretPosを追加し、Default*.mdのコメント規則を統一

- 日付: 2026-10-13
- コミット番号: 2877c4b

docs/DefaultMenu.md の MenuTree がメニュー名で始まる行からメニューを作り、選ばれた ID を返す汎用ルーチン showDefaultMenu を追加した（タイトル=メニュー名、ツールチップ=ID。utils/defaultMenu.ts）。DoOnCursorPos:Menu のタグ挿入メニューはこれに切り替え、旧来の表示処理は削除。TextEditor.CurrentEditor.DoOnCaretPos を追加し、文字選択中はタグ挿入メニューで選んだタグで選択文字を囲み、選択していなければ DoOnCursorPos と同じく対象を開く（Alt+Enter に割当。クリップボードは使わず1回の編集で行う）。Default*.md のコメント行の規則を「行頭の空白を除いて # ; > | で始まる行」に統一した（utils/commentLine.ts。サーバー側とクライアント側の読み込みすべて）。ほかに、パネル色を Discuss>Pane設定 の「アクション」の下へ移し、設定のキー・色・タグ設定のアイコンを file-pen / file-x / file-input に変更。DefaultMenu.md は MenuTree,ID 形式に、DefaultSearchTag.md の Description は単純な記載に整理。変更: 18ファイル（+405 / -249行）。

### v2.1.11 feat: D&Dゴーストの色をStatus変数で設定し、パネル色にBorderとゴースト色を追加

- 日付: 2026-10-13
- コミット番号: 3ca32eb

DiscussパネルのPane領域へThinkファイルをD&Dするときのゴーストの色を、DDGhost.(Added|Divided|Replaced).Theme.Color から取るようにした（Added = Pane領域全体の端・空の領域で決めた追加位置、Divided = 特定Paneの上で決めた位置、Replaced = 置き換える単独Paneのタイトル部分。これまでは固定色と境界線色の流用だった）。Paneが1つのときに分割位置もAdded色になっていた不具合は、色の種類をドロップ時の動作と分けて修正した。Discuss>TextEditor設定>パネル色の ToolBar の下に Border（FocusingBorder.Theme）と Added / Divided / Replaced を追加。DefaultColor.md に DDGhost.*.Theme を追加し、DefaultShortcut.md ではファイル履歴を Alt+Backspace でメニュー表示する割当に変更（前後移動はコメント化）。変更: 10ファイル（+83 / -38行）。

### v2.1.10 feat: 会話の記録を開くアイコンをAI回答文の末尾に同じ行で表示

- 日付: 2026-10-13
- コミット番号: 4499065

AIChat（BundleConversation）で各ターンの会話記録を開くアイコンボタン（.bundle-conversation-record-open）を、提案カードの下ではなく AI 回答文（Answer）の末尾に同じ行で続けて表示するように変更した。変更: 3ファイル（+12 / -8行）。

### v2.1.9 feat: キー・色・タグ設定をVaultメモへ書き戻すボタンを追加し、設定アイコンを整理

- 日付: 2026-10-13
- コミット番号: 9f75c7d

Discuss>TextEditor設定>設定 のキー設定・色設定・タグ設定に、現在値を読み込み元の Vault メモ（ThinktankKeyBinding / ThinktankColorBinding / ThinktankSearchTag）へ書き戻すボタンを追加した（TextEditor.{KeyBinding|ColorBinding|SearchTag}.Save。メモが無ければ作成し、読み込みと同じ形式で書くので読み直すと同じ状態に戻る）。アイコンを file-down（読み取り）/ file-x-2（defaultに戻す）/ file-pen（書き戻し）にし、ツールチップを「xから読み取る」「(設定)をdefaultに戻す」「xに書き戻す」に短縮、結果をステータスバーに表示する。あわせて反応しなかった ExPanel モードの既定ショートカット3行を削除し、DefaultShortcut.md の ExOpt モードを *TextEditor 限定に変更、DefaultMenu.md を追加。変更: 12ファイル（+239 / -86行）。また直前のコミット 6aecfd5 で、AIChat のモデルを Status 変数（AIChat.ModelNames.* と {Panel}.AIChat.ModelName）で選び、各社のモデル一覧 API から絞った最新の主要モデルと会話できるようにした（Claude の会話実装を追加。会話先はこれまで環境変数の固定モデルだった）。

### v2.1.8 feat: TextEditorのYAML込み表示・保存モード（TextEditorアイコンのShift+Click）

- 日付: 2026-10-09
- コミット番号: 92a947e

Pane の TextEditor アイコンを Shift+Click すると、保存ファイルと同じ形式で、基本項目（thinkid / category / title / keywords / related_ids / updated_at）と metadata を YAML frontmatter にまとめて本文と一緒に表示・編集できるモードを追加した（src/utils/rawThinkText.ts）。このモードで保存すると title / keywords / related_ids / metadata も書き戻し、thinkid / category / updated_at の書き換えは無視する。YAML が壊れている間は保存せず（自動保存は見送り、Ctrl+S はトーストで理由を表示）、保存後に整形し直した YAML でエディタを上書きしないよう書式だけの差は同一内容として扱う。モード中は TextEditor アイコンを赤で表示し、通常クリック・表示切替・別Thinkの Load で解除する。あわせて Keywords / RelatedIDs だけを変えた場合も保存されるよう TTThink に markFieldsDirty() を追加。DefaultShortcut.md では Ctrl+V / Delete / Backspace をエディタ既定動作に割り当て、PasteMarkdown を Shift+Ctrl+V に移した。変更: 13ファイル（+298 / -39行）。

### v2.1.7 feat: リボン文字色の自動調整とTextEditor色設定UIの拡充

- 日付: 2026-10-09
- コミット番号: b33b094

パネル基礎色を明るい色にしても読めるよう、リボン・メニューリボン・縦タブバー・設定トレイ上の文字とアイコンの色を、地の明るさから白/黒で自動選択するようにした（src/utils/panelTheme.ts。WCAGコントラスト比で白が3:1以上なら白を優先し、既定テーマの見た目は不変）。リボン系CSS 16ファイルの白固定値を判定色に置き換え、削除系の赤文字も地に応じて濃淡が変わる。Discuss>TextEditor設定の色設定は 文字色 / コメント色 / 項目色 / セクション色 / ハイライト色 / パネル色 に再編し、旧「文字設定」を文字色とセクション色に分割、旧「タグ色」(Url/File/Tag)を文字色の末尾へ統合した。コメント色・項目色は Marks の各記号ごとに StyleN を、パネル色は5パネルの基礎色を編集でき、各行の先頭の色見本の位置を揃えた。あわせて Thinktank_Status-Action-Binding.md に DiscussSettingPanel.Area.OpenWidth を追記（未登録IDだった DiscussPanel.Area.OpenWidth を統合）し、foredit の割合を実装どおり30%に修正。変更: 26ファイル（+497 / -214行）。

### v2.1.6 fix: 保存の直列化で自己衝突ダイアログを解消し、tableの列ヘッダーをmetadataへ移行

- 日付: 2026-10-08
- コミット番号: 7c68088

「サーバー側でも更新されています」ダイアログが頻発する原因だった、同じThinkの保存同士の楽観ロック衝突を解消した。TTThink.SaveContent をThink単位で直列化し、保存中に溜まった保存は最新内容で1回にまとめる。応答待ち中の入力が保存済み扱いになる不具合も修正。BigQuery保存に30秒タイムアウト、失敗時の自動再保存（5秒〜2分、最大5回）、ステータスバーへの失敗表示を追加し、タイムアウトした保存がサーバーに届いていた場合は本文照合で自己衝突と判定して送り直す。あわせて、tableの列ヘッダーを本文の > 行から metadata.colheader へ移行（旧形式も読み込み可）、Bundle本文のID形式でない * 行をフィルタ語に流用しないよう修正、AI返答に日本時間固定のモデル名・日時ヘッダーを付与、全種別でタイトル行をリアルタイム同期。直前のコミット 3e6a191 で TextEditor.CurrentEditor.DefaultAction（キーをMonaco既定動作へ素通しする特別アクション）を実装し、DefaultShortcut.md で Ctrl+D に割り当てた。変更: 24ファイル（+572 / -142行）。

### v2.1.5 docs: AI再構成前の現状整理・固定UI一覧・名称対応表・役割テキスト化検討を追加

- 日付: 2026-10-05
- コミット番号: 45dde00

AI再構成に着手する前の棚卸し資料として、docs/261005/ 配下に4件の資料（AI再構成前_現状整理.md、AI再構成前_固定UI機能一覧.md、AI再構成前_名称・ファイル対応表.md、AI再構成前_役割テキスト化の検討.md）を追加した。4パネルの役割や実装と構想の違い、現行AIChatの構成、固定UIや無効・仮置きUIの一覧、用語とコンポーネント・サービスの対応、パネルの役割文をAPI指示へ渡す方針とアプリ側責務の境界を整理。変更: 5ファイル（+574 / -1行）。

### v2.1.4 docs: 思考支援の全体像と今後の方針を追加し、旧パネル名の残る変数を改名

- 日付: 2026-10-05
- コミット番号: a5b897b

思考支援機能の再開に向けて、docs/261001/思考支援_全体像と今後の方針.md を追加した。実装の経緯（P0〜P6と課題ライフサイクル）、層と責務、思考支援データを置くmetadataキー、AIの動作を決めている箇所（AIProvider.tsのCONVERSATION_POLICYと出力スキーマ、サーバー検証、UI。.thinktank/thinktank.mdは停止中の旧ルート専用）、ローカルとCloud RunでのAI有効化状態の違い、docs/ThinkSupportとソースの差分8点、未完了作業、主軸の選択肢を含む今後の方針案をまとめた。あわせてパネル改名で残っていた変数名 reThinkChatRef と onRethinkSplitter を harvestChatRef と onHarvestSplitter に改名し、v2.1.3のCloud Runデプロイ記録をREADMEに含めた。変更: 4ファイル（+153 / -7行）。

### deploy v2.1.3 → Cloud Run（IAP）
- デプロイ日時: 2026-10-05-091523
- デプロイPC: E15
- デプロイ元コミット: a80cd91
- サービス: ttweb / asia-northeast1

### v2.1.3 fix: BigQueryのJSON型metadata列でnull時にMERGEが失敗する不具合を修正

- 日付: 2026-10-04
- コミット番号: 7489007

BigQueryのmetadata列がJSON型の場合に、record.metadataがnullまたは未指定のときSTRING型のNULLが渡されてJSON列への代入型不整合によりMERGE全体が失敗する問題を修正した。metadataがnullであっても列がJSON型であればJSONとして扱い、metadataを持たない新規作成・保存を正常に完了できるようにした。あわせてmetadataColumnTypeにdatasetメソッドの存在確認と例外保護を追加し、テストモック環境等でも安全にフォールバックするようにした。変更: 2ファイル（+14 / -6行）。

### v2.1.2 feat: Pane title D&D shadow fix and Shift+click to collapse/expand all panel sections

- 日付: 2026-10-03
- コミット番号: 4c86df2

ThinkファイルをDevelopの既存Paneタイトル部へD&Dするとき、タイトル以外に残っていた分割/追加プレビューのシャドーを消すようにした（タイトルリボンがdragoverを止めるため、キャプチャ段階でオーバーレイを解除）。タイトル部のD&Dシャドーは境界線マウスオーバー色（--focusing-border）を半透明で重ねる表示にした。各パネルのエリア開閉ボタンをShift+クリックすると、閉ボタンではパネル内の開閉セクション（設定ビューのセクションと`<details>`）をすべて閉じ、開ボタンではすべて開いてエリアを表示する。型検査とDevelopパネルでのブラウザ動作を確認した。変更: 7ファイル（+82 / -7行）。

### v2.1.1 refactor: rename panels to Seeds, Develop and Harvest

- 日付: 2026-10-03
- コミット番号: b781d06

OverviewをSeeds、WorkoutをDevelop、ReThinkをHarvestへ全面改名した。WorkoutSettingの内部名はDevelopSettingとし、画面表示は「Pane設定」を維持する。既存Chat・サブ課題・UI状態・色・ショートカット・選択履歴は旧名でも読み込める。型検査、542件のテスト、フロントとサーバーのビルドを確認した。

### v2.0.6 docs: パネル名称変更（Seeds/Develop/Harvest）の引き継ぎメモを追加
- 日付: 2026-10-01
- コミット番号: ee9a996

Overview→Seeds / Workout→Develop / ReThink→Harvest の全面改名について、別PCで作業を継続するための引き継ぎメモ docs/261001/引き継ぎ_パネル名称変更.md を追加した。調査結果（出現数、Seed単数が別概念であること）、名前が入り込んでいる6層と危険度、推奨する作業順（手順0〜6）、実施済み内容（v2.0.5のWorkoutSetting整理）、未決事項8件、再開時の最初の一手を記載。コード変更なし。変更: 1ファイル（+81行）。


### v2.0.5 refactor: WorkoutSettingの'workout'値を'panes'に、Workout設定をPane設定に改名しメニュー順を変更
- 日付: 2026-10-01
- コミット番号: da5e254

WorkoutSettingパネルの値 'workout'（MediaType / WorkoutViewMode / SettingsType）を 'panes' に変更し、タブ名を「Workout設定」から「Pane設定」（id: Panes、フォーカス名は WorkoutSetting.Panes）、設定内セクション「エリア」を「アクション」に改名した。UI状態 WorkoutSettingPanel.Mode.Name は既定値・候補を Panes にし、保存済みの旧値 Workout は panes に読み替える。
縦メニューの並びを「Pane設定」「会話履歴」「区切り線」「TextEditor設定」以下に変更した（区切り線は TextEditor設定の直前）。Overview→Seeds / Workout→Develop / ReThink→Harvest 全面改名の第一段。変更: 11ファイル（+36 / -36行）。


### v2.0.4 fix: BigQueryのmetadata列(JSON型)がYAML二重エンコードされるバグを修正し、非オブジェクトmetadataへの防御ガードを追加
- 日付: 2026-09-29
- コミット番号: 5fdd2f9

BigQueryのvault_ver2.metadata列はネイティブJSON型であり、そこにYAMLテキストをJSON文字列スカラーとして保存する方式（SAFE_CAST(@metadata AS JSON)）自体は正しいが、@google-cloud/bigqueryクライアントは読み込み時にJSON文字列スカラーをJSON表現のまま（ダブルクォート込み）で返すため、yaml.loadを1回かけるだけでは中身が展開されず文字列のままになる欠陥があった。既存データの大半は旧コード（JSON.stringifyで書き込み）由来のJSONオブジェクトのテキスト表現（JSONはYAMLのサブセット）だったため偶然動いていたが、新コードで実際に保存された記録は二重エンコードのまま読めなくなっていた。
server/services/metadataCodec.ts に decodeMetadata() を新設し、ダブルクォートで始まる場合は先に JSON.parse で一段アンラップしてから yaml.load する共通処理に統一した（bigqueryRoutes.ts・AgentService.ts・FileSearchBindingService.ts・conversationRoutes.ts・progressRoutes.ts・externalRoutes.ts の計6箇所）。
あわせて、think.Metadata がオブジェクト以外で届いた場合にクラッシュせず {} にリセットする防御的ガードを、TTVault.LoadCache と各Mediaコンポーネント（WorkoutArea, DataGridMedia, MarkdownMedia, TextEditorMedia）の計6箇所に追加した。このコミットのコード変更とは別に、実際に影響を受けていたBigQuery上の2件のレコードのmetadataも正しい単一エンコードに修正済み。変更: 12ファイル（+75 / -42行）。

### v2.0.3 feat: Electronローカル保存をJSONからYAML frontmatter付きmdファイルに変更し、git-updateスキルにbranchName記録を追加
- 日付: 2026-09-28
- コミット番号: 40456cd

Electronのローカル保存（%APPDATA%\thinktank\thinktank\vault_ver2）を、Think 1件＝1つの.jsonファイルから、Application.Resource.ExportToLocal（BQ Export）と同じ「YAML frontmatter＋本文」形式の.mdファイルへ変更した。electron/mdFormat.cjs にparse/serialize/metadata抽出処理を共通化し、electron/main.cjs（listMeta/getContent/delete/search/syncFromServer）と electron/vaultSave.cjs（save）の双方から利用する。frontmatterには thinkid/category/title/keywords/related_ids/size_bytes/is_deleted/created_at/updated_at と、Thinkのmetadataをマージして格納する。
あわせて .claude/skills/git-update/skill.md に branchName（コミットしたブランチ名）の記録を追加し、copyright.txt にも branchName フィールドを追加した。
このコミットのコード変更とは別に、本番BigQueryの vault_ver2（5,503件）を直接読み取り、ローカルの vault_ver2 フォルダを新しい.md形式で再構成済み（旧 vault フォルダのJSONデータはそのまま残置）。変更: 6ファイル（+132 / -66行）。

### v2.0.2 feat: BQ/ローカル保管庫の項目名をthinkid/categoryに統一し、metadataをYAML化・Local ExportをYAML frontmatter形式に変更
- 日付: 2026-09-28
- コミット番号: 8e3cf75

BigQuery（file_id/contentType）とローカル保存（Electron JSON vault、C# ThinktankLocalApi連携）の項目名を thinkid / category に統一した。IStorageBackend・BigQueryStorageBackend・LocalStorageBackend・ElectronStorageBackend（electron/main.cjs, vaultSave.cjs）・TTVault.ts の呼び出し箇所まで一貫して変更。
metadataの永続化形式をJSON文字列からYAML文字列に変更（js-yaml追加）。BigQueryのmetadata列がSTRING/ネイティブJSONいずれの実体型でも安全に往復できるよう動的判定を追加し、ローカルのmetadataエンベロープ、Electronの保存JSON内のmetadataも同様にYAML化した。
Local Export（/api/bq/files/export）の出力形式を、metadataの有無によらず常にYAML frontmatter（thinkid/category/title/is_deleted/created_at/updated_at + metadata）を先頭に付与し、本文からタイトル行の重複を除去する形に変更した。あわせて本番BigQueryの vault_ver2 テーブルに対し、file_id→thinkid の列リネーム、および旧移行由来でcontent列にtitleが重複していた5,376件のデータクレンジングを直接適用した。変更: 40ファイル（+344 / -746行）。

### v2.0.1 feat: vault_ver2保管庫への切替とYAML frontmatter（タイトル抽出・エディタ折畳）対応
- 日付: 2026-09-27
- コミット番号: f104432

保管庫のデータ移行に伴い、BigQueryテーブル（thinktank.vault_ver2）、LocalFSパス（./../ThinktankLocal/vault_ver2）、Electronのユーザーデータ保存先、およびLocalStorage設定の既定値を vault から vault_ver2 へ切り替えた。
また、YAML frontmatter（先頭行が "---" で始まるメタデータ領域）に対応。splitLines でCRLFとLFを統一処理して末尾 \r による正規表現不一致バグを防ぎ、frontmatter内の title キーからタイトルを優先抽出（extractFrontmatterTitle / extractTitleLine）して TTThink.Name や TextEditor の Pane タイトルにリアルタイム反映できるようにした。
さらに、Monacoエディタの FoldingRange に frontmatter の折りたたみ範囲を追加し、見出し収集時の frontmatter 内コメントの除外、および HeadingAttribute に isFrontmatter フラグを設けて折りたたみ時に子見出しとして巻き込まれたり後続を隠したりしないよう調整した。変更: 14ファイル（+159 / -38行）。

### v2.0.0 chore: copyright.txt を v1.5.32 / commitId cc6754a で更新
- 日付: 2026-09-25
- コミット番号: cf14a33

TTWebCC260926BigChangeブランチの発行に合わせ、バージョンを2.0.0に更新（メジャーバージョンアップ、機能変更なし）。copyright.txtの参照コミットをcf14a33（v1.5.32 / commitId cc6754aへの更新コミット）に更新し、この履歴を追記した。変更: 2ファイル（copyright.txt, README.md）。

### v1.5.32 feat: 相談と課題の関連付けをIDで解決し類似課題を提示（chatTask・similarTasks）
- 日付: 2026-09-25
- コミット番号: cc6754a

題名は編集できるラベルなので、相談とその課題の関係を保存済みのIDだけで決めるように変更（`src/services/chatTask.ts`）。`resolveChatTask` / `bindChatToTask` が `taskContext`・`subtaskChat`・`thoughtSupport` の各bundleIdを突き合わせ、食い違う場合はエラーにして黙ってどちらかを選ばない。
`startTaskFromChat` を「既に関連付けがあれば再利用、無ければ作成して結び付ける」順序に変更し、同じ相談への同時要求はWeakMapで1本にまとめて二重作成を防ぐ。同じ相談から課題を作り直しても別の課題が二重にできない。
`similarTasks` / `SimilarTasks` で既存の課題から似たものを提示し、新規作成の前に重複へ気づけるようにした。管理題名の種類に `TASK` を追加（`KINDS`・`parseManagedChatTitle`）。
あわせてAIChatの表示を2点修正。折りたたみ見出しのフォーカス枠が左端で欠けていたのを、帯の中で一番外へ出る枠（offset 3px＋太さ 2px）に合わせて確保量を3px→5pxへ広げて解消（同量の負マージンで表示位置は据え置き）。「条件・機能・参照情報」をShift付きで開閉したときは子の区分を畳むようにし、Shiftは次の通常操作へ持ち越さない。変更: 34ファイル（+678 / -128行）。

### v1.5.31 feat: 複数サブ課題候補と保留・再開候補をAI応答から扱う（lifecycleProposals）
- 日付: 2026-09-25
- コミット番号: e3757cc

会話から課題の分割と保留・再開を進められるようにする導線を追加（`server/services/lifecycleProposals.ts`）。どちらも本人の発言を根拠として提示するだけで、本人確認を経るまで保存しない。
`subtaskCandidates` / `pauseCandidates` の検証と応答スキーマを追加。サブ課題候補は5件・ID重複不可、保留候補は1件までとし、いずれもbundle-only以外では空を強制する。保留候補の `userQuote` は今回のquestionに含まれることを必須にし、本人が言っていない保留・再開を記録できないようにした。
`SubtaskProposal` を候補ごとの確認に分割し、複数のサブ課題を1件ずつ確認して追加できるようにした（候補が無い場合は従来の `nextAction` 由来の1件として動作）。
`ProgressProposal` で保留・再開の変更前後を表示し、保留時は再開条件を必須入力にする。前の保留に紐づく再確認日は引き継がず解除する。`subtaskContext` / `conversationRecord` / `TTVault` を候補の受け渡しに合わせて更新。変更: 24ファイル（+327 / -56行）。

### deploy v1.5.30 → Cloud Run（IAP）
- デプロイ日時: 2026-09-24-230132
- デプロイPC: E15
- デプロイ元コミット: 5f7adcc
- サービス: ttweb / asia-northeast1

### v1.5.30 feat: 子課題の本人確認済み記録を親AIの見直しへ接続（subtaskContext）
- 日付: 2026-09-24
- コミット番号: 9efa6af

読み込み済みの直接の子課題の到達状態を会話コンテキストへ渡し、親課題の全体見直しにAIが使えるようにする導線を追加（`server/services/subtaskContext.ts`・`src/services/subtaskContext.ts`）。子課題ごとの到達状態・残課題・保留と再開条件を `SubtaskContextView` で確認できる。
`SubtaskContext` を `ConversationContext` の任意項目として追加し、bundle-onlyのときだけ許可。件数50件・40000文字の上限、bundleIdの重複や親自身の混入、本人確認情報（author=human・revision・confirmedAt）を保存読込時に厳格検証する。
`ContextService.getBundleContext` に `includeSubtasks` を追加し、要求時のみ `captureSubtaskContext` で採取（既定は従来どおり採取しない）。recorded / unrecorded / unreadable / unsaved を区別し、未確認の子課題には到達状態を付与せず、itemsが空でも全体完了とは扱わない。
AIProviderのプロンプトに、子課題は参照データであること・記録の事実と推測を分けること・子課題の到達から親や全体の完了を推定しないことを明記。変更: 15ファイル（+281 / -7行）。

### v1.5.29 feat: 会話から到達状態の記録（ProgressProposal・validateProgressProposals）と表示微調整
- 日付: 2026-09-22
- コミット番号: 3fc5891

Bundleを参照する会話（共通AIChat/WorkoutChat）の本人の発言から、検討・意思決定・実行・検証の到達状態候補（progressProposals）を整理し、本人確認を経て既存の到達状態履歴（thinkProgress）へ安全に記録する導線を追加（ProgressProposal・validateProgressProposals）。
AIProviderの応答スキーマ・プロンプトに到達状態候補を追加し、段階・値・重複・件数・本人の発言の原文引用一致をサーバー・保存読込時に厳格検証（旧履歴との後方互換性を保持）。
直近の回答に「到達状態の候補を確認」を表示し、最新状態との比較、根拠・残課題の編集、本人確認を経て既存thinkProgressへ記録。
BundleStatusViewのスクロールバー表示をSupportConversationと統一し、ソース参照チェックボックスの配置位置など表示を微調整。変更: 14ファイル（+255 / -18行）。

### v1.5.28 feat: [THINK:id,行/語]タグジャンプ対応・AIChat引用のインラインリンク化（[Think:id,行]）とEditモード種別フィルター整理
- 日付: 2026-09-21
- コミット番号: 8043b09

`[THINK:id]` タグの拡張：行番号指定（`[THINK:id,12]`）による該実行へのカーソル移動、および検索語指定（`[THINK:id,検索語]`）によるHighlighter設定と先頭ヒットへのジャンプに対応（`editorJump` / `highlightMatches`）。再マウント・既存ペイン両方で確実にフォーカスと位置を復元。
AIChatの引用表示をインライン化：従来の回答下リファレンスブロックを廃止し、回答文中の引用箇所を `[Think:id,行番号]` ボタンとしてインライン配置。押下で直接該当の資料を開けるよう改善（`conversationPresentation`）。
Thinktankパネルの表示モード切替時、Edit（simple）モードの初期表示種別を編集対象（memo, table, links, html, nettext）に絞り込み、Bundle/Chat等のメタ種別を除外。変更: 16ファイル（+412 / -53行）。

### v1.5.27 feat: AIChatからの課題作成サービス化（startTaskFromChat）と入力欄の自動伸縮・スクロールバー統一
- 日付: 2026-09-20
- コミット番号: 1998816

Chat相談から課題（TaskBundle）を作成する一連の処理を独立サービス `startTaskFromChat` に抽出し、Chatの題名・本文・メタデータを保持しつつ安全にリネーム・保存してBundleを生成（単体テスト完備）。
`BundleConversation` の入力欄（textarea）を入力行数および幅変更に合わせて自動伸縮（fitToText / ResizeObserver）。
送信行（composer footer）を入力枠内へ同居させ、送信ボタンを左配置にして待機文言の長さによるボタン位置ズレを解消。
会話ログの1行目にChat名を見出しとして表示し、記録ダイアログの表示丈を調整。
`SupportConversation` のスクロールバーの幅・配色を DataGrid（.thoughts-list）と統一（webkit 8px）。変更: 7ファイル（+235 / -37行）。

### v1.5.26 feat: ストレージ層の本文取得命名整理（getBody）・TTThink構造明確化とAIChat入力表示改善
- 日付: 2026-09-20
- コミット番号: ab8f63a

ストレージ層（IStorageBackend / StorageManager / 各Backend）の本文取得メソッドを getContent から getBody に改名し、TTThink.Content（タイトル行+本文）との用語の混同を解消。
TTThink に TitleLine（1行目）と Body（本文）のgetterを追加し、BigQueryのtitle列・content列との保存・読込ライフサイクル（LoadContent）を明確化。
ContextService および各テストモックを getBody に統一。
BundleConversation の待機表示・エラー通知を composer footer（送信行）へ集約し、設定項目を「条件」「機能」「参照情報」に構造化。
SupportConversation の外側上下余白を除去して会話ログ・入力の表示領域を拡大。変更: 19ファイル（+240 / -91行）。

### v1.5.25 feat: AIChat会話面の整理（記録ダイアログ・設定の折りたたみ集約・案内の統合）
- 日付: 2026-09-19
- コミット番号: 17b9a01

会話欄に常時出ていたものを、使う頻度で置き直した。
「会話記録の確認」の一覧を廃止し、各一問一答の直下に記録アイコン（lucide file-json）を配置。押下で当該turnのJSONをダイアログ表示し、「保存する」で書き出せる。×と背景クリックの両方で閉じる。ダイアログ枠は「フィルター選択」（ColumnSortDialog.css）を流用し、位置だけ会話面に合わせた。
「参照情報・その他」を「条件・機能・参照情報・その他」に改称し、「この相談を課題として始める」と「Overviewの資料を使う」をこの中へ移動。入力帯に常時出るのは待機表示・保存失敗の通知・入力欄・送信のみになった。
Chat名の見出しを廃止（上のChat一覧の選択行に同じ名前が出ている）。欄外の「Enterで送信 · Shift+Enterで改行」を廃止し空欄時のプレースホルダへ統合。話者表示を「本人：」から「You：」に変更。変更: 8ファイル（+102 / -48行）。

### v1.5.24 feat: AIChatの入力操作を履歴のスクロールから分離し表示を簡素化（BundleConversation・SupportConversation）
- 日付: 2026-09-19
- コミット番号: a19902a

AIChatの会話欄は面全体が1つのスクロール枠で、入力欄・送信・課題化まで履歴と一緒に流れていた。
スクロールを会話ログだけに持たせ、Chat名を上端・入力帯を下端に固定。入力帯は領域の55%で頭打ちにして内側スクロールさせ、新しい回答はログを末尾へ自動で寄せる。
「この相談を課題として始める」は inputHeader として BundleConversation の入力帯へ移動。
表示を簡素化：一問一答の枠と区切り線を廃止、送信を枠なしの下線リンクに変更、スクロールバーの溝を透過にして scrollbar-gutter:stable で右余白へ食い込ませる。
保存済み会話のJSON書き出しと自動保存の案内を廃止（保存失敗時の書き出しは復旧手段として存続）。「会話記録の確認」は生JSONから1行要約へ変更。変更: 11ファイル（+266 / -64行）。

### v1.5.23 feat: パネル表示モードの命名整理（Think/Edit）とEditモードUI連携・見出し移動ショートカット修正
- 日付: 2026-09-18
- コミット番号: d53ee23

パネル表示モードの命名を Normal/Simple から Think/Edit へ統一（Application.PanelDisplay.Mode:Think / :Edit、ステータスバー・設定パネル・Status/Action定義）。
Edit モードへの切替時に Thinktank 種別フィルターを全ONに復帰し、Workout パネルの AiChat タブ非表示に伴う退避処理を実装。
見出し移動（TextEditor.CurrentFolding.Heading:VisiblePrev / :VisibleNext）の走査順序（昇順・降順）およびキーバインド（Alt+Up / Alt+Down）の整合性を修正。
変更: 16ファイル（+83 / -58行）。

### v1.5.22 feat: Thinktank相談でのOverview資料参照切替と参照上限ガード（BundleConversation・ContextService）
- 日付: 2026-09-18
- コミット番号: 330e349

ThinktankパネルのAIChatにて、Overview資料の参照有無を切り替えられるチェックボックスを追加（BundleConversation・SupportConversation）。
ContextService に maxSources 上限ガード（300件超え時の安全停止とエラー案内）を実装。
SupportChat.archive.test の fetch スタブを安全な形式に修正し、Thinktank_Status-Action-Binding の定義を整理。変更: 8ファイル（+59 / -18行）。

### v1.5.21 feat: パネルエリア開閉と幅モード制御（IsOpen:Toggle / :ToggleForEdit / OpenWidth）
- 日付: 2026-09-17
- コミット番号: ae6c59f

FocusedPanel.Area.IsOpen:Toggle / :ToggleForEdit（Shift+Q）によるパネル開閉と幅モード（User / ForEdit）切替を実装。
ToggleForEdit で開く際に他パネルの ForEdit 幅を User 幅へ安全に戻す排他制御を追加。
foredit 幅の割合調整（iPhone 100% / その他 30%）および Action 経由の変更を Status リスナーへ通知する連携不具合を修正。
WorkoutSettingPanel.Area.OpenWidth への Status ID 統一、DefaultShortcut・Thinktank_Status-Action-Binding を更新。

### v1.5.20 feat: サブ課題の到達状態を俯瞰表示（SubtaskList・subtaskProgress）
- 日付: 2026-09-17
- コミット番号: 1ee2aa2

SubtaskList に直接のサブ課題の検討・意思決定・実行・検証の到達状態（到達・再検討・対象外・未記録）を集計および個別表示する機能を追加。
thinkProgress の検証済み履歴から安全に到達状態を読み出す subtaskProgress サービスを実装（保留・残課題・本人確認根拠の折りたたみ表示対応）。
親パネル幅の一時拡張（useAiChatPanelWidth）を整理・削除。
docs/ThinkSupport/23・04_実装計画書・README・Thinktank_Status-Action-Binding を更新。変更: 15ファイル（+182 / -206行）。

### v1.5.19 fix: textarea の横方向リサイズを無効化しパネル幅に固定（BundleStatusView・SupportConversation）
- 日付: 2026-09-16
- コミット番号: 0ff450d

width:100%; min-width:100%; max-width:100%; box-sizing:border-box; resize:vertical; を指定し、
縦のみリサイズ可能にした。min/maxを両方100%にすることで横ドラッグが残したインライン幅も無効化。
変更: 2ファイル（CSSのみ、+18行）。

### v1.5.18 feat: AI提案から課題概要反映・目的と完了条件の引継ぎ・サブ課題追加（ProposalReview・SubtaskProposal）
- 日付: 2026-09-16
- コミット番号: d2cd004

Bundleを参照したAIChat回答から「課題の概要に反映する内容を確認」を表示し、
本人確認後にまとめて保存するProposalReview UIとproposalReviewサービスを追加。
Thinktank相談の課題化時に目的・完了条件をChatから引継ぐSupportConversationフローを追加。
次の行動一覧からサブ課題を追加するSubtaskProposal・SubtaskList UIを追加。
TTVaultにBundle課題概要の部分更新・サブ課題追加・Chat-Bundle関連IDの操作を追加。
BundleStatusView・BundleConversation・SupportChat・ThinktankAreaを更新。
aiNeutralCore.test・SupportConversation.test・proposalReview.test・taskSeed.testを追加。
docs/ThinkSupport/20〜22・04_実装計画書・16_Thinktank相談・READMEを更新。変更: 25ファイル（+580行）。

### v1.5.17 docs: Chat本文とAIChat履歴の統合方針・動作・実データ照合記録を追加
- 日付: 2026-09-16
- コミット番号: a0355dc

Chat本文とAIChatのthinkConversations統合方針、旧形式の復元ルール、
保存失敗時の再試行挙動を整理したdocs/ThinkSupport/19を追加。
実データ照合記録（Chat ID 2026-09-09-141300、旧本文12件＋新会話1件）を記載。
docs/ThinkSupport/02_UI・04_実装計画書・13_P3_AIChat接続・READMEを更新。変更: 5ファイル。

### v1.5.16 feat: 会話インタビューの候補採用と保存フローを整備（conversationRecord・BundleConversation）
- 日付: 2026-09-16
- コミット番号: 1e241dc

conversationRecordに候補採用・拒否・修正の操作と採用履歴を追加。
conversationRoutesに採用操作エンドポイントと採用結果の会話保存を追加。
BundleConversation.tsxで候補の採用・拒否・修正UIを実装、採用済み項目の確認表示を整備。
ConversationService.tsのリクエスト形式を更新。
conversationRoutes.test・BundleConversation.testを更新。変更: 6ファイル（+75 / -16行）。

### v1.5.15 feat: AIインタビュー優先UIとGemini思考支援AI接続（BundleStatusView刷新・GeminiAdapter追加）
- 日付: 2026-09-16
- コミット番号: 22abd3b

Overview分析の先頭に「AIと整理する」を配置し、課題概要手入力・到達状態・Agent・
外部連携・File Search設定を「詳細な記録・進捗・連携」へ折りたたんだ。
AIProvider.tsにGeminiアダプターを追加（既定停止、実APIキー未設定）。
conversationRecord・ConversationService・conversationRoutesにインタビュー形式の
問い・候補・採用操作を追加。BigQueryServiceにGemini向けBQ書込を追加。
BundleConversation.tsx/cssを刷新（インタビューUI・採用操作・送信範囲表示を整理）。
BundleStatusView.tsx/css/testを大幅更新（折りたたみ構造・AIと整理タブを追加）。
OverviewArea・OverviewTabBar・SupportConversation・BundleAgent/External/Progress CSSを更新。
docs/ThinkSupport/17_AIインタビュー優先UI.md・18_Gemini思考支援AI.mdを追加。変更: 26ファイル（+386 / -122行）。

### v1.5.14 feat: Thinktank相談の課題化（AIChat選択から課題Bundleを作成してOverviewで開く）
- 日付: 2026-09-15
- コミット番号: bc295b0

ThinktankのAIChatで選択したChatを課題Bundleとして登録する操作を追加。
「この相談を課題として始める」ボタンから課題名を確認・編集し「作成してOverviewで開く」で保存。
課題Bundleの先頭行に課題名、Bundle本文の*行と関連IDにChatIDを保存。
会話本文はBundle複製せず選択Chatのまま維持。
TTVaultにBundle作成とChatID登録メソッドを追加（TTVault.ts）。
SupportConversation・SupportChat・ThinktankAreaを更新。
SupportConversation.test/aiNeutralCore.testにテストを追加。
docs/ThinkSupport/16_Thinktank相談の課題化.mdを追加。変更: 9ファイル（+124行）。

### v1.5.13 fix: BundleConversation の連続対話修正（回答保存後の自動再取得）
- 日付: 2026-09-15
- コミット番号: 15e8f5e

回答保存成功後に履歴・参照資料・接続状態を自動再取得し、2回目の送信を可能にした。
保存のみの再試行が成功した場合も同様に再取得を実行。
準備失敗時は「再試行」を表示し、質問下書きを保持して再取得だけ行う（AIは呼ばない）。
画面切替後は追加の再取得を行わない。BigQuery以外では自動準備を実行しない。
UIテストに2回目の送信・下書き保持・既存テスト補完を追加（BundleConversation.test.tsx）。
docs/ThinkSupport/15_連続対話と課題ライフサイクル.mdを追加。変更: 4ファイル（+75行）。

### v1.5.12 refactor: P3 AIChatのUI整理と会話ルート機能拡充（Bundle選択統合・切替廃止）
- 日付: 2026-09-15
- コミット番号: c071e14

AIChat内の「AIに相談する」「これまでの会話」切替とBundle選択重複UIを廃止。
各画面の既存Bundle選択を相談対象として活用し、パネル別のChat表示範囲を整理。
conversationRoutes・ConversationServiceにBQ向けChatファイル一覧取得・会話保存を追加。
BigQueryServiceにconversation向けBQ書込を追加、conversationRecordを更新。
SupportChat・SupportConversation・BundleConversationのUI/ロジックを整理・簡素化。
Overview/ReThink/Thinktank/Workout各AreaとMenuRibbonを更新。
useSupportChats・ConversationService・index.css・BundleStatusView.cssを更新。
変更: 33ファイル（+436 / -273行）。

### v1.5.11 fix: Workout>AIChatの文字色が地色に埋もれる問題を修正
- 日付: 2026-09-15
- コミット番号: b6a6dcc

Workoutパネルは地色がリボン色（濃色）のため PanelArea.css が明るい文字色を継がせるが、
AIChat面だけは明るい地色（--workout-area-bg）に切り替わるため文字が読めなくなっていた。
.support-chat-host に .support-chat と同じ文字色(#2c3e6f)を明示し、タブ（AIに相談する／
これまでの会話）と相談ビューの双方を4パネル横断で同一配色に統一。
あわせて SupportConversation の select と BundleConversation の textarea の地色を
--bg-primary（暗色テーマ用 #1e2030）から AiChatView 入力欄と同じ明色系に変更し、
文字色が濃いOverview等で黒地に黒文字になっていた逆向きの不具合も解消。
Overview/Workout/ReThink の3パネルで文字色 rgb(44,62,111) の一致を実機確認（コントラスト比 約9:1）。
変更: 2ファイル（+12行 -3行）。CSSのみのためサーバービルドは不要。

### v1.5.10 feat: P6 BundleとFile Searchストアの対応管理を追加（FileSearchBindingService）
- 日付: 2026-09-14
- コミット番号: 6016010

FileSearchBindingServiceとfileSearchBindingRecordでBundle・Vault・ストアIDの対応を保存・変更・解除。
BundleFileSearchBinding UIを追加し、BundleStatusViewに統合。
FileSearchProvider・fileSearchRoutesにストア対応APIを追加。
FileSearchClientにバインディング操作メソッドを追加。
FileSearchConnection・BundleExternal・SupportChat/SupportConversationを更新。
資料アップロード・検索・外部ストア作成削除は未実装。
docs/ThinkSupport/14_P6ストア対応の保存.mdを追加。変更: 19ファイル（+404行）。

### v1.5.9 feat: P3 AIChatへの資料付き対話接続とSupportConversation追加
- 日付: 2026-09-14
- コミット番号: d9b0f29

各パネル（Thinktank/Overview/Workout/ReThink）のAIChatに「資料に基づく対話」「旧会話の履歴」切替を追加。
SupportConversation.tsxで新対話入口（Bundle選択・送信範囲確認）を実装（SupportConversation.css/test）。
BundleConversation.tsxを更新し、SupportConversationとの接続を整備。
SupportChat.tsxに切替ロジックを追加、AiChatView/SupportChat/ChatMediaのCSS微調整。
docs/ThinkSupport/13_P3_AIChat接続.mdを追加。変更: 12ファイル（+179行）。

### v1.5.8 fix: AiChatView・SupportChatのCSS調整（右パディング縮小・コンテキスト欄の最大高さ制限）
- 日付: 2026-09-14
- コミット番号: e0bf0c1

AiChatView: 右パディングを12px→8pxに縮小（スクロールバーとの余白過多を解消）。
SupportChat context欄: flex:0 0 auto → flex:0 1 auto＋max-height:45%＋overflow-y:autoに変更し、
決定事項が伸びて会話ログを押し出す問題を解消。

### v1.5.7 feat: P6外部資料連携の基盤実装（externalRecord・FileSearchProvider・BundleExternal）
- 日付: 2026-09-14
- コミット番号: 65efc13

OverviewにBundle「外部資料連携」UIを追加（BundleExternal.tsx/css）。
外部資料URLとMarkdown書き出しを保存するexternalRecord.ts・externalRoutesを実装。
Gemini File Search接続確認のためのFileSearchProvider・fileSearchRoutesを追加。
FileSearchConnection UIで読み取り専用の接続状態を確認できるよう実装。
ExternalService・externalBackupでクライアント側サービスを整備。
SupportChat・AiChatView・ChatMedia・WorkoutSettingAreaのCSS更新。
実API呼出し・自動同期・デプロイは未実施。
docs/ThinkSupport/11_P6実装記録・12_P6復元とFileSearch接続確認を追加。変更: 29ファイル（+1,015行）。

### v1.5.6 feat: P5 AgentServiceとBundle内資料ジョブ処理の基盤実装（AgentService・BundleAgent）
- 日付: 2026-09-14
- コミット番号: 0c56044

BundleメタデータのthinkAgentJobs領域にジョブを保存するagentRecord.tsを追加。
AgentServiceで要約・比較ジョブの登録・実行・中断・再試行・成果物管理を実装。
agentRoutesで /api/think-support/agent を既存認証内側に登録。
OverviewにBundleAgent UIを追加（BundleAgent.tsx/css）。
BigQueryServiceにAgent向けBQ書込を追加。
外部検索・NotebookLM同期・音声・実API呼出しは未実施。
docs/ThinkSupport/10_P5実装記録.mdを追加。変更: 16ファイル（+739行）。

### v1.5.5 feat: P4進行・到達状態と再開支援の基盤実装（progressRecord・BundleProgress）
- 日付: 2026-09-14
- コミット番号: 29c7eeb

到達状態を検討/意思決定/実行/検証の4項目で記録するprogressRecord.tsを追加。
ProgressServiceとprogressRoutesで保存・取得APIを実装。
OverviewにBundleProgress UIを追加（BundleProgress.tsx/css）。
BundleConversation・BundleStatusViewを更新。
実データ移行・外部AI送信・デプロイは未実施。
docs/ThinkSupport/09_P4実装記録.mdを追加。変更: 15ファイル（+475行）。

### v1.5.4 feat: P3引用付きテキスト対話の基盤実装（AIProvider・ConversationService・BundleConversation）
- 日付: 2026-09-14
- コミット番号: 0c9785f

AIProviderインターフェイスと停止Provider・OpenAIアダプターを追加（server/services/AIProvider.ts）。
ConversationServiceとconversationRecordで会話・引用・提案の保存を実装。
会話ルート /api/think-support/conversations を既存認証内側に登録（conversationRoutes.ts）。
OverviewにBundleConversation UIを追加（BundleConversation.tsx/css）。
src/services/ConversationService.tsでクライアント側サービスを実装。
実API送信・AIキー有効化・デプロイは未実施（停止Providerのまま）。
docs/ThinkSupport/08_P3実装記録.mdを追加。変更: 15ファイル（+788行）。

### v1.5.3 feat: AI-neutral基盤への移行とP2 Overview・ThinkSupport記録の整備
- 日付: 2026-09-14
- コミット番号: e0ab98f

SupportChat・ChatApiService・ContextServiceをAI-neutral構成へリファクタした。
BundleThoughtSupport・ContextSnapshotViewを新設し、OverviewにBundleコンテキスト表示を追加。
chatRoutes・bigqueryRoutes・BigQueryServiceに思考支援記録API（thinkSupportRecord）を追加。
useAiProviderAvailability・TTVaultの整理と、各パネル（Overview/ReThink/Thinktank/Workout）の
TabBar・Areaを更新。legacy/archive/testファイルを保存。
docs/ThinkSupport/に07_P0-P2統合記録と docs/AI_NEUTRAL_MIGRATION.md を追加。
変更: 46ファイル（1,949行追加 / 583行削除）。

### v1.5.2 docs: 思考支援の設計文書群（docs/ThinkSupport/）を追加
- 日付: 2026-09-13
- コミット番号: 99dfe78

現行ソースから確認したUI・データ構造と、検討した方針・設計案を整理した資料7件を追加した。
実機確認や外部API実証を終えた仕様書ではなく、記述は「現状／合意方針／設計案／要確認」に
区分してある。現状確認の基準は `codex/ai-neutral-foundation` の `f69259c`。
`README.md`（文書構成・記述の区分・共通の前提・確認に使ったソース）、
`01_思考支援の枠組み.md`（目的・AIの責務・共通コンテキスト・進行と終結）、
`02_UIの機能と役割.md`（現在の4パネル・操作の役割・制約・将来の配置案）、
`03_NotebookLM連携と対話インターフェイス.md`（同期・ID対応・検索範囲・テキスト/音声/
Agentの接続案）、`04_実装計画書.md`（段階別成果物・依存関係・受け入れ条件・未決事項）、
`05_P1実装記録.md`（読み取り専用ContextServiceの実装・制約・検証進捗）、
`06_P2実装記録.md`（Overviewの手動編集・BQ保存・競合比較と検証進捗）の構成。
コード変更は無し。

### v1.5.1 docs: 過去の計画・仕様・メモ類を整理し、docs を現行参照分のみに絞る
- 日付: 2026-09-13
- コミット番号: 6edde31

役目を終えた設計資料・レビュー報告・作業メモを76件削除した。残したのはコードから
実際に参照している4件のみ：`docs/DefaultShortcut.md` と `docs/DefaultColor.md`
（起動時に `?raw` で読み込む）、`docs/DefaultSearchTag.md`（`server/routes/systemRoutes.ts`
がリクエストのたびに直接配信する）、`docs/Thinktank_Status-Action-Binding.md`
（Action/Status の仕様書）。
削除したのは `PROJECT_REVIEW_REPORT*.md`（2件）、`docs/260507_Implementation Plans/`（6件）、
`docs/260606_Thinktank仕様書/`（8件）、`docs/260606_memos/`（14件）、
`docs/260720 Thinktankすること/`（3件）、`docs/reference/`（28件）、および
`docs/slides/`・`readme.txt`・`ThinktankWeb_*.md`・`Thinktank_AI_*.md`・
`ThoughtSupport_UI_Plan.md`・`CloudRun_Deploy.md` ほか。
`src/` `server/` `electron/` `vite.config.ts` が参照する docs パスは上記4件のみで、
削除対象への参照が無いことを確認した。内容は git 履歴から復元できる。
型検査・server ビルド・テスト187件パス。

### v1.4.59 docs: Status-Action-Binding に未記載のAction/Statusを追記し記載の齟齬を解消
- 日付: 2026-09-11
- コミット番号: 10ec1bb

TTActions レジストリ（src/views/TTActions.ts）と TTUIStateManager の PROP_SPECS を
docs/Thinktank_Status-Action-Binding.md と突き合わせ、登録済みで未記載だった Action 13件 /
Status 3件を、ファイルのフォーマット（## Action：／## Status：＋ description / key /
current / default / type / candidates）に従って追記した。
追記した Action は Application.Resource.RollbackFocusedThink・RollbackAll（BigQuery time
travel の復元APIが未実装でUIの受け皿のみである旨を明記）、Application.Date:Next・:Prev
（対応する Status が PROP_SPECS に未登録で実行しても値が変化しない旨を明記）、
Application.Status.ExMode:None、短縮表記の ExMode:ExApp・:ExOpt・:None、
Application.FocusedArea.Name:next・:prev（小文字登録）。
追記した Status は WorkoutPanel.Panes.Count（旧 WorkoutPanel.Pane.Count からのリネーム履歴
だけが残り定義本体が無かった）、TextEditor.Bullet.StyleNum、TextEditor.Comment.StyleNum。
IsVisible 系6つのトグルは :Toggle / :toggle の両ActionIDが同一ハンドラに解決される旨を
注記だけにとどめ、重複エントリは作っていない。
あわせて記載の齟齬を解消した。ToolBar.HighlighterMode.Text:AddContentSearchKeywordFlag と
:AddTitleSearchKeywordFlag はコード上 PROP_SPECS の Status なので見出しを Action から
Status へ修正。コードに実体が無い FocusedPanel.Filter.ContentType:Action（実体は
FocusedPanel.Filter.FocusedIcon:Action）と TextEditor.FoldingHeader（色の実体は
docs/DefaultColor.md の TextEditor.FoldingHeader.*）は削除した。
色系 Status は DEFAULT_COLOR_ENTRIES から動的生成され docs/DefaultColor.md で一括定義する
既存方針のため、個別追記の対象外とした。
本ファイルは TTUIStateManager が ?raw で取り込んで起動時に解釈するため、CRLF を維持している。


### v1.4.58 feat: バンドル列・再開カードの上下分割・設定Loadのリセット方式化とAIChatの配色調整
- 日付: 2026-09-10
- コミット番号: de9ebce

Think一覧・AIChat一覧に「バンドル」列（対象Bundle名）を追加。`src/utils/bundleNames.ts`
で thinkID→Bundle名を O(n) で一度だけ構築し、ソートのコンパレータと描画は `Map.get` のみに
することで、`supportRecord()`（約30項目の生成）が O(n log n) 回走るのを避けた。列順は
バンドル/タイトル/作成日(ID)/更新日/種別/キーワード/関連ID。
「前回・現在・次」は `<details>` をやめ、Chatエリアを上下に分割する構成へ変更。会話ログと
同じ表示部を使うため `AiChatView` から `AiChatLog` を切り出して共有し、区切りは他の
スプリッターと同じ作り（通常色=パネル色、hover=FocusingBorder）のセパレーターにした
（既定は高さ0で非表示、ドラッグで表示量を決める）。処置結果・エラー表示に「×」ボタンを
追加し、表示が空のときはヘッダー帯自体を隠すようにした。ヘッダー背景を `--support-area-bg`
で明示して Workout だけ暗色だった不整合を解消し、エラー文字色を4パネル一律で暗くして
コントラストを 1.7〜1.9:1 から 4.9〜5.7:1（WCAG AA）へ改善。
`SUPPORT_POLICY` に「挨拶や意図確認だけでは operation を出さず未分類のままにする」
「`record.current`/`next` は毎回1文80文字以内で更新する」を追加。`useSupportChats` は
Pane以外で開始した未分類Chatを Thinktank 一覧へ集約するようにした。
`SupportRecord.history` は直近20件で頭打ちにし、冪等判定用の operationId は `appliedOps`
に200件まで別途保持（実測で34ターン100KBまで肥大化していたため）。
`TextEditor.{KeyBinding,ColorBinding,SearchTag}.Load` を「Defaultへリセットしてから適用」
に変更し、実行回数によらず常に Default + Memo になるようにした。
あわせてパネル初期幅を調整（Thinktank/Overview 280、ReThink 320、Workout設定 220）。
テスト187件パス、型検査・本番ビルド成功。

### v1.4.57 feat: Chat一覧に種類・状態フィルタを追加、AIChat入力欄に説明選択と管理変更取り消しを移設
- 日付: 2026-09-09
- コミット番号: c26c861

`src/components/ThinktankPanel/ChatListFilters` を新設し、管理Chatを種類
（TODO/PROJ/ASK/EVNT/LOOP/未分類）と状態（未着手〜中止/状態未設定）のアイコンで
絞り込めるようにした。初期表示は全種類・完了/中止のみ非表示で、`ThinktankChatMemoPicker`
の「完了・中止も表示」チェックを置き換え。`FilterSelectDialog` に「種類」「状態」の
表示切替（type 非表示時のみ有効）を追加。`AiChatView` は入力欄フォーカス時に
「説明の長さ」セレクタと「直前の管理変更を戻す」（返信アイコン）を表示し、`SupportChat`
ヘッダーから移設した。`docs/Thinktank_AI_EntryUser_Manual` を新UIに合わせて更新し、
開発者向け読解サマリ `docs/Thinktank_AI_ThoughtSupport_CodeSummary` を追加。
テスト182件パス、型検査成功。

### v1.4.56 feat: AIChat思考支援の基盤実装（ThoughtSupport）と各パネル整理、AIモデル設定を追加
- 日付: 2026-09-09
- コミット番号: 677c0ee

運用仕様案に沿って、相談ごとにAIが必要な視点を選ぶ思考支援の基盤を追加した。
`src/components/ThoughtSupport/`（SupportChat）と関連 hooks/services
（`thoughtSupport` / `thoughtSupportEffects` / `openSupportChat` / `useSupportChats` /
`useSupportSelection` / `storage/localMetadata`）を新設し、Thinktank・Overview・
ReThink・Workout の各 Area／SettingArea と ChatMedia の共通ロジックを ThoughtSupport
側へ寄せて整理（大幅な行数削減）。AIモデル設定を `server/config/aiModels.ts` と
`src/services/aiModels.ts` に集約し、Gemini 向け `geminiParts` を追加。Electron に
`vaultSave.cjs` を追加し `main.cjs` を整理。あわせて実装内容・確認方法、簡易ユーザー
マニュアル各種、推奨ショートカット案、追加UI案、初心者ガイド（`docs/slides/`）を
追加した。`.gitignore` に MS Office 一時ロックファイル（`~$*`）を追加。
テスト179件パス、型検査・server ビルド成功。

### v1.4.55 feat: Think一覧・種別フィルタのHTMLアイコンをfile-codeに統一、思考支援運用仕様案を追加
- 日付: 2026-09-08
- コミット番号: 8d6b5db

Thinktank/Overview の Think一覧で、種別フィルタのアイコンと一覧各行の種別アイコンについて、
`html` を `Globe` から `FileCode`（file-code）に変更し、フィルタと一覧行の表記を統一した。
`nettext`（WebText）は従来どおり `Globe` のまま。
あわせて、これまでの議論を統合した運用仕様案
`docs/Thinktank_AI_ThoughtSupport_Operation.md` を追加（今回は文書化のみで、将来仕様を
実装済みとは扱わない）。

### v1.4.54 feat: HTML Media対応、BundleStatusView、managedChatを追加
- 日付: 2026-09-07
- コミット番号: 401ff2e

思考支援UIを追加（詳細はdocs/ThoughtSupport_UI_Plan.md参照）。
Overview「Bundle分析」に「この課題の状況」を追加し、対象Bundle配下の管理Chatを
タイトル解析（種類:担当｜[状態]タイトル、TODO/PROJ/ASK/EVNT/LOOPを認識）した
状態別一覧として表示、各行からWorkoutで元Thinkを開けるようにした。
Memo/Chat/Tableと同じContentTypeとして`html`を新設し、隔離iframe（スクリプト・
フォーム送信・外部通信は禁止、閲覧専用）でのHTML表示とテキストエディタでの
ソース編集を切り替え可能にした。TextEditor設定から`.html`/`.htm`の取り込み・
書き出しにも対応。既存142件のテストに加えHTML保存・再読込テストを1件追加。

### v1.4.53 feat(texteditor): SearchTagのVaultメモ読込を追加、KeyBinding.Loadのマージ不整合を修正
- 日付: 2026-09-07
- コミット番号: f93fffa

TextEditor.SearchTag.Load/Reset を追加。Vault内の「ThinktankSearchTag」というMemoを
検索し、docs/DefaultSearchTag.mdと同じID,Description,URL形式でタグ定義を上書きする
（id一致分のみ置換、他は維持）。DefaultSearchTag.mdはサーバーAPI経由で配信されるため
サーバーは無改修とし、クライアント側の2消費モジュールにサーバー取得分とVault上書き分を
分けて持たせ、idキーでマージするよう変更した。
あわせて、TextEditor.KeyBinding.Loadが従来「メモに書かれていないショートカットが消える」
不整合な挙動だった問題を修正（現在の設定へid一致分だけをマージするmergeContent()を新設）。
Workout>TextEditor設定>設定に「タグ設定」項目を追加し、「Color設定」は「色設定」に改名。

### v1.4.52 chore(git-update): README.md追記項目にコミット済みバージョン番号を追加
- 日付: 2026-09-07
- コミット番号: 3522995

git-updateスキル（.claude/skills/git-update/skill.md、.agent/skills/git-update/skill.md）を
更新し、README.mdへ追記するエントリに「コミットしたバージョン番号」を含めるようにした。
以後のエントリは見出しに `v{version}` を付す形式になる。

### docs: 完了済みの実装依頼を各カタログセクションへ整理・統合
- 日付: 2026-09-07
- コミット番号: 0b8a204

docs/Thinktank_Status-Action-Binding.md の先頭にある実装依頼欄（AIへの指示欄）で
対応完了していたエントリ（TextEditor.CurrentEditor.CursorPos:Focus、
ToolBar.HighlighterMode.Text の Content/Title 絞り込みキーワードフラグ2件）を、
それぞれ該当するカタログセクション（# TextEditor Cursor、# Status）へ移動・統合し、
依頼欄を次の依頼に備えて整理した。

### feat(texteditor): Vaultメモからキー設定・色設定を読み込むアクションを追加
- 日付: 2026-09-06
- コミット番号: da7e0ff

TextEditor.KeyBinding.Load/Reset と TextEditor.ColorBinding.Load/Reset を追加。
Vault内の「ThinktankKeyBinding」「ThinktankColorBinding」というMemoを検索し、
見つかればそれぞれショートカット設定・色設定を上書きする（Resetは各Defaultファイルに戻す）。
色設定側は多数プロパティの一括適用でUndoスタックがスパムされないよう、
TTUIStateManagerにpushUndoを迂回できるapplyProperties()を新設。
Workout>TextEditor設定>設定に「キー設定」「Color設定」項目（Star/Powerアイコン）を追加し、
docs/Thinktank_Status-Action-Binding.mdに4アクションをカタログ追記した。
