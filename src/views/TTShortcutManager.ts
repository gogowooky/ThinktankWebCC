/**
 * TTShortcutManager.ts
 * グローバルキーボード / マウスショートカット管理。
 *
 * 「Keyboard Shortcuts」テーブル Think (ContentType='table') の設定に従い、
 * フォーカス・ExMode・キー/マウスが一致したときにアクションを起動する。
 *
 * ── テーブル列 ────────────────────────────────────────────────────────────
 *   kfpanel / kfsubpanel / kfuicomp   Thinktank.KeyFocused の3条件（空欄・* は任意）
 *   key         キー/マウス指定。先頭の [ExMode名] はモード条件
 *   action      ActionID または {状態変数}:{設定値}
 *   description 説明
 *
 * ── インデックス構造 ──────────────────────────────────────────────────────
 *   _keyIndex         : Map<keyStr, ShortcutEntry[]>  全件インデックス（ショートカット更新時に構築）
 *   _activeTable      : Map<keyStr, ShortcutEntry[]>  現在の focus+exmode でフィルタ済み（状態変化時に再構築）
 *
 * ── action 書式 ───────────────────────────────────────────────────────────
 *   ActionID                    コロンなし → TTActions.Execute()
 *   Panel.Property:value        → TTUIStateManager.applyProperty()
 *   TextEditor.EditText.Undo / Redo  → UI状態 Undo/Redo
 *   Application.Status.ExMode:{name} → Application.Status.SetExMode()
 *   TextEditor.CurrentEditor.DefaultAction → 何もせずキーをエディタへ素通し（以降の行も評価しない）
 *
 * ── key 書式 ─────────────────────────────────────────────────────────────
 *   キーボード: {ctrl|alt|shift|meta}+{key}  ※ 順不同・小文字
 *   マウス:     left1 / left2 / right1 / wheelup / wheeldown（修飾付き可）
 *   D&D:        ThinkFileDrag / LocalFileDrag 等の疑似キー名（修飾付き可）
 *               ※ D&Dは preventDefault のタイミングがドロップ先DOM要素ごとに異なるため、
 *                 resolveDragAction() でActionIDの解決のみを行い、preventDefault と
 *                 TTActions.Execute() の呼び出しは各Dropハンドラー側が担う。ドラッグの
 *                 ペイロードはキーボードイベントに乗せられないため、ThinkはsetPendingThinkDrop()、
 *                 外部URL/パスはsetPendingTextEditorDrop()で明示的にセットしてからExecute()を呼ぶ。
 *                 LocalFileDrag / Alt+LocalFileDrag
 *                 （ブラウザURLを含む外部リソース、またはOSファイルシステムからのFile/Dirドロップ、
 *                 docs/DefaultShortcut.md参照）は、
 *                 TextEditorMediaでは解決したActionを実行する。他のドロップ先
 *                 （WorkingMenuRibbon/WorkingArea/WorkingPanel）はPane配置などのUI処理を持つため、
 *                 shouldAllowLocalDrop()でActionIDを確認して既定処理を行う。
 *   複数指定:   | 区切りで複数キーを同一アクションに割り当て可能
 *               | 自体を指定したい場合は "" でくくる（例: "ctrl+|"）
 */

import type { TTApplication } from './TTApplication';
import type { TTVault } from '../models/TTVault';
import { parseTableContent, type TableSection } from '../utils/tableFormat';
import { TTActions } from './TTActions';
import type { KeyFocus } from '../utils/keyFocus';
import {
  editorScope, globalScope, isFocusSpecific, legacyShortcutScope, matchesShortcutScope, type ShortcutScope,
} from '../utils/shortcutScope';
import localShortcutContent from '../../docs/DefaultShortcut.md?raw';
import { canonicalPanelPrefix } from '../utils/panelNames';
import {
  parseMultiKey,
  keyEventToStr,
  mouseEventToStr,
  wheelEventToStr,
  dragEventToStr,
  currentModStr,
  MOD_ORDER,
} from '../utils/keyboardUtils';

interface ShortcutEntry extends ShortcutScope {
  exmode: string;   // '' = ExMode なし必須
  key: string;   // 正規化済み小文字
  action: string;
  description: string;
}

