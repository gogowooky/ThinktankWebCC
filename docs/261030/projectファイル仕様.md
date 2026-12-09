# projectファイル仕様（project 種別Thinkファイル）

状態: 実装済み（2026-10-30）。読み書きは `src/utils/thinkFormat.ts` の project 領域
（`serializeProject` / `parseProject` / `updateProjectTargets`）に集約している。

## 1. 書式

```
プロジェクト名
==============================
# 見通し
テーマ
# 状態
未着手
# 対象
[memo:2026-10-30-120000]: 設計メモ
[gdrive:2026-10-30-120500]: 仕様書
https://example.com/
"C:\docs\plan.md"
[Google:検索語]
# 現状把握用プロンプト
（現状を把握するためのAIへの指示）
# 進捗把握用プロンプト
（進捗を把握するためのAIへの指示）
# 実績把握用プロンプト
（実績を把握するためのAIへの指示）
# 条件
（このprojectの条件）
# setting
AI: claude
モデル: 名前
定刻: 毎日 08:00
# AIまとめ
[aiview:2026-10-30-130000]
# AIView
[chat:2026-10-30-140000]
```

| 行・見出し | 内容 |
|---|---|
| 1行目 | タイトル（読み取り時は先頭の `>` / `>>` を除く） |
| 2行目 | `=` を30個（`PROJECT_TITLE_RULE`。Linkファイルと同じ）。`=` だけの行なら個数は問わずに読む |
| `# 見通し` | 見通しの値だけを1行（§2 の6候補）。作成時は候補を並べた入力ガイド（`PROJECT_OUTLOOK_PLACEHOLDER`）を入れ、書き換えるまでは `未設定` として読む |
| `# 状態` | 状態の値だけを1行（`状態値：` は付けない）。作成時は `未着手` |
| `# 対象` | 各種タグ・URL・パスを1行に1件。ここに載せた Think はこの project に**所属**する（§3） |
| `# 参照` | ほかの project に所属する Think を、所属を移さずに使う一覧。書き方は `# 対象` と同じ（§3.1） |
| `# 現状把握用プロンプト` / `# 進捗把握用プロンプト` / `# 実績把握用プロンプト` | AIへの指示を自由記述（`PROJECT_PROMPT_HEADINGS`） |
| `# 条件` | このprojectの条件を自由記述。AI に前提として渡す |
| `# setting` | AI CLI・モデル・定刻（`AI: `・`モデル: `・`定刻: ` の行）。アプリが使い、AI には渡さない（§6.1・§6.6）。旧名 `# 設定` も読む（§7） |
| `# AIまとめ` | `[aiview:{ID}]` を `,` 区切りで並べた CSV（1行に1つでもよい）。先頭の CSV の先頭が要約の書き込み先（§5） |
| `# AIView` | 1行に1つの `[chat:{ID}]`（会話の原本の一覧。旧名 `# AI議論`、§7） |

- 各項目の値は、見出し（`# 対象` など）の直後の行から、次の見出し・その項目の最初の空行・文書末のいずれか早い位置まで。
- 空行は現在の項目値だけを終了する。その後の通常行は自由記載として解析せず、後続のProject見出し（`# 状態`、`# 対象` 等）から項目の解析を再開する。
- したがって、文書先頭や項目間に空行があっても、その後の `# 対象` 等は有効なProject項目として読み取る。

## 2. `# 見通し` と `# 状態` の値

どちらも見出しの次の行に、下の候補のいずれか1つを値だけで書く。候補は `src/utils/thinkFormat.ts` に
定数として置いている。

| 見出し | 候補（定数） | 作成時 |
|---|---|---|
| `# 見通し` | `ビジョン`・`エリア`・`テーマ`・`タスク`・`アクション`・`未設定`（`PROJECT_OUTLOOKS`） | 候補を並べた入力ガイド（`未設定` として読む） |
| `# 状態` | `未着手`・`進行中`・`待機`・`保留`・`完了`・`中止`・`不明`・`ツール`（`PROJECT_STATES`） | `未着手` |

- `# 状態` に以前の `状態値：…` 形式（2026-10-30 まで）は使わない。`# 見通し` の自由記述も同日で廃止。
  既存ファイルは変換しない（`状態値：` 付きは読み取り時に外して同じ値として扱う）。
- Thinktank / Seeds の「Think一覧」は、種別フィルターが project だけのとき、種別の下に「状態」「見通し」の
  フィルターを出してこの2つの値で絞り込む（`readProjectStatus`・`useProjectStatusFilter`）。
  見出しが無い・候補外の値は、見通しは `未設定`、状態は `不明` として扱う。状態の `完了`・`中止` は既定で隠す。

| 状態 | アイコン | 見通し | アイコン |
|---|---|---|---|
| 未着手 | circle | ビジョン | telescope |
| 進行中 | circle-play | エリア | globe |
| 待機 | circle-pause | テーマ | house |
| 保留 | circle-minus | タスク | package |
| 完了 | circle-check | アクション | clapperboard |
| 中止 | circle-x | 未設定 | dot |
| 不明 | circle-dashed | | |
| ツール | pocket-knife | | |

## 3. `# 対象`

- 見出し直後の1行目に `*` だけを書くと、その projectファイルは Vault の全ファイルを対象とする（`targetsAllThinks`）。Thinktank / Seeds の Think一覧はロード中の project の配下として全ファイルを出す。
  `*` は Think 参照ではないので `parentProjectid` は付かない。# 対象 を書き直しても `*` は1行目に残る。
  配下の project が `*` のときも、それを含む project の対象は全ファイルになる。
- Thinkファイルは `[種別:ID]: タイトル`（タイトルは省略可）。種別はThinkのContentType。
- linkファイルは `[link:ID]`。リンク先に応じた `[gmail:ID]` `[gdrive:ID]` `[gphoto:ID]` `[gnb:ID]` `[file:ID]` `[dir:ID]`
  も書ける（docs/261030/linkファイル仕様.md）。`[links:ID]`・`[path:ID]` は廃止。
