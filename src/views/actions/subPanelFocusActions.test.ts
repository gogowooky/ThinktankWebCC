// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import type { TTApplication } from '../TTApplication';
import { TTActions } from '../TTActions';
import { focusSubPanelAfterModeChange, registerSubPanelFocusActions } from './subPanelFocusActions';

const app = { FocusedColumn: 'Thinktank' } as unknown as TTApplication;
registerSubPanelFocusActions(app);

const run = (id: string) => TTActions.Execute(id) as { Result: string; Allow: boolean };
const active = () => document.activeElement as HTMLElement;

function mount(html: string) {
  document.body.innerHTML = html;
}

beforeEach(() => { (app as { FocusedColumn: string }).FocusedColumn = 'Thinktank'; });
afterEach(() => { document.body.innerHTML = ''; vi.useRealTimers(); });

const FILER = `
  <div data-key-panel="Thinktank" data-key-subpanel="Filer">
    <div class="thinktank-area">
      <div class="menu-ribbon"><button class="menu-ribbon__btn" disabled>x</button><button class="menu-ribbon__btn" id="ribbon">m</button></div>
      <input class="unified-filter-text-input" id="filter">
      <div class="tt-search-bar__types"><button id="type">t</button></div>
      <div class="thoughts-list" tabindex="0" id="list"></div>
    </div>
  </div>`;

describe('FocusedPanel.SubPanel:Focus', () => {
  it('Think一覧のサブパネルでは一覧にフォーカスする', () => {
    mount(FILER);
    expect(run('FocusedPanel.SubPanel:Focus').Result).toBe('Thinktank.Filer');
    expect(active().id).toBe('list');
  });

  it('AIChat では発言の入力欄、閉じたパネルでは何もしない', () => {
    mount(`<div data-key-panel="Seeds" data-key-subpanel="AIChat"><div class="seeds-area">
      <div class="ai-chat" tabindex="-1"><textarea class="chat-composer__input" id="say"></textarea></div></div></div>`);
    (app as { FocusedColumn: string }).FocusedColumn = 'Seeds';
    run('FocusedPanel.SubPanel:Focus');
    expect(active().id).toBe('say');

    mount('<div data-key-panel="Seeds" data-key-subpanel="None"></div>');
    expect(run('FocusedPanel.SubPanel:Focus').Result).toBe('[パネルが閉じている]');
  });

  it('モードを切り替えた後、新しいサブパネルにフォーカスが無ければ移す', () => {
    vi.useFakeTimers();
    mount(`<div data-key-panel="Thinktank" data-key-subpanel="Project"><div class="thinktank-area">
      <div class="abstract-view" tabindex="-1"><div class="monaco-editor"><textarea class="inputarea" id="editor"></textarea></div></div></div></div>`);
    focusSubPanelAfterModeChange(app, 'Thinktank');
    vi.advanceTimersByTime(200);
    expect(active().id).toBe('editor');
  });

  it('切り替え後にパネルが自分でフォーカスした部品はそのままにする', () => {
    vi.useFakeTimers();
    mount(FILER);
    document.getElementById('filter')!.focus();
    focusSubPanelAfterModeChange(app, 'Thinktank');
    vi.advanceTimersByTime(200);
    expect(active().id).toBe('filter');
  });
});

describe('FocusedPanel.SubPanel.Component:Next / Prev', () => {
  it('部品を画面の並び順に循環してたどる（ボタン群は押せる先頭のボタン）', () => {
    mount(FILER);
    document.getElementById('list')!.focus();
    run('FocusedPanel.SubPanel.Component:Next');
    expect(active().id).toBe('ribbon');
    run('FocusedPanel.SubPanel.Component:Next');
    expect(active().id).toBe('filter');
    run('FocusedPanel.SubPanel.Component:Next');
    expect(active().id).toBe('type');
    run('FocusedPanel.SubPanel.Component:Prev');
    expect(active().id).toBe('filter');
    expect(run('FocusedPanel.SubPanel.Component:Prev').Result).toBe('Thinktank.Filer（1/4）');
  });
});

