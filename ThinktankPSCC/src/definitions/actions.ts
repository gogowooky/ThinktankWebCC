import { defineAction } from '../registry/define.ts';
import type { ActionDefinition } from '../registry/types.ts';

/**
 * ThinktankPSCC Action definitions (62 total).
 * - 60 migrated from ThinktankWebCC (consolidated / renamed / kept)
 * - 2 newly added: WorkingPanel.Pane.Add (kind=editor|reference|html) and WorkingPanel.Pane.Close
 * Pure data declarations only — handlers are bound separately in `src/handlers/index.ts`.
 */
export const ACTION_DEFINITIONS: readonly Readonly<ActionDefinition>[] = [
  // ── Application (1) ───────────────────────────────────────────────────────
  defineAction({
    id: 'Application.Date.Step',
    title: '対象日付を移動',
    description: 'アプリケーションの対象日付を前後へ1日進める／戻す',
    args: { dir: { candidates: ['next', 'prev'], description: '移動方向' } },
  }),

  // ── ToolBar (9) ───────────────────────────────────────────────────────────
  defineAction({
    id: 'ToolBar.Text.Unfocus',
    title: 'ツールバー入力欄からフォーカスを外す',
    description: '指定モードのツールバー入力欄のフォーカスを解除する',
    args: { mode: { candidates: ['search', 'highlighter', 'command'], description: '対象モード' } },
  }),
  defineAction({
    id: 'ToolBar.Text.Focus',
    title: 'ツールバー入力欄へフォーカス',
    description: '指定モードのツールバー入力欄へフォーカスを移動する',
    args: { mode: { candidates: ['search', 'highlighter', 'command', 'current'], description: '対象モード' } },
  }),
  defineAction({
    id: 'ToolBar.Text.Clear',
    title: 'ツールバー入力欄をクリア',
    description: '指定モードのツールバー入力欄テキストを空にする',
    args: { mode: { candidates: ['search', 'highlighter', 'command', 'current'], description: '対象モード' } },
  }),
  defineAction({
    id: 'ToolBar.Text.SetAndFocus',
    title: '選択文字をツールバー入力欄へ設定してフォーカス',
    description: 'エディタの選択テキストをツールバー入力欄へ転記しフォーカスする',
    args: { mode: { candidates: ['search'], description: '対象モード' } },
  }),
  defineAction({
    id: 'ToolBar.Text.ShowMenu',
    title: 'ツールバーメニュー表示',
    description: '指定モードのツールバー用メニュー（検索サイト選択等）を表示する',
    args: { mode: { candidates: ['search'], description: '対象モード' } },
  }),
  defineAction({
    id: 'ToolBar.Text.Search',
    title: 'ツールバー検索実行',
    description: '検索モード入力欄のキーワードで外部検索を実行する',
    args: { mode: { candidates: ['search'], description: '対象モード' } },
  }),
  defineAction({
    id: 'ToolBar.Text.AddSelected',
    title: '選択文字をツールバー入力欄へ追加',
    description: 'エディタの選択文字列をハイライター入力欄へ追加する',
    args: { mode: { candidates: ['highlighter'], description: '対象モード' } },
  }),
  defineAction({
    id: 'ToolBar.Text.Paste',
    title: 'ツールバー入力欄へ貼り付け',
    description: '現在のツールバー入力欄へクリップボードから貼り付ける',
    args: { mode: { candidates: ['current'], description: '対象モード' } },
  }),
  defineAction({
    id: 'ToolBar.Text.Copy',
    title: 'ツールバー入力欄をコピー',
    description: '現在のツールバー入力欄の内容をクリップボードへコピーする',
    args: { mode: { candidates: ['current'], description: '対象モード' } },
  }),

  // ── FocusedPanel (13) ─────────────────────────────────────────────────────
  defineAction({
    id: 'FocusedPanel.Area.StepOpen',
    title: 'フォーカスパネルを段階的に開く',
    description: 'フォーカス中パネルの幅を1段階広げる',
  }),
  defineAction({
    id: 'FocusedPanel.Area.StepClose',
    title: 'フォーカスパネルを段階的に閉じる',
    description: 'フォーカス中パネルの幅を1段階狭める',
  }),
  defineAction({
    id: 'FocusedPanel.Area.Toggle',
    title: 'フォーカスパネル開閉トグル',
    description: 'フォーカス中パネルの開閉または編集用幅を切り替える',
    args: { position: { candidates: ['user', 'forEdit'], description: '開閉プリセット種別' } },
  }),
  defineAction({
    id: 'FocusedPanel.Area.SetWidth',
    title: 'フォーカスパネル幅設定',
    description: 'フォーカス中パネルの幅を指定プリセットに設定または切替する',
    args: { preset: { candidates: ['initial', 'user', 'foredit', 'toggle'], description: '幅プリセット' } },
  }),
  defineAction({
    id: 'FocusedPanel.Mode.Cycle',
    title: 'フォーカスパネルのモード切替',
    description: 'フォーカス中パネル自身の *.Mode.Name を前後へ切り替える（汎用FocusedPanel.Mode Statusは新設しない）',
    args: { dir: { candidates: ['next', 'prev'], description: '切替方向' } },
  }),
  defineAction({
    id: 'FocusedPanel.List.Move',
    title: '一覧カーソル移動',
    description: 'フォーカス中パネルの一覧（Filter / AIChat）でカーソルを上下移動する',
    args: {
      list: { candidates: ['filter', 'aichat'], description: '対象一覧' },
      dir: { candidates: ['next', 'prev'], description: '移動方向' },
    },
  }),
  defineAction({
    id: 'FocusedPanel.List.Act',
    title: '一覧カーソル項目を実行',
    description: 'フォーカス中パネルの一覧カーソル項目を開く／チェック切替する',
    args: {
      list: { candidates: ['filter', 'aichat'], description: '対象一覧' },
      action: { candidates: ['open', 'toggleCheck'], description: '実行操作' },
    },
  }),
  defineAction({
    id: 'FocusedPanel.List.IconMove',
    title: '一覧アイコン移動',
    description: 'Filter一覧のContentType／メニューアイコンの選択を前後へ移動する',
    args: {
      group: { candidates: ['contentType', 'menu'], description: 'アイコングループ' },
      dir: { candidates: ['next', 'prev'], description: '移動方向' },
    },
  }),
  defineAction({
    id: 'FocusedPanel.List.IconAct',
    title: '一覧フォーカスアイコンを実行',
    description: 'Filter一覧で現在フォーカス中のアイコン操作を実行する',
  }),
  defineAction({
    id: 'FocusedPanel.SubPanel.Focus',
    title: 'サブパネルへフォーカス',
    description: 'フォーカス中パネルのサブパネル領域へキーボードフォーカスを移す',
  }),
  defineAction({
    id: 'FocusedPanel.SubPanel.ComponentMove',
    title: 'サブパネル内の部品を移動',
    description: 'サブパネル内のフォーカス対象UI部品を前後へ移動する',
    args: { dir: { candidates: ['next', 'prev'], description: '移動方向' } },
  }),
  defineAction({
    id: 'FocusedPanel.Config.SectionMove',
    title: '設定セクションを移動',
    description: '設定画面内のセクションフォーカスを前後へ移動する',
    args: { dir: { candidates: ['next', 'prev'], description: '移動方向' } },
  }),
  defineAction({
    id: 'FocusedPanel.Config.SectionToggle',
    title: '設定セクション開閉',
    description: '設定画面でフォーカス中のセクションを開閉する',
  }),

  // ── WorkingPanel (9: 7 migrated + Pane.Add + Pane.Close) ──────────────────
  defineAction({
    id: 'WorkingPanel.FocusedPane.ShowMenu',
    title: 'ペインメニュー表示',
    description: 'フォーカス中ペインのコンテキストメニューを表示する',
  }),
  defineAction({
    id: 'WorkingPanel.Pane.Add',
    title: 'ペインを追加',
    description: 'Workingパネルに新しいペインを追加する（3ペイン以上・分割方向指定・html表示対応）',
    args: {
      kind: { candidates: ['editor', 'reference', 'html'], description: '追加するペイン種別' },
      dir: {
        candidates: ['right', 'down'],
        required: false,
        description: '追加方向（省略時はright=フォーカス中ペインの右へ追加、down=下へ縦分割追加）',
      },
    },
  }),
  defineAction({
    id: 'WorkingPanel.Pane.Close',
    title: 'ペインを閉じる',
    description: 'フォーカス中のWorkingペインを閉じる',
  }),
  defineAction({
    id: 'WorkingPanel.Pane.CopyTag',
    title: 'ペインのタグをコピー',
    description: 'フォーカス中ペインで開いているThinkの参照タグをコピーする',
  }),
  defineAction({
    id: 'WorkingPanel.Pane.Refocus',
    title: 'ペインへ再フォーカス',
    description: '直前までフォーカスしていたWorkingペインへフォーカスを戻す',
  }),
  defineAction({
    id: 'WorkingPanel.Pane.Move',
    title: 'ペインフォーカス移動',
    description: 'Workingパネル内のフォーカスを前後ペインへ移動する',
    args: { dir: { candidates: ['next', 'prev'], description: '移動方向' } },
  }),
  defineAction({
    id: 'WorkingPanel.Pane.Focus',
    title: '指定ペインへフォーカス',
    description: '先頭・末尾または1始まりの番号指定でWorkingペインへフォーカスする',
    args: {
      index: {
        candidates: ['first', 'last'],
        pattern: '^(first|last|[1-9][0-9]*)$',
        description: 'first / last / 1始まりのペイン番号',
      },
    },
  }),
  defineAction({
    id: 'WorkingPanel.Pane.HistoryAct',
    title: 'ファイル履歴操作',
    description: 'フォーカス中ペインのファイル履歴へ新規追加または履歴メニューを表示する',
    args: { action: { candidates: ['addNew', 'menu'], description: '履歴操作種別' } },
  }),
  defineAction({
    id: 'WorkingPanel.DroppedFile.Act',
    title: 'ドロップファイル処理',
    description: 'ドロップされたThinkファイルをペインに開くか本文へ挿入する',
    args: { mode: { candidates: ['load', 'insert'], description: 'ドロップ処理モード' } },
  }),

  // ── TextEditor (30) ───────────────────────────────────────────────────────
  defineAction({
    id: 'TextEditor.DropInsert',
    title: '外部URL・ファイルドロップ挿入',
    description: 'ドロップされたURLやローカルファイルをリンク／タグ／メニュー形式で挿入する',
    args: { mode: { candidates: ['link', 'menu', 'tag'], description: '挿入形式' } },
  }),
  defineAction({
    id: 'TextEditor.Heading.Level.Step',
    title: '見出しレベル増減',
    description: '現在行の見出し（折り畳み）レベルを1段階上げる／下げる',
    args: { dir: { candidates: ['inc', 'dec'], description: '増減方向' } },
  }),
  defineAction({
    id: 'TextEditor.Style.Cycle',
    title: '行頭記号・コメントスタイル切替',
    description: '現在行のコメントまたは箇条書きスタイルを前後へ切り替える',
    args: {
      target: { candidates: ['comment', 'bullet'], description: '対象スタイル種別' },
      dir: { candidates: ['next', 'prev'], description: '切替方向' },
    },
  }),
  defineAction({
    id: 'TextEditor.EditText.Undo',
    title: '元に戻す',
    description: 'テキストエディタの直前の編集を元に戻す',
  }),
  defineAction({
    id: 'TextEditor.EditText.Redo',
    title: 'やり直す',
    description: 'テキストエディタの元に戻した編集をやり直す',
  }),
  defineAction({
    id: 'TextEditor.EditText.Delete',
    title: 'カーソル直後の文字を削除',
    description: 'テキストエディタでカーソル直後の文字または選択範囲を削除する',
  }),
  defineAction({
    id: 'TextEditor.EditText.EraseBackward',
    title: 'カーソル左の文字を削除',
    description: 'テキストエディタでカーソル左側の文字を削除する（Backspace相当）',
  }),
  defineAction({
    id: 'TextEditor.EditText.Paste',
    title: '貼り付け',
    description: 'クリップボードの内容をテキストエディタへ貼り付ける（Markdown判定付加対応）',
    args: {
      format: {
        candidates: ['plain', 'markdown'],
        required: false,
        default: 'plain',
        description: '貼り付け形式',
      },
    },
  }),
  defineAction({
    id: 'TextEditor.CurrentEditor.ActDefault',
    title: 'エディタ既定動作へ素通し',
    description: 'キーイベントを横取りせずエディタ本来の既定動作へ委ねる',
  }),
  defineAction({
    id: 'TextEditor.Cursor.Act',
    title: 'カーソル上要素の種別別アクション',
    description: 'カーソル上のURL・ファイル・タグ等に対して種別と操作を指定して実行する（Mail除く）',
    args: {
      kind: {
        candidates: [
          'menu',
          'url',
          'file',
          'websearch',
          'tag',
          'googleroute',
          'yahootransfer',
          'think',
          'link',
          'linkfile',
          'chat',
          'ai',
          'anchor',
        ],
        description: '対象要素の種別',
      },
      verb: {
        candidates: ['menu', 'open', 'toTag', 'deTag', 'reTag', 'fromTag'],
        description: '実行する操作',
      },
    },
  }),
  defineAction({
    id: 'TextEditor.CurrentEditor.ActOnCursor',
    title: 'マウスカーソル位置で起動',
    description: 'マウスカーソル位置のURL・パス・タグを判定して起動する',
  }),
  defineAction({
    id: 'TextEditor.CurrentEditor.ActOnCaret',
    title: 'キャレット位置で起動／タグ化',
    description: 'キャレット位置のURL・パス・タグを起動、または選択文字をタグ化する',
  }),
  defineAction({
    id: 'TextEditor.CurrentEditor.ShowFind',
    title: '検索バーを表示',
    description: 'テキストエディタの検索UIを表示する',
  }),
  defineAction({
    id: 'TextEditor.CurrentEditor.ShowReplace',
    title: '置換バーを表示',
    description: 'テキストエディタの置換UIを表示する',
  }),
  defineAction({
    id: 'TextEditor.Cursor.Move',
    title: 'カーソル相対移動',
    description: '文字・単語・行・ハイライター単位でカーソルを前後へ移動する',
    args: {
      unit: { candidates: ['char', 'word', 'line', 'highlighter'], description: '移動単位' },
      dir: { candidates: ['next', 'prev'], description: '移動方向' },
    },
  }),
  defineAction({
    id: 'TextEditor.Cursor.MoveTo',
    title: 'カーソル位置ジャンプ',
    description: '行頭・行末・先頭/末尾ハイライターへカーソルを移動する',
    args: {
      target: {
        candidates: ['lineStart', 'lineEnd', 'highlighterFirst', 'highlighterLast'],
        description: '移動先',
      },
    },
  }),
  defineAction({
    id: 'TextEditor.Cursor.Focus',
    title: 'エディタカーソルへフォーカス',
    description: 'テキストエディタのカーソル位置へフォーカスを戻す',
  }),
  defineAction({
    id: 'TextEditor.Heading.Step',
    title: '見出し折り畳みの段階開閉',
    description: 'カーソル位置の見出し折り畳みを段階的に開く／閉じる',
    args: { dir: { candidates: ['open', 'close'], description: '開閉方向' } },
  }),
  defineAction({
    id: 'TextEditor.Heading.Move',
    title: '見出し行へ移動',
    description: '親・兄弟・表示中の前後見出し行へカーソルを移動する',
    args: {
      target: {
        candidates: [
          'parent',
          'siblingNext',
          'siblingPrev',
          'siblingFirst',
          'siblingLast',
          'visibleNext',
          'visiblePrev',
        ],
        description: '移動先の見出し種別',
      },
    },
  }),
  defineAction({
    id: 'TextEditor.Folding.SetLevel',
    title: '折り畳みレベル一括設定',
    description: '文書全体の折り畳み表示レベルを設定する（none時は先頭見出しへカーソル移動）',
    args: { level: { candidates: ['1', '2', 'all', 'none'], description: '展開レベル' } },
  }),
  defineAction({
    id: 'TextEditor.Config.Load',
    title: '設定メモを読み込む',
    description: 'KeyBinding / ColorBinding / SearchTag / Dictionary をメモから読み込む',
    args: {
      target: {
        candidates: ['keyBinding', 'colorBinding', 'searchTag', 'dictionary'],
        description: '対象設定種別',
      },
    },
  }),
  defineAction({
    id: 'TextEditor.Config.Reset',
    title: '設定を既定値へ戻す',
    description: 'KeyBinding / ColorBinding / SearchTag / Dictionary を既定値へリセットする',
    args: {
      target: {
        candidates: ['keyBinding', 'colorBinding', 'searchTag', 'dictionary'],
        description: '対象設定種別',
      },
    },
  }),
  defineAction({
    id: 'TextEditor.Config.Save',
    title: '設定メモへ保存',
    description: 'KeyBinding / ColorBinding / SearchTag / Dictionary をメモへ保存する',
    args: {
      target: {
        candidates: ['keyBinding', 'colorBinding', 'searchTag', 'dictionary'],
        description: '対象設定種別',
      },
    },
  }),
  defineAction({
    id: 'TextEditor.EditDate.Insert',
    title: '日付編集モード開始・日付挿入',
    description: '拡張日付を挿入して日付編集モードを開始する',
    args: { kind: { candidates: ['exDate'], description: '日付種別' } },
  }),
  defineAction({
    id: 'TextEditor.EditDate.Format.Cycle',
    title: '日付フォーマット切替',
    description: '日付編集モードで日時フォーマットを前後へ切り替える',
    args: { dir: { candidates: ['next', 'prev'], description: '切替方向' } },
  }),
  defineAction({
    id: 'TextEditor.EditDate.Weekday.Toggle',
    title: '曜日表示切替',
    description: '日付編集モードで曜日表示のオン／オフを切り替える',
  }),
  defineAction({
    id: 'TextEditor.EditDate.Time.Toggle',
    title: '時刻表示切替',
    description: '日付編集モードで時刻表示のオン／オフを切り替える',
  }),
  defineAction({
    id: 'TextEditor.EditDate.Step',
    title: '日付を増減',
    description: '日付編集モードで年・月・週・日を1単位増減する',
    args: {
      unit: { candidates: ['year', 'month', 'week', 'day'], description: '増減単位' },
      dir: { candidates: ['inc', 'dec'], description: '増減方向' },
    },
  }),
  defineAction({
    id: 'TextEditor.EditDate.Now.Apply',
    title: '現在日時を適用',
    description: '日付編集モードで現在日時を適用する',
  }),
  defineAction({
    id: 'TextEditor.EditDate.Reset',
    title: '日付編集を元に戻す',
    description: '日付編集モード開始時の状態へ元に戻す',
  }),
];
