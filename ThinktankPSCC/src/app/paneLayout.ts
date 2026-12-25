export type PaneKind = 'editor' | 'reference' | 'html';
export type SplitDirection = 'right' | 'down';
export type SplitOrientation = 'horizontal' | 'vertical';

export interface PaneLeafNode {
  readonly type: 'pane';
  readonly paneId: string;
  readonly ratio: number;
}

export interface PaneGroupNode {
  readonly type: 'group';
  readonly id: string;
  readonly orientation: SplitOrientation;
  readonly ratio: number;
  readonly children: readonly PaneLayoutNode[];
}

export type PaneLayoutNode = PaneLeafNode | PaneGroupNode;

export const MIN_PANE_RATIO = 10;

let groupSeq = 1;
function nextGroupId(): string {
  return `grp-${groupSeq++}`;
}

function roundRatio(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Normalize sibling ratios so they are positive, respect minRatio when feasible, and sum to 100. */
export function normalizeChildrenRatios(
  children: readonly PaneLayoutNode[],
  minRatio = MIN_PANE_RATIO,
): PaneLayoutNode[] {
  if (children.length === 0) return [];
  if (children.length === 1) {
    return [{ ...children[0], ratio: 100 }];
  }

  const effectiveMin = Math.min(minRatio, 100 / children.length);
  const raw = children.map((c) => (Number.isFinite(c.ratio) && c.ratio > 0 ? c.ratio : 100 / children.length));
  const sum = raw.reduce((a, b) => a + b, 0);
  const scaled = raw.map((r) => Math.max(effectiveMin, (r / sum) * 100));
  const scaledSum = scaled.reduce((a, b) => a + b, 0);
  const normalized = scaled.map((r) => roundRatio((r / scaledSum) * 100));

  // Fix rounding drift on the last child so sum is exactly 100.00
  const prefixSum = normalized.slice(0, -1).reduce((a, b) => a + b, 0);
  normalized[normalized.length - 1] = roundRatio(100 - prefixSum);

  return children.map((child, idx) => ({ ...child, ratio: normalized[idx] }));
}

export function createSinglePaneLayout(paneId: string): PaneGroupNode {
  return {
    type: 'group',
    id: 'root',
    orientation: 'horizontal',
    ratio: 100,
    children: [{ type: 'pane', paneId, ratio: 100 }],
  };
}

/** Depth-first left-to-right, top-to-bottom display order of all pane IDs in the layout. */
export function getLayoutPaneOrder(node: PaneLayoutNode): string[] {
  if (node.type === 'pane') return [node.paneId];
  const out: string[] = [];
  for (const child of node.children) {
    out.push(...getLayoutPaneOrder(child));
  }
  return out;
}

export function layoutContainsPane(node: PaneLayoutNode, paneId: string): boolean {
  if (node.type === 'pane') return node.paneId === paneId;
  return node.children.some((c) => layoutContainsPane(c, paneId));
}

function insertRecursive(
  group: PaneGroupNode,
  anchorPaneId: string,
  newPaneId: string,
  desiredOrientation: SplitOrientation,
): { node: PaneGroupNode; inserted: boolean } {
  // Check direct leaf children first
  const directIdx = group.children.findIndex(
    (c) => c.type === 'pane' && c.paneId === anchorPaneId,
  );
  if (directIdx >= 0) {
    const anchor = group.children[directIdx] as PaneLeafNode;
    if (group.orientation === desiredOrientation) {
      // Split the anchor's ratio equally between anchor and newPane inside this same axis group
      const half = Math.max(MIN_PANE_RATIO, anchor.ratio / 2);
      const nextChildren = [...group.children];
      nextChildren[directIdx] = { ...anchor, ratio: half };
      nextChildren.splice(directIdx + 1, 0, {
        type: 'pane',
        paneId: newPaneId,
        ratio: half,
      });
      return {
        node: {
          ...group,
          children: normalizeChildrenRatios(nextChildren),
        },
        inserted: true,
      };
    }

    // Different axis requested: wrap [anchor, newPane] into a nested group occupying anchor's ratio
    const nested: PaneGroupNode = {
      type: 'group',
      id: nextGroupId(),
      orientation: desiredOrientation,
      ratio: anchor.ratio,
      children: [
        { type: 'pane', paneId: anchor.paneId, ratio: 50 },
        { type: 'pane', paneId: newPaneId, ratio: 50 },
      ],
    };
    const nextChildren = [...group.children];
    nextChildren[directIdx] = nested;
    return {
      node: {
        ...group,
        children: normalizeChildrenRatios(nextChildren),
      },
      inserted: true,
    };
  }

  // Recurse into child groups
  for (let i = 0; i < group.children.length; i++) {
    const child = group.children[i];
    if (child.type !== 'group') continue;
    const res = insertRecursive(child, anchorPaneId, newPaneId, desiredOrientation);
    if (res.inserted) {
      const nextChildren = [...group.children];
      nextChildren[i] = res.node;
      return {
        node: { ...group, children: nextChildren },
        inserted: true,
      };
    }
  }

  return { node: group, inserted: false };
}

/**
 * Insert `newPaneId` relative to `anchorPaneId` (`dir: 'right'` -> horizontal, `'down'` -> vertical).
 * Falls back to appending at the end of root if `anchorPaneId` is not found.
 */
export function insertPaneInLayout(
  root: PaneGroupNode,
  anchorPaneId: string,
  newPaneId: string,
  dir: SplitDirection = 'right',
): PaneGroupNode {
  const desiredOrientation: SplitOrientation = dir === 'down' ? 'vertical' : 'horizontal';
  const res = insertRecursive(root, anchorPaneId, newPaneId, desiredOrientation);
  if (res.inserted) return res.node;

  const nextChildren: PaneLayoutNode[] = [
    ...root.children,
    { type: 'pane', paneId: newPaneId, ratio: 100 / (root.children.length + 1) },
  ];
  return {
    ...root,
    children: normalizeChildrenRatios(nextChildren),
  };
}

function removeRecursive(node: PaneLayoutNode, paneId: string): PaneLayoutNode | null {
  if (node.type === 'pane') {
    return node.paneId === paneId ? null : node;
  }

  const remaining: PaneLayoutNode[] = [];
  for (const child of node.children) {
    const res = removeRecursive(child, paneId);
    if (res !== null) remaining.push(res);
  }

  if (remaining.length === 0) return null;

  // Collapse non-root single-child group while preserving its ratio in parent
  if (node.id !== 'root' && remaining.length === 1) {
    return { ...remaining[0], ratio: node.ratio };
  }

  return {
    ...node,
    children: normalizeChildrenRatios(remaining),
  };
}

/** Remove `paneId` from layout, collapsing redundant single-child groups and re-normalizing ratios. */
export function removePaneFromLayout(root: PaneGroupNode, paneId: string): PaneGroupNode | null {
  const res = removeRecursive(root, paneId);
  if (!res) return null;
  if (res.type === 'pane') {
    return createSinglePaneLayout(res.paneId);
  }
  // If root has a single nested group child, flatten it to root
  if (res.children.length === 1 && res.children[0].type === 'group') {
    const inner = res.children[0];
    return {
      ...inner,
      id: 'root',
      ratio: 100,
      children: normalizeChildrenRatios(inner.children),
    };
  }
  return {
    ...res,
    id: 'root',
    ratio: 100,
    children: normalizeChildrenRatios(res.children),
  };
}

/**
 * Resize the boundary between `children[splitterIndex]` and `children[splitterIndex + 1]`
 * inside the group identified by `groupId` by `deltaPercent` (in container percentage points).
 */
export function resizeAdjacentChildren(
  root: PaneGroupNode,
  groupId: string,
  splitterIndex: number,
  deltaPercent: number,
  minRatio = MIN_PANE_RATIO,
): PaneGroupNode {
  if (!Number.isFinite(deltaPercent) || deltaPercent === 0) return root;

  function walk(group: PaneGroupNode): PaneGroupNode {
    if (group.id === groupId) {
      if (splitterIndex < 0 || splitterIndex + 1 >= group.children.length) return group;
      const left = group.children[splitterIndex];
      const right = group.children[splitterIndex + 1];
      const combined = left.ratio + right.ratio;
      const effectiveMin = Math.min(minRatio, combined / 2);
      const nextLeft = Math.max(effectiveMin, Math.min(combined - effectiveMin, left.ratio + deltaPercent));
      const nextRight = combined - nextLeft;
      const nextChildren = [...group.children];
      nextChildren[splitterIndex] = { ...left, ratio: roundRatio(nextLeft) };
      nextChildren[splitterIndex + 1] = { ...right, ratio: roundRatio(nextRight) };
      return {
        ...group,
        children: normalizeChildrenRatios(nextChildren, minRatio),
      };
    }

    let changed = false;
    const nextChildren = group.children.map((child) => {
      if (child.type !== 'group') return child;
      const updated = walk(child);
      if (updated !== child) changed = true;
      return updated;
    });
    return changed ? { ...group, children: nextChildren } : group;
  }

  return walk(root);
}

export function serializePaneLayout(root: PaneGroupNode): string {
  return JSON.stringify(root);
}

function sanitizeNode(
  raw: unknown,
  validPaneIds: ReadonlySet<string>,
  seen: Set<string>,
  isRoot: boolean,
): PaneLayoutNode | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  if (obj.type === 'pane') {
    if (typeof obj.paneId !== 'string' || !validPaneIds.has(obj.paneId) || seen.has(obj.paneId)) {
      return null;
    }
    seen.add(obj.paneId);
    const ratio = typeof obj.ratio === 'number' && Number.isFinite(obj.ratio) && obj.ratio > 0 ? obj.ratio : 50;
    return { type: 'pane', paneId: obj.paneId, ratio };
  }

  if (obj.type === 'group') {
    const orientation: SplitOrientation = obj.orientation === 'vertical' ? 'vertical' : 'horizontal';
    const id = isRoot ? 'root' : typeof obj.id === 'string' && obj.id ? obj.id : nextGroupId();
    const ratio = typeof obj.ratio === 'number' && Number.isFinite(obj.ratio) && obj.ratio > 0 ? obj.ratio : 100;
    const rawChildren = Array.isArray(obj.children) ? obj.children : [];
    const cleanChildren: PaneLayoutNode[] = [];
    for (const c of rawChildren) {
      const sanitized = sanitizeNode(c, validPaneIds, seen, false);
      if (sanitized) cleanChildren.push(sanitized);
    }
    if (cleanChildren.length === 0) return null;
    if (!isRoot && cleanChildren.length === 1) {
      return { ...cleanChildren[0], ratio };
    }
    return {
      type: 'group',
      id,
      orientation,
      ratio: isRoot ? 100 : ratio,
      children: normalizeChildrenRatios(cleanChildren),
    };
  }

  return null;
}