- URL・パス・検索タグ（`[Google:語]` 等）のようにThink参照でない行もそのまま並べられる。
- Seedsへのドロップ等で対象を更新すると、Think参照の行だけを書き直し、それ以外の行は残す。
  既存の `[gdrive:ID]` 等の詳しいLinkタグ名は書き直しでも保つ。新しく載せる linkファイルは `[link:ID]`。
- `# AIまとめ` / `# AIView` に載っているThinkは `# 対象` へ重複させない。
- Seeds>Think一覧は、Seedsに設定された projectファイルの `# 対象` に直接記載されたファイルだけを表示する。
  子projectファイル自身は表示するが、その子projectの `# 対象` は再帰展開しない。`# AIまとめ` / `# AIView` の参照も表示対象に含めない。
- Workingで新しいThinkファイルを作成したときは、Seedsに設定中の projectファイルの `# 対象` へそのThink参照を追加する。Seedsのprojectが未設定の場合は追加しない。

### 3.1 `# 参照`（2026-12-07）

- 1つの Think が所属する project は1つだけ。所属は `# 対象` に載せた project で、記録は `metadata.parentProjectid`（§4）。
- ほかの project に所属する Think を使いたいときは `# 参照` に載せる。所属は移らない。
  `parseProject().ids` には含めず（`referenceIds` で読む）、親 project の記録の対象にしない（`src/utils/projectReferences.ts`）。
- Seeds へのドロップでは、ほかの project に所属している Think を `# 参照` へ、所属の無い Think を `# 対象` へ載せる（`addFilesToProject`）。
  `# 参照` にあった Think の所属が無くなっていれば、ドロップし直すと `# 対象` へ移る。
- 見出しが無ければ `# 対象` の値の直後に作り、載せるものが無くなったら見出しごと消す。Think 参照でない行（URL など）と詳しい Link タグは残す。
- Seeds>Think一覧は `# 参照` の Think も並べる（参照先が project なら、その project ファイル自身だけ。中身は展開しない）。
  Seeds の「除外」は `# 対象` と `# 参照` の両方から外す。
- 手で `# 対象` に、ほかの project に所属する Think を書いた場合、所属は変わらない（記録済みの親を置き換えない、§4）。
- `# 参照` は共通辞書のように使う想定で、project の材料に含める。AIView の要約（§5）の対象にも入る。

## 4. 参照の読み取り

- `parseProject().ids` は各Project項目の値範囲に書かれたThink参照すべて（Projectへの所属判定に使う）。`# 参照` は含めない（§3.1）。
  `aiSummaryIds` / `aiDiscussionIds` は `# AIまとめ` / `# AIView` の参照だけ。
- 本文中の `[aiview:ID]` と、値がThinkIDの `[chat:ID]` は、DoOnCursorPos でそのThinkを開く。
  値がIDでない `[chat:語]` は従来どおりchat検索。

### root（タイトル「Thinktank」の projectファイル）

Thinktank>プロジェクトの「root」で開く（無ければ作る）projectファイル（`ROOT_PROJECT_TITLE`）。
Thinktank パネルにだけ設定でき、Seeds には設定しない（Think一覧から開く・ドロップ・Status 等、どの経路でも無視する）。

### 親projectの記録（`metadata.parentProjectid`）

projectファイルに組み込まれた Think の metadata に、親となる projectファイルの ID を `parentProjectid`（string）として記録する
（`src/models/TTVault.ts` の `SyncParentProjectIds`）。組み込み＝各Project項目の値範囲で参照されること（`parseProject().ids`）。

- 所属は1つだけ（§3.1）。所属先は `TTVault.GetOwnerProjectId` で引く（記録先の project が Vault に無ければ所属なし）。
- 最初に組み込んだ projectファイルを親として保つ。参照している Think のうち、親の記録が無いもの
  （記録先の projectファイルが Vault に無くなったものを含む）にだけ、その projectファイルの ID を記録する。
  別の projectファイルに組み込んでも、記録済みの親は置き換えない。
- 参照が外れたとき、記録がその projectファイルのときだけ消す。projectファイルを削除したときも同様。
  消えた後は、その Think を参照している別の projectファイルが次に保存されたときに、そちらが親になる。
- 契機: projectファイルの保存（本文の手編集・Seedsへのドロップ・除外・Think の追加）、projectファイルの作成、
  AI CLI（MCP）からの更新。保存前の構成が分からない場合（本文未取得のまま更新を受けた等）は、付けるだけで消さない。
- 記録の失敗は projectファイルの保存を失敗にしない（警告ログのみ）。
- 既存の組み込みには一括では付けない。各 projectファイルが次に保存されたとき、親の記録が無い参照先に付く。

## 5. AIView サブパネルの要約（AIViewファイル）

各パネルの AIView サブパネルは、ロード中の projectファイルの要約を AIViewファイル（ContentType `aiview`）として表示する
（`src/components/AiPanels/AiPanels.tsx`・`src/services/projectSummary.ts`）。

- リボンは左端に cpu-ai のボタン、右端に表示形式アイコン（TextEditor のみ）。表示は TextEditor だけ。
- ロード中の projectファイル: Thinktank・Seeds はそれぞれのプロジェクトサブパネルにロードしたもの。
  両パネルの設定は独立し、どちらかで登録を解除してももう一方の設定は維持する。
  Working・Harvest は自前で持たないので Seeds のものを使う。

| パネル | ボタン | 使うプロンプト | AI に渡すもの |
|---|---|---|---|
| Thinktank / Seeds | 現状要約 | `# 現状把握用プロンプト` | 全対象ファイルの現時点の内容 |
| Working | 進捗要約 | `# 進捗把握用プロンプト` | 全対象ファイルと、各ファイルの最新の snapshot との差分 |
| Harvest | 実績要約 | `# 実績把握用プロンプト` | 全対象ファイルと、各ファイルの最古の snapshot との差分 |

