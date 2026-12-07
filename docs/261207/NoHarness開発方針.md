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
- 書き換えの前に、アプリが必ずスナップショットを取る。今は AIWork とハーネスの書き換えのときだけ取っている（`src/services/harness/aiWorkVersions.ts` の `snapshotBeforeWrite`）。
  AI の書き込みは MCP（`electron/mcpBridge.cjs` の `RecordingMcpHost`）を必ず通るので、そこで memo・table・html のどれでも取るようにする。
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
- 未実装: AI の MCP の書き込みの前にスナップショットを取ること。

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