/**
 * Parse a persisted `WorkingPanel.Panes.Layout` JSON string, pruning missing pane IDs
 * and appending any valid pane IDs that were omitted.
 */
export function parsePaneLayout(
  rawJson: string,
  validPaneIds: readonly string[],
): PaneGroupNode | null {
  if (!rawJson || rawJson === 'null' || validPaneIds.length === 0) return null;
  try {
    const parsed = JSON.parse(rawJson) as unknown;
    const validSet = new Set(validPaneIds);
    const seen = new Set<string>();
    const sanitized = sanitizeNode(parsed, validSet, seen, true);
    if (!sanitized) return null;

    let root: PaneGroupNode =
      sanitized.type === 'group'
        ? { ...sanitized, id: 'root', ratio: 100 }
        : createSinglePaneLayout(sanitized.paneId);

    // Append any valid panes missing from the saved tree
    for (const pid of validPaneIds) {
      if (!seen.has(pid)) {
        const order = getLayoutPaneOrder(root);
        const anchor = order[order.length - 1];
        root = insertPaneInLayout(root, anchor, pid, 'right');
      }
    }

    return {
      ...root,
      children: normalizeChildrenRatios(root.children),
    };
  } catch {
    return null;
  }
}

/** Build a balanced horizontal layout for a list of pane IDs. */
export function createHorizontalPaneLayout(paneIds: readonly string[]): PaneGroupNode {
  if (paneIds.length === 0) {
    return { type: 'group', id: 'root', orientation: 'horizontal', ratio: 100, children: [] };
  }
  const each = 100 / paneIds.length;
  return {
    type: 'group',
    id: 'root',
    orientation: 'horizontal',
    ratio: 100,
    children: normalizeChildrenRatios(
      paneIds.map((paneId) => ({ type: 'pane' as const, paneId, ratio: each })),
    ),
  };
}

