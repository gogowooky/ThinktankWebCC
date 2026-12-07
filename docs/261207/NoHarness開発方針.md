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
| Harvest | AI 主導の再思考 | 実績要約 | 振り返る（結果をまとめ、次の種を見つける） |

- 案: Panel の AIChat の役割（依頼文・使う AI・出力するファイルの種類）は、AIWork の設定ファイルに書く（D3 とつなぐ）。

## 4. AIWork を設定ファイルにする（D3）

- 案: 1つの AIWork ＝ 1つの AI 機能の設定（役割・依頼の仕方・使う AI・出力の形・参照してよい範囲）。
- 案: Panel の AIChat は、自分の役割の AIWork を読んで動く。人がその AIWork を書き換えれば、AIChat の振る舞いが変わる。
- 版の比較と戻し（`aiWorkVersions.ts`・`AiWorkVersionsDialog`）は設定の履歴としてそのまま使える。

## 5. 決めること

1. Panel ごとの AIChat の役割（§3 の叩き台でよいか）。
2. AIView サブパネルに何を表示するか。今は project の要約（`# AIまとめ` の AIWork）を出している。AIWork を設定置き場にしたあとも要約を出すか、その Panel の役割の設定を出すか。
3. AIWork の設定ファイルの書式。
4. ハーネスのコード（`src/services/harness/`、`AiChatPanel.tsx` のハーネス表示など）を外す順番。
