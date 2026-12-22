# ThinktankPSCC 段階1：Tiny切り出し棚卸し一覧

対象参考ブランチ：`TTWebCC261207NoHarness`（`tiny/`, `src/lite/`, `shared/`）
方針：現行リポジトリを履歴ごと複製せず、PSCC段階1（分岐点確認）に必要な最小範囲だけを `ThinktankPSCC/` 以下へ抽出・再構成する。

---

## 1. 持ち込むもの（PSCC段階1へ抽出・適合）

| 区分 | 参考元 | PSCC配置先 | 持ち込む理由・最小化内容 |
|---|---|---|---|
| 起動ラッパー | `tiny/ThinktankTiny.cmd` | `ThinktankPSCC/ThinktankPSCC.cmd` / `ThinktankPSCC-debug.cmd` | Windows PowerShell 5.1（`-STA`）でのワンクリック起動と診断起動を維持。 |
| ps1ホスト本体 | `tiny/host/ThinktankTiny.ps1` | `ThinktankPSCC/host/ThinktankPSCC.ps1` | C#無コンパイル（SAC/WDAC回避）、LanguageMode確認、STA再起動、Microsoft署名済みWebView2 DLLのMOTW回避バイトコピーを維持。 |
| WebView2ウィンドウ | `tiny/host/Window.ps1` | `ThinktankPSCC/host/Window.ps1` | 仮想ホスト（`https://thinktank-pscc.example/`）、`-DevUrl` のlocalhost限定チェック、`FolderBrowserDialog`、終了前フラッシュ（`beforeClose`）を抽出。 |
| JS↔PS1ブリッジ | `tiny/host/Bridge.ps1` | `ThinktankPSCC/host/Bridge.ps1` | `hello` / `openVault` / `listThinks` / `readThink` / `writeThink` / `stashThink` / `searchBodies` / `loadPersistedStatus` / `savePersistedStatus` を最小構成で実装。画面から任意パスを受け取らず ThinkID のみ受け取る安全境界を維持。 |
| ローカルVault I/O | `tiny/host/VaultFiles.ps1` | `ThinktankPSCC/host/VaultFiles.ps1` | `local`/`backup`/`plain` 判定、`New-LocalVault`、一覧・読込、`[IO.File]::Replace` による原子的保存、書き換え前の `trash/` 版保存（`Copy-ThinkToTrash`）を抽出。 |
| 本文検索 | `tiny/host/VaultSearch.ps1` | `ThinktankPSCC/host/VaultSearch.ps1` | YAML frontmatter除外の2段階本文検索（`Remove-Frontmatter` / `Get-ThinkBodyMatches`）を抽出。 |
| `.md` 形式ロジック | `shared/vaultFormat.ts` | `ThinktankPSCC/src/vault/mdFormat.ts` | schema_version 1 の frontmatter（`thinkid`, `category`, `title`, `keywords`, `related_ids`, `created_at`, `updated_at`）と `SAFE_ID_RE` を軽量・ゼロ外部依存で移植（Node/Web共用）。 |
| WebView2ブリッジ（画面側） | `src/lite/host/hostTypes.ts`, `webview2Host.ts` | `ThinktankPSCC/src/web/host/` | `window.chrome.webview` メッセージ送受信とブラウザ/テスト用メモリホストをPSCC専用型で再構成。 |
| ビルド補助 | `scripts/build-tiny.mjs` | `ThinktankPSCC/scripts/build-pscc.mjs` | Viteビルド＋BOM付きps1検査＋CRLF `.cmd` 生成＋WebView2 SDK取得（任意 `--no-sdk`）を `ThinktankPSCC/` 内で完結させる。 |

---

## 2. 持ち込まないもの（意図的に除外）

| 区分 | 除外対象 | 除外理由 |
|---|---|---|
| 旧デスクトップ基盤 | `electron/`, `electron-builder`, `scripts/build-electron-shared.mjs` | PSCCはps1＋WebView2（SAC/WDAC回避）が前提。Electron不要。 |
| クラウド／DB基盤 | `firebase`, `firestore.rules`, `firebase.json`, BigQuery Rollback系 | 純Local完結・外部接続なしが前提。 |
| 旧Action/Status基盤 | `src/views/TTActions.ts`, `TTShortcutManager.ts`, `TTUIStateManager.ts`, `src/views/actions/*`, `src/utils/defaultColor.ts` | コロン形式ID・旧Status体系を持ち込まず、PSCC前段の `ThinktankPSCC/src/` レジストリを正本として直接接続するため。 |
| 廃止ビュー・機能 | カード（Card）・グラフ（Graph / `react-force-graph-2d`）・Mail・ハーネス | 決定事項により作成しない。 |
| 重量UI依存（段階1削り案） | `monaco-editor`, `@monaco-editor/react`, `@tanstack/react-virtual`, `marked`, `highlight.js`, `dompurify`, `xlsx` | `src/lite/` をそのまま持ち込むと旧 `src/` 配下50ファイル超とMonacoへ連鎖依存する。段階1の目的（ps1+WebView2起動・ローカル`.md`読み書き・Action/Status接続・MCP分岐点確認）に対して過大なため、軽量React画面（編集1ペイン＋参照1ペイン、軽量Markdownプレビュー）で最小構築し、Monaco等の高度エディタ統合は段階2以降に送る。 |
| UI内蔵AI CLIランナー | `tiny/host/HostCli*.ps1`, `src/lite/components/LiteThinktankPanel/LiteAiCli*` | 段階1ではAI CLIからのMCP経由Vault操作を分岐点として検証する。UI側AIChatランナーは次段階。 |
| 大規模キャッシュ最適化 | `tiny/host/VaultListCache.ps1`, `tiny/host/HostList.ps1`, `shared/searchIndex.ts` | 段階1の最小試作では直接一覧・検索で十分。数千件向けの差分キャッシュは次段階。 |
| 窓口・同期・Web版 | Inbox取込、他PC同期、複数PC写し実体 | 段階1は表示用Status定義と接続点まで（次段階）。 |

---

## 3. 棚卸し判断の要点（削る案）

`src/lite/` の import 依存を走査したところ、Tinyの画面ソースは `src/views/TTActions.ts`・`TTShortcutManager.ts`・`src/views/actions/*`・`src/utils/*`・`src/components/WorkingPanel/media/texteditor/*` へ強く結合しており、そのままコピーすると旧コロン形式Action体系とMonaco依存ごと丸抱えになることが判明した。

そのため、段階1では以下の方針で範囲を絞った：
1. **ps1ホスト層**は Tiny（`tiny/host/*.ps1`）の実績ある無コンパイル構成をそのまま最小抽出して採用する。
2. **`.md` 形式**は現行ローカルVault（`thinks/<thinkid>.md`・schema_version 1 frontmatter・`trash/` 版保存）と完全互換の純TSモジュールを `ThinktankPSCC/src/vault/` に置く。
3. **React画面層**は旧 `src/` へ一切依存せず、`ThinktankPSCC/src/` の Action/Status レジストリ・OperationDispatcher・StatusStore・FocusMemoryManager・KeyBindings パーサに直接接続した最小UI（Think一覧＋編集1ペイン＋参照1ペイン＋Pane.Add/Close接続点＋ExMode/ステータスバー）を新規構築する。
