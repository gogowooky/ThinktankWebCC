# 行動指針

## プロジェクト概要
Thinktank — Electron + React + TypeScript のデスクトップアプリ（Web 版は Firebase Hosting）。
アイデアをVaultに蓄積し、AIとの対話で思考を補完する。
Thinkの正本はFirestore、外部資料はGoogle Drive、ローカル`.md`は復旧用バックアップ。AIはローカルのAI CLI。構成は `docs/261019/v2.6_Firestore正本とPC連携.md` を参照。

## 要件・仕様
詳細は `docs/requirements.md` を参照。
AI 機能はハーネスなしの方向で作り直している。決定と未決の項目は `docs/261207/NoHarness開発方針.md`（決定 D1〜）だけに書き、
画面から見た要約は `docs/261207/AI機能の全体像.md`。実装はこの方針に従い、新しく決めたことは方針の文書に書き足す。
Status（状態）と Action（操作）の仕様は `docs/status-action/` に領域ごとのファイルで置く（書式と AI への依頼の仕方は同フォルダの `README.md`）。番号付きのファイルはアプリが起動時に読み込むので、項目の書き方を崩さない。

## 依頼への応じ方
- 根拠のない同意はしない。効果があっても弱いものなら、その意見に同意しなくてよい。明確で意味のある実装を優先する
- 無理にコンセプト化しない。決まっていないことを決まったことのように書かない（方針の文書では「決定」と「案」を分ける）
- 自分で決めた設計（書き方・範囲の絞り方など）は、報告のときに「変えたければ言ってください」と分かるように書く

## 開発環境の起動

```bash
# Electron 版（Vite と Electron を起動。Think正本はFirestore、AI CLIはIPC）
npm run dev:electron

# Vite が起動済みの場合（Electronのみ）
NODE_ENV=development npx electron electron/main.cjs

# ブラウザ版のみ（ThinkデータはFirestoreへ直接接続）
npm run dev:vite
```

`shared/*.ts` を変更したら `node scripts/build-electron-shared.mjs` で `electron/shared-dist/` を作り直す
（electron/ はこの CJS 版を require する）。

Web版へAI CLIを提供する場合はElectron版のPC連携モードをONにする。
`dev:electron` はViteも起動するため、同じPCでWeb版も使う場合はブラウザで
`http://localhost:5173` を開く。ローカル窓口（8080）と常駐エージェントの起動コマンドは廃止済み。

## コーディング規約
- TypeScript strict モード。`any` は使わない
- コンポーネントは `src/components/<FeatureName>/` に配置
- 画面と electron/ の両方で使う型・検証は `shared/`（記録の契約は `shared/contracts/`）に置く
- コメントは WHY のみ。WHAT は書かない
- `Working`/`working` はパネル名（WorkingPanel・WorkingSettingPanel、旧 Discuss）専用。処理中・作業ディレクトリ等の意味では使わず `isBusy`・`isRunning`・`cwd` などにする（grep でパネル関連を一意に拾うため）
- 旧パネル名（Workout/Develop/Discuss 等）の読み替えは `src/utils/panelNames.ts` などの互換レイヤーに集約し、ユーザーの指示があるまで削除しない

## ファイルの大きさ
修正のたびに大きなファイルを読み直さずに済むよう、ファイルを小さく保つ。
- 1ファイルが500行を超えたら、役割ごとに分ける（テスト・CHANGELOG・`package-lock.json` と、`shared/mcp/toolDefinitions.ts` のような定義データは除く）
- 新しい機能は既存の大きなファイルに足さず、新しいファイルに置く（例: アクションは `src/views/actions/`、IPC は `electron/ipc/`、AI CLI は `electron/aiCli/`、Vault のメソッドは `electron/vault/`）
- 分けるときは動作を変えない。元のファイルを入口として残し、公開している名前と呼び出し側を変えない。機能の追加・修正と同じコミットにしない
- いま500行を超えているファイル（`electron/relayAgent.cjs` など）は、大きく手を入れるときに分割を検討する

## 重要な注意事項
- Express サーバー（`server/`・`dist-server/`）と Cloud Run は廃止済み。HTTP の API サーバーを新設しない
  - 例外: きなこ（クラウド側 AI）向けの MCP 入口 `electron/mcpHttpServer.cjs`（`POST /mcp`、既定OFF、localhost（127.0.0.1）のみ、PC別 Bearer トークン、ローカル運用モードでは起動しない）。これ以外の HTTP サーバーは作らない
- Electronメインプロセスは `electron/main.cjs`。パッケージ版の画面は `app://thinktank/` から配信する
  - IPC ハンドラーは窓口の種類ごとに `electron/ipc/<種類>Ipc.cjs`（例: `relay:*` は `relayIpc.cjs`）。新しい窓口は該当ファイルに足し、preload.cjs にも追加する（`electron/ipc/ipcHandlers.test.ts` が両者の一致を確かめる）
  - ウィンドウの生成は `electron/mainWindow.cjs`、`app://` の配信と CSP は `electron/appProtocol.cjs`
