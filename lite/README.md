# Thinktank Lite（簡易版）

本体（Thinktank）が書いた ThinkファイルFolder の `.md` を、**一覧から選んで閲覧・編集すること**だけに絞った簡易版です。
配布フォルダの `ThinktankLite.ps1` を Windows PowerShell 5.1 で実行すると、WebView2 で一覧とエディタが開きます。

## できること / できないこと

| できる | できない（本体を使う） |
| --- | --- |
| Think 一覧（更新の新しい順・タイトルと ID で絞り込み・種別ボタン） | AI（AIChat・AIView・MCP） |
| 全文検索（本体と同じ「コンテンツで絞り込み」欄・書き方） | AI 検索 |
| テキストエディタ（Monaco。本体と同じ見出し・タグ・URL の色付け） | Firestore・Google Drive・GAS 連携、同期 |
| 見出しの折り畳み（畳んだ状態は本体と共有） | 複数 Pane・Table・HTML などの特別な表示 |
| リンクタグ：右クリック / Alt+Enter で `[memo:ID]` 等を開く、URL・パスは既定のアプリで開く | 検索の索引作り（本体の索引は使わず、ファイルを直接読む） |
| 検索タグ・経路（`[Google:語]`・`[GoogleRoute:A,B]` など）を既定のブラウザで開く。`#見出し` へ飛ぶ、`[kw:語]` で検索 | `[Mail:]`・`[Chat:]`・`[AI:]` タグ、link のタイトル取得（GAS） |
| タグのメニュー（Shift+Alt+Enter / ダブルクリック）：タグを外す・選びなおす、`:ToTag` / `:FromTag` | スナップショット、ゴミ箱からの復元 |
| D&D：一覧の行をエディタへ→開く、Alt+ドロップ→参照タグを挿入。Explorer のファイル・URL→挿入方法のメニュー、Alt+ドロップ→link ファイルを作ってタグを挿入 | |
| Highlighter（下の帯の欄。本体と同じ書き方・オプション・移動キー） | |
| 色設定メモ「ThinktankColorBinding」（本体と同じ形式で、パネル・エディタの色を上書き） | |
| Markdown 表示（本体と同じ整形） | |
| 新しいメモ・削除（trash フォルダへ移す） | |

## 使い方

1. Windows の開発用 PC（Node.js が入っている）で配布フォルダを作る

   ```bash
   npm run lite:build
   ```

   `release-lite/ThinktankLite/` に起動スクリプト、C# ソース、画面、WebView2 の DLL が揃います。
   ビルド後はリポジトリ内の `lite/host/ThinktankLite.cmd` からも、この配布版を起動できます。
2. フォルダごと使う PC にコピーし、`ThinktankLite.cmd` をダブルクリックします。Windows PowerShell から直接 `.\ThinktankLite.ps1` を実行することもできます。
   初回はスクリプトが C# をコンパイルします。次回以降はソースと SDK の版が同じなら Lite 専用のキャッシュを使います。
3. 初回は左の「ThinkファイルFolder」で、本体のローカル運用のフォルダ（`thinks/` がある所）を選んで「開く」。
   次回からは前回のフォルダと、最後に開いていた Think を開きます。

| 操作 | キー・マウス |
| --- | --- |
| 保存 | Ctrl+S（ほかに、打つのを止めて3秒後・エディタから離れたとき・閉じるときに自動で保存） |
| カーソルの位置のタグ・URL・パスを開く | 右クリック / Alt+Enter |
| カーソルの位置のタグのメニュー | ダブルクリック / Shift+Alt+Enter |
| 畳む / 開く | 見出しの左の ∨ / Ctrl+Shift+[ ・ Ctrl+Shift+] |
| 戻る / 進む | 上の ← → / Alt+Backspace（戻る） |

### 全文検索と種別ボタン

一覧の上の「コンテンツで絞り込み」欄に語を入れて **Enter** で検索します（入力を変えるか × で元の一覧に戻ります）。
書き方と結果は本体の Think一覧の検索と同じです。

- 空白で区切った語は「すべてを含む」。語は本文（frontmatter を除く）・タイトル・タグのどこにあってもよい。大文字小文字は区別しない
- `title:語` `tag:語`（`kw:`） `type:table`（`category:`、種別名と完全一致） `id:2026-12` で項目を指定できる
- 更新の新しい順に最大200件。検索の前に、エディタの書きかけは保存されます

