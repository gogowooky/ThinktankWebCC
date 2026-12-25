import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createMemoryPsccHost, PsccController, serializeMdRecord } from '../src/index.ts';
import {
  computeWorkingDropOverlay,
  getWorkingDropGhostLabel,
  WORKING_DROP_ADD_FRACTION,
} from '../src/app/paneDropZone.ts';
import { getLayoutPaneOrder } from '../src/app/paneLayout.ts';

const defaultBindingsText = fs.readFileSync(
  path.resolve(process.cwd(), 'docs/DefaultKeyBindings.md'),
  'utf8',
);

function createDndTestHost() {
  const mk = (thinkid: string, category: string, title: string, body: string) =>
    serializeMdRecord({
      thinkid,
      category,
      title,
      keywords: '',
      relatedIds: '',
      createdAt: '2026-12-24 10:00:00',
      updatedAt: '2026-12-24 10:00:00',
      body,
    });

  return createMemoryPsccHost({
    initialFiles: {
      '2026-12-24-100001': mk('2026-12-24-100001', 'memo', 'アルファメモ', '# アルファ\n\n本文A'),
      '2026-12-24-100002': mk('2026-12-24-100002', 'memo', 'ベータメモ', '# ベータ\n\n本文B'),
      '2026-12-24-100003': mk('2026-12-24-100003', 'table', 'ガンマ表', '# ガンマ\n| A | B |\n|---|---|\n| 1 | 2 |'),
      '2026-12-24-100004': mk('2026-12-24-100004', 'html', 'デルタHTML', 'デルタHTML\n<div>Hello</div>'),
      '2026-12-24-100005': mk('2026-12-24-100005', 'chat', 'イプシロンChat', '## user\nこんにちは'),
    },
  });
}