- どれも projectファイルのタイトル・`# 見通し`・`# 状態`・`# 条件` も渡す。
- 全対象ファイル: `GetThinksForProjectAsync` の結果（配下の project を何段でもたどる。`*` なら全ファイル）から、
  この projectファイル自身の `# AIまとめ`・`# AIView` に載っているものを除いたもの。
  `*` で全ファイルを対象にしているとき（配下の project が `*` の場合も）は、どの projectファイルにも名指しされていない
  ファイルを、1か月以内に更新されたものに限る。
- Firestore モードでは Working の各 Think のタイトルバーにあるカメラボタンで、保存済みの版を手動でスナップショットに追加できる。
  同日も複数世代を保持し、進捗要約は最新、実績要約は最古のスナップショットと比較する。旧形式の `snapshots/current` も参照できる。
  snapshot が無いファイルは「比較できない」と添えて現在の内容を渡す。差分の無いファイルは名前だけを渡す。
- AI に渡す文字数は1ファイル 6,000 字・全体 200,000 字まで。超えた分は省略したと書いて渡す。
- AI は既存の AI CLI 呼び出し（PC版は IPC、Web版は PC連携の中継の `ai.conversation`）。
- 使う AI CLI とモデルはハーネスと同じ決め方（`resolveProjectAi`）。`# setting` の「AI:」「モデル:」を優先し、
  無ければそのパネルの Default AI（AIChat のフッターで選んだもの）を使う。`# setting` で別の CLI を指定したときは
  パネルのモデルを渡さない。パネルの AI がハーネスで使えない（GNB・Local）ときは指定せず、PC 側の既定の AI CLI に任せる。

### 書き込み先と書き込み方

- `# AIまとめ` の見出し直後にある先頭の CSV の、先頭のタグの AIViewファイルに追記する（`firstAiViewId`）。
- 読み取れない（タグが無い・Vault に無い・aiview でない）ときは、AI に依頼する前にアプリが AIViewファイル（タイトル行だけ）を作り、
  そのタグを先頭の CSV の先頭に加える（`addAiViewIdToHead`。`# AIまとめ` が無ければ `# AIView` の前に見出しごと加える）。
  MCP の `thinktank_create_think` で作ると `# 対象` に載ってしまうため、ここだけはアプリが行う。
- 要約の書き込みは AI CLI が MCP で行う。依頼文で、`thinktank_get_record` で AIViewファイルを読み、`thinktank_update_think` で
  タイトルを projectファイルに揃え、今回の記録を先頭に置いて既存の記録を後ろにそのまま続けた本文に置き換えるよう指示する。
  この依頼で書き換えるのは AIViewファイルだけにさせる。
- 書き込みは PC版では MCP の通知で画面へ反映され、Web版では正本を読み直して確かめる（最大10秒待つ）。
  AI CLI が書き込まなかった（MCP が使えない等）ときは、AI の回答をアプリが同じ書式で追記し、AIView にその旨を表示する。
- AIViewファイルの書式（`src/utils/aiViewFormat.ts`）。現状・進捗・実績の要約ごとに「# [yyyy-MM-dd] ○○要約」のタイトル行を作り、
  次の行に「(AIモデル名)」、要約はその次の行から書く。同じファイルに新しいものを先頭にして並べる。
  要約の中の見出しは `##` 以下（アプリが追記するときは `#` を1段下げる）。
- AIモデル名は、AI CLI を起動する側（PC版の main プロセス・中継役PC）が依頼文の `{{AI_MODEL}}`（`AI_MODEL_PLACEHOLDER`）を
  置き換えて渡す（`resolveModelLabel`）。指定モデル → CLI の利用者設定の既定モデル（codex は `~/.codex/config.toml` の `model`、
  claude は `~/.claude/settings.json` の `model`）→「CLI名（既定モデル）」の順に決める。

```
プロジェクト名
# [2026-10-31] 進捗要約
(gpt-5.6-sol)
（要約）

# [2026-10-30] 現状要約
(gpt-5.6-sol)
（要約）
```

- 作成中は AIView のリボンの直下に段階（対象ファイルの読み込み・AI CLI の要約と書き込み・書き込みの確認）と経過秒数を出し、
  終わったら結果（AI CLI が書き込んだ／アプリが追記した／失敗）を出す。サブパネルを切り替えても作成は続き、戻ると続きを表示する。
- リボン右端の TextEditor アイコンは、Pane の TextEditor アイコンと同じく Shift+クリックで YAML＋本文 表示、クリックで通常表示
  （プロジェクトサブパネルも同じ。別のファイルをロードすると通常表示に戻る）。

### AI CLI への MCP の渡し方（`electron/aiCliRunner.cjs` の `buildCliArgs`）

| CLI | 渡し方 |
|---|---|
| claude | `--restricted --strict-mcp-config --mcp-config <file> --allowedTools mcp__thinktank__*`（`--safe-mode` は MCP も無効にするため、MCP を渡すときは使わない） |
| codex | `-c mcp_servers.thinktank.command/args/env` と `default_tools_approval_mode="approve"`（作業ディレクトリの `.codex/config.toml` は信頼済みでないため読まれない。exec は承認を求められない） |
| antigravity | 作業ディレクトリの `.agents/mcp_config.json` と `--settings {"permissions":{"allow":["mcp(thinktank/*)"]}}`（ヘッドレスでは MCP が自動で拒否される） |

- AIViewファイルは AI だけが書き、利用者は編集できない（UI では読み取り専用）。内容を変えたいときは projectファイルの
  プロンプトを直して作り直すか、AIChat で AI に編集させる（AIChat は今後整備）。

## 6. AIハーネスの項目（AIWork）

状態: Phase 0 実装済み（2026-11-22）。計画は `docs/261122/AIハーネス実装計画.md`。

- AIViewファイルは画面上 **AIWork** と呼ぶ。保存上の種別（ContentType）は `aiview` のまま。
  新しく書く参照タグは `[aiwork:ID]`、既存の `[aiview:ID]` も同じものとして読む（互換は削除しない）。`# AIまとめ` に加えるタグも `[aiwork:ID]`。
