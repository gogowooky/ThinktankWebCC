# NoHarness ブランチの開発方針

状態: 方針を集めるメモ（2026-12-07〜）。決まったものは「決定」、まだのものは「案」と書く。
ブランチ: `TTWebCC261207NoHarness`（`TTWebCC261103LocalMode` から分岐）。経緯は `docs/261207/AI機能の方向性_比較検討.md`。

## 1. 決定

| # | 決定 | 日付 |
|---|---|---|
| D1 | ハーネス開発は中止し、このブランチで開発する | 2026-12-07 |
| D2 | `# status`・`# board`・`# decision` はハーネスのための仕組みなので使わない | 2026-12-07 |
| D3 | AIWork（ContentType `aiview`）は、Skill のような AI 機能の設定ファイルの置き場にする。画面での読み取り専用は外す方向 | 2026-12-07 |
| D4 | memo・table・html は、それぞれ **意味**・**対応構造**・**視覚** を表すファイルとして、特徴を活かす | 2026-12-07 |
| D5 | AIChat は「役割」ではなく **対象とするファイル** と **アプリが持つ操作** で分ける（§3）。Pane 内の AIChat と Panel の AIChat も同じ考えで分ける | 2026-12-07 |
| D6 | 各 Panel の project・AIView・Chat・Think一覧 のサブパネルが連携する構造は今のまま残す | 2026-12-07 |
| D7 | Harvest Panel は、振り返りに加えて **project の意思決定**（継続・完了・中止など）を行う場所にする | 2026-12-07 |
| D8 | AIView サブパネルは、project に伴う AIWork に加え、project に伴う memo・table・html が作られたときに表示する場所にする | 2026-12-07 |
| D9 | ハーネスのような機能は AI 側に任せるので、AIWork はあまり作られない見込み。AIWork を主役にした設計にはしない | 2026-12-07 |
| D10 | 対象の制限は依頼文のお願いではなく仕組みで守る。MCP で読める範囲を絞る（今は書き換えと新規作成しか絞れない） | 2026-12-07 |
| D11 | Seeds は project の Start（始める）、Harvest は Goal（終える）の操作を持つ。Seeds と Harvest は同じ project を扱う | 2026-12-07 |
| D12 | Seeds は project の外を探さない。足りない情報を示唆するだけにし、ファイルの追加は人が行う（Thinktank Panel で検索したファイルの D&D、Web の link ファイルの追加など） | 2026-12-07 |
| D13 | 各 AIChat で、AI は新しいファイルの作成も、対象のファイルの修正もしてよい（履歴は D16） | 2026-12-07 |
| D14 | 「project の材料」は、project の `# 対象` と `# 参照` に載っているファイルとする（`# 参照` は共通辞書のように使う。2026-12-07 に `# 参照` を加えた） | 2026-12-07 |
| D15 | AIChat が新しく作ったファイルは、その会話の chat が所属する project の `# 対象` に自動で加える。どの project にも所属しない chat から作ったファイルは、どの project にも加えない | 2026-12-07 |
| D16 | AI による修正の履歴は、本文に印を付けず、書き換え前のスナップショットに残す | 2026-12-07 |
| D17 | ファイル（chat も、それ以外も）を開くとき、そのファイルが所属する project を確かめる | 2026-12-07 |
| D18 | スナップショットは版ごとに複数残す（ローカル運用モードも）。DB が大きくなり過ぎないよう、1つの Think に残す数に上限を設ける（§7） | 2026-12-07 |
| D19 | ファイルが所属する project は1つだけ。ほかの project のファイルを使うときは、project ファイルの `# 参照` に載せる（所属は移らない。§8） | 2026-12-07 |
| D20 | 版の比較・戻しとスナップショットの保存は、AIWork だけでなく Working で開いたどのファイルでも使える（§7） | 2026-12-07 |
| D21 | ハーネスなしの方向の具体的な目標を4つ置く: メールのまとめ・今日の予定と準備・指定サイトの更新のまとめ・project 用の Gemini Notebook の操作（§10） | 2026-12-08 |
| D22 | 作る順番は、skill 種別 → 定刻の起動をハーネスから切り離す → Web のページを読む道具 → Notebook を操作する道具（§10） | 2026-12-08 |
| D23 | Notebook の操作は、`nlm`（NotebookLM の非公開の仕組みを使う道具）に頼る危うさを承知のうえで進める | 2026-12-08 |
| D24 | Skill（AI に渡す手順書）は Think の新しい種別 `skill` に置く。書式は `docs/261207/skillファイル仕様.md`（§11） | 2026-12-08 |
| D25 | Notebook へのソースの追加は、本文（`--text`）と Drive の文書（`--drive`）を制限しない。Web の URL（`--url`）は人が作った linkファイルの ID でだけ受け付ける（NotebookLM のサーバーがその URL を取りに行くので、AI が URL を選べると Vault の内容を第三者へ送れる。web_read_page と同じ理由）。PC のファイル（`--file`）は AI に選ばせない（§10） | 2026-12-10 |

