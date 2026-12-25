# ThinktankPSCC（段階2：Pane多重化）

ローカル `.md` 正本・Action/Statusレジストリ駆動・PowerShell＋WebView2（C#無コンパイル）・AI CLI向けMCP中継に加え、段階2で **3つ以上のPane同時表示（編集／参照／HTML）・分割・サイズ調整・Editor中心キー＋ExMode・FocusMemory** を実装しています。

- **正本はローカル `.md`**（`thinks/<thinkid>.md`、schema_version 1 frontmatter）。外部接続なしで単体完結します。
- **自分でコンパイルした C#/DLL を持ち込みません**（SAC/WDAC 回避のため、Microsoft 署名済み WebView2 SDK と Windows 同梱 WinForms のみ使用）。
- **API キーを使いません**。AI 連携はローカルの AI CLI から MCP 経由で行います。
- **画面操作はレジストリの Action / Status 変更式経由**で実行し、未実装のキーバインディングや拡張点（例：Datagrid/Chatペイン候補、AI相談一覧操作等）は黙って成功扱いにせず「未実装」と明示表示します。

関連資料：
- Tiny切り出し棚卸し：[docs/TinyExtractionInventory.md](./docs/TinyExtractionInventory.md)
- Action / Status カタログ（自動生成）：[docs/ActionStatusCatalog.md](./docs/ActionStatusCatalog.md)
- 変換済みキーバインディング（150件）：[docs/DefaultKeyBindings.md](./docs/DefaultKeyBindings.md)

---

## 段階2で使えるペイン操作・HTML表示・ExMode

- **3つ以上のペイン同時表示（上限既定8枚：`WorkingPanel.Panes.MaxCount` で 1〜16 変更可能）**：
  - `WorkingPanel.Pane.Add kind=editor|reference|html [dir=right|down]` で、フォーカス中ペインの右（既定）または下（縦分割）にペインを追加できます。
  - `WorkingPanel.Pane.Close` でフォーカス中ペインを閉じます。最後の1枚は閉じられません。未保存の変更がある場合は黙って破棄せず「保存して閉じる／破棄して閉じる／キャンセル」を確認します。
  - 同じ Think を複数ペインで開く場合、編集（`editor`）は1枚に制限し2枚目以降は参照（`reference`・読み取り専用）として開きます。編集ペイン保存時は同一 Think を表示中の参照／HTMLペインも自動同期されます。
  - ペイン境界のドラッグでサイズ比率を調整でき、`WorkingPanel.Panes.Layout` / `WorkingPanel.Panes.Display`（`persist: true`, `scope: pc`）経由で再起動後に復元されます（復元時に削除済みファイルのペインは安全に除外）。
- **HTML表示ペイン（`kind=html`）**：
  - Vault 内の `.html` / `.htm` ファイル（境界・シンボリックリンク検証あり）および Think 本文内の ```` ```html ... ``` ```` ブロックを表示できます。
  - `<iframe sandbox="" referrerPolicy="no-referrer">`＋厳格なオフライン専用 CSP＋静的サニタイズにより、**既定でスクリプト実行を無効化**し、外部 URL 参照はすべて遮断して件数を画面表示します。
- **Editor中心キー＋ExMode・FocusMemory**：
  - 通常時（`ExMode: None`）は単発キーが Editor 入力に優先配分されます。`Ctrl+P/N/B/F/A/E/H/Z/Y` 等のエディタ基本操作、`Alt+PageDown` / `Alt+PageUp` / `Shift+Alt+PageUp` / `Shift+Alt+PageDown` によるペイン移動が直接動作します。
  - `Alt+A` で `ExApp` に入り、`A`/`D`/`Shift+A`（パネル移動）、`N`/`P`（ペイン移動）、`Shift+P`/`Shift+N`（最初／最後のペイン）、`M`/`Shift+M`（ペインモード切替）、`Q`/`W`/`S`/`E`/`F`/`Z` を連続操作でき、`Esc` または `Alt+A` 再押下で解除できます。
  - `Alt+O` で `ExOpt` に入り、`L`/`W`/`M`/`F`/`U`/`B` でエディタ表示オプションを切り替えられます。
  - パネルを離れる際に `*.FocusMemory.*`（`Working.FocusMemory.PaneTitle` 等、セッション内のみ・非永続）が記録され、戻ったときに復元されます（対象ペインが閉じられていた場合は先頭ペインへ安全にフォールバック）。