- projectファイルに次の見出しを置ける（どれも任意。無い project は従来どおり）。値は AIWork の参照タグで、`,` 区切りの CSV も書ける。

| 見出し | 件数 | 役割 |
|---|---|---|
| `# 規約` | 自由記述 | このprojectと配下に適用する働き方（親から子の順に連結して使う） |
| `# log` | 1 | 経緯（何をした・何を決めた・なぜ） |
| `# status` | 1 | 現在地（フェーズ・直近の成果・未了・次の行動・期限）。一時期の名前 `# 現在の状況` も読む |
| `# decision` | 1 | 現在有効な決定の一覧。載っていない決定は未決 |
| `# board` | 1 | 共有ボード（担当別の進捗・報告・検証状態） |
| `# PROFILE` / `# INDEX` | 1 | 利用者の好み／文脈の索引（主に root に置く） |
| `# projects` / `# styles` / `# knowledge` | 複数 | 案件の現況／業務の作法／知見 |
| `# doctor` | 1 | 診断レポート（root に置く） |
| `# role` | 複数 | チームの担当（役割）の AIWork（タイトル「役割 \| 名前」。主に root に置く）。旧名 `# 役割` も読む |

- これらの参照も `parseProject().ids` に含める（親projectの記録の対象）。`# 対象` へは重複させない。
- 読み書きは `src/utils/thinkFormat.ts`（`projectHarnessIds`・`firstHarnessId`・`setProjectHarnessId`）。
  項目に AIWork が無いときに作って書き込むのは `src/services/harness/harnessAiWork.ts`（`ensureHarnessAiWork`・`addHarnessAiWork`）。
  見出しが無ければ `# AIまとめ` の前（無ければ `# AIView` の前、それも無ければ末尾）に加える。1件の項目は置き換え、複数の項目は末尾に加える。
  AIWork のタイトルは「projectタイトル｜項目名（｜名前）」。
- 版: AI CLI に AIWork を書かせる直前（現在は要約の作成時）に、最新のスナップショットと内容が違えば自動でスナップショットを残す
  （`src/services/harness/aiWorkVersions.ts`。Firestore・ローカル運用モード）。AIView サブパネルのリボンと、Working で開いた AIWork の
  タイトルバーの「版の比較」で、2つの版（スナップショット・現在の内容）の差分を見られ、比較元の版へ戻せる。戻す前の内容も版として残る。
  自動スナップショットの保持数の上限はまだ設けていない。

### 6.1 AIハーネスの実行（Phase 1、2026-11-22）

- 対象: `# 規約` かハーネスの項目の見出しがある project（`isHarnessProject`）。
- 起動の合図（どちらでも起動する）:
  - `# 状態` を「進行中」にして**保存**する。PC版の `startHarnessWatcher`（`src/services/harness/harnessWatcher.ts`）が、
    保存された内容で状態が「進行中」に変わったのを見て始める。アプリ起動時に既に進行中だった project は始めない。
  - AIChat サブパネル（`src/components/AiPanels/AiChatPanel.tsx`）で発言を送る（「始めて」も一つの発言）。
    未着手・待機・保留・完了でも「進行中」にして始める。
- ループ（`harnessLoop.ts`）: 「進行中」の間、1回の起動で最大5回まで実行を続ける。AI が応答の JSON の `harness.state` で
  `waiting`（利用者の判断待ち）・`done`（完了の確認）を返したら「待機」にして止める。`harness.state` が無いときも「待機」。
  上限に達したとき・エラーのときも「待機」にして chat に知らせる。完了にするのは利用者。「止める」ボタンは状態を「保留」にし、
  今の実行が終わったところで止まる。実行中は project の metadata に `harnessLock`（画面ごとのID・時刻）を付け、
  ほかの画面・PCでの二重起動を防ぐ（20分より古い印は無視）。
- 1回の実行（`harnessRun.ts`）:
  1. log・status・decision の AIWork と、会話を残す chat（タイトル `projectタイトル｜chat`、`# AIView` と
     chat の metadata `taskContext`・`harnessChat` で結ぶ）が無ければ作る。AIWork は書き換え前にスナップショットを残す。
  2. 文脈（`harnessContext.ts`）: root から対象までの `# 規約`（親→子）、最も近い祖先の PROFILE・INDEX、自分の projects・styles、
     `# 条件`・`# 対象`、status・decision の全文、log の直近3件、chat の直近10発言を渡す。
  3. AI CLI は `# setting` の `AI:`・`モデル:` を優先し、無ければパネルの Default AI と AIモデル欄の先頭を使う。
     `AI:` だけを書いてパネルと別の CLI を指定したときは、パネルのモデルを渡さず CLI の既定モデルで動かす（2026-12-05）。
     AIChat の入力欄の最下行に使う AI を出し、`# setting` に無ければ押して Panel の AI を選び直せる（Pane の AIChat と同じ）。
     AI CLI へは `harness: { writableIds: [log, status, decision, …# 対象の書き換え可の Think] }` を付けて依頼する。
     MCP は既存 Think の更新をこれらに限り、ほかは `PERMISSION_DENIED` で拒否する（`electron/mcpBridge.cjs` の `RecordingMcpHost`）。
     `# 対象` に直接載った Think のうち project・chat 以外が書き換え可（`isHarnessWritableTarget`。2026-12-06）。
     依頼文の対象の一覧で「（書き換え可）」と示し、書き換える前にアプリがスナップショットを残す（前の版へ戻せる）。
     `# 対象` が `*` のときも、書き換え可は名指しされた Think だけ。画面で未保存の編集中の Think は MCP が更新を拒否する。
     作成・更新・拒否した Think は応答の `harnessRecord` で返る。
     AI が作れる Think の種別は memo・table・links・task・aiview・html（html は2026-12-06。表示は閲覧専用で script・フォーム部品は除く）。
  4. log に「# [yyyy-MM-dd HH:mm] 実行 {実行ID}」の記録が無い、または status が空なら、一度だけ追加で依頼する。
     それでも log が無ければアプリが回答を log に残し、chat に「記録が不完全」と書く。
  5. log の今回の記録の末尾に、アプリが「関連chat・変更したThink・作成したThink・拒否したThink」を加える。
  6. 今回作られた Think のうち成果物（AIWork・chat・project 以外）を `# 対象` に必ず載せる（`addProjectTargets`。
     MCP で projectId を指定して作れば載っているので、指定漏れや編集中の漏れを埋める。projectファイルが編集中なら載せない）。
  7. chat に「## 発言」と「(モデル) 日時」＋受け取りの形の返答を加える（§6.7）。

