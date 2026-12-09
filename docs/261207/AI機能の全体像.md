# AI 機能の全体像（UI 中心）

状態: 2026-12-08 時点の要約。**決定は `docs/261207/NoHarness開発方針.md`（D1〜）を正とする。** 方針を変えたときは、この文書も一緒に直す。
「済」は実装済み、「未」はまだ作っていないもの、「案」はまだ決めていないもの。

## 1. ひとことで

人が頼む（または定刻に）→ AI が Skill の手順で道具を使う → memo・table・html を作る・直す → Thinktank が project に置いて見せ、版を残す。

進行の管理（ハーネス）は Thinktank では持たない（D1）。Thinktank の役目は、**記録を持つこと・AI が読み書きできる範囲を守ること・結果を見せること**。

## 2. 画面の配置

```
┌ Thinktank ─────┬ Seeds ─────────┬ Working ───────────────┬ Harvest ───────┐
│ Vault 全体     │ project を      │ ファイルを開いて        │ project を      │
│ を扱う          │ 始める（Start） │ 見る・直す              │ 終える（Goal）  │
│                │                │                        │                │
│ サブパネル:     │ サブパネル:     │ Pane（ファイルごと）    │ サブパネル:     │
│  project       │  project       │  ├ リボン: 版の保存・比較 │  project       │
│  AIView        │  AIView        │  └ Pane 内の AIChat     │  AIView        │
│  AIChat        │  AIChat        │ 設定: AIView・AIChat・  │  AIChat        │
│  Think一覧     │  Think一覧     │       TextEditor(Skill) │                │
└────────────────┴────────────────┴────────────────────────┴────────────────┘
```

- 各 Panel の project・AIView・AIChat・Think一覧 が連携する構造は今のまま（D6）。
- Working・Harvest は、Seeds でロードしている project に従う。

## 3. AIChat（Panel ごとに、読める範囲と操作が違う）

| AIChat | AI が読めるもの | 前提として渡すもの | Panel が持つ操作 |
|---|---|---|---|
| Thinktank | Vault 全体 | 全体を運用する project | ─ |
| Seeds | project の材料（`# 対象`・`# 参照`。AIWork・chat・project は除く） | project | 足りない情報を示す（探しには行かない）。足すのは人（D&D・link ファイル） |
| Working | Pane で開いているファイルだけ | project | ─ |
| Harvest | Seeds と同じ ＋ project の chat（読むだけ） | project | 継続・完了・中止の判断材料をまとめる。人がボタンで選び、アプリが `# 状態` に書く |
| Pane 内 | なし | ─ | Web の AI（Gemini Notebook など）も選べる |

- 読める範囲は、依頼文のお願いではなく MCP の仕組みで守る（D10）。……**未**（今は書き込みしか絞れない）
- Panel の AIChat は今はハーネス経由で動いている。ハーネスなしの AIChat に作り替える。……**未**

## 4. AI が作るもの・直すもの

| 種類 | 表すもの | 例 |
|---|---|---|
| memo | 意味（文章） | 現状の整理、調査の報告 |
| table | 対応構造（行と列） | 関係者の一覧、比較表 |
| html | 視覚（配置・図） | 今日の予定の1枚まとめ、全体の関係図 |

- 新しく作ったファイルは、その chat が所属する project の `# 対象` に入る（D15）。……**未**
- AI が直すときは本文に印を付けず、直す前の版をスナップショットに残す（D16）。……**未**（AI の書き込みの前に取る部分）
- 版の保存・比較・戻しは、Working の Pane のリボンから、どの種類のファイルでもできる（D18・D20）。……**済**（1ファイル20件まで）
- AIView サブパネルには、project に伴う memo・table・html を出す（D8）。……**未**（今は要約の AIWork だけ）

## 5. ファイルと project の関係

