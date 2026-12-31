import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  createMemoryPsccHost,
  PsccController,
  serializeMdRecord,
} from '../src/index.ts';

const defaultBindingsText = fs.readFileSync(
  path.resolve(process.cwd(), 'docs', 'DefaultKeyBindings.md'),
  'utf8',
);

function makeThreeThinkHost() {
  const now = '2026-12-23T09:00:00.000Z';
  return createMemoryPsccHost({
    initialFiles: {
      '2026-12-23-090000': serializeMdRecord({
        thinkid: '2026-12-23-090000',
        category: 'memo',
        title: 'ノートA',
        keywords: 'alpha',
        createdAt: now,
        updatedAt: '2026-12-23T09:03:00.000Z',
        body: '# ノートA\n\n本文Aです。\n\n```html\n<section><h3>埋め込みA</h3></section>\n```\n',
      }),
      '2026-12-23-090100': serializeMdRecord({
        thinkid: '2026-12-23-090100',
        category: 'memo',
        title: 'ノートB',
        keywords: 'beta',
        createdAt: now,
        updatedAt: '2026-12-23T09:02:00.000Z',
        body: '# ノートB\n\n本文Bです。\n',
      }),
      '2026-12-23-090200': serializeMdRecord({
        thinkid: '2026-12-23-090200',
        category: 'memo',
        title: 'ノートC',
        keywords: 'gamma',
        createdAt: now,
        updatedAt: '2026-12-23T09:01:00.000Z',
        body: '# ノートC\n\n本文Cです。\n',
      }),
    },
    initialHtmlFiles: {
      'html/report.html': '<!doctype html><html><body><h1>レポート</h1><p>ローカルHTML</p></body></html>',
    },
  });
}