export type PaneDropPlacement = 'swap' | 'left' | 'right' | 'top' | 'bottom';

/** Swap two pane leaf positions in place inside the BSP layout tree. */
export function swapPanesInLayout(
  root: PaneGroupNode,
  paneA: string,
  paneB: string,
): PaneGroupNode {
  if (paneA === paneB) return root;
  if (!layoutContainsPane(root, paneA) || !layoutContainsPane(root, paneB)) return root;

  function walk(node: PaneLayoutNode): PaneLayoutNode {
    if (node.type === 'pane') {
      if (node.paneId === paneA) return { ...node, paneId: paneB };
      if (node.paneId === paneB) return { ...node, paneId: paneA };
      return node;
    }
    return { ...node, children: node.children.map(walk) };
  }

  return walk(root) as PaneGroupNode;
}

function insertRelativeRecursive(
  group: PaneGroupNode,
  anchorPaneId: string,
  newPaneId: string,
  placement: Exclude<PaneDropPlacement, 'swap'>,
): { node: PaneGroupNode; inserted: boolean } {
  const desiredOrientation: SplitOrientation =
    placement === 'top' || placement === 'bottom' ? 'vertical' : 'horizontal';
  const before = placement === 'left' || placement === 'top';

  const directIdx = group.children.findIndex(
    (c) => c.type === 'pane' && c.paneId === anchorPaneId,
  );
  if (directIdx >= 0) {
    const anchor = group.children[directIdx] as PaneLeafNode;
    if (group.orientation === desiredOrientation || (group.id === 'root' && group.children.length === 1)) {
      const half = Math.max(MIN_PANE_RATIO, anchor.ratio / 2);
      const nextChildren = [...group.children];
      nextChildren[directIdx] = { ...anchor, ratio: half };
      const newLeaf: PaneLeafNode = { type: 'pane', paneId: newPaneId, ratio: half };
      nextChildren.splice(before ? directIdx : directIdx + 1, 0, newLeaf);
      return {
        node: {
          ...group,
          orientation: desiredOrientation,
          children: normalizeChildrenRatios(nextChildren),
        },
        inserted: true,
      };
    }

    const pair: PaneLayoutNode[] = before
      ? [
          { type: 'pane', paneId: newPaneId, ratio: 50 },
          { type: 'pane', paneId: anchor.paneId, ratio: 50 },
        ]
      : [
          { type: 'pane', paneId: anchor.paneId, ratio: 50 },
          { type: 'pane', paneId: newPaneId, ratio: 50 },
        ];
    const nested: PaneGroupNode = {
      type: 'group',
      id: nextGroupId(),
      orientation: desiredOrientation,
      ratio: anchor.ratio,
      children: pair,
    };
    const nextChildren = [...group.children];
    nextChildren[directIdx] = nested;
    return {
      node: { ...group, children: normalizeChildrenRatios(nextChildren) },
      inserted: true,
    };
  }

  for (let i = 0; i < group.children.length; i++) {
    const child = group.children[i];
    if (child.type !== 'group') continue;
    const res = insertRelativeRecursive(child, anchorPaneId, newPaneId, placement);
    if (res.inserted) {
      const nextChildren = [...group.children];
      nextChildren[i] = res.node;
      return { node: { ...group, children: nextChildren }, inserted: true };
    }
  }
  return { node: group, inserted: false };
}