describe('FocusedPanel.Config.Section', () => {
  const CONFIG = `
    <div data-key-panel="Thinktank" data-key-subpanel="Config"><div class="thinktank-area">
      <section><div class="tt-settings-section__header" id="h1">表示</div><input id="in1"></section>
      <section><div class="tt-settings-section__header" id="h2">AIモデル</div><input id="in2"></section>
      <details><summary id="h3">詳細</summary></details>
    </div></div>`;

  it('見出しを順に移り、セクションの中にいるときは次のセクションへ移る', () => {
    mount(CONFIG);
    run('FocusedPanel.SubPanel:Focus');
    expect(active().id).toBe('h1');
    expect(run('FocusedPanel.Config.Section:Next').Result).toBe('AIモデル（2/3）');
    expect(active().id).toBe('h2');
    run('FocusedPanel.Config.Section:Next');
    expect(active().id).toBe('h3');
    run('FocusedPanel.Config.Section:Next');
    expect(active().id).toBe('h1');

    document.getElementById('in1')!.focus();
    run('FocusedPanel.Config.Section:Next');
    expect(active().id).toBe('h2');
    document.getElementById('in2')!.focus();
    run('FocusedPanel.Config.Section:Prev');
    expect(active().id).toBe('h2');
    run('FocusedPanel.Config.Section:Prev');
    expect(active().id).toBe('h1');
  });

  it('Toggle は今のセクションの見出しを押す', () => {
    mount(CONFIG);
    const clicked: string[] = [];
    document.querySelectorAll<HTMLElement>('.tt-settings-section__header, summary')
      .forEach(h => h.addEventListener('click', () => clicked.push(h.id)));
    document.getElementById('in2')!.focus();
    run('FocusedPanel.Config.Section:Toggle');
    expect(clicked).toEqual(['h2']);
    expect(active().id).toBe('h2');
  });

  it('セクションの無い画面では次の割り当てに譲る（Allow）', () => {
    mount(`<div data-key-panel="WorkingSetting" data-key-subpanel="PaneConfig"><div class="working-setting-area"><input id="x"></div></div>`);
    document.getElementById('x')!.focus();
    const res = run('FocusedPanel.Config.Section:Next');
    expect(res).toMatchObject({ Result: '[セクションなし]', Allow: true });
  });
});

describe('docs/DefaultShortcut.md', () => {
  const lines = readFileSync('docs/DefaultShortcut.md', 'utf8').split(/\r?\n/);
  const row = (action: string) => lines.findIndex(l => !l.startsWith(';') && l.split(',')[4]?.trim() === action);

  it('ExApp の E / F / Shift+F と、設定画面の N / P / Enter を割り当てる', () => {
    for (const [action, key] of [
      ['FocusedPanel.SubPanel:Focus', '[ExApp] E'],
      ['FocusedPanel.SubPanel.Component:Next', '[ExApp] F'],
      ['FocusedPanel.SubPanel.Component:Prev', '[ExApp] Shift+F'],
      ['FocusedPanel.Config.Section:Next', '[ExApp] N'],
      ['FocusedPanel.Config.Section:Prev', '[ExApp] P'],
      ['FocusedPanel.Config.Section:Toggle', '[ExApp] Enter'],
    ]) {
      expect(lines[row(action)]?.split(',')[3]?.trim()).toBe(key);
    }
    expect(lines[row('FocusedPanel.Config.Section:Next')].split(',')[1].trim()).toBe('*Config');
  });

  it('設定画面の N / P は Working* のペイン移動より前に書く（WorkingSetting で優先する）', () => {
    expect(row('FocusedPanel.Config.Section:Next')).toBeLessThan(row('WorkingPanel.FocusedPane.PaneNumber:Next'));
    expect(row('FocusedPanel.Config.Section:Prev')).toBeLessThan(row('WorkingPanel.FocusedPane.PaneNumber:Prev'));
  });
});