### 6.2 訂正の振り分け（Phase 2、2026-11-22）

- root（タイトル「Thinktank」の project。無ければ作る）に PROFILE・INDEX の AIWork を置く（`src/services/harness/harnessRoot.ts`）。
  PROFILE は雛形の説明つきで作る。配下の project は最も近い祖先の PROFILE・INDEX を使う。
- INDEX はアプリが作る索引。読み込み済みのハーネス project の PROFILE・styles・knowledge・projects を、
  種類ごとに `[aiwork:ID] タイトル（project名）（更新日、字数）` で並べる。実行のたびと、訂正の承認のたびに作り直す（変化が無ければ保存しない）。
- 文脈には、アプリの既定の規約（見出しだけで要対応にしない・日付で一律に退避しない・確かめていないことを確かめたと書かない・成果物は Think として残す）を
  利用者の規約より前に置く。styles は root から対象までの祖先のものを渡す。PROFILE・INDEX・projects・styles には
  字数と上限（3,000／3,000／5,000／3,000字）を添え、9割を超えたら分割を提案させる。
- 訂正の提案（`harnessCorrections.ts`）: 利用者が「今後は」と言ったら、AI は応答の JSON の `corrections` で
  種類（PROFILE・styles・projects・knowledge・rules）・本文・本人の発言の引用・理由（・targetId／targetName）を返す。
  引用が今回の発言に含まれるものだけを採り（利用者の発言が無い自動の回は採らない）、chat の metadata `harnessCorrections` に
  未承認で置き、chat 本文にも「訂正の提案（未承認）」として残す。
- 承認・見送りは AIChat の提案の一覧のボタンで行う。承認すると、行き先へ「- 本文（日付、根拠:「引用」）」を1行書き足し、INDEX を作り直し、
  chat に結果を残す。行き先: PROFILE は最も近い祖先の PROFILE、styles・knowledge は祖先にある同じ名前のもの（無ければ root に
  「Thinktank｜styles｜名前」で作る）、projects は対象 project の projects、rules は対象 project の `# 規約`（projectファイルが編集中なら承認しない）。
  上限を超えたら chat で分割を勧める。

### 6.3 点検（harness-doctor、Phase 3、2026-11-22）

- `src/services/harness/harnessDoctor.ts`。報告するだけで直さない。clean は「検査の範囲で異常なし」の意味。
- いつ: 常駐しない。PC版で Vault が読み込まれた後に一度と、ループが終わるたびに、root の `# doctor` の先頭の記録
  「# [yyyy-MM-dd HH:mm] 点検」から7日以上たっていれば点検する（`maybeRunHarnessDoctor`）。
- 対象: すべての project を読み込み、ハーネスの project（`isHarnessProject`）を調べる。
- 検査（NG／WARN）:

| 区分 | 検査 | 段階 |
|---|---|---|
| 参照 | 項目の ID が Vault に無い・AIWork（aiview）でない | NG |
| 参照 | 1件だけの項目（log・status 等）に複数の ID | WARN |
| 字数 | PROFILE・INDEX 3,000字、projects 5,000字、styles・knowledge 3,000字を超えた | WARN |
| 鮮度 | 状態が進行中で status が7日以上未更新／projects が30日以上未更新 | WARN |
| 実行 | 実行中の印（`harnessLock`）が20分以上残っている | WARN |
| 定刻 | `# setting` にある `定刻:` / `スケジュール:` 行が解釈できない書式 | WARN |
| 原本 | `# AIView` の chat が無い・別の project のハーネスの chat／ハーネスの chat が持ち主の `# AIView` に載っていない（両方向） | WARN |
| INDEX | INDEX に載っている AIWork が無い（NG）／項目の AIWork が INDEX に載っていない（WARN） | NG／WARN |
| 道具 | 設定の AI CLI が見つからない・ログインしていない（PC版だけ） | NG |

- 報告: root の `# doctor`（Thinktank｜doctor）の先頭に「NG: n / WARN: m」と各行（何が・どこで・どうすればよいか）を書き、
  検査の範囲と「検査しないもの」（内容どうしの矛盾、PROFILE・規約が本人の考えに合うか、記録の内容が正しいか、読み込めなかった projectファイル）を添える。
  直近10件だけ残す（前の版はスナップショット）。
- 検査は、実際に起きた故障を足していく（記事の方針）。各検査はテストで故障を作って検出を確かめている。

### 6.4 役割とチーム（共有ボード、Phase 4、2026-11-22）

- 役割（`src/services/harness/harnessRoles.ts`）: タイトル「役割 | 名前」の AIWork。本文の `# 仕事` に担う仕事と返す内容、
  `# setting` に「AI: claude｜codex｜antigravity」「モデル: 名前」（任意）を書き（旧形式の `# 設定`・`# 条件` も読む）、project の `# role` 項に並べる。
  使える役割は root から対象 project までの `# role` に並んだもの（同じ名前なら子のもの）。ハーネスの実行時に root の `# role` が空なら、
  雛形（読む・探す／調べる／下書きする／確かめる／仕分ける／批評する）の AIWork を作って並べる。1つでもあれば作らない（消した役割を作り直さない）。
  AIWork なので画面では読み取り専用（直すときは AI に頼むか、版の比較から戻す）。