その下の種別ボタンで、メモ、テーブル、Skill など、一覧と検索結果に出す種別を選びます。
右端のボタンで全選択 / 全クリア。選んだ種別は設定に残ります（既定は全種別）。種別の無い手置きの `.md` はメモとして扱います。

本文はホストがファイルを直接読んで照合し（簡易版を開いている間は読んだ本文を覚えておくので、2回目からは速い）、一致した ID だけを画面へ返します。

### キー割り当て

エディタのキー割り当ては本体と同じです。本体の `docs/DefaultShortcut.md` の TextEditor の行を読み、
簡易版にある機能の行だけを使います。主なもの:

| 種類 | キー |
| --- | --- |
| カーソル | Ctrl+P / N（行）、Ctrl+B / F（ワード）、Ctrl+A / E（行頭・行末→全選択）、Ctrl+H（1文字消す） |
| 見出し・折り畳み | Alt+↑↓ / Alt+P・N（見出しへ移動）、Alt+←→ / Alt+B・Shift+B（段階的に畳む・開く）、Alt+Shift+↑↓（兄弟の先頭・末尾）、Alt+Ctrl+P（親）、Alt+Shift+! " # $（全部畳む・Lv1・Lv2・全部開く）、Ctrl+I / Shift+Ctrl+I（折り畳みレベル） |
| 編集 | Ctrl+/ ・ Shift+Ctrl+?（行頭の記号）、Ctrl+. ・ Shift+Ctrl+>（コメント記号）、Shift+Ctrl+V（Markdown の見出しを合わせて貼り付け）、Ctrl+Z / Y |
| 検索 | Shift+Ctrl+F（検索）、Shift+Ctrl+H（置換） |
| 日付（ExDate） | Alt+T で日付を入れ、Alt を押したまま Y・M・D・7（Shift で戻す）、T（書式）、W（曜日）、H（時刻）、N（今）、Q（元に戻す） |
| Highlighter | Alt+X（欄へ。欄で Alt+X / Esc / Enter でエディタへ戻る）、Alt+H（選択した語を足す）、Alt+W / S（前・次の一致）、Shift+Alt+W / S（先頭・末尾） |
| 表示（ExOpt） | Alt+O のあと Alt を押したまま L（行番号）・W（折り返し）・M（ミニマップ）・F（全角スペース）・U（エラー文字）・B（括弧の色）。設定は次回も残ります |

ExDate・ExOpt の間は、下の帯に `[ExDate]` などと出ます。修飾キーをすべて離すと終わります。
本体と同じく、Vault に「ThinktankKeyBinding」という名前のメモがあれば、その表の行で既定を上書きします
（本体の「キー設定」の Load と同じ形式。メモを直すとすぐ反映）。
ツールバーの外部検索・ペイン・パネル切り替えのキーは、簡易版に無い機能なので効きません。

### Highlighter と色設定メモ

- 下の帯の Highlighter 欄に、カンマで区切った語を入れると、語ごとの色でエディタを強調します。
  aA（大文字小文字）・.*（正規表現）・全半（全角半角を区別）は本体と同じです。中身とオプションは設定に残ります。
- 全文検索の語と、タイトルの絞り込みを Enter で決めた語は、Highlighter に足されます。
- Vault に「ThinktankColorBinding」という名前のメモがあれば、本体の `docs/DefaultColor.md` と同じ形式の行で色を上書きします（メモを直すとすぐ反映）。

### 開けるフォルダ

- **ローカル運用のフォルダ**（`thinks/`・`trash/`・`system/index/` がある）… 閲覧・編集できます。
- **Markdownバックアップ**（`vault_ver2/`。Firestore 運用の本体が書き出すもの）… **閲覧のみ**。
  本体が Firestore から上書きするので、ここで直しても消えてしまうためです。
- それ以外の、`.md` が直接入ったフォルダ … 閲覧・編集できます（索引は作りません）。
- 空のフォルダで「新規作成」を押すと、ローカル運用のフォルダの形を作ります。

### 本体と一緒に使うとき

- 保存の形式（frontmatter・`.support.json`・ThinkID・trash の名前）は本体と同じです。
  簡易版で直した Think は、本体からは「別の端末で直したもの」に見えます
  （`system/index/shard-lite-<PC名>.json` に記録し、本体が一覧を読み直すときに気づきます）。