/**
 * Move an existing pane (`sourcePaneId`) relative to `targetPaneId` (`swap` | `left` | `right` | `top` | `bottom`).
 */
export function movePaneInLayout(
  root: PaneGroupNode,
  sourcePaneId: string,
  targetPaneId: string,
  placement: PaneDropPlacement,
): PaneGroupNode {
  if (sourcePaneId === targetPaneId) return root;
  if (!layoutContainsPane(root, sourcePaneId) || !layoutContainsPane(root, targetPaneId)) {
    return root;
  }
  if (placement === 'swap') {
    return swapPanesInLayout(root, sourcePaneId, targetPaneId);
  }
  const withoutSource = removePaneFromLayout(root, sourcePaneId);
  if (!withoutSource) return root;
  const res = insertRelativeRecursive(withoutSource, targetPaneId, sourcePaneId, placement);
  return res.inserted ? res.node : insertPaneInLayout(withoutSource, targetPaneId, sourcePaneId, placement === 'bottom' ? 'down' : 'right');
}

export type PaneEdgeDirection = 'left' | 'right' | 'top' | 'bottom';

/** Insert a new pane relative to `anchorPaneId` on any of the 4 sides (`left` | `right` | `top` | `bottom`). */
export function insertPaneRelative(
  root: PaneGroupNode,
  anchorPaneId: string,
  newPaneId: string,
  dir: PaneEdgeDirection,
): PaneGroupNode {
  const res = insertRelativeRecursive(root, anchorPaneId, newPaneId, dir);
  if (res.inserted) return res.node;
  return insertPaneAtEdge(root, newPaneId, dir);
}