---

## 前提条件

- **Node.js 22 以上**（ビルド・テスト・MCPサーバー実行）
- **Windows で ps1＋WebView2 アプリを起動する場合**：
  - Windows PowerShell 5.1（Windows 標準同梱）
  - Microsoft Edge WebView2 Runtime（Windows 11 標準同梱、Windows 10 は Microsoft 公式ランタイム）
  - PowerShell 言語モードが `FullLanguage` であること

---

## 起動方法と終了方法

### 1. 依存パッケージのインストール

```bash
cd ThinktankPSCC
npm ci
```

### 2. Windows（ps1ホスト＋WebView2 最小アプリ）のビルドと起動

```bash
# Web画面のビルド＋配布一式の組み立て（WebView2 SDK を取得して release/ThinktankPSCC/ へ配置）
npm run build:pscc

# オフライン環境で WebView2 SDK 取得を省く場合（既配置の lib/ を利用）
npm run build:pscc -- --no-sdk
```

起動方法（いずれか）：
- `release\ThinktankPSCC\ThinktankPSCC.cmd` をダブルクリック（通常起動）
- `release\ThinktankPSCC\ThinktankPSCC-debug.cmd` を実行（エラー出力をウィンドウに残す診断起動）
- 開発サーバー（Vite）を WebView2 で開く場合：
  ```powershell
  npm run dev
  # 別ターミナルで
  powershell.exe -NoProfile -ExecutionPolicy Bypass -STA -File .\host\ThinktankPSCC.ps1 -DevUrl http://127.0.0.1:5175/
  ```
  ※ `-DevUrl` は `http://localhost:.../` または `http://127.0.0.1:.../` のみ許可します。

終了方法：
- ウィンドウの閉じるボタン（`×`）または `Alt+F4` で終了します。
- 終了時に `beforeClose` イベント経由で編集中の `.md` と `persist: true` の Status を保存してからウィンドウを閉じます。

### 3. ブラウザ単体での画面確認（Windows 以外でも動作）

```bash
npm run dev
```

`http://127.0.0.1:5175/` を開くと、インメモリ（＋localStorage）ホスト上で最小アプリの画面・Action/Status実行・キーバインディング動作を確認できます。終了は `Ctrl+C`。

---

## `persist: true` Status の保存先と形式

`persist: true` の Status のみをスコープ別 JSON（UTF-8）で保存・復元します（`persist: false` の `ExMode` / `FocusMemory` 等は保存されません。また秘密情報に該当する Status はレジストリ登録時に拒否されます）。

| scope | Windows（ps1ホスト）の保存先 | 用途 |
|---|---|---|
| `app` | `%LOCALAPPDATA%\ThinktankPSCC\status-app.json` | アプリ表示モード（`Application.PanelDisplay.Mode` 等） |
| `pc` | `%LOCALAPPDATA%\ThinktankPSCC\status-pc.json` | PC固有設定（`App.Vault.Path`、`Application.Display.Zoom`、エディタ表示設定、StyleSpec 等） |
| `vault` | `<VaultRoot>\.thinktank-pscc\status-vault.json` | Vault固有設定（`Vault.DefaultPane.Kind`、`Vault.Sync.IntervalSeconds` 等） |

---

## MCP サーバー（AI CLI 向けローカル中継）

AI CLI（Claude Code / Codex / Gemini CLI 等）からローカル Vault に対して **検索・読む・作る・直す・版確認** を行う MCP サーバー（JSON-RPC 2.0 / protocol `2024-11-05`）を同梱しています。

### 起動コマンド

#### A. stdio モード（推奨・AI CLI 標準・ネットワークポート不使用）

```bash
node --experimental-strip-types src/mcp/cli.ts --vault /path/to/your/vault
# 空ディレクトリをローカルVault初期化して起動する場合:
node --experimental-strip-types src/mcp/cli.ts --vault /path/to/new/vault --init
```