- まとめ役（通常の実行の AI）は、分けたほうが確かな作業を担当に任せられる。応答の JSON で `harness.state` を `delegate` にし、
  `team` にゴール・完了条件・分担（担当と作業）を書く。
- 担当（`harnessTeam.ts`）: アプリが分担を `# board` の行（T1, T2, …）にし、担当の AI CLI を並行して動かす（同時に動く数は PC版の上限）。
  担当には役割の規約・作業・チームのゴール・対象を渡し、`harness: { writableIds: [] }` で既存の Think を書き換えられないようにする。
  役割の `# setting` の AI・モデルを使う。定義に無い役割は「即席の担当」として動かす。回答を報告として行に書く（空・失敗は failed）。
- 担当の作業が終わると、ループはそのまままとめ役の次の実行に進む。まとめ役は報告の根拠を確かめ、応答の JSON の `verify` で
  verified・rejected・blocked と所見を返す。アプリは報告のある行にだけ検証を書く（報告の無い行を検証済みにしない）。
- `# board`（`harnessBoard.ts`）を書くのはアプリだけ。人が読む行（ゴール・完了条件・各行の状態・作業・実行・報告・所見）の後ろに、
  アプリが読むデータをコメント `<!-- harness-board-data … -->` で置く。行は委譲の記録（記事の delegations.jsonl）も兼ねる。
- AIChat に「共有ボード（検証済みの数／行数）」を表示し、担当の作業中は「担当が作業しています（残り n 件）」と出す。
- 本人の判断が要る行（blocked）があれば、まとめ役は `waiting` で質問して止まる（人に戻す4つの場面）。

### 6.5 週次の改善・日次一覧・週報（Phase 5、2026-11-23）

- 週次の改善 project（`src/services/harness/harnessReview.ts`）: タイトル「週次の改善」、metadata `harnessReview: true`、root の配下。
  `# 規約` に見直しの観点（3回以上の繰り返し・毎回口で伝える指示・繰り返す失敗・使われていない作法・規約と運用のずれ・点検の警告）と、
  改善案の出し方・週報の書き方を置く。初めての見直しのときにアプリが作る。
- 起動（`harnessReviewTrigger.ts`）: 常駐しない。PC版で Vault が読み込まれた後とループの終わりに、前回の見直し（週次の改善の log の先頭の記録の日付）から
  7日以上たち、この1週間にハーネスの記録があれば、ループを「（定期）週次の見直しをしてください」で始める。1日に1回までしか試さない。
  初めての見直しは、ハーネスの記録のうち最も古いものから7日以上たってから始める（使い始めの最初の project の直後に、見直しの AI が動き出さないように。2026-12-06）。
- 材料（アプリが集める事実）: 直近7日の、ハーネスの project の log の記録（日付・project・見出し・最初の行。週次の改善と役割の project は除く）、
  最新の点検の報告、root の PROFILE・styles・knowledge の一覧。依頼文の「# 1週間の材料」に入れる。
- 改善案: 訂正の提案と同じ `corrections` で出す。`userQuote` の代わりに `evidenceIds`（根拠の project・AIWork の ID）を書き、
  すべて材料に載っている ID のものだけを採る。規約の改善は `rules` とし、`targetId` の project の `# 規約` に書き足す。
  承認・見送りは AIChat のボタンで行い、採否（［採用］／［見送り］・理由・根拠）を週次の改善 project の decision に残す
  （次の見直しで同じ案を繰り返させない）。候補が無ければ「今回は候補なし」で終える。
- 週報の下書き: 週次の改善の AI が、log の今回の記録に「## 週報（下書き）」として1週間の要点を書く。
- 日次一覧: 保存しない。root の projectファイルをロードしたときの AIChat に「日次一覧（今日の記録）」を出し、開いたときに
  その日のハーネスの log の記録を集めて表示する。

### 6.6 定刻起動（`harnessSchedule.ts`、2026-11-23）

- `# setting` に `定刻: ...`（または `スケジュール: ...`）行を書いたハーネス project（`isHarnessProject`）を、PC版の `startHarnessScheduler` が自動で起動する（1分ごとの定期チェック・起動直後・Vault 読込後・スリープ復帰時に確認）。
- 書式（ローカル時刻、複数行可）:
  - `定刻: 毎日 08:00`（時刻のみの `定刻: 08:00` も毎日扱い）
  - `定刻: 平日 08:00`（月〜金）／`定刻: 土日 09:00`（土日・週末）
  - `定刻: 毎週 月水金 08:30`（曜日指定。`・` や `,` 区切りも可）
  - `定刻: 毎月 1日 09:00`（1〜31日）
- 対象状態: `# 状態` が `未着手` または `待機` の project だけ。定刻起動を止めたいときは `保留`・`完了`・`中止` にする。
- 遅れて開いた場合（当日キャッチアップ）: 定刻を過ぎてからアプリを開いた場合も、当日の未実行スロットがあれば開いたタイミングで即時に1回だけ起動する（複数スロットが過ぎていても最新1件のみ）。
- 二重起動防止: 起動時に project の metadata `harnessScheduleLastRun`（`{ slot: "yyyy-MM-dd HH:mm", at: ISO日時 }`）へ記録し、アプリ再起動や複数 PC 同期でも同じ定刻が重複実行されないようにする。
- `[skill:ID]` を書いた定刻の行（§6.6.1）はハーネスの起動には使わない。

#### 6.6.1 Skill の定刻実行（`src/services/skill/skillSchedule.ts`、2026-12-08）

- `# setting` に `定刻: 毎日 08:00 [skill:ID]` と書くと、その時刻にこの project でその Skill を実行する。ハーネスを通らない。
  定刻の書き方は §6.6 と同じ。`[skill:ID]` は行のどこに書いてもよい。Skill ファイルを Think 一覧から本文へ Alt を押しながらドラッグすると `[skill:ID]` が入る（ふつうのドラッグは Pane に開く）。
