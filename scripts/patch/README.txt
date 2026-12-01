Thinktank 差分パッチ

インストーラを使わずに、インストール済みの Thinktank のファイルを入れ換えて版を上げます。
設定とデータ（%APPDATA%\thinktank、Vault）には触れません。

■ 使い方
1. この zip を、どこかのフォルダに展開する（zip の中から直接は実行できません）
2. Thinktank を終了する
3. apply-patch.cmd をダブルクリックし、表示を確かめて y を入力する
4. Thinktank を起動し、画面下の版表示が新しい版になったことを確かめる

「Windows によって PC が保護されました」と出たときは、「詳細情報」→「実行」を選びます。

■ 元に戻す
rollback-patch.cmd をダブルクリックします。入れ換える前のファイルは
<インストール先>\resources\patch-backup\ に、新しい3回分を控えてあります。

■ 止まるとき
次の場合は入れ換えずに止まります。インストーラ（Thinktank Setup *.exe）で更新してください。
- Electron の版が違う（Electron 本体は入れ換えられない）
- dependencies が違う（node_modules を入れ換える必要がある）
インストール先が見つからないときは、PowerShell で次のように指定して実行します。
  powershell -ExecutionPolicy Bypass -File apply-patch.ps1 -InstallDir "C:\...\Thinktank"

■ 補足
「アプリと機能」に出る版はインストール時のままです（動作には関係ありません。次にインストーラを使えば揃います）。