## 2. ファイルの表現の分担（D4）

| ファイル | 表すもの | 向いている内容 | 苦手な内容 |
|---|---|---|---|
| memo | 意味（文章） | 考え・理由・経緯・下書き・調査の報告 | 多数の項目の比較、位置関係 |
| table | 対応構造（行と列） | 項目×属性、一覧、比較、対応表 | 理由の説明、つながりの図 |
| html | 視覚（配置・図） | 全体像、流れ、関係図、1枚の要約 | 細かい編集、長い文章 |

- 案: AI に成果物を頼むとき、内容に合ったファイルを選ばせる規則を AIWork の設定に書く（§4）。
- 案: 3つは互いに参照タグでつなぐ（table の行から memo、html の要素から table や memo）。

## 3. AIChat の分け方（D5・D10〜D12）

| AIChat | 対象（読める範囲） | 前提として渡すもの | アプリが持つ操作 |
|---|---|---|---|
| Thinktank Panel | Vault 全体 | 全体を運用する project（Thinktank Panel が持つ project） | ─ |
| Seeds Panel | project の材料（AIWork・chat・project は除く） | project | Start: 足りない情報の示唆（D12）、project の相談 |
| Working Panel | Pane で開いているファイルだけ | project | ─ |
| Harvest Panel | Seeds と同じ ＋ project の chat（読むだけ） | project | Goal: 継続・完了・中止の判断材料のまとめ、状態変更のボタン（§4） |
| Pane 内の AIChat | なし | ─ | ─ |

- 「対象」は議論し、読んでよいファイル。「前提」は議論の向きを決めるために読ませるが、議論の対象にはしないファイル（project の目的・完了の目安など）。
- Working・Seeds・Harvest は、Seeds Panel がロードしている project に従う（今の `AiPanels.tsx` の `loadedProjectId` と同じ）。
- Pane 内の AIChat（`ChatMedia.tsx`）は Web の AI（GNB の Notebook など）も選べ、それらは元々 Vault を読めない。対象なしはこの実態とも合う。
- Seeds の Start は、project の外を検索しない。足りない材料は「こういう情報が足りない」と示し、人が Thinktank Panel の検索結果を D&D したり、Web の link ファイルを足したりする。
  今の相談（`harnessIntake.ts`）は Vault 全体を検索しているので、この方針に合わせて変える。

### 3.1 読める範囲を仕組みで守る（D10）

- `electron/mcpBridge.cjs` の `RecordingMcpHost` は、今は書き換え（`writableIds`）と新規作成（`allowCreate`）しか絞れない。
  `thinktank_search`・`thinktank_get_record`・`thinktank_list_meta` で Vault のどこでも読める。
- 読める範囲（ID の一覧）を渡せるようにし、取得を拒否し、検索と一覧の結果もその範囲に絞る。
- 注意: AI CLI 自身のファイル操作の道具で、PC にある `.md` のバックアップを読める可能性がある。実行の場所と許可の設定も確かめる。