/** preventDefault/stopPropagation せずにキーイベントを素通しする特別アクション */
export const DEFAULT_ACTION = 'TextEditor.CurrentEditor.DefaultAction';

/** 未マッチ時に使い回す空配列（毎キーストロークでの `?? []` 割り当てを避ける） */
const NO_CANDIDATES: readonly ShortcutEntry[] = [];

/**
 * ThinkFileDrag（D&D）用のペイロード。resolveDragAction() でActionIDを解決した
 * 呼び出し側が setPendingThinkDrop() でセットし、WorkingPanel.DroppedFile.ID:Load /
 * WorkingPanel.DroppedFile.ID:Insert の Completion が consumePendingThinkDrop() で読み取る。
 *
 *   'insert'      : WorkingPanel.DroppedFile.ID:Insert 用。thinkIdのみ必要
 *                   （挿入先エディタは事前に setActiveEditor() で指定しておく）。
 *   'load-replace': WorkingPanel.DroppedFile.ID:Load 用。指定Areaを丸ごとドロップされた
 *                   Thinkに差し替える（タイトルバードロップ）。
 *   'load-place'  : WorkingPanel.DroppedFile.ID:Load 用。ドロップ位置に応じて新規Paneを
 *                   追加する（コンテンツ領域の余白/端へのドロップ。WorkingPanel側で
 *                   計算済みのオーバーレイ情報をそのまま渡す）。
 */
export type ThinkDropContext =
  | { thinkId: string; kind: 'insert' }
  | { thinkId: string; kind: 'load-replace'; areaId: string }
  | { thinkId: string; kind: 'load-place'; overlayType: 'add' | 'split'; dir: 'left' | 'right' | 'up' | 'down'; areaId?: string };

/**
 * URL / パス D&D 用のペイロード。メニューを開いている間にフォーカスやキャレットが
 * 移動しても、ドロップされたエディタのドロップ位置へ確実に挿入できるよう、対象文字列と
 * Monaco のエディタ・Range をまとめて保持する。
 */
export interface TextEditorDropContext {
  target: string;
  title: string;
  pageTitle?: string;
  isDirectory?: boolean;
  kind: 'url' | 'path';
  editor: any;
  range: any;
}

// ── デフォルトショートカット ──────────────────────────────────────────────

const DEFAULT_SHORTCUTS: ShortcutEntry[] = [
  { ...globalScope, exmode: '', key: 'ctrl+z', action: 'TextEditor.EditText.Undo', description: '編集を元に戻す' },
  { ...globalScope, exmode: '', key: 'ctrl+y', action: 'TextEditor.EditText.Redo', description: '編集をやり直す' },
  { ...globalScope, exmode: '', key: 'ctrl+shift+l', action: 'TextEditor.LineNumbers.IsVisible:toggle', description: '行番号切り替え' },
  { ...globalScope, exmode: '', key: 'ctrl+shift+w', action: 'TextEditor.WordWrap.IsVisible:toggle', description: '折り返し切り替え' },
  { ...globalScope, exmode: '', key: 'ctrl+shift+m', action: 'TextEditor.Minimap.IsVisible:toggle', description: 'ミニマップ切り替え' },
  { ...editorScope, exmode: '', key: 'alt+arrowup', action: 'TextEditor.CurrentFolding.Heading:VisiblePrev', description: '現表示範囲の折畳タイトル行を前方向に探索してカーソル移動' },
  { ...editorScope, exmode: '', key: 'alt+arrowdown', action: 'TextEditor.CurrentFolding.Heading:VisibleNext', description: '現表示範囲の折畳タイトル行を後方向に探索してカーソル移動' },
  { ...editorScope, exmode: '', key: 'alt+arrowright', action: 'TextEditor.CurrentFolding.Heading:OpenStepwise', description: 'カーソル位置が折畳タイトル行の場合、自Folding→子Folding→孫Folding→兄弟Folding→兄弟の子孫Foldingと順にOpen状態にしてゆく' },
  { ...editorScope, exmode: '', key: 'alt+arrowleft', action: 'TextEditor.CurrentFolding.Heading:CloseStepwise', description: 'カーソル位置が折畳タイトル行の場合、表示されている子孫Folding→→→子Folding→自Foldingと順にClose状態にしてゆく' },
];