- 対象状態: `# 状態` が `保留`・`完了`・`中止` 以外の project（ハーネスの project かどうかは問わない）。
- 遅れて開いた場合・二重実行の防止は §6.6 と同じ。記録は metadata `skillScheduleLastRun`（Skill ごとに `{ slot, at }`）。
- 実行（`src/services/skill/skillRun.ts`）:
  - AI に Skill の手順（説明と本文）と、project の材料（`# 対象`・`# 参照`）の一覧を渡す。
  - AI は成果物を新しい Think として作るだけ。既存の Think の書き換えと Google ドライブへの書き込みは MCP で拒否する。Gmail・カレンダーなどは読める。
  - AI が作った Think を、アプリが `# 対象` に加える。
  - 依頼と返答（失敗も）は、`# AIView` に載せた「projectタイトル｜Skillタイトル」の chat に残す。
  - 使う AI CLI は、その project をロードしているパネル（Thinktank か Seeds）の Default AI（`src/services/panelAiOptions.ts`）。
- 独立した Skill（既定）も project の下で動く Skill（`metadata.project: required`）も、ここに書けばこの project で実行する（NoHarness 開発方針 D25）。
- 今すぐ実行するときは、Working で skill ファイルを開いて Pane のリボンの「この Skill を実行」を押す。独立した Skill は project に属さずに実行し、project の下で動く Skill だけが Seeds でロードしている project で実行する（`docs/261207/skillファイル仕様.md` §4）。

### 6.7 受け取りの形と選択肢（2026-12-05）

- 利用者がエージェントの動きを見ずに、project の中身だけで判断できるよう、chat の返答をアプリが決まった形に整える
  （`src/services/harness/harnessReceipt.ts`）。見出しは常に4つとも書き、無いものは「なし」とする。

```
【結論】（harness.conclusion。無ければ reply の最初の段落）
【成果物】（今回 # 対象 に載せた成果物の参照タグとタイトル。無ければ「なし」）
【判断してほしいこと】（harness.question。無ければ「なし」）
1. 選択肢（harness.choices）
【次の行動】（harness.next。無ければ harness.state から補う）

――― 詳細 ―――
（AI の reply）
```

- AI には応答の JSON の `harness` に `conclusion`・`question`・`choices`（任意。最大5個）・`next` を書かせる。
  エージェントの動き（読んだ記録・使ったツール）ではなく、課題の言葉で書くよう依頼する。
- `done`（完了の確認）では、アプリが選択肢の先頭に「完了にする」を足す。
- AIChat は AI の返答を Markdown として、Working の Markdown 表示と同じ書式で描く（1行の改行も改行にする。参照タグは押すと Working で開く）。
  利用者の発言は書いたまま出す（`src/components/AiPanels/HarnessChatMessage.tsx`）。
- AIChat は最後の返答に選択肢があればボタンにする（実行中・完了の project では出さない）。押すとその文を発言として送る。
  「完了にする」は AI を呼ばずに `# 状態` を「完了」にし、chat に残す（`HarnessLoop.complete`。projectファイルが編集中なら完了にしない）。
- AIView サブパネルは、ハーネスの project では `# status`（現在地）の AIWork を既定で表示し、リボンのボタンで要約（現状要約など）へ切り替えられる。
  利用者が見るものを「AIView の現在地（status）」と「AIChat の受け取り」の2つに絞るため。

### 6.8 相談から project を作る（2026-12-06）

利用者が見出しの書き分けを知らなくても頼めるよう、project をロードしていない AIChat は「相談」になる
（`src/components/AiPanels/IntakeChatPanel.tsx`・`src/services/harness/harnessIntake.ts`・`harnessIntakeCreate.ts`。
計画は `docs/261206/相談からproject作成_計画.md`）。

- 相談の会話は chat ファイル（タイトル「新しい相談｜chat」、metadata `harnessIntake: { state: 'open' }`）に残す。続いている相談は、
  `state` が `open` の chat のうち最も新しいもの。リボンの「相談をやめる」で `closed` にし、次は新しい chat で始める。
- 発言1回につき AI を1回呼ぶ。AI は聞き取り役で、目的・できあがりの目安・成果物の形・材料・守ること・定期実行を聞く。
  一度に聞くのは1〜2個で、選べるなら選択肢（`"intake": { question, choices }`）を付ける。選択肢は受け取りの形と同じ書き方で chat に残し、ボタンにする。
- AI に渡すのは root の PROFILE、既にある project の一覧（新しい順に最大80件。似た project があれば勧めさせる）、直近の会話、前回の案。
- 相談の依頼は `harness: { writableIds: [], allowCreate: false }` で、MCP が既存 Think の更新も新規作成も拒否する（読むだけ）。
- AI は案を `"projectDraft": { title, outlook, purpose, doneCriteria, approach, conditions, targets, schedule, firstRequest }` で返す。
  題名・目的・完了条件がそろったものだけを案とし、chat の metadata（`harnessIntake.draft`）に残す。
- AIChat は案をカードで見せる（見出し名ではなく「やりたいこと」「できあがりの目安」「材料」などの言葉）。
  アプリが案を確かめ、Vault に無い材料・project や chat の材料・読めない定刻・候補に無い見通しは外して、カードで知らせる（`checkProjectDraft`）。
- 「この内容で始める」で、アプリが projectファイルを root の下に作る（`createProjectFromDraft`。AI は呼ばない）。
  - `# 規約` に「目的:」「完了条件:」「進め方:」、`# 条件` に守ること（箇条書き）、`# 対象` に材料、`# setting` に「定刻:」を書く。
    AI と モデルは書かない（パネルの Default AI を使う）。`# 状態` は「未着手」。
  - 相談の chat を、タイトルを「{project名}｜chat」に直してその project の chat にする（`# AIView` と metadata `harnessChat`・`taskContext`。
    `harnessIntake.state` は `created`）。
  - 作った project を Seeds（Thinktank の AIChat から始めたときは Thinktank）にロードし、`firstRequest`（無ければ「「{名前}」を始めてください。」）を
    最初の発言としてハーネスを始める（chat の発言として始めるので `# 状態` は「進行中」になる）。