## 4. Harvest での意思決定（D7）

- 決める内容は、project の `# 状態` の候補（`PROJECT_STATES`: 未着手・進行中・待機・保留・完了・中止・不明・ツール）にすでにある。
  Harvest はこの値を変える場所になる。
- Harvest の AIChat は、project の材料（成果物）と chat（経緯）を読んで「継続・完了・中止」の判断材料をまとめ、人が選ぶ。
  完了は成果物と完了の目安で、継続・中止の理由は chat から判断できるように、chat も読ませる。
  選んだ結果はアプリが `# 状態` に書く（AI には書かせない）。
- 注意: 今は `# 状態` を「進行中」にするとハーネスが動き出す（`harnessWatcher.ts`）。ハーネスを外すときに、この結びつきも外す。

## 5. AIView サブパネル（D8）

- 今は project の要約の AIWork（`# AIまとめ`）を TextEditor で表示している（`AiPanels.tsx`）。
- これからは、project に伴うファイルが作られたらそれを表示する。種類に合わせて表示を切り替える必要がある
  （memo は TextEditor、table は DataGrid、html は HtmlMedia。今の AIView は TextEditor だけ）。
- 「project に伴う」ファイルは、project の `# 対象` に載っているもの（D14）。
- chat が所属する project は、今の仕組みどおり、project ファイルの `# AIView` 見出しにその `[chat:ID]` が載っている project（`docs/261030/projectファイル仕様.md`）。
  Panel の AIChat の会話は project の chat に残るので、必ず所属がある。Pane で開いた所属の無い chat から作ったファイルは所属なし（D15）。
- 注意: project ファイルの見出し `# AIView`（chat の一覧）と、AIView サブパネルは名前が同じだが別のもの。

## 6. AIWork を設定ファイルにする（D3）

- 案: 1つの AIWork ＝ 1つの AI 機能の設定（役割・依頼の仕方・使う AI・出力の形・参照してよい範囲）。
- 案: AIChat の依頼の仕方を変えたいときに、AIWork の設定で上書きできる余地を残す（初めからは作らない。D5 のとおり分け方の中心は対象と操作）。
- 版の比較と戻し（`aiWorkVersions.ts`・`AiWorkVersionsDialog`）は設定の履歴としてそのまま使える。

## 7. 修正の履歴（D16）

- AI は対象のファイルを普通に書き換える。本文に「（削除）」などの印は付けない。
- 書き換えの前に、アプリが必ずスナップショットを取る。AI の書き込みは MCP の `thinktank_update_think`（`electron/mcpBridge.cjs` の `ThinktankMcpHost.updateThink`）を
  必ず通るので、そこを起点に種類を問わず取る（2026-12-11）。AIChat・Skill の実行・ハーネス・PC連携・きなこのどれから書き換えても同じ。
  - ローカル運用モード（.md が正本）: `updateThink` が保存の直前に `vaultEngine.createSnapshot` で取る。
  - Firestore が正本: PC の `vaultEngine` に保存したあと画面が Firestore へ反映するので、画面が反映する直前に Firestore の今の版を取る
    （`vault:mcp-mutated` の `snapshotBefore`、`TTVault.ApplyMcpRecordSync` が `snapshotBeforeWrite` を呼ぶ）。
  - 次の点は実装のときに決めたもので、変えられる。タイトル行しかない Think は取らない（画面の `snapshotBeforeWrite` と同じ）。
    スナップショットが作れなくても書き換えは止めない（警告だけ）。取るのは AI の書き換え（`thinktank_update_think`）だけで、
    新しい Think を project に載せるときの project の書き足し・ページの写しの保存などアプリが行う書き込みでは取らない。
