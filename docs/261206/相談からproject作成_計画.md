# 相談から project を作る流れ — 計画

状態: Phase 1・2 実装済み（2026-12-06）。Phase 3 は未実装。仕様は `docs/261030/projectファイル仕様.md` §6.8・§6.9。

## 1. 目的

利用者が「どの内容をどの見出しに書くか」を知らなくても、AI に仕事を頼めるようにする。

- いま: 利用者が先に projectファイルを作り、`# 規約`・`# 対象`・`# setting` などを整えてから、AIChat でハーネスを動かす。
- これから: 利用者は AIChat で相談するだけ。AI が聞き取り、projectファイルの案を作る。利用者が「この内容で始める」を押すと、アプリが projectファイルを作り、そのままハーネスが動き出す。
- projectファイルはこれまでどおり正本として残す。詳しい人は直接編集してもよい。ただ、普通の利用者は開かなくて済むようにする。

## 2. いまの仕組みで使えるもの・足りないもの

| 項目 | いま | この計画での扱い |
|---|---|---|
| Panel の AIChat | ロード中の project がハーネスの project のときだけ使える。project が無いと「projectファイルがロードされていません」と出る（`AiChatPanel.tsx`） | project が無いときは「相談」として使えるようにする |
| project の作成 | アプリだけが作る（`serializeProject`・`CreateProjectFromIds`）。MCP の `thinktank_create_think` は project を作れない | 引き続きアプリが作る。AI は案を JSON で返すだけ |
| 「AI が提案 → 利用者が承認 → アプリが書く」 | 訂正の提案（`harnessCorrections.ts`）がこの形で動いている | 同じ形で「project の案」を扱う |
| 親子関係 | 親は metadata の `PARENT_PROJECT_ID_KEY`。無ければ root（Thinktank）の下として扱う（`projectLineage`） | 新しい project は root の下に作るのを既定にする |
| 会話の原本 | project の `# AIView` に載せた chat（`ensureHarnessChat`） | 相談の chat を、できた project の chat として引き継ぐ |
| 書き込み制限 | `writableIds` で既存 Think の更新を制限できる。新規作成は止められない（`RecordingMcpHost`） | 相談中は読むだけにするため、作成も止める設定を足す |
| AI の選び方 | `# setting` → パネルの Default AI（`resolveProjectAi`） | 相談中は project が無いので、パネルの Default AI を使う |

## 3. 新しい流れ

```
[利用者] Seeds の AIChat で「回覧板のお知らせを作りたい」と書く（project はロードしていない）
   │
[相談]  AI が Vault を読んで関連ファイルを探し、足りないことを聞く（選択肢つき・最大数回）
   │    応答に project の案（JSON）を入れる
   │
[確認]  案をカードで見せる（見出し名ではなく「やりたいこと」「できあがりの目安」「材料」「定期実行」などの言葉で）
   │    [この内容で始める] [もう少し相談する]
   │
[作成]  アプリが案を確かめて projectファイルを作る
   │    （root の下、# 状態=進行中、相談の chat を # AIView へ）
   │    Seeds にロードし、ハーネスを開始する（最初の依頼＝相談の要約）
   │
[実行]  これまでのハーネス（受領・選択肢・完了にする）
   │
[変更]  途中で「期限を延ばして」「この資料も使って」と言えば、AI が project の変更を提案し、承認でアプリが書き換える
```

## 4. 作るもの

### Phase 1: 相談と project の案（中心）

1. **相談の依頼文と応答の形**（新規 `src/services/harness/harnessIntake.ts`）
   - AI への役割: 聞き取り役。次の項目が埋まるまで聞く。埋まっていれば聞かずに案を出す。
     - やりたいこと（目的）
     - できあがりの目安（完了条件）
     - 成果物の形（文書・表・HTML など）
     - 材料（関連する Think。AI が `thinktank_search` などで探して候補にする）
     - 守ること（条件）
     - 定期実行するか（定刻）
   - 1回に聞くのは1〜2個までにする。答えが選べるなら選択肢を付ける（今の受領の choices と同じ）。
   - 応答の JSON に `projectDraft` を入れる。

     ```json
     { "projectDraft": { "title": "...", "outlook": "アクション", "purpose": "...", "doneCriteria": "...", "approach": "...",
       "conditions": ["..."], "targets": ["thinkid", "..."], "schedule": "毎日 08:00", "firstRequest": "..." } }
     ```

   - 渡す文脈: root の PROFILE・INDEX、既存 project の一覧（タイトルと状態）、直近の会話。似た project が既にあれば、新しく作らずにその project を使うよう勧めさせる。