- 保存の直前にファイルを読み直し、他（本体など）で更新されていたら上書きするか聞きます。
  上書きを取り消した場合やディスクへの保存に失敗した場合は、別のメモへ移ったり閉じたりせず、編集中の内容を残します。
  上書きするときは、他の版を `trash/<ID>.overwritten-<日時>.md` に残します。
- 本体が起動しているとき、簡易版は下の帯に注意を出します。同じ Think を両方で同時に直さないでください。

## 仕組み（本体との対応）

```
lite/host/LiteBoot.cs         起動の入口。コンパイルした DLL をバイト列で読むため、WebView2 DLL の見つけ方を先に登録する
lite/host/LiteHost.cs         ウィンドウと WebView2（本体の electron/main.cjs に当たる）
lite/host/LiteBridge.cs       画面からの依頼を受ける窓口（本体の preload / IPC に当たる）
lite/host/LiteVaultFiles.cs   フォルダの読み書き（本体の electron/vault/*.cjs に当たる。書き込みは一時ファイル→置き換え）
src/lite/                     画面（React）。本体の部品・関数をそのまま使う
  LiteApp.tsx                 ApplicationContainer > ApplicationLayout [ThinktankPanel | WorkingPanel] + StatusBar
  useLiteController.ts        画面の状態と操作（本体の TTApplication / TTActions を小さくしたもの）
  models/LiteVault.ts         .md / .support.json の読み書きと版の確かめ（shared/vaultFormat.ts・conflict.ts・searchIndex.ts を使う）
  host/                       ホストとのやりとり（webview2Host.ts）と、ブラウザ・テスト用の見本（mockHost.ts）
  components/                 一覧（ThoughtsList の見た目）、エディタ（TextEditorMedia の装飾・折り畳み）、Markdown 表示
scripts/build-lite.mjs        配布フォルダを作る（npm run lite:build）
vite.lite.config.ts           画面のビルド設定（本体の vite.config.ts とは別）
```

本体のエディタのアクション（タグの操作・D&D の挿入・Highlighter の移動）は、読むアプリの部分を型で定めてあり（`src/views/actions/actionHosts.ts`）、
簡易版はその型を満たす小さな受け口を渡して、本体と同じ登録関数をそのまま使います。
画面は WebView2 の仮想ホスト（`https://thinktank-lite.example/`）から読み、HTTP サーバーは立てません。
配布用の画面には CSP を付け、Think の本文に紛れた HTML から外へ通信できないようにしています。

## 必要なもの・制限

- 実行には Windows 10 / 11、.NET Framework 4.6.2 以降、Microsoft Edge WebView2 Runtime が必要です。
- 起動時には Windows PowerShell 5.1 の `Add-Type` を使います。WebView2 SDK は初回のみ NuGet から取得し、`tmp/lite-sdk/` にキャッシュします。
- コンパイル結果は `%LOCALAPPDATA%\ThinktankLite\cache` に保存します。Windows の実行ポリシーとアプリ制御が適用されます。
  スマート アプリ コントロールや WDAC が有効な PC では、署名の無い DLL をファイルから読むのが止められる（0x800711C7）ため、
  この DLL はファイルからではなくバイト列で読み込みます（`LiteBoot.cs`）。それでもアプリ制御がコンパイル自体を止める環境では起動できません。
- WebView2 SDK の DLL は、起動のたびに `%LOCALAPPDATA%\ThinktankLite\lib\<版>` へ書き写して読みます。
  .NET Framework は、Google ドライブなどの仮想ドライブ・ネットワーク上の DLL や、ダウンロードした zip から展開した DLL を読まない（0x80131515）ためで、配布フォルダはどこに置いても動きます。
- 設定（開いたフォルダ・一覧の幅など）は `%LOCALAPPDATA%\ThinktankLite\settings.json` に置きます。

## 開発

```bash
npm run lite:dev
```

ブラウザで http://localhost:5174/ を開くと、メモリ上の見本ホストで画面を確かめられます（ファイルには書きません）。

```bash
npm test
```

`src/lite/**/*.test.ts` を含みます。`LiteVault.test.ts` は、簡易版が保存したものを本体の VaultEngine で読んで食い違わないことを確かめます。

```bash
npm run lite:test:e2e
```

配布用ビルド（CSP 付き）を Chromium で操作する画面テストです。本体の `npm run test:e2e` とは別に動かします。
Playwright 同梱のブラウザが無い環境では `TT_LITE_CHROMIUM=<chromium のパス>` を付けます。