// ── フォーカスパターンマッチング ──────────────────────────────────────────

const NO_FOCUS: KeyFocus = { Panel: 'None', SubPanel: 'None', UIComponent: 'None' };

// ── TTShortcutManager ─────────────────────────────────────────────────────

export class TTShortcutManager {
  static readonly THINK_ID = '__tt_shortcuts__';
  private static _instance: TTShortcutManager | null = null;

  private _app: TTApplication | null = null;
  private _shortcuts: ShortcutEntry[] = [...DEFAULT_SHORTCUTS];
  private _activeEditor: any = null;
  private _pendingThinkDrop: ThinkDropContext | null = null;
  private _pendingTextEditorDrop: TextEditorDropContext | null = null;
  /** WorkingArea.ID → 生Monacoエディタインスタンス。D&D時にペイン単位でエディタを引くために使う */
  private _areaEditors: Map<string, any> = new Map();

  get activeEditor(): any { return this._activeEditor; }
  setActiveEditor(editor: any): void {
    this._activeEditor = editor;
  }

  /** WorkingPanel.DroppedFile.ID:Insert用: 特定Paneのエディタインスタンスをマウント時に登録する */
  registerAreaEditor(areaId: string, editor: any): void {
    this._areaEditors.set(areaId, editor);
  }
  /** アンマウント時に登録解除する（登録済みインスタンスと一致する場合のみ、後勝ちの取り違えを防ぐ） */
  unregisterAreaEditor(areaId: string, editor: any): void {
    if (this._areaEditors.get(areaId) === editor) this._areaEditors.delete(areaId);
  }
  /** 指定PaneのエディタインスタンスをareaIdから取得する（未登録/非テキストエディタ系Paneはnull） */
  getAreaEditor(areaId: string): any {
    return this._areaEditors.get(areaId) ?? null;
  }

  /**
   * D&D用: WorkingPanel.DroppedFile.ID:Load / WorkingPanel.DroppedFile.ID:Insert の
   * Completion が参照するペイロード（ThinkID・配置先情報）をセットする。
   * Drop ハンドラーが resolveDragAction() で ActionID を解決した直後、
   * TTActions.Execute() を呼ぶ前に必ずセットすること。
   */
  setPendingThinkDrop(ctx: ThinkDropContext): void {
    this._pendingThinkDrop = ctx;
  }

  /**
   * D&D中のAlt押下判定（カーソル/ゴースト表示用）。イベント自身のaltKeyと
   * グローバル追跡値のORを取る（resolveDragAction()と同じ実効値の考え方）。
   */
  isDragAltHeld(e: { altKey: boolean }): boolean {
    return e.altKey || this._heldMods.alt;
  }

  /** ペイロードを取得し、同時にクリアする（Completion からの一度きりの消費を想定） */
  consumePendingThinkDrop(): ThinkDropContext | null {
    const ctx = this._pendingThinkDrop;
    this._pendingThinkDrop = null;
    return ctx;
  }

  /** TextEditor の URL / パス D&D Action が参照するペイロードをセットする。 */
  setPendingTextEditorDrop(ctx: TextEditorDropContext | null): void {
    this._pendingTextEditorDrop = ctx;
  }

  /** TextEditor の URL / パス D&D ペイロードを一度だけ取得する。 */
  consumePendingTextEditorDrop(): TextEditorDropContext | null {
    const ctx = this._pendingTextEditorDrop;
    this._pendingTextEditorDrop = null;
    return ctx;
  }

  // ── インデックス ──────────────────────────────────────────────────────
  /** 全件キーインデックス（ショートカット更新時に構築） */
  private _keyIndex: Map<string, ShortcutEntry[]> = new Map();
  /** 現在の focus+exmode でフィルタ済みアクティブテーブル（状態変化時に再構築） */
  private _activeTable: Map<string, ShortcutEntry[]> = new Map();

  // ── 現在状態 ──────────────────────────────────────────────────────────
  private _legacyFocus: string = 'None';
  private _keyFocus = NO_FOCUS;
  private _currentExMode: string = '';