AI CLI 側の MCP 設定例（`mcpServers`）：
```json
{
  "mcpServers": {
    "thinktank-pscc": {
      "command": "node",
      "args": [
        "--experimental-strip-types",
        "/abs/path/to/ThinktankPSCC/src/mcp/cli.ts",
        "--vault",
        "/abs/path/to/your/vault"
      ]
    }
  }
}
```

#### B. localhost 限定 HTTP モード（`127.0.0.1` のみバインド）

```bash
# 任意の一時トークンを環境変数で渡す（Statusやリポジトリには入れない）
THINKTANK_PSCC_MCP_TOKEN="<random-session-token>" \
  node --experimental-strip-types src/mcp/cli.ts --vault /path/to/your/vault --http --port 47831
```

- バインド先は **`127.0.0.1` 固定**（外部インターフェースには公開しません）。
- `Host` ヘッダが `127.0.0.1` / `localhost` 以外の場合は HTTP 403 で拒否します（DNSリバインディング対策）。
- `THINKTANK_PSCC_MCP_TOKEN` を設定すると `Authorization: Bearer <token>` を検証し、未指定・不一致は HTTP 401 で拒否します。
- 終了は `Ctrl+C`（`SIGINT` / `SIGTERM`）。

### 提供ツール一覧

| ツール名 | 役割 | 主な入力 | 主な出力 |
|---|---|---|---|
| `vault_search` | 検索 | `query?`, `category?`, `limit?`（1〜200、既定50） | `{ count, totalMatched, truncated, items[] }` |
| `vault_read` | 読む | `thinkid` | `{ thinkid, title, category, keywords, relatedIds, createdAt, updatedAt, body, rawMd, isReadOnly, mtimeMs }` |
| `vault_create` | 作る | `title`, `body`, `category?`, `keywords?`, `relatedIds?`, `thinkid?` | `{ thinkid, relativePath, createdAt, updatedAt, mtimeMs }`（既存IDなら `ALREADY_EXISTS`） |
| `vault_update` | 直す | `thinkid`, `title?`, `body?`, `category?`, `keywords?`, `relatedIds?`, `expectedUpdatedAt?` | `{ thinkid, relativePath, updatedAt, mtimeMs, backupFile, backupRelativePath }` |
| `vault_list_versions` | 版確認 | `thinkid` | `{ thinkid, count, versions[] }` |

※ 削除ツールは意図的に公開していません。

### 読める範囲の制限（Vault 境界）

- `thinkid` は `^[A-Za-z0-9_-]{1,200}$` のみ許可し、`../`・`..\`・絶対パス・サブディレクトリ・ヌルバイトを即座に `PATH_OUTSIDE_VAULT` / `INVALID_THINK_ID` で拒否します。
- ファイル解決時に `fs.realpathSync` でシンボリックリンク先も検証し、Vault 外を指すシンボリックリンクは `SYMLINK_ESCAPE` で読み書きとも拒否します。

### 書き換え前の版保存と復元方法

- **保存タイミング**：既存の Think を書き換える前（`vault_update` や UI 保存）に必ず直前版をコピー保存します。新規作成（`vault_create`）では保存しません。
- **保存先と命名**：`<VaultRoot>/trash/<thinkid>.mcp-before-update-<YYYY-MM-DDTHH-mm-ss-fffZ>.md`（UI保存時は `ui-before-save`、重複時は連番サフィックス `-1` 等を付与）。`.support.json` がある場合は同時に退避します。
- **復元方法**：
  1. `vault_list_versions` または `<VaultRoot>/trash/` で対象バックアップファイルを確認する。
  2. 手動で戻す場合は、`<VaultRoot>/trash/<backupFile>` を `<VaultRoot>/thinks/<thinkid>.md` へコピーして置き換える（プログラム上は `FsVault.restoreVersion(thinkid, backupFile)` でも復元でき、復元前の現ファイルも `before-restore` として退避されます）。

---

## テスト・型検査・カタログ再生成

```bash
npm run typecheck   # TypeScript 型検査（エラー0）
npm test            # Vitest 全テスト実行
npm run build       # TypeScript + Vite ビルド確認
npm run catalog     # Action/Status カタログおよび DefaultKeyBindings.md 再生成
```
