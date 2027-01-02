---
name: git-update
description: 本アプリの更新分をGitHubに登録し、その際version情報を更新する。
---

以下は確認なしで自律的に進めること。
（`.claude/skills/git-update/SKILL.md` と `.agent/skills/git-update/SKILL.md` は同じ内容に保つ）

版の記録だけのコミットは作らない。変更・版・更新履歴を1つのコミットにまとめる。

1. 版を上げる
　ルートで `npm version patch --no-git-tag-version` を実行する（ルートの package.json と package-lock.json の version の3桁目が同時に+1される）。
　続けて `ThinktankPSCC` 側も同じバージョンに揃える：`npm --prefix ThinktankPSCC version <新バージョン> --no-git-tag-version`（ThinktankPSCC/package.json と ThinktankPSCC/package-lock.json の version が同時に更新される）。

2. CHANGELOG.md の先頭（コメント行の直下）に、新しいエントリを追記する（新しい順）
　・見出し: `### v<バージョン> <コミットタイトル>`
　・日付（日本時間）
　・コミット内容: 箇条書きで3〜5行。詳しい経緯は書かない（コミットメッセージと git log にある）
　コミット番号は書かない（版とコミットの対応は git log で分かる）
　CHANGELOG.md は大きいので、全体を読まずに先頭の数十行だけを読んで追記する

3. 変更したファイルと package.json・package-lock.json・ThinktankPSCC/package.json・ThinktankPSCC/package-lock.json・CHANGELOG.md を1つのコミットにまとめてコミットし、GitHub にプッシュする

copyright.txt は書き換えない。画面に出す版・コミット番号・日時・メッセージは、ビルドの時点で package.json と git から自動で入る（scripts/buildInfo.mjs）。

デプロイ（Web 版の公開・exe の作成）をしたときは、CHANGELOG.md の該当する版に、公開日（JST）・公開先・結果を追記して
`docs: record v<バージョン> deploy` としてコミットし、プッシュする。
