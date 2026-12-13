// @vitest-environment jsdom
// jsdom を使う理由: TTUIStateManager / TTApplication が services/storage/apiClient を読み込み、
// apiClient がモジュール評価時に `window` を参照するため。
//
// docs/status-action/ の Status 節は default 行が起動時の初期値になり、current・type・candidates 行は書かない。
import { afterEach, beforeEach, expect, it } from 'vitest';
import { STATUS_ACTION_BINDING } from './statusActionBinding';
import { TTApplication } from './TTApplication';
import { TTUIStateManager } from './TTUIStateManager';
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

it('docs/status-action/ の Status 節に type・candidates 行を書かず、どの Status 節にも key 行がある', () => {
  const lines = STATUS_ACTION_BINDING.split(/\r?\n/);
  expect(lines.filter(line => /^\s*(type|candidates)\s*[:：]/i.test(line))).toEqual([]);
  const noKey: string[] = [];
  let heading: string | null = null;
  let hasKey = false;
  for (const line of [...lines, '# end']) {
    if (/^#{1,3} /.test(line.trim())) {
      if (heading && !hasKey) noKey.push(heading);
      heading = line.trim().startsWith('## Status') ? line.trim() : null;
      hasKey = false;
    } else if (/^\s*key\s*[:：]/i.test(line)) {
      hasKey = true;
    }
  }
  expect(noKey).toEqual([]);
});
