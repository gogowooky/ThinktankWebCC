import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  createMemoryPsccHost,
  PsccController,
  type PsccHost,
  type PsccThinkRaw,
} from '../src/index.ts';
import { App } from '../src/web/App.tsx';

const defaultBindingsText = fs.readFileSync(
  path.resolve(process.cwd(), 'docs', 'DefaultKeyBindings.md'),
  'utf8',
);

function buildLargeFiles(count: number, projectCount: number): Record<string, string> {
  const files: Record<string, string> = {};
  const cats = ['memo', 'memo', 'memo', 'table', 'links', 'chat', 'page', 'aioutput', 'tool'];
  for (let i = 0; i < count; i++) {
    const day = String(1 + (i % 28)).padStart(2, '0');
    const seq = String(100000 + i).slice(-6);
    const id = `2026-12-${day}-${seq}`;
    const isProj = i < projectCount;
    const category = isProj ? 'project' : cats[i % cats.length];
    const updated = `2026-12-${day}T10:${String(i % 60).padStart(2, '0')}:${String((i * 7) % 60).padStart(2, '0')}.000Z`;
    files[id] = [
      '---',
      'schema_version: 1',
      `thinkid: ${id}`,
      `category: ${category}`,
      `title: ${isProj ? `プロジェクト${i}` : `ノート項目 ${i}`}`,
      `keywords: tag${i % 20},bench`,
      `created_at: ${updated}`,
      `updated_at: ${updated}`,
      '---',
      isProj ? `# 対象\n- [memo:2026-12-01-100000]` : `本文テスト ${i}`,
    ].join('\n');
  }
  return files;
}

describe('Large Vault (6,000 Thinks) performance, caching, and host async/batch contracts', () => {
  it('deduplicates concurrent initialize(), batches project reads, keeps filter/sort/cursor fast on 6,000 Thinks, and virtualizes DOM from first render', async () => {
    const initialFiles = buildLargeFiles(6000, 60);
    const baseHost = createMemoryPsccHost({ initialFiles });

    let listThinksCalls = 0;
    let readThinkCalls = 0;
    let readThinksBatchCalls = 0;
    const instrumentedHost: PsccHost = {
      ...baseHost,
      listThinks: async () => {
        listThinksCalls += 1;
        return baseHost.listThinks();
      },
      readThink: async (id: string) => {
        readThinkCalls += 1;
        return baseHost.readThink(id);
      },
      readThinks: async (ids: readonly string[]): Promise<Record<string, PsccThinkRaw>> => {
        readThinksBatchCalls += 1;
        return baseHost.readThinks!(ids);
      },
    };

    const ctrl = new PsccController(instrumentedHost, defaultBindingsText);

    // Simulate React.StrictMode double initialize() in parallel
    const tInit0 = performance.now();
    await Promise.all([ctrl.initialize(), ctrl.initialize()]);
    const initMs = performance.now() - tInit0;

    // listThinks only ran ONCE despite two concurrent initialize() calls
    expect(listThinksCalls).toBe(1);
    // All 60 projects loaded via 1 batched readThinks call instead of 60 separate readThink calls
    expect(readThinksBatchCalls).toBe(1);
    expect(readThinkCalls).toBeLessThanOrEqual(2);
    // 6,000 fixture thinks + auto-created root "Thinktank" project
    expect(ctrl.getSnapshot().thinks).toHaveLength(6001);
    expect(initMs).toBeLessThan(3000);

    // Filter toggle over 6,000 items is fast and preserves stable highlighterOptions reference
    const snapBefore = ctrl.getSnapshot();
    const tFilter0 = performance.now();
    ctrl.toggleListContentType('Thinktank', 'memo');
    const filterMs = performance.now() - tFilter0;
    const snapAfterToggle = ctrl.getSnapshot();

    expect(filterMs).toBeLessThan(250);
    expect(snapAfterToggle.filteredThinks.length).toBeLessThan(6000);
    expect(snapAfterToggle.highlighterOptions).toBe(snapBefore.highlighterOptions);

    // Re-enable memo and measure cursor moves (must hit display-row cache without re-sorting 6,000 items)
    ctrl.toggleListContentType('Thinktank', 'memo');
    const fullItemsRef = ctrl.getSnapshot().panelLists.Thinktank.filteredThinks;
    expect(fullItemsRef).toHaveLength(6000);

    const tCursor0 = performance.now();
    for (let i = 0; i < 20; i++) {
      ctrl.setPanelCursor('Thinktank', fullItemsRef[i].thinkid, i);
    }
    const cursorMs = performance.now() - tCursor0;
    expect(cursorMs).toBeLessThan(150);
    // Display rows array reference stayed identical across 20 cursor moves (cache hit!)
    expect(ctrl.getSnapshot().panelLists.Thinktank.filteredThinks).toBe(fullItemsRef);

    // Sort by Name (Intl.Collator('ja')) on 6,000 items stays snappy
    const tSort0 = performance.now();
    ctrl.setListSort('Thinktank', 'Name', 'asc');
    const sortMs = performance.now() - tSort0;
    expect(sortMs).toBeLessThan(400);

    // Initial render of 6,000-item list virtualizes DOM rows (never mounts 6,000 <li> nodes)
    const html = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    const renderedRows = (html.match(/role="option"/g) ?? []).length;
    expect(renderedRows).toBeGreaterThan(0);
    expect(renderedRows).toBeLessThan(60);

    ctrl.dispose();
  });

  it('verifies PS1 host uses background Runspace, metadata index cache, thinks/ skip in HTML scan, and batched readThinks without C# compilation', () => {
    const hostDir = path.resolve(process.cwd(), 'host');
    const windowPs1 = fs.readFileSync(path.join(hostDir, 'Window.ps1'), 'utf8');
    const vaultFilesPs1 = fs.readFileSync(path.join(hostDir, 'VaultFiles.ps1'), 'utf8');
    const bridgePs1 = fs.readFileSync(path.join(hostDir, 'Bridge.ps1'), 'utf8');
    const searchPs1 = fs.readFileSync(path.join(hostDir, 'VaultSearch.ps1'), 'utf8');

    expect(windowPs1).toContain('CreateRunspace()');
    expect(windowPs1).toContain('BeginInvoke()');
    expect(windowPs1).toContain('Enqueue-PsccWorkerJob');

    expect(vaultFilesPs1).toContain('EnumerateFiles');
    expect(vaultFilesPs1).toContain('Read-ThinkHeadFast');
    expect(vaultFilesPs1).toContain('think-index-v1-');
    expect(vaultFilesPs1).toContain('Read-PsccThinksBatch');
    expect(vaultFilesPs1).toContain("'thinks', 'vault_ver2'");

    expect(bridgePs1).toContain("'readThinks'");
    expect(searchPs1).toContain('EnumerateFiles');
    expect(searchPs1).not.toContain('Select-String');
  });
});
