# AI機能の方向性 — ハーネスをThinktankに置くか、AIに任せるか（比較検討）

状態: 検討メモ（2026-12-07）。下の「決定事項」で方針を決めた。以降の本文は検討時の記述のまま。
前提: `docs/261122/AIハーネス実装計画.md`（Phase 0〜5 実装済み）、`docs/261203/ハーネス交換可能化計画.md`（構想・未着手）、
`docs/261206/相談からproject作成_計画.md`（Phase 1〜3 実装済み）。

## 決定事項（2026-12-07、利用者の決定）

1. ハーネス開発は中止する。以降の開発はブランチ `TTWebCC261207NoHarness` で行う（`TTWebCC261103LocalMode` から分岐）。
2. `# status`・`# board`・`# decision` はハーネスのための仕組みなので、使わない。
3. AIWork（ContentType は `aiview`）は、Skill のような AI 機能の設定ファイルの置き場として使う。
   人が設定を書くため、画面での読み取り専用（`src/types/index.ts` の `isReadOnlyContentType`）は外す方向。具体的な書式は別に決める。

## 0. 結論（推奨）

**案②を基本にし、「記録の正本」と「権限の柵」はThinktankに残す（案③）。**

- 進行の判断（何を・どの順で・誰が・いつ終えるか）は AI に任せる。
- Thinktank は、記録の正本・書き込みの柵・承認・計測・表示（memo / table / html）を持つ。
- 言い換えると、ハーネスを「アプリ内のエンジン」から「Thinktank と AI の間の契約（MCP の道具と AIWork の書式）」に変える。

## 1. 検討した案

| 案 | 内容 | Thinktank の役割 | AI の役割 |
|---|---|---|---|
| ① ハーネスを Thinktank に実装 | 今の方向。アプリが文脈を組み立て、AI CLI を1回ずつ呼び、応答 JSON を読んで次を決める | PM の一部（進行制御・記録・検証・承認・表示） | 1回ごとの判断と文章 |
| ② PM を AI に委譲 | AI CLI が自分のループで仕事を進める。Thinktank は結果を受けて見せる | 表示（memo / table / html） | PM 全体（計画・進行・記録） |
| ③ 推奨: ②＋正本と柵は残す | AI CLI が自分のループで進め、状態は MCP 経由で Thinktank に読み書きする | 正本・柵・承認・計測・表示 | PM（計画・進行・分担・検証） |

## 2. 今の到達点（案①）

`src/services/harness/` に約3,700行（テストを除く）。おもな部品:

| 部品 | ファイル（行数） | 内容 |
|---|---|---|
| 1回の実行 | `harnessRun.ts`（396） | 依頼文・応答 JSON（continue / waiting / done / delegate）の読み取り・再依頼 |
| 文脈の組み立て | `harnessContext.ts`（322） | 規約・status・decision・log の直近を集め、字数を制限する |
| 定刻 | `harnessSchedule.ts`（325） | `# setting` の定刻で起動 |
| 相談 | `harnessIntake.ts`（262）・`harnessIntakeCreate.ts`（114） | 聞き取り → project の案 → 作成 |
| 訂正の提案 | `harnessCorrections.ts`（262） | AI が提案 → 利用者が承認 → アプリが書く |
| 点検 | `harnessDoctor.ts`（247） | ハーネスの状態の診断 |
| ループ | `harnessLoop.ts`（240） | 1回の開始で最大5ターン |
| レビュー・チーム | `harnessReview.ts`（172）・`harnessTeam.ts`（129）・`harnessRoles.ts`（130）・`harnessBoard.ts`（159） | 検証役・担当への分担・board |
| project の変更 | `harnessProjectEdits.ts`（161）・`harnessProjectEditApply.ts`（96） | 会話からの変更の提案と適用 |
| 記録と版 | `harnessAiWork.ts`（88）・`aiWorkVersions.ts`（66） | AIWork の読み書き・版 |
| 計測 | `harnessTiming.ts`（64） | 段階別の時間と AI 呼び出しの内訳 |

未了: 実機（実際の AI CLI）での受け入れ試験。

## 3. 比較表

評価: ◎ 優れる / ○ 十分 / △ 課題あり / × 難しい