  /**
   * グローバルに追跡している修飾キーの押下状態。
   * ネイティブDragEventのaltKey等はドラッグ中の値更新がブラウザ・OS依存で不安定なことがある
   * （特にドラッグ開始前から押下していた修飾キーが、dragover/drop時点まで正しく反映されない
   * ケースがある）ため、window全体のkeydown/keyupで独自に追跡した値をresolveDragAction()で
   * OR演算のフォールバックとして用いる。
   */
  private _heldMods = { ctrl: false, alt: false, shift: false, meta: false };

  static get instance(): TTShortcutManager {
    if (!TTShortcutManager._instance) TTShortcutManager._instance = new TTShortcutManager();
    return TTShortcutManager._instance;
  }

  private constructor() {
    if (typeof window !== 'undefined') {
      const sync = (e: KeyboardEvent) => {
        this._heldMods = { ctrl: e.ctrlKey, alt: e.altKey, shift: e.shiftKey, meta: e.metaKey };
      };
      window.addEventListener('keydown', sync, { capture: true });
      window.addEventListener('keyup', sync, { capture: true });
      // ウィンドウがフォーカスを失うと以降keyupが来ない可能性があるため、その時点で全解除する
      window.addEventListener('blur', () => {
        this._heldMods = { ctrl: false, alt: false, shift: false, meta: false };
      });
    }
  }

  init(app: TTApplication): void {
    if (this._app && this._app !== app) this.detach(this._app);
    this._app = app;
    // ExMode 変化時にアクティブテーブルを再構築
    app.Status.AddOnUpdate('TTShortcutManager-exmode', () => {
      this.onExModeChange(app.Status.ExMode);
    });
  }

  static detachApplication(app: TTApplication): void {
    TTShortcutManager._instance?.detach(app);
  }

  detach(app: TTApplication): void {
    app.Status.RemoveOnUpdate('TTShortcutManager-exmode');
    if (this._app !== app) return;
    this._app = null;
    this._activeEditor = null;
    this._areaEditors.clear();
    this._pendingThinkDrop = null;
    this._pendingTextEditorDrop = null;
    this._heldMods = { ctrl: false, alt: false, shift: false, meta: false };
    this._legacyFocus = 'None';
    this._keyFocus = NO_FOCUS;
    this._currentExMode = '';
    this._activeTable.clear();
  }

  async ensureThinkExists(_vault: TTVault): Promise<void> {
    this._loadFromContent(localShortcutContent);
  }

  onThinkSaved(thinkId: string, content: string): void {
    if (thinkId !== TTShortcutManager.THINK_ID) return;
    this._loadFromContent(content);
  }

  GetShortcuts(): ShortcutEntry[] { return [...this._shortcuts]; }

  /**
   * 現在のショートカットを DefaultShortcut.md と同じ表形式（タイトル行を除く）で書き出す。
   * TextEditor.KeyBinding.Save がメモへ書き戻すのに使い、Load で読み直すと同じ状態に戻る。
   * key の "|" は複数キー区切りと区別するため "\|" に、"," や '"' を含むセルは CSV の引用で書く。
   */
  serializeTable(): string {
    const cell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
    const rows = this._shortcuts.map(s => {
      const key = (s.exmode ? `[${s.exmode}] ` : '') + s.key.replace(/\|/g, '\\|');
      return [s.kfpanel, s.kfsubpanel, s.kfuicomp, key, s.action, s.description].map(cell).join(',');
    });
    return ['> kfpanel,kfsubpanel,kfuicomp,key,action,description', ...rows].join('\n');
  }

  /** ショートカット設定を DefaultShortcut.md の内容にリセットする */
  resetToDefault(): void {
    this._loadFromContent(localShortcutContent);
  }

  // ── 状態変化ハンドラー（App.tsx / useShortcuts から呼び出す）─────────

  /** フォーカス変化時に呼び出す（rAF 後の focusin ハンドラーから）*/
  onFocusChange(focus: string): void {
    if (this._legacyFocus === focus) return;
    this._legacyFocus = focus;
    this._rebuildActiveTable();
  }

  onKeyFocusChange(focus: KeyFocus): void {
    this._keyFocus = focus;
    this._rebuildActiveTable();
  }