/** Insert a new pane at the outer edge of the root layout (`left` | `right` | `top` | `bottom`). */
export function insertPaneAtEdge(
  root: PaneGroupNode,
  newPaneId: string,
  dir: PaneEdgeDirection,
): PaneGroupNode {
  const desiredOrientation: SplitOrientation =
    dir === 'top' || dir === 'bottom' ? 'vertical' : 'horizontal';
  const before = dir === 'left' || dir === 'top';
  const newLeaf: PaneLeafNode = { type: 'pane', paneId: newPaneId, ratio: 100 / (root.children.length + 1) };

  if (root.orientation === desiredOrientation) {
    const nextChildren = before ? [newLeaf, ...root.children] : [...root.children, newLeaf];
    return {
      ...root,
      children: normalizeChildrenRatios(nextChildren),
    };
  }

  const wrappedOld: PaneGroupNode = {
    ...root,
    id: nextGroupId(),
    ratio: 75,
  };
  const edgeLeaf: PaneLeafNode = { type: 'pane', paneId: newPaneId, ratio: 25 };
  return {
    type: 'group',
    id: 'root',
    orientation: desiredOrientation,
    ratio: 100,
    children: normalizeChildrenRatios(before ? [edgeLeaf, wrappedOld] : [wrappedOld, edgeLeaf]),
  };
}

/** Move an existing pane (`sourcePaneId`) to the outer edge (`left` | `right` | `top` | `bottom`) of the root layout. */
export function movePaneToEdgeInLayout(
  root: PaneGroupNode,
  sourcePaneId: string,
  dir: PaneEdgeDirection,
): PaneGroupNode {
  if (!layoutContainsPane(root, sourcePaneId)) return root;
  if (getLayoutPaneOrder(root).length <= 1) return root;
  const withoutSource = removePaneFromLayout(root, sourcePaneId);
  if (!withoutSource) return root;
  return insertPaneAtEdge(withoutSource, sourcePaneId, dir);
}

/** Equalize ratios of all groups matching the requested orientation (`horizontal` for width, `vertical` for height). */
export function equalizePaneLayout(
  root: PaneGroupNode,
  orientation: SplitOrientation,
): PaneGroupNode {
  function walk(group: PaneGroupNode): PaneGroupNode {
    const mapped = group.children.map((child) => (child.type === 'group' ? walk(child) : child));
    if (group.orientation === orientation && mapped.length > 0) {
      const equal = 100 / mapped.length;
      return {
        ...group,
        children: normalizeChildrenRatios(mapped.map((c) => ({ ...c, ratio: equal }))),
      };
    }
    return {
      ...group,
      children: mapped,
    };
  }
  return walk(root);
}