| 観点 | ① Thinktank に実装 | ② AI に委譲 | ③ 推奨（②＋正本と柵） |
|---|---|---|---|
| AI CLI を替えても引き継げる（実装計画 §0 の目的） | ◎ 記録はすべて Thinktank | × 状態が各 AI のメモリ・設定ファイルに散る | ◎ 記録は Thinktank、MCP で読み書き |
| AI の進化をすぐ取り込める | × アプリのコードを直すまで使えない | ◎ そのまま使える | ◎ そのまま使える |
| 保守の量 | × ループ・チーム・レビュー・指示文・応答形式をすべて抱える | ◎ 表示だけ | ○ 契約（MCP の道具・書式）と表示 |
| 安全（勝手な書き換えを防ぐ） | ◎ `writableIds`・承認 | × AI 側の設定次第 | ◎ `writableIds`・承認を残す |
| 動きの予測しやすさ・再現性 | ◎ アプリが手順を決める | △ AI の判断次第 | ○ 手順は AI、結果の記録と検証はアプリ |
| ハーネスのモデル（5層・7層など）の比較 | △ エンジン化が必要（交換可能化計画） | △ 比べる物差しが無い | ◎ モデルは AI 側のスキルで差し替え、計測と記録はアプリで共通 |
| 弱いモデル・ローカルモデルで動かす | ◎ アプリが進行を支える | × AI が進行を担えない | △ 進行の質が AI 次第 |
| PC連携なしの Web 版で自動実行 | ○ 中継があれば動く | × AI CLI が要る | × AI CLI が要る（きなこ経由なら可） |
| 定刻の実行 | ◎ `harnessSchedule` | △ AI 側の定期実行機能に依存 | ○ 起動だけアプリに残す |
| 利用者の分かりやすさ | ○ 相談 → 承認 → 表示まで一貫 | △ AI ごとに操作が違う | ○ 画面は Thinktank で一貫 |
| 計測・振り返り | ◎ 段階別に計測 | × 中身が見えない | ○ MCP の呼び出しと記録の変化で計測 |
| これまでの投資の活用 | ◎ そのまま | × 大半が不要に | ○ 記録・柵・承認・表示・相談は残る |

## 4. 変わりやすさによる仕分け

推奨の根拠は「変わりやすい部分を AI 側に、変わりにくい部分を Thinktank 側に置く」こと。

| 種類 | 該当する部品 | 変わりやすさ | 置き場（③） |
|---|---|---|---|
| 進行の制御 | `harnessLoop`・`harnessTeam`・`harnessReview`・`harnessRoles`、指示文、応答 JSON の形 | 高い（AI の性能・ハーネス理論とともに変わる） | AI 側 |
| 文脈の選び方 | `harnessContext` の字数・件数・順序 | 中（AI の文脈長で変わる） | AI 側が MCP で必要な分を読む。アプリは既定の要約だけ用意 |
| 記録の書式 | AIWork（log / status / decision / board）、`aiViewFormat` | 低い | Thinktank |
| 柵 | `writableIds`、担当の書き込み禁止、`expectedVersion` | 低い | Thinktank |
| 承認 | 訂正の提案・project の変更・相談の案 | 低い | Thinktank |
| 計測 | `harnessTiming`、AIWork の版の差分 | 低い | Thinktank |
| 起動 | `harnessWatcher`・`harnessSchedule` | 低い | Thinktank（軽い部品として） |
| 表示 | memo / table / html、版の比較、承認ボタン | 低い | Thinktank |

## 5. 推奨案（③）の役割分担

```
[利用者] Thinktank の AIChat で相談・依頼する
   │
[Thinktank] 相談 → project の案 → 承認 → project を作る（今の仕組み）
   │        AI CLI を「エージェントとして」起動する（1回きりの呼び出しではなく、AI が自分で進める）
   │
[AI CLI] 自分のループで仕事を進める（計画・分担・検証は AI の機能やスキル）
   │      状態は MCP で Thinktank から読み、記録は MCP で Thinktank に書く
   │      変更・訂正は「提案」として MCP で出す
   │
[Thinktank] 柵の範囲だけ書かせる（writableIds）。提案は承認待ちに並べる
   │        status は table、decision は memo、成果物は html で見せる
   │        記録の変化と MCP の呼び出しを計測する
   │
[利用者] 承認・選択・次の依頼
```

## 6. 契約（MCP の道具）

既にある道具（`shared/mcp/toolDefinitions.ts`）と、足りないもの:

