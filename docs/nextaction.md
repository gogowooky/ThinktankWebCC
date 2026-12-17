# 次にやること

本体（Electron 版）を軽くする候補。簡易版（Thinktank Lite）と比べて、外部連携を除いて重そうな所をコードから見積もったもので、実機ではまだ測っていない。
着手の前に `TT_PERF=1` で起動して、`[Perf]` の行（起動の各段階・`index-refresh`）と、タスクマネージャーのメモリを控えておく。

# [2026-12-15] 索引の書き直しを Web 版を使う時だけにする

**今の動き**

- `electron/main.cjs` の VaultEngine は、運用のモードに関わらず `autoIndexRefresh: true` で作られる。
- 保存・削除のたびに（`electron/vault/overlay.cjs` の `_recordOverlayUpdate` / `_recordOverlayDelete`）、`scheduleIndexRefresh()` が次の2つを予約する（`electron/vault/indexing.cjs`）。
  - 15 秒後：一覧の索引 `shard-<端末>.json`（約 1.5MB、整形した JSON）を書き直す。そのたびに trash の全ファイルも調べる。
  - 30 分後：G: の全 `.md`（約 4,000 件）を読み直し、本文パック `body-pack-<端末>.json`（約 24MB）を書き出す。
- 起動時にも、30 秒後に索引を、10 分後に本文パックを書き直す。

**なぜ重いか**

Web 版が中継役なしで Drive の索引を読むための仕組みなのに、Web 版を使わない人の PC でも CPU・ディスクを使う。
G: に書くので、Google ドライブの送信も毎回起きる。

**案**

- 設定に「Web 版で使う（Drive の索引を書き出す）」を設け、オフなら `autoIndexRefresh` を false にする。
- オンでも、本文パックは終了時か手動の「索引を作り直す」だけにする案もある。

**確かめること**

- 本体の一覧は、他の端末のシャードも読んで作る（`_readShardCached`）。複数の PC で同じ G: を使うときに、自分のシャードが要るかを確かめる。要るなら、止めるのは本文パックだけにする。
- 本体自身の全文検索も、自分の本文パックを優先して読む（`electron/vault/search.cjs` の `_bodyPackFiles`）。止めると、検索の準備で全 `.md` を読むことになる。次の項と合わせて決める。
- 簡易版が書く `shard-lite-<PC名>.json` の扱いは変えない。

# [2026-12-15] 全文検索の本文を、最初に検索した時に読む

**今の動き**

- 起動の 20 秒後（`SEARCH_WARM_UP_DELAY_MS`）に `warmUpSearch()` が動き、次のことをする。
  - 本文パック（約 24MB）を読んで JSON として解析する。
  - 全 Think の本文を、メインプロセスの `_bodyMap` に持ち続ける。
- 保存のたびに `_bodyMap` も書き換える。

**なぜ重いか**

- 検索をしない日でも、起動のたびに 24MB の読み込みと解析が走る。
- 全本文（JS の文字列なので実際はさらに大きい）がメモリに残り続ける。

**案**

- 起動時の `warmUpSearch()` をやめる。最初の検索、または検索欄にフォーカスした時に、非同期で準備する。
  - 準備が終わるまでは「検索の準備中」と出す。今の `search()` のように同期で読むと止まるので、そうはしない。
- 簡易版 tiny のホスト（`tiny/host/VaultSearch.ps1` の `Get-ThinkBodyMatchesCached`）と同じく、ファイルの更新時刻・サイズを見て変わった本文だけを読み直す。

**確かめること**

- 最初の検索にかかる時間（G: 上で何秒か）。長ければ、検索欄にフォーカスした時に準備を始める方がよい。
- `_bodyMap` は `listing.cjs`・`overlay.cjs` でも、あれば書き換えている（無ければ何もしない）。遅らせても壊れないことを、テスト（`electron/vaultAsyncIo.test.ts` など）で確かめる。

# [2026-12-15] Vault 全体への通知を、変わった Think だけへの通知に絞る

**今の動き**

- `TTThink` の変化は、`TTNotifyBase.NotifyUpdated()` で親の Vault へ伝わる。保存（`SaveContent`）のたびと、`Content` の設定時に起きる。
- Vault を購読する部品が約 20 あり（`useAppUpdate(vault)`）、通知のたびにまとめて描き直す。
  - 一覧、Seeds、Harvest、Abstract、Working、AI パネル、HighlightContext など。
- 定刻チェック（`src/services/schedule/periodicCheck.ts`）と harness の監視も、Vault が変わるたびに Project を走査し直す（300ms 待ってから）。
- タイトル行を打つたびのリアルタイム同期（`WorkingArea.tsx` の `handleTitleChange`）は、パネルの描き直しを起こす。

**なぜ重いか**

1 件の Think の保存で、その Think を表示していない部品まで描き直す。開いているパネルとペインが多いほど重くなる。

**案**

- Vault の通知に、変わった Think の ID（と種類：内容・メタデータ・追加・削除）を添える。
- 購読側は、自分が表示している ID のときだけ描き直す。
  - 一覧は、表示している行の範囲に入っていれば描き直す。
  - Seeds・Harvest は、選択中の Bundle に関わるときだけ描き直す。
- まずは `useAppUpdate(vault)` を、ID で絞れる `useVaultUpdate(vault, ids)` に置き換えられる所から進める。
- 一度に全部を変えない。部品ごとに分けて入れ、描き直しの回数を React DevTools の Profiler で比べる。

**確かめること**

- 一覧の並び替え（更新日順）は保存のたびに変わるので、一覧だけは今どおり全体の通知を受ける必要があるかもしれない。
- `TTThink.Name` の設定でも通知が出るか。タイトルのリアルタイム同期で、一覧の該当行だけが描き直されるようにする。