2. **相談中は書き込ませない**（`electron/mcpBridge.cjs`）
   - `RecordingMcpHost` に「新規作成も禁止」の設定を足し、相談の依頼では読むだけにする。
   - あわせて `writableIds: []` も渡す。
3. **案を確かめて project を作る**（新規 `src/services/harness/harnessIntakeCreate.ts`）
   - 確かめること:
     - 見通しが6候補のどれかか
     - targets が Vault にあるか（無いものは除き、カードで知らせる）
     - 定刻の書式（`harnessSchedule` の読み取りを使う）
     - タイトルが空でないか
   - 作るもの: `serializeProject` で次の内容の projectファイルを作る。
     - `# 規約` に目的・完了条件・進め方
     - `# 条件` に守ること
     - `# setting` に定刻（AI はパネルの Default AI を使うので、既定では書かない）
     - `# 対象` に材料
   - 親は root にする（metadata の `PARENT_PROJECT_ID_KEY`）。
   - 相談の chat を、できた project の `# AIView` に載せる（`addProjectDiscussionId`）。
   - `# 状態` を「進行中」にして Seeds にロードし、`HarnessLoop.start` に `firstRequest` を最初の依頼として渡す。
4. **画面**（新規 `src/components/AiPanels/IntakeChatPanel.tsx`・`.css`）
   - Thinktank・Seeds の AIChat で project が無いとき、今の案内文の代わりに相談の画面を出す。入力欄は今の `ChatComposer`・`HarnessAiLabel` をそのまま使う。
   - 案のカードで、見出し名を使わずに中身を見せる。ボタンは「この内容で始める」「もう少し相談する」。
   - 作成後は、通常のハーネスの AIChat に切り替わる（同じ chat が続いて見える）。
   - `AiChatPanel.tsx` には「project が無ければ相談の画面」という分岐だけを足す。

### Phase 2: 走り出したあとの変更も会話で

- いまの訂正の提案（`corrections`）にある `rules`（`# 規約` への追記）を広げて、project の変更の提案 `projectEdits` を足す。
  - 対象は、目的・完了条件・条件・材料の追加と削除・定刻・タイトル。
  - 承認したものだけをアプリが書き換える。
- 利用者が projectファイルを直接開かなくても、途中で方針を変えられるようにする。

### Phase 3: 仕上げ

- 「ハーネスの project ではありません」の案内を、「相談から始める」導線に置き換える。
- 仕様書を更新する。
  - `docs/261030/projectファイル仕様.md` に相談の章を足す。
  - 動作チェック手順（小）を、相談から始める形に書き直す。
- e2e を足す。project 無しで相談 → 案 → 作成 → 開始までを、AI 応答をモックした形で確かめる（Panel の AIChat は今の e2e の範囲外なので新設）。

## 5. 決めてほしいこと

| # | 論点 | 案（推奨を先に） |
|---|---|---|
| 1 | 相談の入口 | A. project をロードしていないときの Thinktank / Seeds の AIChat（推奨。入口を増やさない）<br>B. 専用の「新しく相談」ボタン<br>C. Pane の AIChat |
| 2 | 作成の前に確認を挟むか | A. 案のカードで承認してから作る（推奨。意図と違う project が増えない）<br>B. 案が固まったら AI の判断ですぐ作る |
| 3 | 作成後すぐ動かすか | A. 作成と同時に「進行中」にして開始（推奨。相談の続きとして自然）<br>B. 「未着手」で作り、利用者が開始を押す |
| 4 | 新しい project の親 | A. いつも root の下（推奨。まず単純に）<br>B. AI が既存の project の子にすることも提案する |
| 5 | 相談の会話の行き先 | A. できた project の chat として引き継ぐ（推奨。経緯が残る）<br>B. 相談は別の chat に残し、project では新しい chat を始める |

## 6. 進め方

- Phase 1 → 2 → 3 の順に進め、Phase ごとにコミットする。
- Phase 1 は、エンジン（1〜3）と画面（4）に分けてコミットする。
- 新しいものは新しいファイルに置く。既存の大きなファイルは分岐を足すだけにする（`AiChatPanel.tsx` 355行、`harnessRun.ts` 389行）。
- AI の呼び出し回数: 相談では利用者の発言1回につき1回。作成そのものは AI を呼ばない。作成後の最初の実行が、今のハーネスの1回目にあたる。