  /** ExMode 変化時に呼び出す（Status.AddOnUpdate から）*/
  onExModeChange(exMode: string): void {
    if (this._currentExMode === exMode) return;
    this._currentExMode = exMode;
    this._rebuildActiveTable();
  }

  // ── イベントハンドラー ─────────────────────────────────────────────────

  handleKeyDown(e: KeyboardEvent): void {
    if (e.defaultPrevented) return;
    const keyStr = keyEventToStr(e);
    if (!keyStr) return;
    this._processEvent(keyStr, e, currentModStr(e));
  }

  handleMouseEvent(type: 'click' | 'dblclick' | 'contextmenu', e: MouseEvent): void {
    this._processEvent(mouseEventToStr(type, e), e, currentModStr(e));
  }

  handleWheelEvent(e: WheelEvent): void {
    this._processEvent(wheelEventToStr(e), e, currentModStr(e));
  }

  /**
   * D&D用: 疑似キー名（ThinkFileDrag / UrlDrag / FilePathDrag 等）と修飾キーから
   * 一致するActionIDを解決する。キーボード/マウス用の _processEvent とは異なり、
   * preventDefault や TTActions.Execute は行わない（実行・ペイロード受け渡しは
   * 呼び出し側のDropハンドラーが担う）。
   * 一致するテーブル行が無い場合は null を返す（呼び出し側で既定動作にフォールバック）。
   *
   * ネイティブDragEventのaltKey等は、ドラッグ開始前から押していた修飾キーがdrop時点まで
   * 正しく反映されないなど、ブラウザ・OS依存で更新が不安定なことがあるため、window全体の
   * keydown/keyupで独自追跡している _heldMods とOR演算した実効値で判定する。
   */
  resolveDragAction(dragType: string, e: DragEvent | MouseEvent): string | null {
    const effective = {
      ctrlKey: e.ctrlKey || this._heldMods.ctrl,
      altKey: e.altKey || this._heldMods.alt,
      shiftKey: e.shiftKey || this._heldMods.shift,
      metaKey: e.metaKey || this._heldMods.meta,
    };
    const keyStr = dragEventToStr(dragType, effective);
    const candidates = this._activeTable.get(keyStr) ?? NO_CANDIDATES;
    if (candidates.length === 0) return null;
    // フォーカス条件付きの行を優先し、なければ先頭のグローバル割り当てを採る
    const specific = candidates.find(isFocusSpecific);
    return (specific ?? candidates[0]).action;
  }

  // ── プライベート: インデックス構築 ─────────────────────────────────────

  /** ショートカット更新時: 全件キーインデックスを構築し、アクティブテーブルも再構築 */
  private _buildKeyIndex(): void {
    this._keyIndex = new Map();
    for (const s of this._shortcuts) {
      const k = s.key;
      if (!this._keyIndex.has(k)) this._keyIndex.set(k, []);
      this._keyIndex.get(k)!.push(s);
    }
    this._rebuildActiveTable();
  }

  /**
   * 現在の focus + exmode でフィルタしたアクティブテーブルを再構築。
   * focus 変化・ExMode 変化・ショートカット更新のたびに呼ぶ。
   *
   * ExMode が有効なショートカットは、設定 key に ExModeModKey のモディファイアが
   * 未記載でも自動的に付加して登録する（ExMode 中は常にそのモディファイアが押下中）。
   */
  private _rebuildActiveTable(): void {
    const exMode = this._currentExMode.toLowerCase();
    const exModeMods = exMode ? (this._app?.Status.ExModeModKey ?? '') : '';

    this._activeTable = new Map();

    for (const [key, entries] of this._keyIndex) {
      const matched = entries.filter(s =>
        s.exmode === exMode &&
        matchesShortcutScope(s, this._keyFocus, this._legacyFocus)
      );
      if (matched.length === 0) continue;

      // ExMode 指定ショートカット: ExModeModKey のモディファイアをキーに付加
      const effectiveKey = (exMode && exModeMods && exModeMods !== '-')
        ? this._mergeExModeKey(key, exModeMods)
        : key;

      if (!this._activeTable.has(effectiveKey)) this._activeTable.set(effectiveKey, []);
      this._activeTable.get(effectiveKey)!.push(...matched);
    }
  }