| 用途 | 既存 | 足すもの（案） |
|---|---|---|
| project の文脈を読む | `thinktank_get_project_context`（目標・フェーズ・次アクション・関連 Think・公式レコード・昇格候補） | 規約・status・decision・log の直近も返す（`harnessContext` の結果を道具にする） |
| 経緯を残す | — | `thinktank_append_log`（追記式、書式はアプリが整える） |
| 現在地・決定を更新する | `thinktank_update_think`（汎用） | `thinktank_set_status`・`thinktank_set_decision`（置き換え式、書式を検証） |
| 変更・訂正を提案する | `thinktank_add_promotion_candidate(s)` | `thinktank_propose_project_edit`・`thinktank_propose_correction`（今の承認一覧に並べる） |
| 利用者に聞く | — | `thinktank_ask_user`（選択肢つき。今の受領の choices と同じ画面） |
| 成果物を作る | `thinktank_create_think` | html の Think を作れることを明記 |
| 探す・読む | `thinktank_search`・`thinktank_get_record`・`thinktank_list_meta`、Google の各道具 | そのまま |

- 書き込みの上限は今どおり `electron/mcpBridge.cjs` の `writableIds` で本体が決める。
- 道具を足すときは `shared/contracts/` に型と検証を置く。

## 7. 案①を厚く保つべき条件

次のどれかが重要になったら、③ではなく①を続ける理由になる。

1. PC連携を使わない Web 版の利用者にも、ハーネスを自動で動かしたい。
2. 弱いモデル・ローカルモデルで動かす（AI に進行を任せられない）。
3. 手順の再現性が成果物の品質より優先される（決まった手順を毎回同じに踏ませたい）。

## 8. 移行の手順

| 段階 | やること | 終わりの目安 |
|---|---|---|
| 1. 固める | ①への新機能の追加を止める。実機での受け入れ試験（`docs/261205/ハーネス動作チェック手順.md`）を終える | 今のハーネスが実機で一通り動く |
| 2. 契約を作る | §6 の道具を足す。AI CLI が MCP だけで状態を読み書き・提案できるようにする | アプリのループを使わずに、AI CLI だけで1件の project を終えられる |
| 3. 並べて比べる | 同じ project を①と③で動かし、`harnessTiming` と記録の質で比べる | 比べた結果を記録に残す |
| 4. 軽くする | ③で代わりが利いた部品（`harnessLoop`・`harnessTeam`・`harnessReview` など）から外す。外すときは動作を変えないコミットと分ける | アプリに残るのは §4 の「Thinktank」の行だけ |

## 9. リスクと対策

| リスク | 対策 |
|---|---|
| AI が MCP で記録を書かずに終わる | 終了時にアプリが log の有無を確かめ、無ければ最小限の log を書く（今の `hasHarnessRunEntry` の考え方を残す） |
| AI ごとに進め方が違い、結果がばらつく | 規約（`# 規約`）と書式は Thinktank が渡す。進め方の違いは計測で見える化する |
| AI CLI の対話型実行の扱い（タイムアウト・中断） | 同時実行数・タイムアウト・中断は今の `electron/aiCli/*` の仕組みで本体が持つ |
| 書き込み範囲を広げすぎる | `writableIds` は狭める方向だけ。提案を経ない書き込みは log・status・decision に限る |
| これまでの実装が無駄になる | 記録・柵・承認・相談・表示は③でもそのまま使う。外すのは進行制御だけ |

## 10. 判断を見直す指標

段階3で次を比べ、③が下回るなら①に戻す。

- 1件の project を終えるまでの利用者の操作回数と時間
- 記録（log / status / decision）の欠けの数
- 承認で却下した提案の割合
- AI CLI を替えて再開したとき、引き継げた割合

## 付録: 既存の計画への影響

| 計画 | 影響 |
|---|---|
| `docs/261122/AIハーネス実装計画.md` | 記録の置き場（§1・§2）・柵・承認はそのまま。文脈の組み立て（§3.2）は MCP の道具として出す |
| `docs/261203/ハーネス交換可能化計画.md` | エンジン化は保留。モデルの違いは AI 側のスキルで表し、計測（§5）だけ本体で進める |
| `docs/261206/相談からproject作成_計画.md` | そのまま使う。project を作った後の実行を AI CLI のエージェント実行に替える |