- 版の比較と戻しの画面（`AiWorkVersionsDialog`）を、AIWork 以外のファイルにも使えるようにする。
- 残し方（D18、`shared/snapshotPolicy.ts`。Firestore・ローカル運用モードで同じ）:
  - いまの版が最新のスナップショットと同じ内容なら、新しく取らずに最新を返す。
  - 1つの Think に `SNAPSHOT_MAX_PER_THINK`（20件）まで。超えたら古いものから消す。最古の1件は起点として残す。
  - ローカル運用モードは `snapshots/<thinkid>/<日時>_<乱数>.json` に版ごとに置く（旧形式の `current.json` も1つの版として読む）。
    上限で消す版は trash/ へ移さずに消す。利用者が破棄した版（`deleteSnapshot`）は今までどおり trash/ へ移す。
  - 各版は `snapshotId` で見分ける（Firestore は文書名の末尾、ローカルはファイル名）。
- 版の比較・戻し（D20）: Working の Pane のリボンの「スナップショットを保存」「版の比較」を、どの種類のファイルでも出す
  （スナップショットに対応した環境＝Firestore とローカル運用モード）。処理は `src/services/thinkVersions.ts`、画面は `ThinkVersionsDialog`。
  - table は列ヘッダーを metadata（colheader）に持つので、比較では2行目に「列: …」を出し、戻すときは列ヘッダーも戻す。ほかの metadata（所属など）は戻さない。
  - 画面で保存していない編集があるときは戻さない（編集を失わないため）。

## 8. ファイルの所属（D15・D17）

- 所属は1つだけ（D19）。記録は `metadata.parentProjectid`（最初に組み込んだ project。`TTVault.GetOwnerProjectId` で引く）。
  chat は project ファイルの `# AIView`、それ以外のファイルは `# 対象` に載せると所属する。
- ほかの project のファイルを使うときは `# 参照` に載せる（`docs/261030/projectファイル仕様.md` §3.1、`src/utils/projectReferences.ts`）。
  Seeds へのドロップは、ほかの project に所属するファイルを自動で `# 参照` へ入れる。
- `# 参照` のファイルも Seeds の Think一覧に並び、project の材料に含める（D14）。今は AIView の要約の対象に入る。AIChat の読める範囲（D10）は未実装。
- 開くときに所属を確かめる（D17）のは、`GetOwnerProjectId` で引けばよい。

## 9. 決めること

1. 確かめた所属を何に使うか。chat なら、作ったファイルを加える先（D15）。chat 以外では、Working の AIChat の前提にする project（今の案は Seeds でロード中の project）をファイルの所属に合わせるか。
2. AIView に複数のファイルがあるとき、どれを出すか（最新を出す・一覧から選ぶなど）。
3. AIWork の設定ファイルの書式（D9 のとおり数は少ない見込み）。
4. ハーネスのコード（`src/services/harness/`、`AiChatPanel.tsx` のハーネス表示、`harnessWatcher.ts` の `# 状態` との結びつきなど）を外す順番。
5. D3（AIWork を AI 機能の設定の置き場にする）を、D24 の skill 種別ができたあとも残すか。
6. AIChat で Skill をどう選ぶか（依頼文に `[skill:ID]` を書く・一覧から選ぶ・Skill の説明を AI に渡して AI に選ばせる）。
   今の Panel の AIChat はハーネスの実行（`HarnessLoop`）を通るので、ハーネスなしの AIChat を作るときに合わせて決める。

## 10. 目標（D21・D22）

4つとも同じ形に収まる。ハーネスのような進行の制御は要らない。

```
定刻（または依頼） → Skill（手順） → 道具（Gmail・カレンダー・Web・Notebook・Vault） → 成果物（memo・table・html） → project の # 対象
```

| 目標 | 今ある道具 | 足りないもの |
|---|---|---|
| メールをグループごとにまとめ、現状整理・関係者の抽出 | Gmail の検索・本文の読み取り（MCP、GAS 経由） | Skill、定刻の起動 |
| 今日の予定とその準備のまとめ | カレンダーの予定の取得、Gmail・Vault の検索 | Skill、定刻の起動 |
| 指定サイトの更新をまとめて清書 | なし | Web のページを読む道具、更新の見分け |
| project 用の Gemini Notebook を作り、ファイル作成などを操作 | MCP の道具 `thinktank_notebook_*`（2026-12-10、`electron/notebook/`） | 生成物を Thinktank に取り込むこと（未） |