- 相談への入口（`AiChatPanel.tsx`）:
  - ハーネスの project でない project（`# 規約` が無い）をロードした AIChat は、「AI と相談して、新しい project を作る」ボタンを出す。
    押すとそのパネルの project を外し、AIChat が相談になる（続いている相談があればその続き）。
    その project のまま任せたいときは `# 規約`（目的・完了条件）を書く、と添える。
  - ハーネスの project の AIChat のリボンにも「新しい相談」を置き、同じく project を外して相談にする。
- 確かめ方: 実機は `docs/261206/ハーネス動作チェック手順（小）.md`、自動テストは `e2e/intake.spec.ts`
  （AI CLI の代わりにメインプロセスの `ai:conversation` を差し替え、相談 → 選択肢 → 案のカード → 作成 → 最初の実行までを見る）。

### 6.9 走り出したあとの project の変更も会話で（2026-12-06）

利用者が projectファイルを開かなくても途中で方針を変えられるよう、AI が project の変更を提案し、承認したものだけをアプリが書く
（`src/services/harness/harnessProjectEdits.ts`・`harnessProjectEditApply.ts`・`src/utils/projectEditFormat.ts`・
`src/components/AiPanels/ProjectEditProposals.tsx`）。

- AI は projectファイルを書き換えず、応答の JSON の `"projectEdits": [{ kind, value, userQuote, reason }]` で提案する（最大5件）。
  依頼文に書き方を示す。「今後は」の働き方は従来の訂正の提案（`rules`）、この project そのものの中身の変更はこちら。

  | kind | 画面の名前 | value | 書き先 |
  |---|---|---|---|
  | `title` | 名前 | 文字列 | 1行目 |
  | `purpose` / `doneCriteria` / `approach` | やりたいこと / できあがりの目安 / 進め方 | 文字列 | `# 規約` の「目的:」「完了条件:」「進め方:」の行（無ければ末尾に加える。ほかの行は残す） |
  | `conditions` | 守ること | 新しい一覧全体（配列） | `# 条件` を箇条書きで置き換える |
  | `targetsAdd` / `targetsRemove` | 材料を足す / 外す | thinkid の配列 | `# 対象`（URL・パスの行と `*` は残す） |
  | `schedule` | 定期実行 | 「毎日 08:00」など。空文字でやめる | `# setting` の「定刻:」の行（AI・モデルの行は残す） |

- 採るのは、本人の発言の引用（`userQuote`）が今回の発言に含まれるものだけ。利用者の発言が無い回（自動で続けた回）は採らない。
- 未決の提案は chat の metadata `harnessProjectEdits` に置き、受け取りの後ろに「project の変更の提案」として一覧を残す。
  AIChat は提案を「承認」「見送る」のボタンで出す（訂正の提案と同じ並び）。
- 承認すると projectファイルを書き換え、decision に「［project の変更］…（日付、根拠:「…」）」を加え、chat に結果を残す。
  材料を足したときは配下の親子関係（metadata）もそろえる。projectファイルが編集中（未保存）のとき、定刻が読めないとき、
  材料が Vault に無い・材料にできない種別のときは承認せず、提案は未決のまま残す。

## 7. 廃止した項目と互換

- 廃止: `# ノートブック名`（2026-12-05）、`# 見通し` の自由記述、`# 状態` の `状態値：` 表記と `最終評価日：`、`# 出力先`、`# 評価内容`、`# 評価日時`、`[links:ID]` タグ、`# プロンプト`（2026-10-31 に現状把握用・進捗把握用・実績把握用の3つへ分割）。
- 既存ファイルに残る廃止項目は読み取りで害が無いため、変換・削除はしない。
  `[links:ID]` は Linkタグとしては読まず、`# 対象` の書き直しでも置き換えない（2026-11-21 に互換処理を廃止）。
- Project見出しが一つも無い旧形式は本文からThink参照を拾う。`# 対象` が無いファイルへ対象を追加するときは、自由記載を残したまま `# 対象` を挿入する。
- AI CLI（MCP）からProjectへThinkを紐づけるときも同じタグ名（links は `link`）を使う
  （`shared/vaultFormat.ts` の `projectTargetTag`）。
- 2026-12-05 の変更（`src/utils/thinkFormat.ts`）:
  - `# AI議論` を `# AIView` に改名。旧名も同じ見出しとして読み、chat を書き足すときに見出しを `# AIView` に直す（`addProjectDiscussionId`）。
  - `# 条件` から AI CLI・モデル・定刻を `# 設定` に分けた。`# 設定` の見出しが無い projectファイル（分ける前に作ったもの）と役割の AIWork は、
    `# 条件` に書かれた設定を読む（`readProjectSettingsText`）。分ける前の `# 条件` の入力ガイドは空として扱う。
  - INBOX を廃止（書き手がいなかったため）。root に残る `# INBOX` の見出しと AIWork は読まず、消しもしない。
  - 同日、見出しをさらに改名した: `# 設定` → `# setting`、`# status` → `# 現在の状況`、`# 役割` → `# role`（`PROJECT_LEGACY_HEADINGS`）。
    新名の見出しが無ければ旧名の見出しを同じ項目として読み、AIWork の参照を書き込むときに見出しを新名へ直す（`setProjectHarnessId`）。
    役割の AIWork のタイトル「役割 | 名前」は変えない。
  - 同日、`# 現在の状況` は `# status` に戻した。`# 現在の状況` と書かれたファイルも同じ項目として読み、書き込むときに `# status` へ直す。
  - 同日、新規作成時の `# 見通し` に、6候補を並べた入力ガイドを入れるようにした（書き換えるまでは `未設定` として読む）。
  - 同日、新規作成時の2行目を `=` 1個から30個にした。`=` 1個の既存ファイルもそのまま読む（`isProjectTitleRule`）。
  - 同日、`# ノートブック名` を廃止した（新規作成時に書かない）。既存ファイルに残る見出しは読まず、消しもしない。
