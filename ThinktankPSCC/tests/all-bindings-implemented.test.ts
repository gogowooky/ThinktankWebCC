import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  cycleDateBaseFormat,
  findDateAtOffset,
  formatEditDate,
  getJapaneseEra,
  shiftEditDate,
  toggleDateTime,
  toggleDateWeekday,
} from '../src/app/editDateOps.ts';
import {
  detectRichCaretElement,
  parentHeadingLevelAtOffset,
  reparentPastedHeadings,
} from '../src/app/editorTextOps.ts';
import { createMemoryPsccHost } from '../src/app/hostAdapter.ts';
import { PsccController } from '../src/app/psccController.ts';
import { serializeMdRecord } from '../src/vault/mdFormat.ts';
import { App } from '../src/web/App.tsx';

const __dirname = dirname(fileURLToPath(import.meta.url));
const psccRoot = resolve(__dirname, '..');
const defaultBindingsText = readFileSync(resolve(psccRoot, 'docs/DefaultKeyBindings.md'), 'utf8');

function makeMemo(id: string, title: string, body: string): string {
  const now = '2026-12-25T10:00:00.000Z';
  return serializeMdRecord({
    thinkid: id,
    category: 'memo',
    title,
    keywords: 'test',
    createdAt: now,
    updatedAt: now,
    body,
  });
}

describe('All DefaultKeyBindings.md entries are implemented (0 unimplemented)', () => {
  it('reports 100% implemented bindings (154/154) with zero unimplemented actions', async () => {
    const host = createMemoryPsccHost({ vaultRoot: '/vault-all-bindings' });
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();

    const rows = ctrl.listKeyBindingsWithStatus();
    const unimplemented = rows.filter((r) => r.status !== 'implemented');
    expect(unimplemented).toEqual([]);

    const snap = ctrl.getSnapshot();
    expect(snap.bindingsCount).toBeGreaterThanOrEqual(150);
    expect(snap.implementedBindingsCount).toBe(snap.bindingsCount);

    ctrl.dispose();
  });
});