- メール: グループは project にする。project ごとに見るメールの条件（Gmail の検索条件）を持たせる。関係者は table、現状は memo（D4）。
  検索は1回50件まで、本文は1通あたり最大12,000字なので、毎日の新着のまとめには足りるが、過去の大量のメールの整理には向かない。
- 予定: 予定を取り、予定ごとに関係するメールや Think を探し、今日の分を1枚の html にする。
- サイトの更新: AI CLI は使える道具を Thinktank の MCP だけに絞って起動しているので（`cliCommand.cjs`）、Web を読めない。
  隔離はゆるめず、Thinktank の MCP に「ページを読む」道具を足す（Electron でページを取り、本文の文字だけにして返す）。
  サイトごとに、取った本文を1つの Think に保存する。保存のたびに版が残る（D18）ので、前の版との差分を Thinktank が出して AI に渡す。
  - 実装（2026-12-09、v2.7.36）: MCP の道具 `thinktank_web_read_page`（`electron/webPage/`）。次の点は実装のときに決めたもので、変えられる。
    - 引数は linkファイルの ID だけで、URL は受け付けない。読めるのは人が作った linkファイルの http(s) のリンク先だけ。
      AI が作った linkファイルと、AI がリンク先（`# Link`）を変えた linkファイルは、アプリを開いている間は読ませない
      （AI が URL を選べると、Vault の内容を URL に載せて外へ送れるため）。概要の書き足しだけなら読める。
      見たいサイトは、人が linkファイルを作って project の材料（`# 対象`・`# 参照`）に入れておく（D12 と同じく、材料は人が足す）。
    - ページは Electron の `net.fetch` で取る（PC のプロキシ・証明書の設定に従う）。20秒・3MB まで。JavaScript で後から描くページは、取った HTML にある分しか読めない。
      本文は、見出しを `#`、箇条を `- `、リンクを `[文字](URL)` にした文字。文字コードは Content-Type・`<meta charset>` から読む（Shift_JIS なども読める）。
    - 取った本文は、linkファイルごとに1つの「ページの写し」（memo、タイトル「linkファイルのタイトル（ページの写し）」、
      metadata の `webPageOf` に linkファイルの ID）にアプリが保存する（10万字まで）。写しはどの project の `# 対象` にも加えない。
    - 違いは、写しの本文と今の本文を行ごとに比べ、増えた行（added）と消えた行（removed）を返す。行の並びの入れ替わりは違いとみなさない
      （新しく出た項目を知りたいので）。版（D18）の差分ではなく、写しの本文と比べる。変わっていなければ保存しない。
    - 写しの保存はアプリが行うので、定刻の実行（AI に既存の Think の書き換えを許さない）でも更新を見分けられる。§10 の定刻の決まりは変えない。
    - 写しが画面で編集中なら保存せず、違いだけを返す。
