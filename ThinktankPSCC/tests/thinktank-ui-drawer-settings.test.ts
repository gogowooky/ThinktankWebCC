import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createMemoryPsccHost } from '../src/app/hostAdapter.ts';
import { extractHtmlFromThinkBody } from '../src/app/htmlSanitizer.ts';
import {
  buildToolSkillMarkdown,
  extractLinkMemoSnippet,
  parseChatBody,
  parseTableBody,
} from '../src/app/paneModes.ts';
import { PsccController } from '../src/app/psccController.ts';
import { matchesKeyBindingSearch } from '../src/app/thinkListUtils.ts';
import { parseMdRecord, serializeMdRecord } from '../src/vault/mdFormat.ts';
import { App } from '../src/web/App.tsx';
import { KeyBindingsDrawer, StatusesDrawer, StatusMonitorBar } from '../src/web/components/ToolBarDrawers.tsx';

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
    expect(openHtml).toContain('<span>パネル表示</span>');
    expect(openHtml).toContain('パネル構成');
    expect(openHtml).toContain('文字サイズ');
    expect(openHtml).toContain('パネル色');
    expect(openHtml).toContain('aria-label="パネル色セット"');
    expect(openHtml).toContain('>Default<');
    expect(openHtml).toContain('>Ocean<');
    expect(openHtml).toContain('>Forest<');
    expect(openHtml).toContain('>Warm<');
    expect(openHtml).toContain('>User<');
    expect(openHtml).toContain('aria-label="パネル色見本"');
    expect(openHtml).toContain('data-swatch-tip="Thinktank"');
    expect(openHtml).toContain('data-swatch-editable="false"');
    expect(openHtml).toContain('100%');

    // Non-User preset is read-only
    expect(ctrl.updateUserPanelColor('Thinktank.Theme', '#123456')).toBe(false);
    // Switching to User allows editing and preserves custom color across preset switches
    ctrl.selectPanelColorPreset('user');
    const userHtml = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    expect(userHtml).toContain('data-swatch-editable="true"');
    expect(ctrl.updateUserPanelColor('Thinktank.Theme', '#123456')).toBe(true);
    ctrl.selectPanelColorPreset('ocean');
    expect(ctrl.updateUserPanelColor('Thinktank.Theme', '#654321')).toBe(false);
    ctrl.selectPanelColorPreset('user');
    expect((ctrl.store.get('Thinktank.Theme') as { foreground?: { hex?: string } }).foreground?.hex).toBe('#123456');

    // Shift+toggle (all: true) collapses all sections in ThinktankConfig at once, then opens all
    ctrl.toggleConfigSection('ThinktankConfig', 'vault', true, { all: true });
    const allClosedHtml = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    expect(allClosedHtml).not.toContain('Vaultを開く');
    expect(allClosedHtml).not.toContain('data-cli-row="claude"');
    expect(allClosedHtml).not.toContain('100%');
    expect(allClosedHtml).toContain('aria-expanded="false"');

    ctrl.toggleConfigSection('ThinktankConfig', 'vault', true, { all: true });
    const allReopenedHtml = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    expect(allReopenedHtml).toContain('Vaultを開く');
    expect(allReopenedHtml).toContain('data-cli-row="claude"');
    expect(allReopenedHtml).toContain('100%');

    // Collapse Vault, ローカル AI CLI, and 表示 individually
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
    expect(html).toContain('<span class="pscc-filter-label" data-tip="タイトル・キーワード絞り込み">標</span>');
    expect(html).toContain('<span class="pscc-filter-label" data-tip="本文全文検索">記</span>');

    // Drawer source contains all consolidated items inside data-list-menu-drawer
    const listSrc = readFileSync(resolve(psccRoot, 'src/web/components/ThinkListPanel.tsx'), 'utf8');
    expect(listSrc).toContain('data-list-menu-drawer="true"');
    expect(listSrc).not.toContain('<span>新規作成</span>');
    expect(listSrc).not.toContain('チェックアイテムで新規project作成');
    expect(listSrc).not.toContain('<span>表示更新</span>');
    expect(listSrc).toContain('data-drawer-section="filter-select"');
    expect(listSrc).toContain('data-drawer-section="columns-sort"');
    expect(listSrc).toContain(".filter(({ col }) => col.field !== 'Bundle')");
    expect(listSrc).toContain('`${panel}>Think一覧 各種設定`');
    expect(listSrc).toContain('className="pscc-btn mini"');
    expect(listSrc).toContain('className="pscc-list-drawer-icon-btn"');
    expect(listSrc).toContain('data-tip="Projectの選択を解除"');
    expect(listSrc).toContain('aria-label="リセット"');
    // Drawer toggle button has tooltip "各種設定" and uses monitor-cog SVG
    expect(ribbonHtml).toContain('data-tip="各種設定"');
    expect(ribbonHtml).toContain('aria-label="各種設定"');
    expect(ribbonHtml).toContain('<circle cx="18" cy="6" r="3"');

    // Seeds Think一覧 ribbon uses an SVG icon (ListX) for the exclude button instead of text "除外"
    ctrl.executeExpression('set SeedsPanel.Mode.Name List');
    const seedsHtml = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    const seedsRibbonMatch = seedsHtml.match(
      /<div class="pscc-menu-ribbon" role="toolbar" aria-label="Seeds Think一覧リボン">([\s\S]*?)<\/div>/,
    );
    expect(seedsRibbonMatch).not.toBeNull();
    const excludeBtnMatch = seedsRibbonMatch![1].match(
      /<button[^>]*aria-label="チェック中のアイテムをProjectから除外"[^>]*>([\s\S]*?)<\/button>/,
    );
    expect(excludeBtnMatch).not.toBeNull();
    expect(excludeBtnMatch![1]).toContain('<svg');
    expect(excludeBtnMatch![1]).not.toContain('除外');

    // Both Thinktank and Seeds Think一覧 ribbons include both exclude and delete buttons
    expect(ribbonHtml).toContain('aria-label="チェック中のアイテムをProjectから除外"');
    expect(ribbonHtml).toContain('aria-label="チェック中のアイテムを削除"');
    expect(seedsRibbonMatch![1]).toContain('aria-label="チェック中のアイテムをProjectから除外"');
    expect(seedsRibbonMatch![1]).toContain('aria-label="チェック中のアイテムを削除"');

    // パネル幅プリセット切替 button is omitted from Think一覧 ribbon
    expect(ribbonHtml).not.toContain('aria-label="パネル幅プリセット切替"');
    expect(seedsRibbonMatch![1]).not.toContain('aria-label="パネル幅プリセット切替"');

    // Active Project banner is omitted from Think一覧; project selector & reset button live in the drawer
    expect(html).not.toContain('pscc-project-banner');
    expect(listSrc).toContain('data-drawer-section="project"');
    expect(listSrc).toContain('aria-label="リセット"');
    expect(listSrc).toContain('aria-label={`${panel} プロジェクト選択`}');

    // Keybinding drawer search supports comma-separated AND and leading '-' NOT
    expect(matchesKeyBindingSearch('Alt+A\nWorkingPanel.Pane.Add\nペインを追加\nimplemented', 'pane, add')).toBe(true);
    expect(matchesKeyBindingSearch('Alt+A\nWorkingPanel.Pane.Add\nペインを追加\nimplemented', 'pane, close')).toBe(false);
    expect(matchesKeyBindingSearch('Alt+A\nWorkingPanel.Pane.Add\nペインを追加\nimplemented', 'pane, -close')).toBe(true);
    expect(matchesKeyBindingSearch('Alt+A\nWorkingPanel.Pane.Close\nペインを閉じる\nimplemented', 'pane, -close')).toBe(false);
    expect(matchesKeyBindingSearch('Alt+A\nWorkingPanel.Pane.Close\nペインを閉じる\nimplemented', '-unimplemented')).toBe(true);

    // Menu drawer is anchored to panel-right (fixed) so it does not overlap its own panel
    expect(listSrc).toContain('data-drawer-anchor="panel-right"');

    // Project sub-panel ribbon omits "root" and renders SVG icons for create/clear/save
    await ctrl.createProject('Thinktank', { title: 'テストPJ' });
    ctrl.executeExpression('set ThinktankPanel.Mode.Name Project');
    const projHtml = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    const projRibbonMatch = projHtml.match(
      /<div class="pscc-menu-ribbon" role="toolbar" aria-label="Thinktank プロジェクトリボン">([\s\S]*?)<\/div>/,
    );
    expect(projRibbonMatch).not.toBeNull();
    const projRibbon = projRibbonMatch![1];
    expect(projRibbon).not.toContain('>root<');
    expect(projRibbon).not.toContain('＋新規');
    expect(projRibbon).not.toContain('>クリア<');
    expect(projRibbon).not.toContain('>保存');
    for (const label of ['新規作成', '選択解除', 'テキストエディタ', '設定値']) {
      const m = projRibbon.match(new RegExp(`<button[^>]*aria-label="${label}"[^>]*>([\\s\\S]*?)<\\/button>`));
      expect(m).not.toBeNull();
      expect(m![1]).toContain('<svg');
    }
    expect(projRibbon).toContain('data-tip="新規作成"');
    expect(projRibbon).toContain('data-tip="選択解除"');
    expect(projRibbon).toContain('data-tip="テキストエディタ（Shift+クリック: Metadata付き）"');
    expect(projRibbon).toContain('data-tip="設定値"');
    // Divider and Save button are omitted from Project ribbon; top title textbox is omitted from Project editor
    expect(projRibbon).not.toContain('class="pscc-ribbon-sep"');
    expect(projRibbon).not.toContain('aria-label="保存"');
    expect(projHtml).not.toContain('pscc-project-title-input');
    // Shift+Texteditor on Project enables metadata-included mode
    expect(ctrl.toggleProjectMetadataMode('Thinktank')).toBe(true);
    expect(ctrl.getSnapshot().projectEditors.Thinktank.showMetadata).toBe(true);
    expect(ctrl.getSnapshot().projectEditors.Thinktank.rawMetadataText).toContain('schema_version: 1');
    const projMetaHtml = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    expect(projMetaHtml).toContain('data-metadata-mode="true"');
    ctrl.setProjectMetadataMode('Thinktank', false);

    // Ctrl+Shift+toggle executes step-open (FocusedPanel.Area.StepOpen) on the target panel
    const beforeWidth = ctrl.getSnapshot().panels.Thinktank.userWidth;
    ctrl.stepOpenPanelArea('Thinktank');
    expect(ctrl.getSnapshot().panels.Thinktank.userWidth).toBeGreaterThan(beforeWidth);

    // Pane title uses text character badge (M / Pj / Ai / ...) matching Think一覧 type filter
    expect(projHtml).toContain('data-pane-type-badge="memo"');
    expect(projHtml).toMatch(/<span[^>]*data-pane-type-badge="memo"[^>]*>M<\/span>/);

    // Shift+type button inverts all other content types while keeping the clicked type unchanged
    ctrl.setAllListContentTypes('Thinktank', true);
    ctrl.invertOtherListContentTypes('Thinktank', 'memo');
    expect(ctrl.getSnapshot().panelLists.Thinktank.contentTypes).toEqual(['memo']);
    ctrl.invertOtherListContentTypes('Thinktank', 'memo');
    expect(ctrl.getSnapshot().panelLists.Thinktank.contentTypes.length).toBeGreaterThan(1);
    expect(ctrl.getSnapshot().panelLists.Thinktank.contentTypes).toContain('memo');

    ctrl.dispose();
  });

  it('starts with no root project selected (Thinktank shows vault name & all thinks; Seeds/Harvest show empty), and restores unselected state on clear', async () => {
    const host = createMemoryPsccHost();
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();
    await ctrl.openVault('D:\\Work\\MyVault');
    ctrl.executeExpression('set Application.PanelDisplay.Mode Think');

    const vtabLabelOf = (html: string, panelId: string): string | null => {
      const m = html.match(
        new RegExp(`data-vtab-panel="${panelId}"[\\s\\S]*?<div class="pscc-vtab-spacer"></div>([\\s\\S]*?)</div>`),
      );
      if (!m) return null;
      const labelMatch = m[1].match(/<span class="pscc-vtab-label">([^<]*)<\/span>/);
      return labelMatch ? labelMatch[1] : null;
    };

    // By default on openVault, no root project is created or selected
    const snapDefault = ctrl.getSnapshot();
    expect(snapDefault.panelLists.Thinktank.projectId).toBe('none');
    expect(snapDefault.panelLists.Thinktank.projectDoc).toBeNull();
    expect(snapDefault.panelLists.Seeds.projectId).toBe('none');
    expect(snapDefault.panelLists.Seeds.projectDoc).toBeNull();
    expect(snapDefault.panelLists.Thinktank.population.length).toBe(snapDefault.thinks.length);
    expect(snapDefault.panelLists.Seeds.population).toEqual([]);
    const htmlDefault = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    expect(vtabLabelOf(htmlDefault, 'thinktank')).toBe('MyVault');
    expect(vtabLabelOf(htmlDefault, 'seeds')).toBeNull();
    expect(vtabLabelOf(htmlDefault, 'harvest')).toBeNull();

    // Create and load distinct projects on Thinktank and Seeds
    const ttProjId = await ctrl.createProject('Thinktank');
    expect(ttProjId).toBeTruthy();
    ctrl.editProjectDoc('Thinktank', { title: 'Think用プロジェクト' });
    await ctrl.saveProjectDoc('Thinktank');

    const seedsProjId = await ctrl.createProject('Seeds');
    expect(seedsProjId).toBeTruthy();
    ctrl.editProjectDoc('Seeds', { title: 'Seeds用プロジェクト' });
    await ctrl.saveProjectDoc('Seeds');

    const htmlSet = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    expect(vtabLabelOf(htmlSet, 'thinktank')).toBe('Think用プロジェクト');
    expect(vtabLabelOf(htmlSet, 'seeds')).toBe('Seeds用プロジェクト');
    expect(vtabLabelOf(htmlSet, 'harvest')).toBe('Seeds用プロジェクト');

    // Clear projects: both Thinktank and Seeds return to unselected ('none')
    await ctrl.loadProject('Thinktank', null);
    await ctrl.loadProject('Seeds', null);

    expect(ctrl.getSnapshot().panelLists.Thinktank.projectId).toBe('none');
    expect(ctrl.getSnapshot().panelLists.Thinktank.projectDoc).toBeNull();
    expect(ctrl.getSnapshot().panelLists.Seeds.projectId).toBe('none');
    expect(ctrl.getSnapshot().panelLists.Seeds.projectDoc).toBeNull();
    const htmlCleared = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    expect(vtabLabelOf(htmlCleared, 'thinktank')).toBe('MyVault');
    expect(vtabLabelOf(htmlCleared, 'seeds')).toBeNull();
    expect(vtabLabelOf(htmlCleared, 'harvest')).toBeNull();

    ctrl.dispose();
  });

  it('treats any project titled "Thinktank" as a normal project without special root all-target behavior', async () => {
    const host = createMemoryPsccHost();
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();

    const firstId = ctrl.getSnapshot().thinks[0].thinkid;
    const proj = await ctrl.createProject('Thinktank', { title: 'Thinktank' });
    expect(proj?.title).toBe('Thinktank');

    // Case 1: # 対象 is empty -> population is empty (no root special-case)
    ctrl.editProjectDoc('Thinktank', {
      body: 'Thinktank\n==============================\n# 対象\n',
    });
    await ctrl.saveProjectDoc('Thinktank');
    expect(ctrl.getSnapshot().panelLists.Thinktank.population).toEqual([]);

    // Case 2: # 対象 lists only a single file -> population contains only that file
    ctrl.editProjectDoc('Thinktank', {
      body: `Thinktank\n==============================\n# 対象\n[memo:${firstId}]\n`,
    });
    await ctrl.saveProjectDoc('Thinktank');
    expect(ctrl.getSnapshot().panelLists.Thinktank.population.map((t) => t.thinkid)).toEqual([firstId]);

    ctrl.dispose();
  });

  it('separates CreatedAt (yyyy-MM-dd) and ID (yyyy-MM-dd-hhmmss) columns and renders first visible column on row 1, rest on row 2', async () => {
    const host = createMemoryPsccHost();
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();
    ctrl.executeExpression('set ThinktankPanel.Mode.Name List');

    // Columns list has separate CreatedAt ("作成日"), ID ("ID"), UpdatedAt ("更新日"), UpdatedID ("更新日ID")
    const cols = ctrl.getSnapshot().panelLists.Thinktank.columns;
    expect(cols.find((c) => c.field === 'ID')?.label).toBe('ID(作成日)');
    expect(cols.find((c) => c.field === 'UpdatedAt')?.label).toBe('更新日');
    expect(cols.some((c) => (c.field as string) === 'CreatedAt')).toBe(false);
    expect(cols.some((c) => (c.field as string) === 'UpdatedID')).toBe(false);

    // Put ID(作成日) first, Name second, UpdatedAt third
    ctrl.setListColumns('Thinktank', [
      { field: 'ID', label: 'ID(作成日)', visible: true },
      { field: 'Name', label: 'タイトル', visible: true },
      { field: 'UpdatedAt', label: '更新日', visible: true },
      { field: 'ContentType', label: '種別', visible: false },
      { field: 'Keywords', label: 'キーワード', visible: false },
      { field: 'RelatedIDs', label: '関連ID', visible: false },
      { field: 'Bundle', label: 'Project', visible: false },
    ]);

    ctrl.setListSort('Thinktank', 'ID', 'asc');
    const html = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    const firstItem = ctrl.getSnapshot().panelLists.Thinktank.filteredThinks[0];
    expect(html).toContain(`<div class="pscc-list-title">${firstItem.thinkid}</div>`);
    // Row 2 shows title and UpdatedAt formatted as yyyy-MM-dd hh:mm WITHOUT "更:" prefix
    expect(html).toMatch(/<div class="pscc-list-meta">[^<]*\d{4}-\d{2}-\d{2} \d{2}:\d{2}<\/div>/);
    expect(html).not.toContain('更:');
    expect(html).not.toContain('作:');

    // When UpdatedAt is row 1: formats as yyyy-MM-dd hh:mm without prefix
    ctrl.setListColumns('Thinktank', [
      { field: 'UpdatedAt', label: '更新日', visible: true },
      { field: 'Name', label: 'タイトル', visible: true },
      { field: 'ID', label: 'ID(作成日)', visible: false },
      { field: 'ContentType', label: '種別', visible: false },
      { field: 'Keywords', label: 'キーワード', visible: false },
      { field: 'RelatedIDs', label: '関連ID', visible: false },
      { field: 'Bundle', label: 'Project', visible: false },
    ]);
    const htmlUpdatedRow1 = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    expect(htmlUpdatedRow1).toMatch(/<div class="pscc-list-title">\d{4}-\d{2}-\d{2} \d{2}:\d{2}<\/div>/);
    expect(htmlUpdatedRow1).not.toContain('<div class="pscc-list-title">更:');

    ctrl.dispose();
  });

  it('hides Pane and toolbar in Working>Think一覧 when no Pane is open, showing empty hint and all Think type create buttons', async () => {
    const host = createMemoryPsccHost({ initialFiles: {} });
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();
    ctrl.executeExpression('set WorkingSettingPanel.Mode.Name Filter');
    ctrl.executeExpression('set WorkingSettingPanel.Area.IsOpen true');

    const htmlEmpty = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    // Working>Think一覧 has horizontal MenuBar with 各種設定 (monitor-cog) and 新規作成 (square-plus)
    const workingRibbonMatch = htmlEmpty.match(
      /<div class="pscc-menu-ribbon" role="toolbar" aria-label="Working Think一覧リボン">([\s\S]*?)<\/div>/,
    );
    expect(workingRibbonMatch).not.toBeNull();
    expect(workingRibbonMatch![1]).toContain('data-tip="各種設定"');
    expect(workingRibbonMatch![1]).toContain('<circle cx="18" cy="6" r="3"');
    expect(workingRibbonMatch![1]).toContain('data-tip="新規作成"');
    expect(workingRibbonMatch![1]).toContain('data-working-create-trigger="true"');
    expect(htmlEmpty).not.toContain('開いているThinkはありません。');
    // Source defines full content-type dropdown menu and columns-sort-only settings drawer
    const tabsSrc = readFileSync(resolve(psccRoot, 'src/web/components/WorkingThinkTabsView.tsx'), 'utf8');
    expect(tabsSrc).toContain('data-working-create-menu="true"');
    expect(tabsSrc).toContain('data-working-settings-drawer="true"');
    expect(tabsSrc).toContain('data-drawer-section="columns-sort"');
    expect(tabsSrc).not.toContain('data-drawer-section="filter-select"');
    expect(tabsSrc).not.toContain('data-drawer-section="project"');
    // Do not render any PaneCard when no content is open
    expect(htmlEmpty).not.toContain('data-pane-id=');

    // Creating a Think of a specific type opens a Pane with that category
    const created = await ctrl.createNewThink(undefined, { category: 'table' });
    expect(created?.category).toBe('table');
    const htmlWithPane = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    expect(htmlWithPane).toContain('data-pane-id=');
    expect(htmlWithPane).toContain('role="tablist" aria-orientation="vertical" aria-label="開いているThink一覧"');
    // When Seeds loads a different project that excludes this Think, both Pane header and list items get outside-bundle
    const otherProj = await ctrl.createProject('Seeds', { title: '別Project' });
    expect(otherProj).toBeTruthy();
    const htmlOutside = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    expect(htmlOutside).toContain('pscc-pane-header outside-bundle');
    expect(htmlOutside).toContain('pscc-working-tab active cursor outside-bundle');
    expect(htmlOutside).toContain('outside-bundle');
    // Last pane close button is enabled, pane-menu and editor-meta row are removed
    expect(htmlWithPane).not.toContain('data-pane-action="pane-menu"');
    expect(htmlWithPane).not.toContain('pscc-editor-meta');
    const closeBtnMatch = htmlWithPane.match(/<button[^>]*data-pane-action="close"[^>]*>/);
    expect(closeBtnMatch).not.toBeNull();
    expect(closeBtnMatch![0]).not.toContain('disabled');

    // Closing the last pane hides PaneCard again
    ctrl.closePaneById(ctrl.getSnapshot().focusedPaneId);
    const htmlAfterCloseLast = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    expect(htmlAfterCloseLast).not.toContain('data-pane-id=');

    // Working>Pane設定 omits split/add arrows, 種別 row, and ＋ 新規Think button
    ctrl.executeExpression('set WorkingSettingPanel.Mode.Name Panes');
    const paneSettingsHtml = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    expect(paneSettingsHtml).not.toContain('←左');
    expect(paneSettingsHtml).not.toContain('右→');
    expect(paneSettingsHtml).not.toContain('⇤左端');
    expect(paneSettingsHtml).not.toContain('右端⇥');
    expect(paneSettingsHtml).not.toContain('＋編集');
    expect(paneSettingsHtml).not.toContain('＋参照');
    expect(paneSettingsHtml).not.toContain('＋HTML');
    expect(paneSettingsHtml).not.toContain('＋ 新規Think');
    expect(paneSettingsHtml).not.toContain('<span>パネル色</span>');
    expect(paneSettingsHtml).toContain('>除外<');
    expect(paneSettingsHtml).toContain('>選択除<');
    expect(paneSettingsHtml).toContain('>全除外<');
    expect(paneSettingsHtml).toContain('>Project外<');
    expect(paneSettingsHtml).not.toContain('>消去<');
    expect(paneSettingsHtml).not.toContain('>選択消<');
    expect(paneSettingsHtml).not.toContain('>全消去<');

    // Reopen a Think outside the loaded Seeds project -> Project外 excludes even the last remaining pane
    await ctrl.openThinkInEditor(created!.thinkid);
    expect(ctrl.getSnapshot().workingTabs).toHaveLength(1);
    const excluded = ctrl.closePanesNotInSeedsBundle();
    expect(excluded).toBe(1);
    expect(ctrl.getSnapshot().workingTabs).toHaveLength(0);
    expect(ctrl.getSnapshot().focusedPane?.doc).toBeNull();

    // Reopen and verify clearAllPanes excludes all panes and working tabs
    await ctrl.openThinkInEditor(created!.thinkid);
    expect(ctrl.getSnapshot().workingTabs).toHaveLength(1);
    expect(ctrl.clearAllPanes()).toBe(true);
    expect(ctrl.getSnapshot().workingTabs).toHaveLength(0);
    expect(ctrl.getSnapshot().focusedPane?.doc).toBeNull();

    // When no pane is open, split and add are disallowed
    expect(ctrl.splitFocusedPane('right')).toBeNull();
    expect(ctrl.addPaneAtEdge('right')).toBeNull();

    // When 2 Thinks exist in Working tabs (1 shown, 1 hidden), split shows the hidden Think first
    const secondThink = await ctrl.createNewThink('2件目メモ', { category: 'memo' });
    expect(secondThink).toBeTruthy();
    await ctrl.openThinkInEditor(created!.thinkid);
    expect(ctrl.getSnapshot().workingTabs).toHaveLength(2);
    const splitId = ctrl.splitFocusedPane('right');
    expect(splitId).not.toBeNull();
    await new Promise((r) => setTimeout(r, 20));
    const shownIds = ctrl.getSnapshot().panes.map((p) => p.doc?.thinkid);
    expect(shownIds).toContain(created!.thinkid);
    expect(shownIds).toContain(secondThink!.thinkid);

    // When all Working tabs are already shown in Panes, addPaneAtEdge reuses an already-shown Think
    const edgeId = ctrl.addPaneAtEdge('bottom');
    expect(edgeId).not.toBeNull();
    const edgePane = ctrl.getSnapshot().panes.find((p) => p.id === edgeId);
    expect(edgePane?.doc?.thinkid).toBeTruthy();

    ctrl.dispose();
  });

  it('groups KeyBindingsDrawer by Key (allowing multiple actions), shows unregistered actions, renders StatusesDrawer, omits ToolBar Command mode, and uses floating tooltips on ToolBar icons', async () => {
    const host = createMemoryPsccHost({ vaultRoot: '/vault' });
    const minimalBindings = [
      '> panel, subPanel, uiComponent, key, operation, description',
      'Working, *, TextEditor, Alt+F, ToolBar.Text.Focus mode=search, 検索へフォーカス',
      'ToolBar, Search, *, Alt+F, ToolBar.Text.Unfocus mode=search, 検索から戻る',
    ].join('\n');
    const ctrl = new PsccController(host, minimalBindings);
    await ctrl.initialize();
    const snap = ctrl.getSnapshot();

    // KeyBindingsDrawer groups the 2 Alt+F bindings under a single key cell (rowSpan="2")
    const kbHtml = renderToStaticMarkup(
      React.createElement(KeyBindingsDrawer, {
        snap,
        controller: ctrl,
        filter: '',
        onFilterChange: () => {},
        onClose: () => {},
      }),
    );
    expect(kbHtml).toContain('rowspan="2"');
    expect(kbHtml).toContain('2件');
    expect(kbHtml).toContain('ToolBar.Text.Focus mode=search');
    expect(kbHtml).toContain('ToolBar.Text.Unfocus mode=search');
    // Unregistered actions appear with "未登録" status badge
    expect(kbHtml).toContain('>未登録<');
    expect(kbHtml).toContain('data-kb-unregistered="WorkingPanel.Pane.Add"');

    // StatusesDrawer renders モニター(状態左)・状態(実装/未実装)・ID・値・選択値・試す + realtime monitor panel
    const stHtml = renderToStaticMarkup(
      React.createElement(StatusesDrawer, {
        snap,
        controller: ctrl,
        filter: '',
        onFilterChange: () => {},
        monitoredStatusIds: ['Application.PanelDisplay.Mode'],
        onToggleMonitorStatus: () => {},
        onClearMonitoredStatuses: () => {},
        onClose: () => {},
      }),
    );
    expect(stHtml).toContain('<th>モニター</th><th>状態</th><th>ID</th><th>値</th><th>選択値</th><th>試す</th>');
    expect(stHtml).toContain('data-status-monitor-panel="true"');
    expect(stHtml).toContain('data-monitored-status="Application.PanelDisplay.Mode"');
    expect(stHtml).toContain('aria-label="Application.PanelDisplay.Mode をモニター"');
    expect(stHtml).toContain('>実装<');
    expect(stHtml).toContain('data-status-row="Application.PanelDisplay.Mode"');
    expect(stHtml).toContain('Think | Edit');

    // Floating StatusMonitorBar reflects live changes when status changes
    ctrl.executeExpression('set Application.PanelDisplay.Mode Think');
    const monHtml = renderToStaticMarkup(
      React.createElement(StatusMonitorBar, {
        snap: ctrl.getSnapshot(),
        controller: ctrl,
        monitoredStatusIds: ['Application.PanelDisplay.Mode'],
        onToggleMonitorStatus: () => {},
        onClearMonitoredStatuses: () => {},
        onOpenStatusesDrawer: () => {},
      }),
    );
    expect(monHtml).toContain('data-status-monitor-floating="true"');
    expect(monHtml).toContain('Think');

    // ToolBar omits Command & Status modes, shows repo/branch/updatedAt/version/copyright in Copyright mode,
    // and uses floating tooltip attributes instead of native title on mode icons
    ctrl.executeExpression('set ToolBar.Mode.Name Copyright');
    const appHtml = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    expect(appHtml).not.toContain('data-toolbar-mode-btn="Command"');
    expect(appHtml).not.toContain('data-toolbar-mode-btn="Status"');
    expect(appHtml).toContain('data-toolbar-drawer-btn="keybindings"');
    expect(appHtml).toContain('data-toolbar-drawer-btn="statuses"');
    expect(appHtml).toContain('ThinktankWebCC');
    expect(appHtml).toContain('v0.1.0');
    expect(appHtml).toContain('© Thinktank');
    const hlModeBtn = appHtml.match(/<button[^>]*data-toolbar-mode-btn="Highlighter"[^>]*>/);
    expect(hlModeBtn).not.toBeNull();
    expect(hlModeBtn![0]).toContain('data-tb-tip=');
    expect(hlModeBtn![0]).not.toContain(' title=');

    // Canonical 8 categories: memo, aioutput(AI出力), project, table, links, chat, page, tool (no legacy alias normalization)
    expect(ctrl.getSnapshot().panelLists.Thinktank.contentTypes).toEqual([
      'memo',
      'aioutput',
      'project',
      'table',
      'links',
      'chat',
      'page',
      'tool',
    ]);
    const createdTool = await ctrl.createNewThink('新規ツール', { category: 'tool' });
    expect(createdTool?.category).toBe('tool');
    const createdPage = await ctrl.createNewThink('新規ページ', { category: 'page' });
    expect(createdPage?.category).toBe('page');
    const listWithPageHtml = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    expect(listWithPageHtml).toContain('data-pane-type-badge="page"');
    expect(listWithPageHtml).toContain('aria-label="AI出力"');
    expect(listWithPageHtml).toContain('>Pg<');
    expect(listWithPageHtml).toContain('>Pj<');
    expect(listWithPageHtml).toContain('>Tl<');
    expect(listWithPageHtml).toContain('>M<');
    expect(listWithPageHtml).toContain('>Ai<');
    expect(listWithPageHtml).toContain('>Tb<');
    expect(listWithPageHtml).toContain('>Lk<');
    expect(listWithPageHtml).toContain('>Ct<');

    // Metadata project_ids & parent_id round-trip
    const mdRaw = serializeMdRecord({
      thinkid: '2027-01-02-155900',
      category: 'memo',
      title: 'メタテスト',
      projectIds: '2027-01-01-000000,2027-01-01-000001',
      parentId: '2027-01-01-000000',
      createdAt: '2027-01-02T06:59:00.000Z',
      updatedAt: '2027-01-02T06:59:00.000Z',
      body: 'メタテスト\n本文',
    });
    expect(mdRaw).toContain('project_ids:');
    expect(mdRaw).toContain('parent_id: 2027-01-01-000000');
    const parsedMd = parseMdRecord(mdRaw);
    expect(parsedMd.projectIds).toBe('2027-01-01-000000,2027-01-01-000001');
    expect(parsedMd.parentId).toBe('2027-01-01-000000');

    // Table format: title line ignored, > header parsed, #/; /| lines ignored
    const tableParsed = parseTableBody('売上表\n# コメント\n; 無視\n| 無視\n> 項目, 金額\nリンゴ, 100\n');
    expect(tableParsed.columns).toEqual(['項目', '金額']);
    expect(tableParsed.rows).toEqual([['リンゴ', '100']]);

    // Links # メモ 50-char snippet
    const longMemo = 'あ'.repeat(60);
    expect(extractLinkMemoSnippet(`リンク題名\n# Link\nhttps://example.com\n# メモ\n${longMemo}`, 50)).toBe('あ'.repeat(50));

    // Page format: title line + raw HTML tag on line 2+
    const pageHtml = extractHtmlFromThinkBody('ページ題名\n<section><h1>Hello</h1></section>');
    expect(pageHtml.foundHtml).toBe(true);
    expect(pageHtml.html).toContain('<h1>Hello</h1>');

    // Chat format: assistant model name prefix
    const chatMsgs = parseChatBody('チャット題名\n## 質問です\nClaude: 回答本文です');
    expect(chatMsgs).toHaveLength(2);
    expect(chatMsgs[1].role).toBe('assistant');
    expect(chatMsgs[1].model).toBe('Claude');
    expect(chatMsgs[1].content).toBe('回答本文です');

    // Tool format: builds YAML frontmatter from # Name, title, and # 手順
    const toolSkill = buildToolSkillMarkdown('ファイル整理ツール\n# Name\nfile-organizer\n# 手順\n1. スキャンする\n2. 整理する');
    expect(toolSkill).toContain('name: file-organizer');
    expect(toolSkill).toContain('description: ファイル整理ツール');
    expect(toolSkill).toContain('1. スキャンする');

    // MonacoEditorView explicitly enables multi-cursor options
    const monacoSrc = readFileSync(resolve(psccRoot, 'src/web/components/MonacoEditorView.tsx'), 'utf8');
    expect(monacoSrc).toContain("multiCursorModifier: 'alt'");
    expect(monacoSrc).toContain("multiCursorPaste: 'spread'");

    // Sequential typing 1..0 preserves caret progression and never bumps selectionVersion to rewind Monaco cursor
    const paneId = ctrl.getSnapshot().focusedPaneId;
    ctrl.focusPaneById(paneId);
    ctrl.executeExpression('set WorkingPanel.FocusedPane.Mode Texteditor');
    ctrl.editPaneThink(paneId, { body: '', caretPos: 0, selectionEnd: 0 });
    const baseSelVer = ctrl.getSnapshot().focusedPane!.selectionVersion;
    let buf = '';
    for (const ch of '1234567890') {
      buf += ch;
      ctrl.editPaneThink(paneId, { body: buf, caretPos: buf.length, selectionEnd: buf.length });
      ctrl.setPaneSelection(paneId, buf.length, buf.length);
    }
    expect(ctrl.getSnapshot().focusedPane?.doc?.body).toBe('1234567890');
    expect(ctrl.getSnapshot().focusedPane?.caretPos).toBe(10);
    expect(ctrl.getSnapshot().focusedPane?.selectionVersion).toBe(baseSelVer);

    // Explicit controller cursor action DOES bump selectionVersion so Monaco updates its cursor
    ctrl.executeExpression('TextEditor.Cursor.MoveTo target=lineStart');
    expect(ctrl.getSnapshot().focusedPane?.caretPos).toBe(0);
    expect(ctrl.getSnapshot().focusedPane!.selectionVersion).toBeGreaterThan(baseSelVer);

    // Shift+Texteditor button enables metadata-included mode (YAML frontmatter + body)
    expect(ctrl.togglePaneMetadataMode(paneId)).toBe(true);
    const metaPane = ctrl.getSnapshot().focusedPane!;
    expect(metaPane.showMetadata).toBe(true);
    expect(metaPane.rawMetadataText).toContain('---');
    expect(metaPane.rawMetadataText).toContain('schema_version: 1');
    expect(metaPane.rawMetadataText).toContain('project_ids:');
    expect(metaPane.rawMetadataText).toContain('parent_id:');
    const metaHtml = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    expect(metaHtml).toContain('data-metadata-mode="true"');
    expect(metaHtml).toContain('[Meta]');

    // Editing raw metadata updates doc metadata (e.g. keywords, parentId) and body
    const updatedRaw = metaPane.rawMetadataText!.replace('parent_id: null', 'parent_id: 2027-01-01-000000');
    ctrl.editPaneRawMetadata(paneId, updatedRaw);
    expect(ctrl.getSnapshot().focusedPane?.doc?.parentId).toBe('2027-01-01-000000');
    // Normal click (setPaneMetadataMode false) returns to body-only mode
    ctrl.setPaneMetadataMode(paneId, false);
    expect(ctrl.getSnapshot().focusedPane?.showMetadata).toBe(false);

    ctrl.dispose();
  });
});
