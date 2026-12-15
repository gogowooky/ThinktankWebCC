import { beforeAll, describe, expect, it } from 'vitest';
import { installLiteEditorActions } from './liteEditorActions';
import { loadLiteShortcuts, mergeExModeKey } from './liteKeyBindings';
import { DEFAULT_ACTION } from '../../views/TTShortcutManager';

beforeAll(() => {
  installLiteEditorActions({
    openText: () => {}, openThink: () => {}, back: () => {}, forward: () => {}, toggleEditorOption: () => {},
    setExMode: () => {}, clearExMode: () => {},
    highlighter: () => ({ text: '', matchCase: false, isRegex: false, matchWidth: false }),
    updateHighlighter: () => {}, focusHighlighter: () => {},
    linkTagForSource: async () => '[link:2026-01-01-000000]', loadLinkFile: async () => null,
  });
});

const actionOf = (key: string, exmode = '', memo?: string) =>
  loadLiteShortcuts(memo).filter((s) => s.key === key && s.exmode === exmode).map((s) => s.action);

describe('loadLiteShortcuts', () => {
  it('本体の表（docs/DefaultShortcut.md）の TextEditor の行を、本体と同じアクションで使う', () => {
    expect(actionOf('ctrl+n')).toEqual(['TextEditor.CurrentEditor.CursorPos:NextLine']);
    expect(actionOf('alt+arrowleft')).toContain('TextEditor.CurrentFolding.Heading:CloseStepwise');
    expect(actionOf('ctrl+/')).toEqual(['TextEditor.Bullet.NextStyle']);
    expect(actionOf('alt+t')).toEqual(['TextEditor.EditDate.InsertExDate']);
    expect(actionOf('y', 'exdate')).toEqual(['TextEditor.EditDate.IncYear']);
    expect(actionOf('l', 'exopt')).toEqual(['TextEditor.LineNumbers.IsVisible:Toggle']);
    expect(actionOf('alt+enter')).toEqual(['TextEditor.CurrentEditor.DoOnCaretPos']);
    expect(actionOf('alt+backspace')).toEqual(['WorkingPanel.FocusedPane.FileHistory:Prev']);
  });

  it('「エディタ既定の動作」の行は残し、Monaco にそのまま渡せるようにする', () => {
    expect(actionOf('ctrl+v')).toEqual([DEFAULT_ACTION]);
  });

  it('タグのメニュー・右クリック・D&D・Highlighter の行も、本体と同じアクションで使う', () => {
    expect(actionOf('alt+shift+enter')).toEqual(['TextEditor.CurrentEditor.DoOnCursorPos:Menu']);
    expect(actionOf('right1')).toEqual(['TextEditor.CurrentEditor.DoOnCursorPos']);
    expect(actionOf('left2')).toEqual(['TextEditor.CurrentEditor.DoOnCursorPos:Menu']);
    expect(actionOf('localfiledrag')).toEqual(['TextEditor.CurrentEditor.DDInsert:Menu']);
    expect(actionOf('alt+localfiledrag')).toEqual(['TextEditor.CurrentEditor.DDInsert:Tag']);
    expect(actionOf('alt+x')).toEqual(['ToolBar.HighlighterMode.Text:Focus']);
    expect(actionOf('alt+h')).toEqual(['ToolBar.HighlighterMode.Text:AddSelected']);
    expect(actionOf('alt+s')).toEqual(['TextEditor.CurrentEditor.CursorPos:NextHighlighter']);
  });

  it('簡易版に無い機能（パネル切替・キーワード検索欄）の行は使わない', () => {
    expect(actionOf('alt+a')).toEqual([]);
    expect(actionOf('alt+f')).toEqual([]);
  });

  it('ThinktankKeyBinding メモの行で、同じキーの割り当てを上書きする', () => {
    const memo = 'ThinktankKeyBinding\n> kfpanel,kfsubpanel,kfuicomp,key,action,description\n*,*,TextEditor,Ctrl+N,TextEditor.CurrentEditor.CursorPos:PrevLine,上書き';
    expect(actionOf('ctrl+n', '', memo)).toEqual(['TextEditor.CurrentEditor.CursorPos:PrevLine']);
    expect(actionOf('ctrl+p', '', memo)).toEqual(['TextEditor.CurrentEditor.CursorPos:PrevLine']);
    // 読み直すと既定に戻る（前のメモを持ち越さない）
    expect(actionOf('ctrl+n')).toEqual(['TextEditor.CurrentEditor.CursorPos:NextLine']);
  });
});

describe('mergeExModeKey', () => {
  it('ExMode に入ったときの修飾キーを、本体と同じ順で足す', () => {
    expect(mergeExModeKey('y', 'alt')).toBe('alt+y');
    expect(mergeExModeKey('shift+y', 'alt')).toBe('alt+shift+y');
    expect(mergeExModeKey('y', '-')).toBe('y');
  });
});