- Notebook: `nlm` の作成・ソースの追加・生成のコマンドを MCP の道具として包む。手元の `nlm` の版で使えるコマンドを先に確かめる。
  生成物は NotebookLM の中にでき、Thinktank の版の仕組みの外になる。参照は `[gnb:ID]` で project に残す。
  - 実装（2026-12-10、`nlm` v0.15.6 で確かめた）: MCP の道具 `thinktank_notebook_list`・`_get`・`_create`・`_add_source`・`_generate`（`electron/notebook/`）。
    ソースの追加の決まりは D25。次の点は実装のときに決めたもので、変えられる。
    - 道具は Notebook を ID（UUID）で受ける。利用者のどの Notebook も操作できる（送り先は利用者自身の Notebook なので、読める範囲の絞り込み（D10）の対象にしない）。
    - 削除・名前の変更・共有の道具は置かない。
    - 作成すると、アプリがその Notebook の linkファイル（リンク先 `https://notebook.google.com/notebook/<ID>`、参照タグは `[gnb:ID]`）を作る。
      AI が作ったファイルなので、chat が所属する project の `# 対象` に加わる（D15）。project から Notebook をたどるのはこの linkファイル。
    - ソースの追加: `text`（本文）・`thinkid`（その Think の本文とタイトル）・`linkId`（人が作った linkファイルの http(s) のリンク先）・
      `youtubeUrl`（YouTube の https の URL だけ）・`driveId` のどれか1つ。8千字を超える本文は、コマンドの引数の長さの上限を避けて
      アプリが一時ファイルにして `--file` で送る（AI はファイルを選べない）。20万字まで。
    - 生成: report・mindmap・data_table・slides・audio・infographic・video・quiz・flashcards。生成は NotebookLM で続くので、道具は依頼だけして
      artifactId を返し、できたかは `thinktank_notebook_get` で見る。生成物は Thinktank に取り込まない（`nlm download` で取り込む道具は未着手）。
    - 生成物の既定の言語は日本語（`nlm` に `NOTEBOOKLM_HL=ja` を渡す。利用者がこの環境変数を決めていればそれに従う）。道具の `language` で変えられる（2026-12-11）。
    - 権限: 作成・追加・生成は新しいものを足すだけで Vault の Think を書き換えないので、新規作成を許す依頼（定刻の実行を含む）で使える。
      読むだけの依頼（`allowCreate: false`、project を作る前の相談）では拒む。
    - `nlm` は1回に10〜20秒ほどかかる。1回50秒で打ち切り、MCP の中継は Notebook の道具だけ58秒待つ（ほかの道具は30秒のまま）。
      中継が打ち切ると別の処理でやり直すので、予備の処理（MCP サーバーの子プロセス）には Notebook を操作させない
      （時間切れのやり直しで Notebook を二重に作らないため）。時間切れのときは「済んでいる可能性がある」と AI に返す。
- 定刻の起動: `# setting` に `定刻: 毎日 08:00 [skill:ID]` と書くと、その時刻にこの project でその Skill を実行する（2026-12-08、
  `src/services/skill/skillSchedule.ts`・`skillRun.ts`、`docs/261030/projectファイル仕様.md` §6.6.1）。ハーネスを通らない。
  PC の Thinktank が開いている間だけ動く。`[skill:ID]` の無い定刻の行は、今までどおりハーネスの起動に使う（ハーネスを外すときに消す）。
  - 定刻の実行は人が見ていないので、AI には新しいファイルを作ることだけを許し、既存のファイルの書き換えは許さない。
    D13（AI は対象のファイルを修正してよい）より狭い。サイトの更新では、ページの写しをアプリが保存するので、この決まりのままでよい（2026-12-09）。

## 11. Skill（D24）

- 書式は `docs/261207/skillファイル仕様.md`。1行目がタイトル、2行目からは SKILL.md（frontmatter つき Markdown）のまま。
  SKILL.md を読み込むとき・書き出すときに本文を作り直さないので、手で書いた内容が変わらない。
- Working の「Skill設定」サブパネル（Working>Skill設定）の「Skill」から、新しく作る・SKILL.md を読み込む・SKILL.md に書き出す（2026-12-12 に TextEditor設定から移した）。
- 新しい Skill は、ロード中の project には加えない（Skill は project をまたいで使う道具なので）。
- 本文中の `[skill:ID]` は、ほかの Think の参照タグと同じく、押すとそのファイルを開く。
- AI に Skill を渡すのは、今は定刻の実行だけ（§10）。AIChat で使うときの選び方は §9 の6。同梱のファイル（references/ や scripts/）は読み込まない。

## 12. 引き継ぎ（2026-12-09 時点）

新しいセッションで続きから進めるためのメモ。状態が変わったら書き直す。