describe('Stage 2 Multi-Pane Multiplexing (3+ panes, split dirs, close guard, edit-lock, resize & restore)', () => {
  it('supports 3+ simultaneous panes (editor/reference/html), right & down split, focus move, and accurate Status sync', async () => {
    const host = makeThreeThinkHost();
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();

    expect(ctrl.getSnapshot().panes).toHaveLength(1);
    expect(ctrl.store.get('WorkingPanel.Panes.Count')).toBe(1);

    // Add reference pane to the right (2nd pane)
    const addRef = ctrl.executeExpression('WorkingPanel.Pane.Add kind=reference dir=right');
    expect(addRef.ok).toBe(true);
    // Add HTML pane below the focused pane (3rd pane -> nested vertical split)
    const addHtml = ctrl.executeExpression('WorkingPanel.Pane.Add kind=html dir=down');
    expect(addHtml.ok).toBe(true);
    // Add 2nd editor pane to the right (4th pane)
    const addEd2 = ctrl.executeExpression('WorkingPanel.Pane.Add kind=editor dir=right');
    expect(addEd2.ok).toBe(true);

    // Let async Think load into new editor pane settle
    await new Promise((r) => setTimeout(r, 10));

    const snap = ctrl.getSnapshot();
    expect(snap.panes).toHaveLength(4);
    expect(snap.panes.map((p) => p.kind)).toEqual(['editor', 'reference', 'html', 'editor']);
    expect(ctrl.store.get('WorkingPanel.Panes.Count')).toBe(4);
    expect(ctrl.store.get('WorkingPanel.FocusedPane.ID')).toBe(snap.panes[3].id);
    expect(ctrl.store.get('WorkingPanel.FocusedPane.Kind')).toBe('editor');
    expect(ctrl.store.get('WorkingPanel.FocusedPane.Index')).toBe(4);

    // Verify nested vertical group exists in layout
    const layoutJson = ctrl.store.getString('WorkingPanel.Panes.Layout');
    expect(layoutJson).toContain('"orientation":"vertical"');

    // Focus movement: first, last, numeric index, next/prev, mouse click
    ctrl.executeExpression('WorkingPanel.Pane.Focus index=first');
    expect(ctrl.store.get('WorkingPanel.FocusedPane.Index')).toBe(1);
    expect(ctrl.getSnapshot().focus.uiComponent).toBe('TextEditor');

    ctrl.executeExpression('WorkingPanel.Pane.Move dir=next');
    expect(ctrl.store.get('WorkingPanel.FocusedPane.Index')).toBe(2);
    expect(ctrl.getSnapshot().focus.uiComponent).toBe('MarkdownViewer');

    ctrl.executeExpression('WorkingPanel.Pane.Focus index=3');
    expect(ctrl.store.get('WorkingPanel.FocusedPane.Index')).toBe(3);
    expect(ctrl.getSnapshot().focus.uiComponent).toBe('Html');

    ctrl.executeExpression('WorkingPanel.Pane.Focus index=last');
    expect(ctrl.store.get('WorkingPanel.FocusedPane.Index')).toBe(4);

    // Mouse click focus on pane 2
    ctrl.focusPaneById(snap.panes[1].id);
    expect(ctrl.store.get('WorkingPanel.FocusedPane.ID')).toBe(snap.panes[1].id);
    expect(ctrl.getSnapshot().focus.uiComponent).toBe('MarkdownViewer');

    ctrl.dispose();
  });

  it('protects unsaved edits on Pane.Close (no silent discard) and allows closing the last remaining pane to empty state', async () => {
    const host = makeThreeThinkHost();
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();

    // Closing the last remaining pane clears its document to empty state
    const closeLast = ctrl.executeExpression('WorkingPanel.Pane.Close');
    expect(closeLast.ok).toBe(true);
    expect(ctrl.getSnapshot().focusedPane?.doc).toBeNull();
    expect(ctrl.getSnapshot().workingTabs).toHaveLength(0);

    // Reopen Think A so we can test 2-pane dirty close protection
    await ctrl.openThinkInEditor('2026-12-23-090000');

    // Add a 2nd editor pane and wait for Think B to load
    ctrl.executeExpression('WorkingPanel.Pane.Add kind=editor dir=right');
    await new Promise((r) => setTimeout(r, 10));
    const pane2Id = ctrl.getSnapshot().focusedPaneId;
    const think2Id = ctrl.getSnapshot().focusedPane!.thinkid!;

    // Make unsaved edits in pane 2
    ctrl.editPaneThink(pane2Id, { body: '# ノートB\n\n未保存の変更あり。\n' });
    expect(ctrl.getSnapshot().focusedPane?.doc?.dirty).toBe(true);

    // Attempting to close must NOT silently discard
    ctrl.executeExpression('WorkingPanel.Pane.Close');
    expect(ctrl.getSnapshot().panes).toHaveLength(2);
    expect(ctrl.getSnapshot().pendingClosePaneId).toBe(pane2Id);
    expect(ctrl.getSnapshot().focusedPane?.doc?.dirty).toBe(true);

    // Cancel keeps pane open and dirty
    ctrl.cancelClosePane();
    expect(ctrl.getSnapshot().pendingClosePaneId).toBeNull();
    expect(ctrl.getSnapshot().panes).toHaveLength(2);

    // Try close again -> confirm with 'save' -> saves with trash backup and closes
    ctrl.executeExpression('WorkingPanel.Pane.Close');
    expect(ctrl.getSnapshot().pendingClosePaneId).toBe(pane2Id);
    const confirmed = await ctrl.confirmClosePane('save');
    expect(confirmed).toBe(true);
    expect(ctrl.getSnapshot().panes).toHaveLength(1);
    expect(host.trash.size).toBe(1);
    const savedRaw = await host.readThink(think2Id);
    expect(savedRaw?.md).toContain('未保存の変更あり。');

    ctrl.dispose();
  });

  it('prevents dual-editor conflict on the same Think by demoting 2nd pane to reference and syncing saves', async () => {
    const host = makeThreeThinkHost();
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();

    const pane1 = ctrl.getSnapshot().panes[0];
    const thinkA = pane1.thinkid!;

    // Add 2nd editor pane
    ctrl.executeExpression('WorkingPanel.Pane.Add kind=editor dir=right');
    await new Promise((r) => setTimeout(r, 10));
    const pane2Id = ctrl.getSnapshot().focusedPaneId;

    // Try opening Think A (already edited in Pane1) inside Pane2 -> auto-demoted to reference (read-only)
    await ctrl.openThinkInPane(pane2Id, thinkA);
    const snapAfter = ctrl.getSnapshot();
    const p2 = snapAfter.panes.find((p) => p.id === pane2Id)!;
    expect(p2.kind).toBe('reference');
    expect(p2.thinkid).toBe(thinkA);

    // Trying to force Pane2 back to Texteditor while Pane1 edits Think A must be blocked
    ctrl.focusPaneById(pane2Id);
    ctrl.executeExpression('set WorkingPanel.FocusedPane.Mode Texteditor');
    expect(ctrl.getSnapshot().panes.find((p) => p.id === pane2Id)?.kind).toBe('reference');

    // Editing & saving Think A in Pane1 automatically syncs Pane2's reference view
    ctrl.focusPaneById(pane1.id);
    ctrl.editPaneThink(pane1.id, { body: '# ノートA\n\n同期更新テスト。\n' });
    await ctrl.savePane(pane1.id);
    const syncedP2 = ctrl.getSnapshot().panes.find((p) => p.id === pane2Id)!;
    expect(syncedP2.doc?.body).toContain('同期更新テスト。');

    ctrl.dispose();
  });

  it('enforces WorkingPanel.Panes.MaxCount limit cleanly', async () => {
    const host = makeThreeThinkHost();
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();

    // Default max is 8; lower to 3 via Status expression to verify enforcement
    ctrl.executeExpression('set WorkingPanel.Panes.MaxCount 3');
    ctrl.executeExpression('WorkingPanel.Pane.Add kind=reference');
    ctrl.executeExpression('WorkingPanel.Pane.Add kind=html');
    expect(ctrl.getSnapshot().panes).toHaveLength(3);

    // 4th pane is gracefully refused with notice
    ctrl.executeExpression('WorkingPanel.Pane.Add kind=reference');
    expect(ctrl.getSnapshot().panes).toHaveLength(3);
    expect(ctrl.getSnapshot().lastNotice?.message).toContain('上限');

    ctrl.dispose();
  });

  it('persists pane layout, drag-resized ratios, and kinds across restart and safely drops panes whose files vanished', async () => {
    const host = makeThreeThinkHost();

    // Session 1: create 3 panes (editor + reference + html) and drag-resize boundary
    const s1 = new PsccController(host, defaultBindingsText);
    await s1.initialize();
    s1.executeExpression('WorkingPanel.Pane.Add kind=reference dir=right');
    await s1.openThinkInPane(s1.getSnapshot().focusedPaneId, '2026-12-23-090100');
    s1.executeExpression('WorkingPanel.Pane.Add kind=html dir=right');
    await s1.loadHtmlFileIntoPane(s1.getSnapshot().focusedPaneId, 'html/report.html');

    // Drag first splitter by +15% through StatusStore
    const beforeRatio0 = s1.getSnapshot().layout.children[0].ratio;
    s1.resizePaneSplitter('root', 0, 15);
    const afterRatio0 = s1.getSnapshot().layout.children[0].ratio;
    expect(afterRatio0).toBeGreaterThan(beforeRatio0 + 10);

    await s1.flushAllPersistedScopes();
    s1.dispose();

    // Session 2: restart -> restores all 3 panes and exact resized ratio
    const s2 = new PsccController(host, defaultBindingsText);
    await s2.initialize();
    const snap2 = s2.getSnapshot();
    expect(snap2.panes).toHaveLength(3);
    expect(snap2.panes.map((p) => p.kind)).toEqual(['editor', 'reference', 'html']);
    expect(snap2.panes[2].htmlPath).toBe('html/report.html');
    expect(snap2.layout.children[0].ratio).toBeCloseTo(afterRatio0, 1);
    s2.dispose();

    // Delete the HTML file and Think B from Vault before Session 3 -> vanished panes safely dropped
    host.htmlFiles.delete('html/report.html');
    host.files.delete('2026-12-23-090100');

    const s3 = new PsccController(host, defaultBindingsText);
    await s3.initialize();
    const snap3 = s3.getSnapshot();
    expect(snap3.panes).toHaveLength(1);
    expect(snap3.panes[0].kind).toBe('editor');
    expect(snap3.panes[0].thinkid).toBe('2026-12-23-090000');
    expect(snap3.layout.children[0].ratio).toBe(100);
    s3.dispose();
  });
});