describe('TextEditor.EditDate.* (Alt+T and ExDate mode)', () => {
  it('converts Japanese eras, formats/parses dates, and cycles/toggles formats', () => {
    const d = new Date(2026, 4, 1, 9, 30); // 2026-05-01 09:30 (Fri)
    expect(getJapaneseEra(d)).toEqual({ era: '令和', year: 8 });
    expect(formatEditDate(d, 'DateTag', '')).toBe('[2026-05-01]');
    expect(formatEditDate(d, 'Date', 'W')).toBe('2026/05/01 (金)');
    expect(formatEditDate(d, 'JDate', 'WT')).toBe('2026年05月01日 (金) 09:30');
    expect(formatEditDate(d, 'GDate', 'WT')).toBe('令和08年05月01日 (金) 09時30分');

    expect(cycleDateBaseFormat('JDate', 'next')).toBe('GDate');
    expect(cycleDateBaseFormat('DateTag', 'prev')).toBe('GDate');
    expect(toggleDateWeekday('DateTag', '')).toEqual({ baseFormat: 'Date', suffix: 'W' });
    expect(toggleDateTime('JDate', 'W')).toEqual({ baseFormat: 'JDate', suffix: 'WT' });
    expect(shiftEditDate(d, 'day', 1).getDate()).toBe(2);

    const line = '予定: 令和08年05月01日 (金) です';
    const found = findDateAtOffset(line, 6);
    expect(found).not.toBeNull();
    expect(found!.key).toBe('GDate');
    expect(found!.hasWeek).toBe(true);
    expect(found!.date.getFullYear()).toBe(2026);
  });

  it('inserts a date with Alt+T, steps/cycles/toggles in ExDate, resets with Q, and exits on Alt keyup', async () => {
    const host = createMemoryPsccHost({
      vaultRoot: '/vault-exdate',
      initialFiles: {
        '2026-12-25-100000': makeMemo('2026-12-25-100000', '日付テスト', '予定: 2026/05/01 です\n新規: '),
      },
    });
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();
    await ctrl.openThinkInPane('Pane1', '2026-12-25-100000');
    ctrl.focusPaneById('Pane1');

    // Place caret on existing date `2026/05/01` (offset 4)
    ctrl.setPaneSelection('Pane1', 4, 4);

    // Alt+T enters ExDate on existing date without duplicating
    const enterRes = ctrl.handleKeyInput({ key: 't', code: 'KeyT', altKey: true });
    expect(enterRes.handled).toBe(true);
    expect(enterRes.unimplemented).toBe(false);
    expect(ctrl.getSnapshot().exMode).toBe('ExDate');
    expect(ctrl.getSnapshot().exModeModKey).toBe('alt');

    // Hold Alt + D -> +1 day (2026/05/02)
    ctrl.handleKeyInput({ key: 'd', code: 'KeyD', altKey: true });
    expect(ctrl.getSnapshot().focusedPane?.doc?.body).toContain('2026/05/02');

    // Hold Alt + M -> +1 month (2026/06/02)
    ctrl.handleKeyInput({ key: 'm', code: 'KeyM', altKey: true });
    expect(ctrl.getSnapshot().focusedPane?.doc?.body).toContain('2026/06/02');

    // Hold Alt + Y -> +1 year (2027/06/02)
    ctrl.handleKeyInput({ key: 'y', code: 'KeyY', altKey: true });
    expect(ctrl.getSnapshot().focusedPane?.doc?.body).toContain('2027/06/02');

    // Hold Alt + 7 -> +1 week (2027/06/09)
    ctrl.handleKeyInput({ key: '7', code: 'Digit7', altKey: true });
    expect(ctrl.getSnapshot().focusedPane?.doc?.body).toContain('2027/06/09');

    // Hold Alt + W -> toggle weekday
    ctrl.handleKeyInput({ key: 'w', code: 'KeyW', altKey: true });
    expect(ctrl.getSnapshot().focusedPane?.doc?.body).toContain('2027/06/09 (水)');

    // Hold Alt + T -> cycle format Date -> JDate
    ctrl.handleKeyInput({ key: 't', code: 'KeyT', altKey: true });
    expect(ctrl.getSnapshot().focusedPane?.doc?.body).toContain('2027年06月09日 (水)');

    // Hold Alt + Q -> Reset to original `2026/05/01` and exit ExDate
    ctrl.handleKeyInput({ key: 'q', code: 'KeyQ', altKey: true });
    expect(ctrl.getSnapshot().focusedPane?.doc?.body).toContain('予定: 2026/05/01 です');
    expect(ctrl.getSnapshot().exMode).toBe('None');

    // Move to end of doc (`新規: `) and press Alt+T to insert fresh JDateW, then release Alt
    const endOff = ctrl.getSnapshot().focusedPane!.doc!.body.length;
    ctrl.setPaneSelection('Pane1', endOff, endOff);
    ctrl.handleKeyInput({ key: 't', code: 'KeyT', altKey: true });
    expect(ctrl.getSnapshot().exMode).toBe('ExDate');
    expect(ctrl.getSnapshot().focusedPane?.doc?.body).toMatch(/新規: \d{4}年\d{2}月\d{2}日 \([日月火水木金土]\)/);

    ctrl.handleKeyUp({ key: 'Alt', altKey: false });
    expect(ctrl.getSnapshot().exMode).toBe('None');

    ctrl.dispose();
  });
});

describe('TextEditor.EditText.Paste (format=markdown)', () => {
  it('reparents pasted ATX headings under the caret parent heading level while skipping code fences', () => {
    const doc = '# Top\n\n## Section\nBody line\n';
    const level = parentHeadingLevelAtOffset(doc, doc.length);
    expect(level).toBe(2);

    const clip = '# Child\n## Grandchild\n```md\n# Not a heading\n```\n';
    const reparented = reparentPastedHeadings(clip, level);
    expect(reparented).toBe('### Child\n#### Grandchild\n```md\n# Not a heading\n```\n');
  });

  it('pastes Markdown with reparented headings into the focused editor pane via Shift+Ctrl+V / action', async () => {
    const host = createMemoryPsccHost({
      vaultRoot: '/vault-paste',
      initialFiles: {
        '2026-12-25-100000': makeMemo('2026-12-25-100000', '貼付テスト', '# Root\n\n## Sub\n'),
      },
    });
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();
    await ctrl.openThinkInPane('Pane1', '2026-12-25-100000');
    ctrl.focusPaneById('Pane1');
    const endOff = ctrl.getSnapshot().focusedPane!.doc!.body.length;
    ctrl.setPaneSelection('Pane1', endOff, endOff);

    ctrl.pasteTextIntoFocusedEditor('# Pasted\n## Nested\n', 'markdown');
    expect(ctrl.getSnapshot().focusedPane?.doc?.body).toBe('# Root\n\n## Sub\n### Pasted\n#### Nested\n');

    ctrl.dispose();
  });
});