  /**
   * shortcutKey のモディファイア部分に exModeMods のモディファイアをマージして返す。
   * 例: shortcutKey="shift+z", exModeMods="ctrl+alt" → "ctrl+alt+shift+z"
   */
  private _mergeExModeKey(shortcutKey: string, exModeMods: string): string {
    const parts = shortcutKey.split('+');
    const addMods = exModeMods.split('+').filter(p => (MOD_ORDER as readonly string[]).includes(p));
    const allMods = MOD_ORDER.filter(m => parts.includes(m) || addMods.includes(m));
    const nonMods = parts.filter(p => !(MOD_ORDER as readonly string[]).includes(p));
    return [...allMods, ...nonMods].join('+');
  }

  // ── プライベート: イベント処理 ─────────────────────────────────────────

  /**
   * 処理順序:
   *  ① フォーカス固有ショートカット（focus ≠ '*'）: _shouldHandle をバイパス
   *  ② ExMode グローバルショートカット: _shouldHandle をバイパス（どこからでも有効）
   *  ③ 通常グローバルショートカット（focus = '*'）: 入力系コントロール内では無効
   */
  private _processEvent(keyStr: string, e: Event, mods: string): void {
    const candidates = this._activeTable.get(keyStr) ?? NO_CANDIDATES;

    // テキストエディタ既定動作: 同じキーのグローバル割当を現在のフォーカスでだけ打ち消し、
    // キーを Monaco にそのまま渡す。行の並び順に関係なく他の行より優先する。
    if (candidates.some(s => s.action === DEFAULT_ACTION)) {
      this._app?.Status.SetLastActionDisplay(`${DEFAULT_ACTION}: 既定動作`);
      return;
    }

    // マッチしたショートカットを実行する。preventDefault/stopPropagation の発火と
    // Allow による継続判定は3フェーズ共通のため、フェーズごとの絞り込み述語だけを渡す。
    const tryExecute = (s: ShortcutEntry): boolean => {
      e.preventDefault();
      e.stopPropagation();
      return this._executeAction(s.action, mods);
    };

    // ① フォーカス固有（TextEditor.で始まるアクションはエディタ内で例外的に実行可能にする）
    for (const s of candidates) {
      const isEditorAction = s.action.startsWith('TextEditor.');
      if (!isFocusSpecific(s) && !isEditorAction) continue;
      if (!tryExecute(s)) return;
    }

    // ② ExMode 関連グローバル（入力系コントロール内でも常に有効）
    // ・exmode 指定ショートカット: ユーザーが明示的にモードに入っているため常に有効
    // ・ExMode 設定アクション (exmode=''): どこからでも ExMode に入れる必要があるため常に有効
    for (const s of candidates) {
      if (isFocusSpecific(s)) continue;
      if (!s.exmode && !this._isExModeAction(s.action)) continue;
      if (!tryExecute(s)) return;
    }

    // ③ 通常グローバル（入力系コントロール内では無効）
    if (!this._shouldHandle(e)) return;

    // グローバル単打鍵（ExMode 関連ショートカットは ② で処理済みなのでスキップ）
    for (const s of candidates) {
      if (isFocusSpecific(s)) continue;
      if (s.exmode || this._isExModeAction(s.action)) continue;
      if (!tryExecute(s)) return;
    }
  }

  private _isExModeAction(action: string): boolean {
    if (!action.includes(':')) return false;
    const target = action.slice(0, action.indexOf(':')).trim();
    return target === 'Application.Status.ExMode';
  }

  private _shouldHandle(e: Event): boolean {
    const target = e.target as HTMLElement | null;
    if (!target) return false;
    if (
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement
    ) return false;
    if (target.getAttribute?.('contenteditable') === 'true') return false;
    return true;
  }