describe('Working D&D 3-type ghosts (replaced / added / divided) and split behavior', () => {
  const workingRect = { left: 100, top: 50, width: 1000, height: 600 };

  it('shows replaced ghost ONLY when hovering a Pane title bar (even inside the top 15% rim)', () => {
    const pane1Rect = { left: 100, top: 50, width: 500, height: 600 };
    const overlay = computeWorkingDropOverlay({
      workingRect,
      clientX: 250,
      clientY: 60, // top 10px of Working area = inside top 15%, but on Pane1 header!
      dragKind: 'think',
      paneCount: 2,
      headerPane: { paneId: 'Pane1', rect: pane1Rect },
      targetPane: { paneId: 'Pane1', rect: pane1Rect },
    });

    expect(overlay).not.toBeNull();
    expect(overlay!.ghost).toBe('replaced');
    expect(overlay!.action).toBe('replace');
    expect(overlay!.targetPaneId).toBe('Pane1');
    expect(overlay!.rect).toEqual({ left: 0, top: 0, width: 500, height: 600 });
    expect(getWorkingDropGhostLabel(overlay!)).toBe('ペイン置換');
  });

  it('shows added ghost along the outer 15% rim of Working area (left/right/top/bottom)', () => {
    const paneRect = { left: 100, top: 50, width: 1000, height: 600 };

    // Right outer 15% (x > 100 + 850 = 950)
    const rightAdd = computeWorkingDropOverlay({
      workingRect,
      clientX: 1060,
      clientY: 350,
      dragKind: 'think',
      paneCount: 2,
      headerPane: null,
      targetPane: { paneId: 'Pane1', rect: paneRect },
    });
    expect(rightAdd?.ghost).toBe('added');
    expect(rightAdd?.action).toBe('add');
    expect(rightAdd?.dir).toBe('right');
    expect(rightAdd?.rect).toEqual({
      left: 1000 * (1 - WORKING_DROP_ADD_FRACTION),
      top: 0,
      width: 1000 * WORKING_DROP_ADD_FRACTION,
      height: 600,
    });
    expect(getWorkingDropGhostLabel(rightAdd!)).toBe('ペイン追加（右）');

    // Left outer 15% (x < 100 + 150 = 250)
    const leftAdd = computeWorkingDropOverlay({
      workingRect,
      clientX: 140,
      clientY: 350,
      dragKind: 'think',
      paneCount: 2,
      headerPane: null,
      targetPane: { paneId: 'Pane1', rect: paneRect },
    });
    expect(leftAdd?.ghost).toBe('added');
    expect(leftAdd?.dir).toBe('left');
    expect(leftAdd?.rect.left).toBe(0);
    expect(leftAdd?.rect.width).toBeCloseTo(350);

    // Top outer 15% below the 30px header (y = 50 + 60 = 110 -> py = 0.10 < 0.15)
    const topAdd = computeWorkingDropOverlay({
      workingRect,
      clientX: 600,
      clientY: 110,
      dragKind: 'think',
      paneCount: 2,
      headerPane: null,
      targetPane: { paneId: 'Pane1', rect: paneRect },
    });
    expect(topAdd?.ghost).toBe('added');
    expect(topAdd?.dir).toBe('top');
    expect(topAdd?.rect).toEqual({ left: 0, top: 0, width: 1000, height: 600 * WORKING_DROP_ADD_FRACTION });

    // Bottom outer 15% (y = 50 + 570 = 620 -> py = 0.95)
    const bottomAdd = computeWorkingDropOverlay({
      workingRect,
      clientX: 600,
      clientY: 620,
      dragKind: 'think',
      paneCount: 2,
      headerPane: null,
      targetPane: { paneId: 'Pane1', rect: paneRect },
    });
    expect(bottomAdd?.ghost).toBe('added');
    expect(bottomAdd?.dir).toBe('bottom');
    expect(bottomAdd?.rect.top).toBeCloseTo(600 * (1 - WORKING_DROP_ADD_FRACTION));
  });

  it('shows divided ghost (never replaced) when hovering inside a Pane body in all 4 directions', () => {
    const rightPaneRect = { left: 600, top: 50, width: 500, height: 600 };

    // Inside rightPane, left side of its center (center is 850, 350) -> divided left
    const splitLeft = computeWorkingDropOverlay({
      workingRect,
      clientX: 700, // px = 0.60 (inner), ax = (700-600)/500 - 0.5 = -0.30
      clientY: 350, // py = 0.50 (inner), ay = 0
      dragKind: 'think',
      paneCount: 2,
      headerPane: null,
      targetPane: { paneId: 'Pane2', rect: rightPaneRect },
    });
    expect(splitLeft?.ghost).toBe('divided');
    expect(splitLeft?.action).toBe('split');
    expect(splitLeft?.dir).toBe('left');
    expect(splitLeft?.targetPaneId).toBe('Pane2');
    expect(splitLeft?.rect).toEqual({ left: 500, top: 0, width: 250, height: 600 });
    expect(getWorkingDropGhostLabel(splitLeft!)).toBe('ペイン分割（左）');

    // Inside rightPane, right side (not in outer 15% of workingRect: x <= 950) -> divided right
    const splitRight = computeWorkingDropOverlay({
      workingRect,
      clientX: 930, // px = 0.83 (inner), ax = +0.16
      clientY: 350,
      dragKind: 'think',
      paneCount: 2,
      headerPane: null,
      targetPane: { paneId: 'Pane2', rect: rightPaneRect },
    });
    expect(splitRight?.ghost).toBe('divided');
    expect(splitRight?.dir).toBe('right');
    expect(splitRight?.rect).toEqual({ left: 750, top: 0, width: 250, height: 600 });

    // Inside rightPane, upper side -> divided top
    const splitTop = computeWorkingDropOverlay({
      workingRect,
      clientX: 850,
      clientY: 200, // py = 0.25 (inner), ay = -0.25
      dragKind: 'think',
      paneCount: 2,
      headerPane: null,
      targetPane: { paneId: 'Pane2', rect: rightPaneRect },
    });
    expect(splitTop?.ghost).toBe('divided');
    expect(splitTop?.dir).toBe('top');
    expect(splitTop?.rect).toEqual({ left: 500, top: 0, width: 500, height: 300 });

    // Inside rightPane, lower side -> divided bottom
    const splitBottom = computeWorkingDropOverlay({
      workingRect,
      clientX: 850,
      clientY: 500, // py = 0.75 (inner), ay = +0.25
      dragKind: 'think',
      paneCount: 2,
      headerPane: null,
      targetPane: { paneId: 'Pane2', rect: rightPaneRect },
    });
    expect(splitBottom?.ghost).toBe('divided');
    expect(splitBottom?.dir).toBe('bottom');
    expect(splitBottom?.rect).toEqual({ left: 500, top: 300, width: 500, height: 300 });
  });

  it('excludes self pane when dragging an existing Pane', () => {
    const pane1Rect = { left: 100, top: 50, width: 500, height: 600 };
    const overSelfHeader = computeWorkingDropOverlay({
      workingRect,
      clientX: 250,
      clientY: 60,
      dragKind: 'pane',
      paneCount: 2,
      headerPane: { paneId: 'Pane1', rect: pane1Rect },
      targetPane: { paneId: 'Pane1', rect: pane1Rect },
      excludePaneId: 'Pane1',
    });
    expect(overSelfHeader).toBeNull();

    const overOtherHeader = computeWorkingDropOverlay({
      workingRect,
      clientX: 750,
      clientY: 60,
      dragKind: 'pane',
      paneCount: 2,
      headerPane: { paneId: 'Pane2', rect: { left: 600, top: 50, width: 500, height: 600 } },
      targetPane: { paneId: 'Pane2', rect: { left: 600, top: 50, width: 500, height: 600 } },
      excludePaneId: 'Pane1',
    });
    expect(overOtherHeader?.ghost).toBe('replaced');
    expect(getWorkingDropGhostLabel(overOtherHeader!)).toBe('ペイン入替');
  });

  it('splits, adds at outer edge, and replaces cleanly in PsccController', async () => {
    const host = createDndTestHost();
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();

    const pane1Id = ctrl.getSnapshot().panes[0].id;
    await ctrl.openThinkInPane(pane1Id, '2026-12-24-100001');

    // 1. Split Pane1 downward (strategy='split', placement='bottom') -> vertical group [Pane1, Pane2]
    ctrl.dropThinkOnPane('2026-12-24-100002', pane1Id, {
      mode: 'load',
      strategy: 'split',
      placement: 'bottom',
    });
    await new Promise((r) => setTimeout(r, 15));

    let snap = ctrl.getSnapshot();
    expect(snap.panes).toHaveLength(2);
    expect(snap.panes[0].thinkid).toBe('2026-12-24-100001');
    expect(snap.panes[1].thinkid).toBe('2026-12-24-100002');
    const pane2Id = snap.panes[1].id;
    expect(snap.layout.orientation).toBe('vertical');
    expect(getLayoutPaneOrder(snap.layout)).toEqual([pane1Id, pane2Id]);

    // 2. Add Pane at right outer edge (strategy='add', placement='right') -> root becomes horizontal [group(Pane1,Pane2), Pane3]
    ctrl.dropThinkOnPane('2026-12-24-100003', undefined, {
      mode: 'load',
      strategy: 'add',
      placement: 'right',
    });
    await new Promise((r) => setTimeout(r, 15));

    snap = ctrl.getSnapshot();
    expect(snap.panes).toHaveLength(3);
    expect(snap.layout.orientation).toBe('horizontal');
    expect(snap.layout.children).toHaveLength(2);
    expect(snap.layout.children[0].type).toBe('group');
    expect(snap.layout.children[1].type).toBe('pane');
    const pane3 = snap.panes.find((p) => p.thinkid === '2026-12-24-100003');
    expect(pane3).toBeDefined();
    // table Think opens in canonical Datagrid mode
    expect(pane3?.displayMode).toBe('Datagrid');

    // 3. Replace Pane1 via titlebar drop (strategy='replace', placement='replace') -> still 3 panes, Pane1 now shows delta HTML
    ctrl.dropThinkOnPane('2026-12-24-100004', pane1Id, {
      mode: 'load',
      strategy: 'replace',
      placement: 'replace',
    });
    await new Promise((r) => setTimeout(r, 15));

    snap = ctrl.getSnapshot();
    expect(snap.panes).toHaveLength(3);
    const updatedPane1 = snap.panes.find((p) => p.id === pane1Id);
    expect(updatedPane1?.thinkid).toBe('2026-12-24-100004');

    // 4. Split Pane3 to its left with a chat Think -> opens in Chat mode, total 4 panes
    ctrl.dropThinkOnPane('2026-12-24-100005', pane3!.id, {
      mode: 'load',
      strategy: 'split',
      placement: 'left',
    });
    await new Promise((r) => setTimeout(r, 15));

    snap = ctrl.getSnapshot();
    expect(snap.panes).toHaveLength(4);
    const pane4 = snap.panes.find((p) => p.thinkid === '2026-12-24-100005');
    expect(pane4?.displayMode).toBe('Chat');

    // 5. movePaneToEdge moves pane4 to the bottom outer edge of root
    expect(ctrl.movePaneToEdge(pane4!.id, 'bottom')).toBe(true);
    snap = ctrl.getSnapshot();
    expect(snap.layout.orientation).toBe('vertical');
    const lastChild = snap.layout.children[snap.layout.children.length - 1];
    expect(lastChild.type).toBe('pane');
    if (lastChild.type === 'pane') {
      expect(lastChild.paneId).toBe(pane4!.id);
    }
  });
});