- 画面から OS・ファイルに触れる処理は preload（`electron/preload.cjs`）経由の IPC にする
- Web版（Firebase Hosting）はFirestore正本を直接利用する。PC連携ON時だけFirestore経由のE2EE中継を使い、Drive APIは外部資料に限定する。デプロイは `npm run firebase:deploy`
- GPU キャッシュエラー（Windows）は無視してよい
- `dependencies` はメインプロセスが実行時に require するものだけにする。画面のライブラリは Vite がバンドルするので `devDependencies` に置く（`dependencies` はすべて配布物へ同梱される）

## 版の管理
- 版は `package.json` の version だけで管理する。上げるときは `npm version patch --no-git-tag-version`（package-lock.json も同時に変わる）
- 画面に出す版・コミット番号・日時・メッセージは、ビルドの時点で `scripts/buildInfo.mjs` が package.json と git から作って埋め込む。`copyright.txt` には名前と権利者だけを書き、コミット情報は書かない
- 更新の登録は git-update スキル（`.claude/skills/git-update/SKILL.md`）の手順で、変更・版・CHANGELOG.md を1つのコミットにまとめる

## テスト
- 単体テスト: `npm test`（vitest）。型チェックは `npm run typecheck`、lint は `npm run lint`
- 画面の自動テスト: `npm run build` のあと `npm run test:e2e`（Linux では `xvfb-run -a npm run test:e2e`）。Electron 版をローカル運用モードで起動し、一覧・開く・D&D・Pane の入れ替え・保存を確かめる（`e2e/`）。設定とデータは一時フォルダに置くので、普段使いの設定には触れない
- 一覧・WorkingPanel・保存まわりを変えたら `test:e2e` も通す。CI（`.github/workflows/ci.yml`）でも毎回動く

## 変更を加える前に
- `src/components/WorkingPanel/` など既存コンポーネントの構造を Read で確認する
- `electron/*.cjs` や `shared/` を変更したら Electron を再起動する（HMR は効かない）

## パネル構成
- **ThinktankPanel** — Vaultの閲覧・検索・フィルタ（一覧表示）
- **WorkingPanel** — 選択したThinkファイルの編集・AI対話・メディア表示
- **HarvestPanel** — AI主導の再思考・チャット
- **SeedsPanel** — 設定・統計・全体ビュー

## コンポーネント構成パターン
各パネルは以下のファイルセットで構成される：
- `<Panel>Panel.tsx` — ルートコンポーネント
- `<Panel>Area.tsx` — メインコンテンツ領域
- `<Panel>Ribbon.tsx` — ツールバー
- `<Panel>MenuRibbon.tsx` — メニュー付きツールバー
- 各 `.tsx` と同名の `.css` をセットで置く

## データモデル
- Think本文・メタデータは `users/{uid}/vaults/{vaultId}/thinks/{thinkid}` のFirestore文書を正本とする
- 共通の正本読み書きは `src/platform/web/FirestoreStorageBackend.ts`（土台は `FirestoreDocumentStore.ts`、スナップショットは `FirestoreSnapshotStore.ts`、値の変換は `firestoreRest.ts`）。`electron/vaultEngine.cjs` はMarkdownバックアップ・ローカル索引・AI CLI用のローカル参照を担当する
  - `VaultEngine` のメソッドは役割ごとに `electron/vault/*.cjs`（overlay・listing・records・indexing・search・trashAndSnapshots・domainProfiles）に分けてあり、`vaultEngine.cjs` が取り込む
- AI CLI の実行は `electron/aiCliRunner.cjs` が入口で、中身は `electron/aiCli/*.cjs`。MCP のプロトコル処理は `shared/mcpProtocol.ts` が入口で、中身は `shared/mcp/*.ts`
- PC版には「ローカル運用モード」がある（設定 > モード切替、再起動で反映）。このときだけ ThinkファイルFolder の `.md` を正本とし、Firebase に接続しない。詳細は `docs/261103/ローカル運用モード.md`
- 画面側の Vault は `src/models/TTVault.ts`。土台から `TTVaultStore.ts`（一覧の読み込み・取得）→ `TTVaultProjects.ts`（Project の解決・親の同期）→ `TTVaultCreation.ts`（作成）→ `TTVault.ts`（MCP 反映・削除）と継承して分けてある
- Think一覧は起動時に前回の一覧（IndexedDB、`src/services/storage/thinkListCache.ts`）を先に表示し、全件取得の結果で揃える。キャッシュは表示専用で、正本の判定には使わない
- PC連携は既定OFF。ElectronはAI CLI提供側、Webは接続側。依頼・応答はFirestoreリアルタイムリスナーで監視する
- 旧 BigQuery（`thinktank.vault_ver2`）は廃止済み。移行用スクリプトだけが `scripts/` に残る

## やってはいけないこと
- `electron/main.cjs` を ES Module 形式に書き換える（CJS固定）
- `npm run dev:electron` を多重起動（単一インスタンスロックで後発が終了し、Vite もポート競合する）
