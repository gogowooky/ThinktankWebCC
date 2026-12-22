import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildCatalogData,
  createDefaultHandlerRegistry,
  createDefaultRegistry,
  generateCatalogMarkdown,
  migrateLegacyShortcutTable,
} from '../src/index.ts';

describe('Action / Status catalog generation', () => {
  it('generates a complete catalog containing every registered Action (62) and Status with attributes and binding presence', () => {
    const registry = createDefaultRegistry();
    const handlers = createDefaultHandlerRegistry(registry);
    const candidatePaths = [
      path.resolve(process.cwd(), '..', 'docs', 'DefaultShortcut.md'),
      path.resolve(process.cwd(), '..', 'gogowooky', 'ThinktankWebCC', 'docs', 'DefaultShortcut.md'),
    ];
    const shortcutPath = candidatePaths.find((p) => fs.existsSync(p)) ?? candidatePaths[0];
    const legacyContent = fs.readFileSync(shortcutPath, 'utf8');
    const migrated = migrateLegacyShortcutTable(legacyContent, registry);

    const data = buildCatalogData(registry, migrated.bindings, handlers);
    expect(data.actions).toHaveLength(62);
    expect(data.statuses).toHaveLength(registry.listStatuses().length);

    const markdown = generateCatalogMarkdown(registry, migrated.bindings, handlers);

    // Every single Action ID appears in the generated catalog
    for (const action of registry.listActions()) {
      expect(markdown).toContain(`\`${action.id}\``);
    }

    // Every single Status ID appears in the generated catalog
    for (const status of registry.listStatuses()) {
      expect(markdown).toContain(`\`${status.id}\``);
    }

    // Check key metadata columns appear
    expect(markdown).toContain('WorkingPanel.Pane.Add');
    expect(markdown).toContain('WorkingPanel.Pane.Close');
    expect(markdown).toContain('WorkingPanel.Border.Style');
    expect(markdown).toContain('WorkingPanel.Scrollbar.Style');
    expect(markdown).toContain('Working.FocusMemory.PaneTitle');
    expect(markdown).toContain('Inbox.PendingItem.Count');
    expect(markdown).toContain('Sync.LocalPC.State');
    expect(markdown).toContain('WorkingPanel.FocusedPane.IsRemoteCopy');
    expect(markdown).toContain('| writable | persist | scope | バインディング |');
  });
});