  private _executeAction(action: string, mods: string): boolean {
    const status = this._app?.Status;

    if (TTActions.Has(action)) {
      const res = TTActions.Execute(action, mods);
      if (res instanceof Promise) {
        status?.SetLastActionDisplay(`${action}: [実行中...]`);
        res.then(item => {
          status?.SetLastActionDisplay(`${action}: ${item.Result || '✓'}`);
        }).catch(err => {
          status?.SetLastActionDisplay(`${action}: [エラー] ${err.message}`);
        });
        return false;
      } else {
        status?.SetLastActionDisplay(`${action}: ${res.Result || '✓'}`);
        return res.Allow;
      }
    } else {
      status?.SetLastActionDisplay(`${action}: [未定義]`);
    }

    return false;
  }

  /** アクションを直接実行し、結果をステータスバーに反映する */
  executeActionDirect(action: string, mods: string = ''): boolean {
    return this._executeAction(action, mods);
  }

  // ── コンテンツ管理 ─────────────────────────────────────────────────────

  /** テーブル1セクション分を ShortcutEntry[] に変換する（列名不正なら空配列） */
  private _parseTableRows(section: TableSection): ShortcutEntry[] {
    // 列名のスペース・大文字を正規化してインデックス検索
    const col = (name: string) =>
      section.columns.findIndex(c => c.trim().toLowerCase() === name);

    const focIdx = col('focus');
    const emIdx = col('exmode');
    const panelIdx = col('kfpanel');
    const subpanelIdx = col('kfsubpanel');
    const componentIdx = col('kfuicomp');
    const keyIdx = col('key');
    const actIdx = col('action');
    const dscIdx = col('description');

    const scopeColumns = [panelIdx, subpanelIdx, componentIdx];
    const structured = scopeColumns.some(i => i >= 0);
    if (keyIdx < 0 || actIdx < 0 || (structured && scopeColumns.includes(-1))) return [];

    return section.rows.flatMap(row => {
      const scope = structured ? {
        kfpanel: row[panelIdx]?.trim() || '*',
        kfsubpanel: row[subpanelIdx]?.trim() || '*',
        kfuicomp: row[componentIdx]?.trim() || '*',
      } : legacyShortcutScope(row[focIdx]?.trim() ?? '');
      const rawKey = row[keyIdx]?.trim() ?? '';
      const modePrefix = structured ? /^\[([^\]]+)\]\s*(.+)$/.exec(rawKey) : null;
      const exmode = (modePrefix?.[1] ?? row[emIdx] ?? '').trim().toLowerCase();
      const action = canonicalPanelPrefix(row[actIdx]?.trim() ?? '');
      const description = dscIdx >= 0 ? (row[dscIdx]?.trim() ?? '') : '';
      const keys = parseMultiKey(modePrefix?.[2] ?? rawKey);
      return keys
        .filter(k => k && action)
        .map(key => ({ ...scope, exmode, key, action, description }));
    });
  }

  private _loadFromContent(content: string): void {
    const sections = parseTableContent(content);
    const section = sections[0];
    const tableShortcuts = section ? this._parseTableRows(section) : [];

    // テーブルで定義されていない DEFAULT_SHORTCUTS のエントリを補完する。
    // key が同一のエントリはテーブル側を優先（ユーザーが意図的に上書きした場合を尊重）。
    const tableKeys = new Set(tableShortcuts.map(s => s.key));
    const defaults = DEFAULT_SHORTCUTS.filter(s => !tableKeys.has(s.key));
    this._shortcuts = [...defaults, ...tableShortcuts];

    this._buildKeyIndex();
  }

  /**
   * 現在のショートカット設定へ、指定コンテンツ内のエントリだけを上書きマージする
   * （key が一致する行だけ置換し、それ以外の現在の設定はそのまま維持する）。
   * `_loadFromContent`（起動時ロード／Reset／__tt_shortcuts__ 保存時）が全件差し替えなのに対し、
   * こちらは Vault メモ（ThinktankKeyBinding）からの部分的な上書き専用。
   */
  mergeContent(content: string): void {
    const sections = parseTableContent(content);
    const section = sections[0];
    if (!section) return;

    const incoming = this._parseTableRows(section);
    if (incoming.length === 0) return;

    const incomingKeys = new Set(incoming.map(s => s.key));
    const kept = this._shortcuts.filter(s => !incomingKeys.has(s.key));
    this._shortcuts = [...kept, ...incoming];

    this._buildKeyIndex();
  }
}
