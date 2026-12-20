# Thinktank Tiny（PowerShell だけで動く版）

ローカルの Think ファイルを一覧から開いて編集・全文検索できる Windows 用の簡易版です。
**C# を一切コンパイルせず PowerShell だけ**で動かすので、自分で作る署名の無い DLL が無く、
**スマート アプリ コントロール（SAC）/WDAC に止められません**。
全文検索は裏の Runspace で走らせるので画面は固まりません。一覧や保存は単一ファイルで速いため同じ UI スレッドで処理します。
（かつての C# 版 lite はこの tiny に一本化しました）

画面（React、`src/lite`）と、やりとりの決まり（`hello`・`openVault`・`listThinks`・`readThink`・`searchBodies`・
`writeThink`・`trashThink`・`stashThink`・`readIndexShard`・`writeIndexShard`・`openExternal` と、
`ready`・`setTitle`・`pickFolder`・`droppedFiles`・`closeWindow`）は本体アプリの簡易版画面と共通です。

## 構成

```
tiny/ThinktankTiny.cmd       ダブルクリックで起動（host\ThinktankTiny.ps1 を STA で呼ぶ）
tiny/host/ThinktankTiny.ps1  起動の世話だけ。署名済みの WebView2/WinForms を読み、下の *.ps1 を読み込む（コンパイルしない）
tiny/host/Window.ps1         WebView2 のウィンドウと画面との橋渡し
tiny/host/Bridge.ps1         画面からの依頼の受け付け
tiny/host/VaultFiles.ps1     .md / .support.json の読み書き
tiny/host/VaultSearch.ps1    全文検索。Select-String 版と、本文を覚えて使い回すキャッシュ版
tiny/e2e/                    画面の自動テスト（Playwright、メモリ上の見本ホストで動かす）
```

## 開発フォルダから直接起動する（zip を作らない）

```
npm run tiny:run              開発サーバー（vite）の画面を、本物の PowerShell ホストで表示する（画面は保存すると自動で差し替わる）
npm run tiny:run -- --dist    画面だけビルドして（release-tiny/ThinktankTiny/web）、同じ開発フォルダのホストで起動する
npm run tiny:dev              ブラウザで画面だけ確かめる（ホストはメモリ上の見本。Windows 以外でも可）
```

- ホストは `tiny/host/*.ps1` をそのまま読むので、ps1 を直したら Tiny の窓を閉じて `npm run tiny:run` をやり直すだけです。
- 初回だけ WebView2 SDK（`release-tiny/ThinktankTiny/lib`）が要るので、無ければ一度だけ `tiny:build` を走らせます。
- `tiny\ThinktankTiny.cmd` を直接ダブルクリックしても、開発フォルダのホストで起動します（画面は直前の `tiny:build` か `--dist` の web を使う）。
- 開発サーバーを使うとき、ホストは `-DevUrl http://localhost:5174/` を受け取ります。`localhost` / `127.0.0.1` 以外は受け付けず、
  画面の出どころ以外へは移らず、その出どころ以外からの依頼も受けません（配布時の仮想ホストと同じ扱い）。

## リリースの作り方

```
npm run tiny:build            release-tiny/ThinktankTiny/ を組み立てる（web=vite・host=BOM付き ps1・lib=WebView2 SDK）
npm run tiny:build -- --zip   配布 zip（release-tiny/ThinktankTiny-<版>.zip）も作る
npm run tiny:build -- --no-sdk WebView2 SDK を同梱しない（初回起動時に取得）
```

## SAC を避ける仕組み

- 読み込む DLL は Microsoft 署名の WebView2 と、Windows 同梱の WinForms だけです。自分で DLL を作らないので、
  SAC/WDAC が「署名の無い DLL」として止めることがありません。
- 上書き保存は、P/Invoke（MoveFileEx）の代わりに .NET Framework の `[IO.File]::Replace` を使います
  （P/Invoke も C# のコンパイルを伴うため避ける）。

## できていること・未確認

- **確認済み（pwsh で検証）**: フォルダの判定・一覧・読み書き・ゴミ箱への移動・版の退避・索引シャード・全文検索（Select-String 版・
  キャッシュ版が同じ結果になること）。保存は書きかけを残さず置き換えること。検索の裏 Runspace で
  WorkerScript を実行し結果を受け取る中核経路（pwsh で模擬実行して結果が合うこと）。
- **未確認（Windows が要る）**: WebView2 のウィンドウ表示・画面とのメッセージ・ドラッグ＆ドロップ・フォルダ選択。
  検索完了を知らせる WinForms タイマーの Tick から WebView2 へ応答を返すところ（標準的な作りだが実機未確認）。

## 検索の非同期とキャッシュ

- 全文検索は裏の Runspace で実行し、完了を UI スレッドのタイマーで拾って応答します。依頼は FIFO で1件ずつ処理し、
  必ず元の id に応答します（応答しないと画面側の待ちが宙吊りになるため）。
- 本文（frontmatter を除いた小文字）を更新時刻＋バイト数つきで覚え、変わっていないファイルは読み直しません。2回目以降の検索が速くなります。
- 初期化や投入に失敗したら、その場で同期検索にフォールバックします（最悪でも従来＝UI スレッドで実行と同じ）。

## 既知の制限・今後

- 一覧や保存は単一ファイルで速いため UI スレッドで処理します。遅いディスク（Google ドライブ等）で大きなフォルダを開くときは一瞬固まることがあります。
- 高 DPI の画面では、画面がやや滲むことがあります（P/Invoke を避けるため DPI 対応を省いています）。
- 本文キャッシュはメモリに貯めるため、極端に大きな Vault ではメモリを使います（上限は未設定・今後の課題）。

## 動かし方（Windows）

1. 画面と WebView2 の DLL を用意します（`release-tiny/ThinktankTiny/` を作ります）。

   ```bash
   npm run tiny:build
   ```

2. `release-tiny\ThinktankTiny\ThinktankTiny.cmd` をダブルクリックします（Windows PowerShell 5.1 が要ります）。
   配布するときは `npm run tiny:build -- --zip` で作った zip を渡します。
