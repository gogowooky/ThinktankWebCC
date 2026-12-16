# Thinktank Tiny（PowerShell だけで動く版）

lite（簡易版）と同じ画面を、**C# を一切コンパイルせず PowerShell だけ**で動かす版です。
自分で作る署名の無い DLL が無いので、**スマート アプリ コントロール（SAC）/WDAC に止められません**。
その代わり、重い処理（大きなフォルダの一覧・検索）は lite（C#）より遅く、保存中などに画面が一瞬固まることがあります。

## lite との違い

| | lite | tiny |
| --- | --- | --- |
| ホスト（ウィンドウ・ファイル・検索） | C#（起動時にコンパイル） | PowerShell |
| 署名の無い DLL を作るか | 作る（SAC に止められ得る） | **作らない（SAC に止められない）** |
| 速さ | 速い（別スレッドで固まらない） | 遅め・同じ UI スレッドで処理するため固まることがある |
| 画面（web\）・WebView2（lib\） | 専用ビルド | 当面 lite のビルド結果を共用 |

画面（React）と、やりとりの決まり（`hello`・`openVault`・`listThinks`・`readThink`・`searchBodies`・
`writeThink`・`trashThink`・`stashThink`・`readIndexShard`・`writeIndexShard`・`openExternal` と、
`ready`・`setTitle`・`pickFolder`・`droppedFiles`・`closeWindow`）は lite と同じです。

## 構成

```
tiny/ThinktankTiny.cmd       ダブルクリックで起動（host\ThinktankTiny.ps1 を STA で呼ぶ）
tiny/host/ThinktankTiny.ps1  起動の世話だけ。署名済みの WebView2/WinForms を読み、下の *.ps1 を読み込む（コンパイルしない）
tiny/host/Window.ps1         WebView2 のウィンドウと画面との橋渡し（lite の LiteHost.cs に当たる）
tiny/host/Bridge.ps1         画面からの依頼の受け付け（lite の LiteBridge.cs に当たる）
tiny/host/VaultFiles.ps1     .md / .support.json の読み書き（lite の LiteVaultFiles.cs に当たる）
tiny/host/VaultSearch.ps1    全文検索。Select-String で候補を絞ってから精査（lite の LiteBodySearch.cs に当たる）
```

## SAC を避ける仕組み

- 読み込む DLL は Microsoft 署名の WebView2 と、Windows 同梱の WinForms だけです。自分で DLL を作らないので、
  SAC/WDAC が「署名の無い DLL」として止めることがありません。
- 上書き保存は、lite が使う MoveFileEx（P/Invoke）の代わりに .NET Framework の `[IO.File]::Replace` を使います
  （P/Invoke も C# のコンパイルを伴うため避ける）。

## できていること・未確認

- **確認済み（pwsh で検証）**: フォルダの判定・一覧・読み書き・ゴミ箱への移動・版の退避・索引シャード・全文検索が、
  lite の C# と同じ結果になること。保存は書きかけを残さず置き換えること。
- **未確認（Windows が要る）**: WebView2 のウィンドウ表示・画面とのメッセージ・ドラッグ＆ドロップ・フォルダ選択。
  これらは Windows 上で動かして確かめる必要があります。

## 既知の制限・今後

- 重い処理を同じ UI スレッドで行うため、遅いディスク（Google ドライブ等）の大きなフォルダで一瞬固まることがあります。
  lite のように別スレッドへ逃がすのは今後の課題です。
- 高 DPI の画面では、画面がやや滲むことがあります（P/Invoke を避けるため DPI 対応を省いています）。
- 検索に、一度読んだ本文を覚えておくキャッシュはまだありません（lite にはあります）。
- 画面と WebView2 の DLL は lite のビルド（`release-lite\ThinktankLite`）を共用します。専用の配布物を作るのは今後の課題です。

## 動かし方（Windows）

1. 先に lite を一度ビルドして、画面と WebView2 の DLL を用意します。

   ```bash
   npm run lite:build
   ```

2. `tiny\ThinktankTiny.cmd` をダブルクリックします（Windows PowerShell 5.1 が要ります）。
