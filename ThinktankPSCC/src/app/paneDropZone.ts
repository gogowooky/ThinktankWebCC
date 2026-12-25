import type { PaneEdgeDirection } from './paneLayout.ts';

/** Outer edge fraction of the Working area that triggers root-edge Pane Add (`added` ghost). */
export const WORKING_DROP_OUTER_RATIO = 0.15;

/** Preview width/height fraction of the Working area shown for Pane Add (`added` ghost). */
export const WORKING_DROP_ADD_FRACTION = 0.35;

export type WorkingDropGhostKind = 'added' | 'divided' | 'replaced';
export type WorkingDropAction = 'add' | 'split' | 'replace';
export type WorkingDropDragKind = 'think' | 'pane';

export interface WorkingDropRect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export interface WorkingDropPaneHit {
  readonly paneId: string;
  readonly rect: WorkingDropRect;
}

export interface ComputeWorkingDropInput {
  readonly workingRect: WorkingDropRect;
  readonly clientX: number;
  readonly clientY: number;
  readonly dragKind: WorkingDropDragKind;
  readonly paneCount: number;
  readonly headerPane: WorkingDropPaneHit | null;
  readonly targetPane: WorkingDropPaneHit | null;
  readonly excludePaneId?: string | null;
}

export interface WorkingDropOverlay {
  readonly dragKind: WorkingDropDragKind;
  readonly action: WorkingDropAction;
  readonly ghost: WorkingDropGhostKind;
  readonly dir: PaneEdgeDirection;
  readonly targetPaneId?: string;
  /** Overlay rectangle relative to the `.pscc-working` container. */
  readonly rect: WorkingDropRect;
}

const DIR_LABELS: Readonly<Record<PaneEdgeDirection, string>> = {
  left: '左',
  right: '右',
  top: '上',
  bottom: '下',
};

/**
 * Compute the Working-area drop overlay following canonical `useWorkingPanelDrop.ts` rules:
 * 1. Dropping on a Pane title bar (`.pscc-pane-header`) -> `replaced` ghost covering that Pane
 *    (Think: replace file in that Pane; Pane drag: swap the two Panes).
 * 2. Dropping in the outer 15% rim of the Working area (or when empty) -> `added` ghost along
 *    the full outer edge (35% strip) to add/move a Pane at the root layout edge.
 * 3. Dropping inside a Pane's content area -> `divided` ghost covering 50% of that Pane on the
 *    nearest of the 4 sides (`left` / `right` / `top` / `bottom`) to split that Pane.
 */
export function computeWorkingDropOverlay(
  input: ComputeWorkingDropInput,
): WorkingDropOverlay | null {
  const { workingRect, clientX, clientY, dragKind, paneCount, headerPane, targetPane, excludePaneId } =
    input;

  if (workingRect.width <= 0 || workingRect.height <= 0) return null;

  // 1. Pane title bar -> file replace (Think) or pane swap (Pane)
  if (headerPane) {
    if (excludePaneId && headerPane.paneId === excludePaneId) return null;
    return {
      dragKind,
      action: 'replace',
      ghost: 'replaced',
      dir: 'right',
      targetPaneId: headerPane.paneId,
      rect: {
        left: headerPane.rect.left - workingRect.left,
        top: headerPane.rect.top - workingRect.top,
        width: headerPane.rect.width,
        height: headerPane.rect.height,
      },
    };
  }

  // 2. Empty Working area -> full-area add ghost
  if (paneCount <= 0) {
    return {
      dragKind,
      action: 'add',
      ghost: 'added',
      dir: 'right',
      rect: {
        left: 0,
        top: 0,
        width: workingRect.width,
        height: workingRect.height,
      },
    };
  }

  // 3. Outer 15% rim of Working area -> root-edge Pane Add (`added` ghost)
  const px = (clientX - workingRect.left) / workingRect.width;
  const py = (clientY - workingRect.top) / workingRect.height;
  const dl = px;
  const dr = 1 - px;
  const dt = py;
  const db = 1 - py;
  const minDist = Math.min(dl, dr, dt, db);

  if (minDist < WORKING_DROP_OUTER_RATIO) {
    if (dragKind === 'pane' && paneCount <= 1) return null;
    const dir: PaneEdgeDirection =
      minDist === dl ? 'left' : minDist === dr ? 'right' : minDist === dt ? 'top' : 'bottom';
    const fw = workingRect.width * WORKING_DROP_ADD_FRACTION;
    const fh = workingRect.height * WORKING_DROP_ADD_FRACTION;
    const rect: WorkingDropRect =
      dir === 'left'
        ? { left: 0, top: 0, width: fw, height: workingRect.height }
        : dir === 'right'
          ? { left: workingRect.width - fw, top: 0, width: fw, height: workingRect.height }
          : dir === 'top'
            ? { left: 0, top: 0, width: workingRect.width, height: fh }
            : { left: 0, top: workingRect.height - fh, width: workingRect.width, height: fh };

    return {
      dragKind,
      action: 'add',
      ghost: 'added',
      dir,
      rect,
    };
  }

  // 4. Inner area over a specific Pane -> 4-way Pane Split (`divided` ghost)
  if (!targetPane) return null;
  if (excludePaneId && targetPane.paneId === excludePaneId) return null;
  if (targetPane.rect.width <= 0 || targetPane.rect.height <= 0) return null;

  const ax = (clientX - targetPane.rect.left) / targetPane.rect.width - 0.5;
  const ay = (clientY - targetPane.rect.top) / targetPane.rect.height - 0.5;
  const dir: PaneEdgeDirection =
    Math.abs(ax) >= Math.abs(ay) ? (ax < 0 ? 'left' : 'right') : ay < 0 ? 'top' : 'bottom';

  const aLeft = targetPane.rect.left - workingRect.left;
  const aTop = targetPane.rect.top - workingRect.top;
  const aW = targetPane.rect.width;
  const aH = targetPane.rect.height;
  const rect: WorkingDropRect =
    dir === 'left'
      ? { left: aLeft, top: aTop, width: aW / 2, height: aH }
      : dir === 'right'
        ? { left: aLeft + aW / 2, top: aTop, width: aW / 2, height: aH }
        : dir === 'top'
          ? { left: aLeft, top: aTop, width: aW, height: aH / 2 }
          : { left: aLeft, top: aTop + aH / 2, width: aW, height: aH / 2 };

  return {
    dragKind,
    action: 'split',
    ghost: 'divided',
    dir,
    targetPaneId: targetPane.paneId,
    rect,
  };
}

/** Human-readable Japanese label shown inside the drop ghost overlay. */
export function getWorkingDropGhostLabel(overlay: WorkingDropOverlay): string {
  const dirLabel = DIR_LABELS[overlay.dir];
  if (overlay.dragKind === 'pane') {
    if (overlay.ghost === 'replaced') return 'ペイン入替';
    if (overlay.ghost === 'added') return `ペイン端へ移動（${dirLabel}）`;
    return `ペイン分割移動（${dirLabel}）`;
  }
  if (overlay.ghost === 'replaced') return 'ペイン置換';
  if (overlay.ghost === 'added') return `ペイン追加（${dirLabel}）`;
  return `ペイン分割（${dirLabel}）`;
}
