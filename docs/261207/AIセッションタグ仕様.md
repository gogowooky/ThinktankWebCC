# AIセッションタグ仕様（[gemini:xxx] [claude:xxx] [chatgpt:xxx] [gnb:xxx]）

状態: 実装済み（2026-12-07）。解析と開き先の決定は `src/utils/aiTag.ts`、動作は
`TextEditor.CurrentEditor.DoOnCursorPos:AI:Open`（`src/views/actions/cursorTagOpenActions.ts`）。

## 1. タグ

| タグ | 開く先 |
|---|---|
| `[gemini:xxx]` | Gemini |
| `[claude:xxx]` | Claude |
| `[chatgpt:xxx]`（別名 `[gpt:xxx]`） | ChatGPT |
| `[gnb:xxx]` | Gemini Notebook（GNB） |
| `[ai:>]`・`[ai:claude]` 等 | 従来どおり。AI名の新規会話（名前が無ければ Gemini） |

タグ名の大文字小文字は問わない。値は最初の `:` より後ろ全部（`[gnb:AS:公開情報]` の値は `AS:公開情報`）。

## 2. 値の判定（上から順に）

| 値 | 動作 |
|---|---|
| `>`、または空 | 新規会話。タグの後ろの同じ行の文章を質問として渡す（§3）。`[gemini:>語]` の `語` も質問の先頭に加える |
| ThinkID（`[gnb:ID]` のみ） | 従来どおり linkファイルの参照タグ（`docs/261030/linkファイル仕様.md`） |
| URL（`https://…`、`www.…` 等） | **非対応**。トップページを開く |
| Dictionary の対応表にある名前 | その ID のセッション／Notebook を開く（名前の大文字小文字は問わない） |
| ID の形式 | そのままその ID のセッション／Notebook を開く |
| どれにも当たらない | トップページを開く |

### 対応表（Dictionary）

```yaml
ai_settings:
  gemini:
    sessionid:
      旅行計画: a1b2c3d4e5f60718
  claude:
    sessionid:
      設計相談: 0123abcd-4567-89ef-0123-456789abcdef
  chatgpt:
    sessionid:
      献立: 0123abcd-4567-89ef-0123-456789abcdef
  gnb:
    notebookid:          # 既存。会話画面の Notebook 選択と共用
      AS:公開情報: 06a7574d-c658-426a-9779-d2674f535411
```

- ID は各サービスの URL の末尾の部分を書く。値に URL を書いた名前は使わない（トップページになる）。
- Dictionary の上書きはトップレベルのキー単位。Vault メモ「ThinktankDictionary」に `ai_settings` を書くと
  既定の `ai_settings` 全体が置き換わるので、`gnb.notebookid` も合わせて書く。

### ID の形式と URL

| サービス | ID の形式 | セッション／Notebook の URL | トップページ |
|---|---|---|---|
| Gemini | 16進の英数字 12〜32 文字 | `https://gemini.google.com/app/{ID}` | `https://gemini.google.com/app` |
| Claude | UUID | `https://claude.ai/chat/{ID}` | `https://claude.ai/new` |
| ChatGPT | UUID | `https://chatgpt.com/c/{ID}` | `https://chatgpt.com/` |
| GNB | UUID | `https://notebook.google.com/notebook/{ID}` | `https://notebook.google.com/` |

URL の形は各サービスの公式の保証ではない。画面の変更で開けなくなったら `aiTag.ts` を直す。

## 3. 新規会話の質問の渡し方

- Claude・ChatGPT … URL の `?q=` で渡す（従来どおり）。
- Gemini・GNB … URL で質問を受け付けないため、**質問をクリップボードに入れてから**トップページを開く。
  利用者は入力欄に Ctrl+V で貼り付ける。ステータスバーにその旨を出す（質問文そのものは出さない）。

### Gemini の入力欄へ自動で入れられない理由

Web版・PC版とも、外部のページは利用者の既定ブラウザで開く（PC版は `electron/mainWindow.cjs` の
`setWindowOpenHandler` → `shell.openExternal`）。別サイト（gemini.google.com）の画面の中身は、
ブラウザのセキュリティ（同一オリジンポリシー）によりアプリから操作できない。

自動入力するには次のどれかが要る（いずれも未実装）。

| 方法 | 内容 | 課題 |
|---|---|---|
| ユーザースクリプト | ブラウザに Tampermonkey 等を入れ、`https://gemini.google.com/app#ttq=質問` で開かれたら入力欄へ入れるスクリプトを置く | 拡張機能の導入が要る。Gemini の画面構成が変わると動かなくなる |
| PC版のアプリ内ウィンドウ | Gemini をアプリ内の BrowserWindow で開き、読み込み後に入力欄へ文字を入れる | Google のログインが埋め込みブラウザでは拒まれることがある。ブラウザとログイン状態が別になる |

## 4. 変更点（2026-12-07）

- `[gemini:xxx]` 等で `>` 以外の値はこれまで無視していた（新規会話を開いていた）。今後は名前・ID として扱う。
- `[gnb:語]`（値が ThinkID でないもの）はこれまで Web検索扱いだった。今後は Notebook を開く。
- `[gemini:>]` は効かない `?q=` を付けるのをやめ、クリップボード経由にした。
