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
| D5 | Pane 内の AIChat と、各 Panel の AIChat は役割を分ける。Panel の AIChat も Panel ごとに違う役割を持てる | 2026-12-07 |
| D6 | 各 Panel の project・AIView・Chat・Think一覧 のサブパネルが連携する構造は今のまま残す | 2026-12-07 |
| D7 | Harvest Panel は、振り返りに加えて **project の意思決定**（継続・完了・中止など）を行う場所にする | 2026-12-07 |
| D8 | AIView サブパネルは、project に伴う AIWork に加え、project に伴う memo・table・html が作られたときに表示する場所にする | 2026-12-07 |
| D9 | ハーネスのような機能は AI 側に任せるので、AIWork はあまり作られない見込み。AIWork を主役にした設計にはしない | 2026-12-07 |

## 2. ファイルの表現の分担（D4）

| ファイル | 表すもの | 向いている内容 | 苦手な内容 |
|---|---|---|---|
| memo | 意味（文章） | 考え・理由・経緯・下書き・調査の報告 | 多数の項目の比較、位置関係 |
| table | 対応構造（行と列） | 項目×属性、一覧、比較、対応表 | 理由の説明、つながりの図 |
| html | 視覚（配置・図） | 全体像、流れ、関係図、1枚の要約 | 細かい編集、長い文章 |

- 案: AI に成果物を頼むとき、内容に合ったファイルを選ばせる規則を AIWork の設定に書く（§4）。
- 案: 3つは互いに参照タグでつなぐ（table の行から memo、html の要素から table や memo）。

## 3. AIChat の役割（D5）

今の実装:

| 場所 | 部品 | 会話の置き場 | いまの性格 |
|---|---|---|---|
| Pane 内の AIChat | `src/components/WorkingPanel/media/ChatMedia.tsx`（中身は `ThoughtSupport/SupportChat`） | その chat ファイル自身 | 1つの chat ファイルでの対話。AI の種類（GNB の Notebook など）を chat ごとに選べる |
| Panel の AIChat | `src/components/AiPanels/AiChatPanel.tsx`・`IntakeChatPanel.tsx` | ロード中の project の chat | ハーネスの対話と相談（D1 で役割が空く） |

案（役割の分け方）:

| 場所 | 役割の軸 | 例 |
|---|---|---|
| Pane 内の AIChat | **そのファイルの話題** を深める。会話そのものが Think として残る | 1つのテーマについて調べる・考える・壁打ちする |
| Panel の AIChat | **その Panel の立場** で、ロード中の project を扱う | 下の表 |

Panel ごとの役割（叩き台。今の AIView の要約の種類 `SUMMARY_KIND_OF_PANEL` と、Panel の性格から置いた）:

| Panel | Panel の性格（`claude.md`） | 今の AIView の要約 | AIChat の役割（案） |
|---|---|---|---|
| Thinktank | Vault の閲覧・検索・フィルタ | 現状要約 | 探す・集める（Vault を横断して関連する Think を見つける） |
| Seeds | 設定・統計・全体ビュー | 現状要約 | 構想する（project を立てる・方針を相談する） |
| Working | 編集・AI 対話・メディア表示 | 進捗要約 | 作る（memo・table・html の成果物を作る・直す） |
| Harvest | AI 主導の再思考 | 実績要約 | 振り返り、**project の継続・完了・中止を決める**（D7） |

- 案: Panel の AIChat の役割（依頼文・使う AI・出力するファイルの種類）は、AIWork の設定ファイルに書く（D3 とつなぐ）。

## 4. Harvest での意思決定（D7）

- 決める内容は、project の `# 状態` の候補（`PROJECT_STATES`: 未着手・進行中・待機・保留・完了・中止・不明・ツール）にすでにある。
  Harvest はこの値を変える場所になる。
- 案: Harvest の AIChat が、project に伴う成果物（memo・table・html）と経緯を読んで「継続・完了・中止」の判断材料をまとめ、人が選ぶ。
  選んだ結果はアプリが `# 状態` に書く（AI には書かせない）。
- 注意: 今は `# 状態` を「進行中」にするとハーネスが動き出す（`harnessWatcher.ts`）。ハーネスを外すときに、この結びつきも外す。

## 5. AIView サブパネル（D8）

- 今は project の要約の AIWork（`# AIまとめ`）を TextEditor で表示している（`AiPanels.tsx`）。
- これからは、project に伴うファイルが作られたらそれを表示する。種類に合わせて表示を切り替える必要がある
  （memo は TextEditor、table は DataGrid、html は HtmlMedia。今の AIView は TextEditor だけ）。
- 「project に伴う」の見分け方は、今ある仕組みでは2通りある。
  - project の `# 対象` に載っている（今の要約・ハーネスがこれを使っている）
  - Think の metadata の `parentProjectid`（`PARENT_PROJECT_ID_KEY`）が project を指している

## 6. AIWork を設定ファイルにする（D3）

- 案: 1つの AIWork ＝ 1つの AI 機能の設定（役割・依頼の仕方・使う AI・出力の形・参照してよい範囲）。
- 案: Panel の AIChat は、自分の役割の AIWork を読んで動く。人がその AIWork を書き換えれば、AIChat の振る舞いが変わる。
- 版の比較と戻し（`aiWorkVersions.ts`・`AiWorkVersionsDialog`）は設定の履歴としてそのまま使える。

## 7. 決めること

1. Thinktank・Seeds・Working の AIChat の役割（§3 の叩き台でよいか）。Harvest は D7 で決定。
2. 「project に伴う」ファイルの見分け方（§5 の2通りのどちらか、または両方）。
3. AIView に複数のファイルがあるとき、どれを出すか（最新を出す・一覧から選ぶなど）。
4. AIWork の設定ファイルの書式（D9 のとおり数は少ない見込み）。
5. ハーネスのコード（`src/services/harness/`、`AiChatPanel.tsx` のハーネス表示、`harnessWatcher.ts` の `# 状態` との結びつきなど）を外す順番。