- ファイルが所属する project は1つだけ。project ファイルの `# 対象` に載せると所属する。chat は `# AIView` に載せる（D19）。……**済**
- ほかの project のファイルや、共通辞書のように使うファイルは `# 参照` に載せる。所属は移らない（D14）。……**済**
  Seeds へドロップすると、ほかの project に所属するファイルは自動で `# 参照` に入る。
- ファイルを開くとき、所属する project を確かめる（D17）。……**未**

## 6. Skill（AI に渡す手順書）

- Think の種別 `skill`。1行目がタイトル、2行目から SKILL.md のまま（D24）。……**済**
- Skill は独立して動くのが基本。project の下で動く前提の Skill は、frontmatter に `metadata.project: required` と書く（D25）。……**済**
- Working の TextEditor 設定の「Skill」から、新規作成・SKILL.md の読み込み・書き出し。……**済**
- AIChat で Skill を使うこと。……**未**。選び方は**案**（依頼文に `[skill:ID]` を書く・一覧から選ぶ・説明を渡して AI に選ばせる）
- 定刻の起動：project の `# setting` に `定刻: 毎日 08:00 [skill:ID]` と書くと、その時刻にこの project でその Skill を実行する。……**済**
  結果は project の `# 対象` と、`# AIView` の chat（projectタイトル｜Skillタイトル）に出る。PC の Thinktank が開いている間だけ動く。
  定刻の実行で AI ができるのは新しいファイルを作ることだけ（既存のファイルは書き換えない）。
  独立した Skill を書いても、その project で動く。
- 今すぐ実行：Working で Skill を開き、Pane のリボンの「この Skill を実行」を押す。……**済**
  独立した Skill は Seeds の project に関係なく project に属さずに実行し、記録は chat「Skillタイトル｜実行記録」に残る。
  project の下で動く Skill は Seeds でロードしている project で実行する（ロードしていなければ押せない）。

## 7. AI が使える道具

| 道具 | 状態 |
|---|---|
| Vault の検索・読み取り・作成・書き換え | 済 |
| Gmail の検索・本文の読み取り（読むだけ） | 済 |
| カレンダーの予定、ToDo、Drive の検索・読み書き | 済 |
| Web のページを読む | 未（D22 の3番目） |
| Gemini Notebook の作成・ソースの追加・生成物の作成 | 未（D22 の4番目。今は質問だけ。`nlm` に頼るので壊れうる） |

## 8. 目標の4つを画面で見ると（D21）

| 目標 | 始まり | 使う Skill と道具 | 結果が出る場所 |
|---|---|---|---|
| メールのまとめ | 定刻（または AIChat で依頼） | メールのまとめ方 ＋ Gmail | project の `# 対象` に memo（現状）・table（関係者）。AIView に出る |
| 今日の予定と準備 | 毎朝の定刻 | 朝の準備のまとめ方 ＋ カレンダー・Gmail・Vault | 今日の html 1枚 |
| サイトの更新 | 定刻 | 更新のまとめ方 ＋ Web のページを読む道具 | サイトごとの Think（版が残る）と、前の版との差分を清書した memo |
| Gemini Notebook | AIChat で依頼 | Notebook を操作する道具 | NotebookLM の中の生成物。project に `[gnb:ID]` で参照を残す |

## 9. 作る順番（D22）

1. skill 種別 ……**済**（v2.7.32）
2. 定刻の起動をハーネスから切り離す ……**済**（v2.7.33）
3. Web のページを読む道具
4. Notebook を操作する道具

並行して要るもの: ハーネスなしの AIChat、MCP で読める範囲を絞る仕組み（D10）、AI の書き込みの前のスナップショット（D16）。

## 10. まだ決めていないこと

- AIChat での Skill の選び方。
- AIView に複数のファイルがあるとき、どれを出すか。
- 開くときに確かめた所属を何に使うか。
- skill 種別ができたあとも、AIWork を AI 機能の設定の置き場（D3）として残すか。
- ハーネスのコードを外す順番。