- 版: v2.7.40（ブランチ `TTWebCC261207NoHarness`、プッシュ済み）。v2.7.38〜v2.7.40 の Web 版の公開と exe の作成は未実施。
- できたもの（D22 の1〜4番目）:
  - skill 種別と SKILL.md の読み込み・書き出し（§11、`docs/261207/skillファイル仕様.md`）
  - 定刻の Skill 実行（`# setting` の「定刻: 毎日 08:00 [skill:ID]」、`docs/261030/projectファイル仕様.md` §6.6.1）
  - Working の Skill の Pane の「この Skill を実行」（Seeds の project で実行。project 未ロードなら project に属さずに実行）
  - 実行の本体は `src/services/skill/skillRun.ts`。AI への依頼は `src/services/aiConversation.ts`（ハーネスの外に移してある）
  - Web のページを読む道具 `thinktank_web_read_page`（§10 の「サイトの更新」の実装。`electron/webPage/`）
  - Notebook を操作する道具 `thinktank_notebook_*`（§10 の「Notebook」の実装。`electron/notebook/`）
- 確かめていないこと:
  - 実際の AI CLI での Skill の実行（クラウドの環境に AI CLI が無いため、単体テストと E2E だけで確かめた）。
  - 利用者が「朝の準備」の Skill を project なしで動かした結果（html ができたか）。
  - 実際の Web のページでの `thinktank_web_read_page`（クラウドの環境から外のサイトへつながらないため、作った HTML での単体テストだけ）。
    Electron の `net.fetch` で取れるか、本文の文字が読みやすいか、ナビゲーションなどの余計な行がどれだけ混ざるかを、利用者の PC で確かめる。
- 記録していないこと: v2.7.35・v2.7.36 の Web 版の公開と exe の作成は未実施。利用者の PC で行い、結果を CHANGELOG.md に記録する（git-update スキル）。
- 次の作業: D22 の4つはそろったので、実際の AI CLI で試して直す。
  - Web のページを読む道具を、サイトの更新の Skill（linkファイルを読み、added を清書して memo にする）で試し、必要なら直す。
  - Notebook の道具を AI CLI の Skill で試す。道具そのものは、2026-12-11 に利用者の PC の `nlm` で作成 → テキストのソースの追加 → 取り込みの確認 →
    mindmap の生成 → 完了の確認まで通した（AI CLI は通していない）。
    分かったこと: 1回の `nlm` は10〜20秒。日本語のソースでも mindmap は英語で作られた（mindmap には `--language` が無い）。
    `nlm` に環境変数 `NOTEBOOKLM_HL=ja` を渡すようにして、mindmap も日本語で作られることを確かめた。
- 並行して要るもの: ハーネスなしの AIChat、MCP で読める範囲を絞る仕組み（D10）、AIView に memo・table・html を出すこと（D8）。
  AI の書き込み前のスナップショット（D16）は 2026-12-11 に実装した（§7）。推す順番は D10 → ハーネスなしの AIChat → D8。
- 分かっている問題:
  - lint のエラー1件（`src/views/actions/cursorContentHelpers.ts` の no-fallthrough）は以前からのもので、手を付けていない。
  - 単体テスト・E2E に、ときどき1件だけ失敗してやり直すと通るものがある。
  - `[skill:ID]` の定刻の行の時刻が読めなくても警告が出ない。2台の PC で同時に開くと同じ定刻に2回実行されることがある。
  - Firestore の大きな本文の分割保存（payloadParts）の古い版が消されずに増え続ける可能性がある（未確認・未対応）。
  - 「AI が作った・リンク先を変えた linkファイル」の記録はアプリのメモリにだけあり、アプリを開き直すと消える（開き直したあとは、その linkファイルも読める）。
  - JavaScript で後から本文を描くページは読めない（隠したウィンドウで描かせる方法は未着手）。
- クラウドの環境でテストするとき: `npm ci --ignore-scripts` → `node scripts/build-electron-shared.mjs`。
  E2E は Electron 本体が無ければ `node node_modules/electron/install.js`、そのあと `npm run build` → `xvfb-run -a npx playwright test -c e2e/playwright.config.ts --trace off`。
