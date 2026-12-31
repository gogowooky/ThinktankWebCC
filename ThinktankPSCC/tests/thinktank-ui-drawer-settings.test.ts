import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createMemoryPsccHost } from '../src/app/hostAdapter.ts';
import { PsccController } from '../src/app/psccController.ts';
import { App } from '../src/web/App.tsx';

const __dirname = dirname(fileURLToPath(import.meta.url));
const psccRoot = resolve(__dirname, '..');
const defaultBindingsText = readFileSync(
  resolve(psccRoot, 'docs/DefaultKeyBindings.md'),
  'utf8',
);

describe('Thinktank Settings collapsible sections & ThinkListPanel drawer/icons', () => {
  it('renders Vault, ローカル AI CLI, and 表示 as collapsible sections with ローカル AI CLI before 表示', async () => {
    const host = createMemoryPsccHost({ vaultRoot: '/vault' });
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();
    ctrl.executeExpression('set Application.PanelDisplay.Mode Think');
    ctrl.executeExpression('set ThinktankPanel.Mode.Name Settings');

    const openHtml = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));

    const vaultIdx = openHtml.indexOf('data-settings-section="vault"');
    const cliIdx = openHtml.indexOf('data-settings-section="cli"');
    const displayIdx = openHtml.indexOf('data-settings-section="display"');
    expect(vaultIdx).toBeGreaterThan(-1);
    expect(cliIdx).toBeGreaterThan(vaultIdx);
    expect(displayIdx).toBeGreaterThan(cliIdx);

    // Default open: contents of all three sections are rendered
    expect(openHtml).toContain('Vaultを開く');
    expect(openHtml).toContain('data-cli-row="claude"');
    expect(openHtml).toContain('100%');

    // Collapse Vault, ローカル AI CLI, and 表示
    ctrl.toggleConfigSection('ThinktankConfig', 'vault', true);
    ctrl.toggleConfigSection('ThinktankConfig', 'cli', true);
    ctrl.toggleConfigSection('ThinktankConfig', 'display', true);

    const closedHtml = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    expect(closedHtml).not.toContain('Vaultを開く');
    expect(closedHtml).not.toContain('data-cli-row="claude"');
    expect(closedHtml).not.toContain('100%');
    // Section headers remain rendered with aria-expanded="false"
    expect(closedHtml).toContain('aria-expanded="false"');

    ctrl.dispose();
  });

  it('places the menu drawer toggle button first in ThinkListPanel ribbon and uses 標 / 記 filter labels', async () => {
    const host = createMemoryPsccHost({ vaultRoot: '/vault' });
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();
    ctrl.executeExpression('set Application.PanelDisplay.Mode Think');
    ctrl.executeExpression('set ThinktankPanel.Mode.Name List');

    const html = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));

    // Drawer toggle button is the first button inside Thinktank Think一覧リボン
    const ribbonMatch = html.match(
      /<div class="pscc-menu-ribbon" role="toolbar" aria-label="Thinktank Think一覧リボン">([\s\S]*?)<\/div>/,
    );
    expect(ribbonMatch).not.toBeNull();
    const ribbonHtml = ribbonMatch![1];
    const firstBtnMatch = ribbonHtml.match(/<button[^>]*>/);
    expect(firstBtnMatch?.[0]).toContain('data-list-menu-drawer-toggle="true"');
    expect(firstBtnMatch?.[0]).toContain('aria-expanded="false"');

    // The consolidated drawer items are no longer standalone buttons in the horizontal ribbon
    expect(ribbonHtml).not.toContain('aria-label="新規Thinkを作成"');
    expect(ribbonHtml).not.toContain('aria-label="チェックアイテムからprojectを作成"');
    expect(ribbonHtml).not.toContain('aria-label="表示更新"');
    expect(ribbonHtml).not.toContain('aria-label="表示項目とソート"');
    expect(ribbonHtml).not.toContain('aria-label="フィルター選択"');

    // Title/keyword filter icon is 標 and content filter icon is 記
    expect(html).toContain('<span class="pscc-filter-label" title="タイトル・キーワード絞り込み">標</span>');
    expect(html).toContain('<span class="pscc-filter-label" title="本文全文検索">記</span>');

    // Drawer source contains all consolidated items inside data-list-menu-drawer
    const listSrc = readFileSync(resolve(psccRoot, 'src/web/components/ThinkListPanel.tsx'), 'utf8');
    expect(listSrc).toContain('data-list-menu-drawer="true"');
    expect(listSrc).toContain('<span>新規作成</span>');
    expect(listSrc).toContain('<span>チェックアイテムからprojectを作成</span>');
    expect(listSrc).toContain('<span>表示更新</span>');
    expect(listSrc).toContain('data-drawer-section="filter-select"');
    expect(listSrc).toContain('data-drawer-section="columns-sort"');

    // Seeds Think一覧 ribbon uses an SVG icon (ListX) for the exclude button instead of text "除外"
    ctrl.executeExpression('set SeedsPanel.Mode.Name List');
    const seedsHtml = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    const seedsRibbonMatch = seedsHtml.match(
      /<div class="pscc-menu-ribbon" role="toolbar" aria-label="Seeds Think一覧リボン">([\s\S]*?)<\/div>/,
    );
    expect(seedsRibbonMatch).not.toBeNull();
    const excludeBtnMatch = seedsRibbonMatch![1].match(
      /<button[^>]*aria-label="チェック中のアイテムをBundleから除外"[^>]*>([\s\S]*?)<\/button>/,
    );
    expect(excludeBtnMatch).not.toBeNull();
    expect(excludeBtnMatch![1]).toContain('<svg');
    expect(excludeBtnMatch![1]).not.toContain('除外');

    ctrl.dispose();
  });
});
