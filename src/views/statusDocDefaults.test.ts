// @vitest-environment jsdom
// jsdom を使う理由: TTUIStateManager / TTApplication が services/storage/apiClient を読み込み、
// apiClient がモジュール評価時に `window` を参照するため。
//
// docs/status-action/ の Status 節は default 行が起動時の初期値になり、StatusID は見出しの最後の語で、current・key・type・candidates 行は書かない。
import { afterEach, beforeEach, expect, it } from 'vitest';
import { STATUS_ACTION_BINDING } from './statusActionBinding';
import { TTApplication } from './TTApplication';
import { parseMarkdownStatus, TTUIStateManager } from './TTUIStateManager';
import type { TTVault } from '../models/TTVault';

beforeEach(() => { localStorage.clear(); TTApplication.resetInstance(); });
afterEach(() => { TTApplication.resetInstance(); localStorage.clear(); });

it('docs/status-action/ に current 行を書かない', () => {
  expect(STATUS_ACTION_BINDING.split(/\r?\n/).filter(line => /^\s*current\s*[:：]/i.test(line))).toEqual([]);
});

it('保存済みの値が無いときは docs の default 行の値で起動する', async () => {
  const manager = TTUIStateManager.instance;
  manager.init(TTApplication.Instance);
  await manager.ensureThinkExists({} as TTVault);
  // docs の default は Seeds（コード側の既定値は Thinktank）
  expect(manager.getProperty('Application.FocusedPanel.Name')).toBe('Seeds');
  expect(manager.getProperty('SeedsPanel.Area.IsOpen')).toBe('false');
});

it('保存済みの値があればそちらを優先する', async () => {
  localStorage.setItem('tt-ui-state-v4', 'UI Settings\n\n> description,key,current,default,type,candidates\n,SeedsPanel.Area.IsOpen,true,true,boolean,^(true|false)$');
  const manager = TTUIStateManager.instance;
  manager.init(TTApplication.Instance);
  await manager.ensureThinkExists({} as TTVault);
  expect(manager.getProperty('SeedsPanel.Area.IsOpen')).toBe('true');
});

it('docs/status-action/ の Status 節に key・type・candidates 行を書かない', () => {
  expect(STATUS_ACTION_BINDING.split(/\r?\n/).filter(line => /^\s*(key|type|candidates)\s*[:：]/i.test(line))).toEqual([]);
});

it('Status 節の見出しの最後の語を StatusID として読む', () => {
  const section = parseMarkdownStatus('# 領域\n## Status 完了：　261213　SeedsPanel.Area.IsOpen\ndescription:    上部パネル表示\ndefault:        false\n## Action：　261213　SeedsPanel.Area.IsOpen:Toggle\ndescription:    切り替える\n');
  expect(section.rows).toEqual([['上部パネル表示', 'SeedsPanel.Area.IsOpen', '', 'false', '', '']]);
});
