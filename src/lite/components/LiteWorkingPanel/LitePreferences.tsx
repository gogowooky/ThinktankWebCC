import type { LiteSettings } from '../../services/liteSettings';
import type { LiteEditorSettings } from './liteEditorStyles';
import { DEFAULT_LIST_OPTIONS } from '../../services/liteSettings';

export interface Preferences {
  settings: LiteSettings;
  editor: LiteEditorSettings;
  update(patch: Partial<LiteSettings>): void;
}

const options = [
  ['lineNumbers', '行番号'], ['wordWrap', '右端で折り返す'], ['minimap', 'ミニマップ'],
  ['showFullWidthSpace', '全角スペースを表示'], ['unicodeHighlight', '紛らわしい文字を強調'],
  ['bracketPairColorization', '対応する括弧を色分け'],
] as const;

export function EditorOptions({ settings, editor, update }: Preferences) {
  return <div className="lite-settings-body lite-options">
    <label>文字サイズ
      <select value={settings.fontSize} onChange={e => update({ fontSize: Number(e.target.value) })}>
        {Array.from({ length: 19 }, (_, i) => <option key={i} value={10 + i}>{10 + i} px</option>)}
      </select>
    </label>
    {options.map(([key, label]) => <label key={key}>
      <input type="checkbox" checked={editor[key]} onChange={e => update({
        editorOptions: { ...settings.editorOptions, [key]: e.target.checked },
      })} />{label}
    </label>)}
    <button className="lite-link" onClick={() => update({ fontSize: 14, editorOptions: {} })}>表示を初期設定に戻す</button>
  </div>;
}

export function ListOptions({ settings, update }: Preferences) {
  return <div className="lite-settings-body lite-options">
    <label><input type="checkbox" checked={settings.showTabs}
      onChange={e => update({ showTabs: e.target.checked })} />複数の文書をタブで開く</label>
    <label><input type="checkbox" checked={settings.singleClickOpen}
      onChange={e => update({ singleClickOpen: e.target.checked })} />シングルクリックで開く</label>
    <p className="tt-settings-section__desc">オフのときはダブルクリックまたは Enter で開きます。</p>
    <button className="lite-link" onClick={() => update({ listOptions: DEFAULT_LIST_OPTIONS, listWidth: 300 })}>
      一覧の表示を初期設定に戻す
    </button>
  </div>;
}
