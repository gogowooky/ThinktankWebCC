# skill ファイル仕様

状態: 2026-12-08 に追加（NoHarness 開発方針 D24）。処理は `src/utils/skillFormat.ts`。

## 1. 役割

AI に渡す手順書（Skill）を Think として持つ。「メールのまとめ方」「朝の準備のまとめ方」のように、
何をどの順で行い、何を成果物にするかを書く。Anthropic の Agent Skills の SKILL.md と同じ書き方をそのまま使える。

- ContentType は `skill`。参照タグは `[skill:ID]`（押すとそのファイルを開く）。
- Thinktank の一覧のアイコンは巻物（ScrollText）。種別の絞り込みの名前は「Skill」。

## 2. 書式

```
メールのまとめ                         ← 1行目: タイトル（Think の名前）
---                                    ← 2行目から: SKILL.md のまま
name: mail-digest                      ←   frontmatter（任意）
description: project ごとに新着メールをまとめる。毎朝の確認に使う。
---

# 手順                                 ←   手順の本文（Markdown）
1. ...
```

- 2行目以降が `---` で始まり、次の `---` で閉じていれば、その間を frontmatter（YAML）として読む。閉じが無ければ frontmatter は無いとみなす。
- frontmatter のうち Thinktank が読むのは次の3つ。ほかの項目（license など）は書いてあるまま残す。

| 項目 | 意味 |
|---|---|
| `name` | Skill の名前（英小文字・数字・ハイフン）。SKILL.md を読み込むときのタイトルになる |
| `description` | どんなときに使い、何をするか。AI が使う場面を判断する説明 |
| `metadata.project` | `required` と書くと **project の下で動く Skill** になる（大文字小文字は問わない）。書かなければ **独立した Skill**（既定。NoHarness 開発方針 D25）。`metadata` の外（`project: required`）に書いても読まない |

```
案件のまとめ
---
name: project-digest
description: project の材料から現状をまとめる。
metadata:
  project: required
---
```

- frontmatter が YAML として読めないときは、本文には手を加えず、誤りがあることだけを知らせる（`parseSkill` の `frontmatterError`）。

## 3. SKILL.md との変換

Working の TextEditor の設定の「Skill」項から行う。

| 操作 | 内容 |
|---|---|
| 新規 | 雛形（`NEW_SKILL_CONTENT`）で作る |
| 読み込み | SKILL.md を1つ選ぶ。タイトルは frontmatter の `name`、無ければファイル名。2行目以降は SKILL.md の内容そのまま（先頭の BOM だけ除く） |
| 書き出し | Working で選んでいる skill ファイルの2行目以降を `SKILL.md` として保存する。`name`・`description` が欠けていれば補う（`name` はタイトルから作り、作れなければ `skill-<ID>`。`description` はタイトル）。frontmatter が読めないときは補わずにそのまま書き出す |

- 読み込んで書き出すと、`name`・`description` が揃っていれば同じ内容に戻る。
- 同じフォルダにある references/・scripts/ などのファイルは読み込まない。
- 新しく作った Skill・読み込んだ Skill は、ロード中の project には加えない（Skill は project をまたいで使う道具なので）。

## 4. 使い方

- 定刻に実行する: project ファイルの `# setting` に `定刻: 毎日 08:00 [skill:ID]` と書く（`docs/261030/projectファイル仕様.md` §6.6.1）。
  AI には、タイトル・`description`・手順の本文を渡す（`src/services/skill/skillRun.ts`）。
  独立した Skill も project の下で動く Skill も、書いた project で実行する（project の材料を渡し、作った Think をその project の `# 対象` に加える）。
- 今すぐ実行する: Working で skill ファイルを開き、Pane のリボンの「この Skill を実行」（再生のアイコン）を押す（`src/components/WorkingPanel/SkillRunButton.tsx`）。
  - 独立した Skill: Seeds で project をロードしていても、どの project にも属さずに実行する。
    AI に project の材料は渡さず、作った Think はどの project にも加えない（D15）。記録は chat「Skillタイトル｜実行記録」（どの project の # AIView にも載せない）。
  - project の下で動く Skill: Seeds でロードしている project で実行する。ロードしていなければ押せず、理由を出す。
    project を指定せずに実行しようとしたときは、実行の側（`runSkill`）でも断る。
  - Skill の編集を保存していない・PC版でない・実行中のときは押せず、理由を出す。
  - 実行は定刻と同じ。chat の発言は「（手動）Skill「…」を実行」。終わったら記録の chat を開くかを聞く。
  - 同じ project で同じ Skill は重ねて実行しない（定刻と手動の両方）。
- まだ無いもの: AIChat で Skill を使うこと（NoHarness 開発方針 §9 の6）。