describe('TextEditor.Cursor.Act & FocusedPanel.List (list=aichat)', () => {
  it('opens Cursor Action / Tag Insert menu, supports toTag/deTag/wrap, and renders overlay cleanly', async () => {
    const host = createMemoryPsccHost({
      vaultRoot: '/vault-cursor-menu',
      initialFiles: {
        '2026-12-25-100000': makeMemo(
          '2026-12-25-100000',
          'メニューテスト',
          '参考: https://example.com/doc\n検索: [Google:TypeScript]\n選択単語\n',
        ),
      },
    });
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();
    await ctrl.openThinkInPane('Pane1', '2026-12-25-100000');
    ctrl.focusPaneById('Pane1');

    const body0 = ctrl.getSnapshot().focusedPane!.doc!.body;
    const urlIdx = body0.indexOf('https://example.com');
    expect(detectRichCaretElement(body0, urlIdx + 5).kind).toBe('url');

    // Open menu on URL via Shift+Alt+Enter
    ctrl.setPaneSelection('Pane1', urlIdx + 5, urlIdx + 5);
    const keyRes = ctrl.handleKeyInput({ key: 'Enter', altKey: true, shiftKey: true });
    expect(keyRes.handled).toBe(true);
    expect(keyRes.unimplemented).toBe(false);
    expect(ctrl.getSnapshot().cursorMenu?.mode).toBe('element');

    const menuHtml = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    expect(menuHtml).toContain('data-cursor-menu="true"');
    expect(menuHtml).toContain('タグ化する');

    // Press shortcut 'T' to create a canonical links Think and replace URL with [link:<thinkid>] example.com
    ctrl.handleKeyInput({ key: 't' });
    expect(ctrl.getSnapshot().cursorMenu).toBeNull();
    await new Promise((r) => setTimeout(r, 30));
    const afterUrlToTag = ctrl.getSnapshot().focusedPane?.doc?.body ?? '';
    expect(afterUrlToTag).toMatch(/\[link:\d{4}-\d{2}-\d{2}-\d{6}(?:-\d+)?\] example\.com/);

    // De-tag [Google:TypeScript] -> TypeScript
    const body1 = ctrl.getSnapshot().focusedPane!.doc!.body;
    const tagIdx = body1.indexOf('[Google:TypeScript]');
    ctrl.setPaneSelection('Pane1', tagIdx + 3, tagIdx + 3);
    ctrl.executeExpression('TextEditor.Cursor.Act kind=tag verb=deTag');
    expect(ctrl.getSnapshot().focusedPane?.doc?.body).toContain('検索: TypeScript');

    // Select '選択単語' and wrap with [Google:選択単語] via Tag Insert menu
    const body2 = ctrl.getSnapshot().focusedPane!.doc!.body;
    const selStart = body2.indexOf('選択単語');
    ctrl.setPaneSelection('Pane1', selStart, selStart + 4);
    ctrl.executeExpression('TextEditor.Cursor.Act kind=menu verb=menu');
    expect(ctrl.getSnapshot().cursorMenu?.mode).toBe('insertTag');
    ctrl.runCursorMenuOption('tag:Google');
    expect(ctrl.getSnapshot().focusedPane?.doc?.body).toContain('[Google:選択単語]');

    ctrl.dispose();
  });

  it('navigates and activates AIChat messages via FocusedPanel.List.Move/Act list=aichat', async () => {
    const host = createMemoryPsccHost({ vaultRoot: '/vault-aichat-list' });
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();

    ctrl.executeExpression('set Application.PanelDisplay.Mode Think');
    ctrl.executeExpression('set HarvestPanel.Mode.Name Aichat');
    ctrl.setFocus({ panel: 'Harvest', subPanel: 'AIChat', uiComponent: 'AIChatTextBox' });

    await ctrl.sendAiChatMessage('Harvest', 'リスト移動テスト');
    await new Promise((r) => setTimeout(r, 150));

    expect(ctrl.getSnapshot().aiChats.Harvest.messages.length).toBeGreaterThanOrEqual(2);

    const m1 = ctrl.executeExpression('FocusedPanel.List.Move list=aichat dir=next');
    expect(m1.ok).toBe(true);
    expect(ctrl.getSnapshot().aiChats.Harvest.selectedIndex).toBe(0);

    ctrl.executeExpression('FocusedPanel.List.Move list=aichat dir=next');
    expect(ctrl.getSnapshot().aiChats.Harvest.selectedIndex).toBe(1);

    ctrl.executeExpression('FocusedPanel.List.Move list=aichat dir=prev');
    expect(ctrl.getSnapshot().aiChats.Harvest.selectedIndex).toBe(0);

    const actRes = ctrl.executeExpression('FocusedPanel.List.Act list=aichat action=open');
    expect(actRes.ok).toBe(true);
    expect(ctrl.getSnapshot().lastCopiedTag).toBe('リスト移動テスト');

    ctrl.dispose();
  });
});
