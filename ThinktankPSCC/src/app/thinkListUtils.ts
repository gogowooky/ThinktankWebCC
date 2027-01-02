import { VALID_CATEGORIES } from '../vault/mdFormat.ts';

export type ThinkListPanelId = 'Thinktank' | 'Seeds';

export type ListColumnField =
  | 'Bundle'
  | 'Name'
  | 'CreatedAt'
  | 'ID'
  | 'UpdatedAt'
  | 'UpdatedID'
  | 'ContentType'
  | 'Keywords'
  | 'RelatedIDs';

export type SortField = 'None' | ListColumnField;
export type SortDir = 'asc' | 'desc';

export interface ListColumnConfig {
  readonly field: ListColumnField;
  readonly label: string;
  readonly visible: boolean;
}

export type FilterFieldKey = 'title' | 'createdDate' | 'updatedDate' | 'content' | 'type';

export interface FilterFieldVisibility {
  readonly title: boolean;
  readonly createdDate: boolean;
  readonly updatedDate: boolean;
  readonly content: boolean;
  readonly type: boolean;
}

export const ALL_FILTER_FIELDS: readonly FilterFieldKey[] = [
  'title',
  'createdDate',
  'updatedDate',
  'content',
  'type',
];

export const COLUMN_LABELS: Readonly<Record<ListColumnField, string>> = {
  Bundle: 'Project',
  Name: 'タイトル',
  CreatedAt: '作成日',
  ID: 'ID',
  UpdatedAt: '更新日',
  UpdatedID: '更新日ID',
  ContentType: '種別',
  Keywords: 'キーワード',
  RelatedIDs: '関連ID',
};

export const DEFAULT_LIST_COLUMNS: readonly ListColumnConfig[] = [
  { field: 'Bundle', label: 'Project', visible: false },
  { field: 'Name', label: 'タイトル', visible: true },
  { field: 'CreatedAt', label: '作成日', visible: true },
  { field: 'ID', label: 'ID', visible: false },
  { field: 'UpdatedAt', label: '更新日', visible: true },
  { field: 'UpdatedID', label: '更新日ID', visible: false },
  { field: 'ContentType', label: '種別', visible: false },
  { field: 'Keywords', label: 'キーワード', visible: false },
  { field: 'RelatedIDs', label: '関連ID', visible: false },
];

export const ALL_CONTENT_TYPES: readonly string[] = [...VALID_CATEGORIES];

export function parseContentTypesCsv(csv: string): Set<string> {
  const valid = new Set(ALL_CONTENT_TYPES);
  const out = new Set<string>();
  for (const part of csv.split(',')) {
    const trimmed = part.trim().toLowerCase();
    const normalized = trimmed === 'html' ? 'page' : trimmed === 'bundle' ? 'project' : trimmed;
    if (normalized && valid.has(normalized)) out.add(normalized);
  }
  return out;
}

export function matchesKeyBindingSearch(haystack: string, query: string): boolean {
  const tokens = query
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s !== '-');
  if (tokens.length === 0) return true;
  const lower = haystack.toLowerCase();
  for (const rawToken of tokens) {
    if (rawToken.startsWith('-')) {
      const neg = rawToken.slice(1).trim().toLowerCase();
      if (!neg) continue;
      if (lower.includes(neg)) return false;
    } else {
      if (!lower.includes(rawToken.toLowerCase())) return false;
    }
  }
  return true;
}

export function serializeContentTypesCsv(types: ReadonlySet<string>): string {
  return ALL_CONTENT_TYPES.filter((t) => types.has(t)).join(',');
}

export function parseListColumns(rawJson: string): ListColumnConfig[] {
  const knownFields = new Set<ListColumnField>(DEFAULT_LIST_COLUMNS.map((c) => c.field));
  try {
    const parsed = JSON.parse(rawJson) as unknown;
    if (!Array.isArray(parsed)) return [...DEFAULT_LIST_COLUMNS];
    const seen = new Set<ListColumnField>();
    const out: ListColumnConfig[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const field = rec.field as ListColumnField;
      if (!knownFields.has(field) || seen.has(field)) continue;
      seen.add(field);
      out.push({
        field,
        label: COLUMN_LABELS[field],
        visible: Boolean(rec.visible),
      });
    }
    for (const def of DEFAULT_LIST_COLUMNS) {
      if (!seen.has(def.field)) out.push(def);
    }
    return out;
  } catch {
    return [...DEFAULT_LIST_COLUMNS];
  }
}

export function serializeListColumns(cols: readonly ListColumnConfig[]): string {
  return JSON.stringify(cols.map((c) => ({ field: c.field, visible: c.visible })));
}

export function parseFilterVisibility(csv: string): FilterFieldVisibility {
  const parts = new Set(
    csv
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );
  return {
    title: parts.has('title'),
    createdDate: parts.has('createdDate'),
    updatedDate: parts.has('updatedDate'),
    content: parts.has('content'),
    type: parts.has('type'),
  };
}

export function serializeFilterVisibility(vis: FilterFieldVisibility): string {
  return ALL_FILTER_FIELDS.filter((k) => vis[k]).join(',');
}

export function parseTitleHistory(rawJson: string): string[] {
  try {
    const parsed = JSON.parse(rawJson) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 20);
  } catch {
    return [];
  }
}

export function appendTitleHistory(current: readonly string[], query: string, max = 20): string[] {
  const trimmed = query.trim();
  if (!trimmed) return [...current];
  return [trimmed, ...current.filter((item) => item !== trimmed)].slice(0, max);
}

// ── Date range parsing (`+Nd`, `-Nd`, `+-Nd`, `@Nd` with y/m/w/d) ────────────

export type RangeSign = '+' | '-' | '+-' | '@';
export type RangeUnit = 'y' | 'm' | 'w' | 'd';

export interface ParsedDateRange {
  readonly sign: RangeSign;
  readonly value: number;
  readonly unit: RangeUnit;
}

export function parseDateRange(s: string): ParsedDateRange | null {
  const m = s.trim().match(/^(\+-|\+|-|@)(\d+)([ymwd])$/);
  if (!m) return null;
  return {
    sign: m[1] as RangeSign,
    value: parseInt(m[2], 10),
    unit: m[3] as RangeUnit,
  };
}

export function shiftDate(base: Date, delta: number, unit: RangeUnit): Date {
  const d = new Date(base);
  if (unit === 'y') d.setFullYear(d.getFullYear() + delta);
  else if (unit === 'm') d.setMonth(d.getMonth() + delta);
  else if (unit === 'w') d.setDate(d.getDate() + delta * 7);
  else d.setDate(d.getDate() + delta);
  return d;
}

export function formatIsoDate(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function toLocalDateKey(isoOrId: string): string {
  if (!isoOrId) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoOrId)) return isoOrId;
  if (/^\d{4}-\d{2}-\d{2}-\d{6}/.test(isoOrId)) return isoOrId.slice(0, 10);
  const parsed = new Date(isoOrId);
  if (!Number.isNaN(parsed.getTime())) {
    return formatIsoDate(parsed);
  }
  return isoOrId.slice(0, 10);
}

export function toLocalDateTimeId(isoOrId: string): string {
  if (!isoOrId) return '';
  const idMatch = /^(\d{4}-\d{2}-\d{2}-\d{6})/.exec(isoOrId);
  if (idMatch) return idMatch[1];
  const parsed = new Date(isoOrId);
  if (!Number.isNaN(parsed.getTime())) {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}-${pad(parsed.getHours())}${pad(parsed.getMinutes())}${pad(parsed.getSeconds())}`;
  }
  return isoOrId;
}

export interface ThinkColumnDisplayItem {
  readonly thinkid: string;
  readonly title: string;
  readonly category: string;
  readonly keywords: string;
  readonly relatedIds?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export function formatThinkColumnValue(
  field: ListColumnField,
  item: ThinkColumnDisplayItem,
  isPrimary: boolean,
  bundleNames?: Readonly<Record<string, string>>,
): string {
  switch (field) {
    case 'Name':
      return item.title;
    case 'CreatedAt': {
      const m = /^(\d{4}-\d{2}-\d{2})/.exec(item.thinkid);
      const date = m ? m[1] : toLocalDateKey(item.createdAt);
      return isPrimary ? date : `作:${date}`;
    }
    case 'ID':
      return item.thinkid;
    case 'UpdatedAt': {
      const date = toLocalDateKey(item.updatedAt);
      return isPrimary ? date : `更:${date}`;
    }
    case 'UpdatedID':
      return toLocalDateTimeId(item.updatedAt || item.thinkid);
    case 'ContentType':
      return item.category;
    case 'Keywords':
      return item.keywords ? `#${item.keywords}` : '';
    case 'RelatedIDs':
      return item.relatedIds ? `関連:${item.relatedIds}` : '';
    case 'Bundle': {
      const bName = bundleNames?.[item.thinkid];
      return bName ? `[${bName}]` : '';
    }
  }
}

export function sortThinkItems<T extends ThinkColumnDisplayItem>(
  items: readonly T[],
  sortField: SortField,
  sortOrder: SortDir,
  bundleNames?: ReadonlyMap<string, string>,
): T[] {
  if (sortField === 'None') return [...items];
  const dir = sortOrder === 'asc' ? 1 : -1;
  if (sortField === 'UpdatedAt' || sortField === 'UpdatedID') {
    return [...items].sort((a, b) => {
      const va = a.updatedAt || a.thinkid;
      const vb = b.updatedAt || b.thinkid;
      if (va !== vb) return (va < vb ? -1 : 1) * dir;
      return compareAscii(b.thinkid, a.thinkid);
    });
  }
  if (sortField === 'ID' || sortField === 'CreatedAt') {
    return [...items].sort((a, b) => compareAscii(a.thinkid, b.thinkid) * dir);
  }
  return [...items].sort((a, b) => {
    let va: string;
    let vb: string;
    switch (sortField) {
      case 'Bundle':
        va = bundleNames?.get(a.thinkid) ?? '';
        vb = bundleNames?.get(b.thinkid) ?? '';
        break;
      case 'Name':
        va = a.title;
        vb = b.title;
        break;
      case 'ContentType':
        va = a.category;
        vb = b.category;
        break;
      case 'Keywords':
        va = a.keywords;
        vb = b.keywords;
        break;
      case 'RelatedIDs':
        va = a.relatedIds ?? '';
        vb = b.relatedIds ?? '';
        break;
      default:
        va = '';
        vb = '';
    }
    const cmp = JA_COLLATOR.compare(va, vb);
    if (cmp !== 0) return cmp * dir;
    return compareAscii(b.thinkid, a.thinkid);
  });
}

export function computeDateRange(
  dateStr: string,
  rangeStr: string,
  now: Date = new Date(),
): { from: string; to: string } | null {
  const trimmedRange = rangeStr.trim();
  const r = parseDateRange(trimmedRange);
  if (r?.sign === '@') {
    return { from: formatIsoDate(shiftDate(now, -r.value, r.unit)), to: formatIsoDate(now) };
  }
  const trimmedDate = dateStr.trim();
  if (!trimmedDate) return null;
  const base = new Date(`${trimmedDate}T00:00:00`);
  if (Number.isNaN(base.getTime())) return null;
  if (!trimmedRange || !r) return { from: trimmedDate, to: trimmedDate };
  if (r.sign === '+') return { from: trimmedDate, to: formatIsoDate(shiftDate(base, r.value, r.unit)) };
  if (r.sign === '-') return { from: formatIsoDate(shiftDate(base, -r.value, r.unit)), to: trimmedDate };
  return {
    from: formatIsoDate(shiftDate(base, -r.value, r.unit)),
    to: formatIsoDate(shiftDate(base, r.value, r.unit)),
  };
}

// ── Project parsing & serialization (`# 対象`, `# 参照`, `*`) ────────────────

export const PROJECT_ALL_TARGETS_MARK = '*';
export const ROOT_PROJECT_TITLE = 'Thinktank';
export const PROJECT_TITLE_RULE = '='.repeat(30);

const THINK_REF_RE = /\[(?:([a-zA-Z0-9_-]+):)?(\d{4}-\d{2}-\d{2}-\d{6}(?:-\d+)?)(?:,[^\]]*)?\]/g;

export interface ParsedProjectContent {
  readonly ids: readonly string[];
  readonly targetIds: readonly string[];
  readonly referenceIds: readonly string[];
  readonly targetsAll: boolean;
}

function findSectionRange(lines: readonly string[], headingName: string): { start: number; end: number } | null {
  const re = new RegExp(`^#+\\s+${headingName}\\s*$`);
  const headingIdx = lines.findIndex((line, idx) => idx >= 0 && re.test(line.trim()));
  if (headingIdx === -1) return null;
  let end = lines.length;
  for (let i = headingIdx + 1; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (/^#+\s+/.test(trimmed) || trimmed === '') {
      end = i;
      break;
    }
  }
  return { start: headingIdx + 1, end };
}

function extractThinkIdsFromLines(lines: readonly string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const line of lines) {
    THINK_REF_RE.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = THINK_REF_RE.exec(line)) !== null) {
      const id = m[2];
      if (id && !seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    }
  }
  return out;
}

export function targetsAllThinks(body: string): boolean {
  const lines = body.split(/\r?\n/);
  const range = findSectionRange(lines, '対象');
  if (!range) return false;
  const firstNonEmpty = lines.slice(range.start, range.end).find((l) => l.trim() !== '');
  return firstNonEmpty?.trim() === PROJECT_ALL_TARGETS_MARK;
}

export function parseProjectBody(body: string): ParsedProjectContent {
  const lines = body.split(/\r?\n/);
  const targetRange = findSectionRange(lines, '対象');
  const refRange = findSectionRange(lines, '参照');
  const targetAll = targetsAllThinks(body);

  const targetIds = targetRange ? extractThinkIdsFromLines(lines.slice(targetRange.start, targetRange.end)) : [];
  const referenceIds = refRange ? extractThinkIdsFromLines(lines.slice(refRange.start, refRange.end)) : [];

  // Fallback for legacy project docs without `# 対象`: extract all Think refs in body
  const hasAnyHeading = lines.some((l) => /^#+\s+/.test(l.trim()));
  const ids = targetRange
    ? [...new Set([...targetIds, ...referenceIds])]
    : hasAnyHeading
      ? [...new Set([...extractThinkIdsFromLines(lines)])]
      : [...new Set(extractThinkIdsFromLines(lines))];

  return {
    ids,
    targetIds: targetRange ? targetIds : ids,
    referenceIds,
    targetsAll: targetAll,
  };
}

export function formatProjectTargetLine(item: { thinkid: string; category?: string; title?: string }): string {
  const tag = item.category && item.category !== 'memo' ? item.category : 'memo';
  const suffix = item.title ? ` ${item.title}` : '';
  return `[${tag}:${item.thinkid}]${suffix}`;
}

export function createProjectTemplateBody(options: {
  title: string;
  targets?: readonly { thinkid: string; category?: string; title?: string }[];
  targetsAll?: boolean;
}): string {
  const targetLines = options.targetsAll
    ? [PROJECT_ALL_TARGETS_MARK]
    : options.targets && options.targets.length > 0
      ? options.targets.map(formatProjectTargetLine)
      : ['（読み取るThinkファイルを指定してください）'];

  return [
    options.title.trim() || '新しいプロジェクト',
    PROJECT_TITLE_RULE,
    '# 見通し',
    '未設定',
    '# 状態',
    '未着手',
    '# 対象',
    ...targetLines,
    '# 参照',
    '# 規約',
    '（目的と完了条件を書いてください）',
    '# 条件',
    '（このprojectの条件があれば書いてください）',
    '',
  ].join('\n');
}

function replaceOrAppendSection(
  lines: readonly string[],
  headingName: string,
  sectionBodyLines: readonly string[],
  insertAfterHeading?: string,
): string[] {
  const range = findSectionRange(lines, headingName);
  if (range) {
    return [...lines.slice(0, range.start), ...sectionBodyLines, ...lines.slice(range.end)];
  }
  if (insertAfterHeading) {
    const anchor = findSectionRange(lines, insertAfterHeading);
    if (anchor) {
      return [
        ...lines.slice(0, anchor.end),
        `# ${headingName}`,
        ...sectionBodyLines,
        ...lines.slice(anchor.end),
      ];
    }
  }
  return [...lines, `# ${headingName}`, ...sectionBodyLines];
}

export function addProjectTargetLines(
  body: string,
  items: readonly { thinkid: string; category?: string; title?: string }[],
): string {
  if (items.length === 0) return body;
  const lines = body.split(/\r?\n/);
  const existing = new Set(parseProjectBody(body).targetIds);
  const fresh = items.filter((item) => !existing.has(item.thinkid));
  if (fresh.length === 0) return body;

  const formatted = fresh.map(formatProjectTargetLine);
  const range = findSectionRange(lines, '対象');
  if (!range) {
    return [...lines, '# 対象', ...formatted].join('\n');
  }
  const kept = lines
    .slice(range.start, range.end)
    .filter((l) => l.trim() !== '（読み取るThinkファイルを指定してください）');
  return [...lines.slice(0, range.start), ...kept, ...formatted, ...lines.slice(range.end)].join('\n');
}

export function addProjectReferenceLines(
  body: string,
  items: readonly { thinkid: string; category?: string; title?: string }[],
): string {
  if (items.length === 0) return body;
  const parsed = parseProjectBody(body);
  const existing = new Set([...parsed.targetIds, ...parsed.referenceIds]);
  const fresh = items.filter((item) => !existing.has(item.thinkid));
  if (fresh.length === 0) return body;

  const lines = body.split(/\r?\n/);
  const range = findSectionRange(lines, '参照');
  const existingLines = range ? lines.slice(range.start, range.end) : [];
  const nextLines = [...existingLines, ...fresh.map(formatProjectTargetLine)];
  return replaceOrAppendSection(lines, '参照', nextLines, '対象').join('\n');
}

export interface AddFilesToProjectOptions {
  /** Returns the owner project ID if a Think belongs to another project's `# 対象`. */
  readonly ownerOf?: (thinkid: string) => string | undefined;
  /** Force routing into `# 対象` or `# 参照`; default `'auto'` follows original ownership rules. */
  readonly forceSection?: 'auto' | 'target' | 'reference';
}

/**
 * Add dropped/selected Thinks to a Bundle (project) matching TTWebCC `addFilesToProject`:
 * - Thinks already owned by another project go to `# 参照` (preserving single ownership).
 * - Unowned Thinks (or owned by this project) go to `# 対象` and are deduplicated out of `# 参照`.
 */
export function addFilesToProjectBody(
  body: string,
  projectId: string,
  items: readonly { thinkid: string; category?: string; title?: string }[],
  options: AddFilesToProjectOptions = {},
): { body: string; addedTargets: string[]; addedReferences: string[] } {
  const uniqueItems: { thinkid: string; category?: string; title?: string }[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    if (!item.thinkid || item.thinkid === projectId || seen.has(item.thinkid)) continue;
    seen.add(item.thinkid);
    uniqueItems.push(item);
  }
  if (uniqueItems.length === 0) {
    return { body, addedTargets: [], addedReferences: [] };
  }

  const parsed = parseProjectBody(body);
  const existingTargets = new Set(parsed.targetIds);
  const existingRefs = new Set(parsed.referenceIds);
  const force = options.forceSection ?? 'auto';
  const ownerOf = options.ownerOf;

  const freshTargets: { thinkid: string; category?: string; title?: string }[] = [];
  const freshRefs: { thinkid: string; category?: string; title?: string }[] = [];

  for (const item of uniqueItems) {
    const owner = ownerOf?.(item.thinkid);
    const ownedElsewhere = Boolean(owner && owner !== projectId);
    const goRef = force === 'reference' || (force === 'auto' && ownedElsewhere);
    if (goRef) {
      if (!existingTargets.has(item.thinkid) && !existingRefs.has(item.thinkid)) {
        freshRefs.push(item);
      }
    } else if (!existingTargets.has(item.thinkid)) {
      freshTargets.push(item);
    }
  }

  if (freshTargets.length === 0 && freshRefs.length === 0) {
    return { body, addedTargets: [], addedReferences: [] };
  }

  let next = body;
  if (freshTargets.length > 0) {
    next = addProjectTargetLines(next, freshTargets);
    // Ensure items added to # 対象 are not duplicated in # 参照
    const promotedSet = new Set(freshTargets.map((t) => t.thinkid));
    next = removeIdsFromProjectSection(next, '参照', promotedSet);
  }
  if (freshRefs.length > 0) {
    next = addProjectReferenceLines(next, freshRefs);
  }

  return {
    body: next,
    addedTargets: freshTargets.map((t) => t.thinkid),
    addedReferences: freshRefs.map((r) => r.thinkid),
  };
}

function removeIdsFromProjectSection(
  body: string,
  headingName: string,
  idsToRemove: ReadonlySet<string>,
): string {
  if (idsToRemove.size === 0) return body;
  const lines = body.split(/\r?\n/);
  const range = findSectionRange(lines, headingName);
  if (!range) return body;
  const filtered = lines.slice(range.start, range.end).filter((line) => {
    THINK_REF_RE.lastIndex = 0;
    const match = THINK_REF_RE.exec(line);
    if (!match) return true;
    return !idsToRemove.has(match[2]);
  });
  return [...lines.slice(0, range.start), ...filtered, ...lines.slice(range.end)].join('\n');
}

export function removeProjectTargetIds(body: string, idsToRemove: ReadonlySet<string>): string {
  if (idsToRemove.size === 0) return body;
  const lines = body.split(/\r?\n/);
  const hasTargetOrRef =
    findSectionRange(lines, '対象') !== null || findSectionRange(lines, '参照') !== null;
  if (hasTargetOrRef) {
    let next = removeIdsFromProjectSection(body, '対象', idsToRemove);
    next = removeIdsFromProjectSection(next, '参照', idsToRemove);
    return next;
  }
  // Legacy project bodies without explicit # 対象 / # 参照 headings
  const kept = lines.filter((line) => {
    THINK_REF_RE.lastIndex = 0;
    const match = THINK_REF_RE.exec(line);
    if (!match) return true;
    return !idsToRemove.has(match[2]);
  });
  return kept.join('\n');
}

export function extractProjectFilterLine(body: string): string {
  const lines = body.split(/\r?\n/).slice(1);
  const found = lines.find((l) => l.startsWith('> '));
  return found ? found.slice(2).trim() : '';
}

// ── Project Tree flattening (cycle-safe) ────────────────────────────────────

export interface ThinkTreeRowMeta {
  readonly key: string;
  readonly depth: number;
  readonly hasChildren: boolean;
  readonly expanded: boolean;
}

export interface FlatThinkTreeResult<T> {
  readonly items: readonly T[];
  readonly rows: readonly ThinkTreeRowMeta[];
}

export function flattenThinkTree<T extends { readonly thinkid: string }>(
  roots: readonly T[],
  childrenOf: (thinkid: string) => readonly T[],
  collapsedKeys: ReadonlySet<string>,
): FlatThinkTreeResult<T> {
  const items: T[] = [];
  const rows: ThinkTreeRowMeta[] = [];

  const visit = (item: T, depth: number, parentKey: string, ancestors: ReadonlySet<string>) => {
    const key = parentKey ? `${parentKey}/${item.thinkid}` : item.thinkid;
    const nextAncestors = new Set(ancestors);
    nextAncestors.add(item.thinkid);
    const children = childrenOf(item.thinkid).filter((c) => !nextAncestors.has(c.thinkid));
    const expanded = children.length > 0 && !collapsedKeys.has(key);
    items.push(item);
    rows.push({ key, depth, hasChildren: children.length > 0, expanded });
    if (expanded) {
      for (const child of children) {
        visit(child, depth + 1, key, nextAncestors);
      }
    }
  };

  for (const root of roots) {
    visit(root, 0, '', new Set());
  }

  return { items, rows };
}

// ── Think Filtering & Sorting ───────────────────────────────────────────────

export interface FilterableThink {
  readonly thinkid: string;
  readonly title: string;
  readonly category: string;
  readonly keywords: string;
  readonly relatedIds?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly mtimeMs: number;
  readonly size: number;
}

export interface ThinkFilterCriteria {
  readonly titleText: string;
  readonly contentText: string;
  readonly createdDate: string;
  readonly createdRange: string;
  readonly updatedDate: string;
  readonly updatedRange: string;
  readonly contentTypes: ReadonlySet<string>;
  readonly isCheckedOnly: boolean;
  readonly checkedIds: ReadonlySet<string>;
  readonly bodySearchHits: ReadonlySet<string> | null;
  readonly sortField: SortField;
  readonly sortOrder: SortDir;
  readonly bundleNames?: ReadonlyMap<string, string>;
}

const JA_COLLATOR = new Intl.Collator('ja');

function compareAscii(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function filterAndSortThinks<T extends FilterableThink>(
  population: readonly T[],
  criteria: ThinkFilterCriteria,
  now: Date = new Date(),
): T[] {
  let list = population.filter((item) => criteria.contentTypes.has(item.category));

  const titleTrimmed = criteria.titleText.trim().toLowerCase();
  if (titleTrimmed) {
    const terms = titleTrimmed.split(/\s+/).filter(Boolean);
    list = list.filter((item) => {
      const hay = `${item.thinkid} ${item.title} ${item.keywords} ${item.category}`.toLowerCase();
      return terms.every((t) => hay.includes(t));
    });
  }

  const contentTrimmed = criteria.contentText.trim().toLowerCase();
  if (contentTrimmed) {
    const terms = contentTrimmed.split(/\s+/).filter(Boolean);
    list = list.filter((item) => {
      if (criteria.bodySearchHits?.has(item.thinkid)) return true;
      const metaHay = `${item.thinkid} ${item.title} ${item.keywords}`.toLowerCase();
      return terms.every((t) => metaHay.includes(t));
    });
  }

  const createdRange = computeDateRange(criteria.createdDate, criteria.createdRange, now);
  if (createdRange) {
    list = list.filter((item) => {
      const d = toLocalDateKey(item.thinkid);
      return d >= createdRange.from && d <= createdRange.to;
    });
  }

  const updatedRange = computeDateRange(criteria.updatedDate, criteria.updatedRange, now);
  if (updatedRange) {
    list = list.filter((item) => {
      const d = toLocalDateKey(item.updatedAt || item.thinkid);
      return d >= updatedRange.from && d <= updatedRange.to;
    });
  }

  if (criteria.isCheckedOnly) {
    list = list.filter((item) => criteria.checkedIds.has(item.thinkid));
  }

  if (criteria.sortField !== 'None') {
    const dir = criteria.sortOrder === 'asc' ? 1 : -1;
    const field = criteria.sortField;
    const bundleNames = criteria.bundleNames;

    if (field === 'UpdatedAt' || field === 'UpdatedID') {
      list = [...list].sort((a, b) => {
        const va = a.updatedAt || a.thinkid;
        const vb = b.updatedAt || b.thinkid;
        if (va !== vb) return (va < vb ? -1 : 1) * dir;
        return compareAscii(b.thinkid, a.thinkid);
      });
    } else if (field === 'ID' || field === 'CreatedAt') {
      list = [...list].sort((a, b) => compareAscii(a.thinkid, b.thinkid) * dir);
    } else {
      list = [...list].sort((a, b) => {
        let va: string;
        let vb: string;
        switch (field) {
          case 'Bundle':
            va = bundleNames?.get(a.thinkid) ?? '';
            vb = bundleNames?.get(b.thinkid) ?? '';
            break;
          case 'Name':
            va = a.title;
            vb = b.title;
            break;
          case 'ContentType':
            va = a.category;
            vb = b.category;
            break;
          case 'Keywords':
            va = a.keywords;
            vb = b.keywords;
            break;
          case 'RelatedIDs':
            va = a.relatedIds ?? '';
            vb = b.relatedIds ?? '';
            break;
          default:
            va = '';
            vb = '';
        }
        const cmp = JA_COLLATOR.compare(va, vb);
        if (cmp !== 0) return cmp * dir;
        return compareAscii(b.thinkid, a.thinkid);
      });
    }
  }

  return list;
}

// ── Think Drag & Drop helpers ───────────────────────────────────────────────

export const THINK_DRAG_MIME = 'application/x-thought-id';
export const PANE_DRAG_MIME = 'application/x-pscc-pane-id';

export type ThinkDropField = 'title' | 'createdDate' | 'updatedDate' | 'content';

export interface DraggedThinkInfo {
  readonly thinkid: string;
  readonly title: string;
  readonly updatedAt: string;
  readonly category: string;
}

export function thinkDropValueForField(field: ThinkDropField, think: DraggedThinkInfo): string {
  switch (field) {
    case 'title':
      return think.title.trim();
    case 'createdDate': {
      const d = toLocalDateKey(think.thinkid);
      return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : '';
    }
    case 'updatedDate': {
      const d = toLocalDateKey(think.updatedAt || think.thinkid);
      return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : '';
    }
    case 'content':
      return think.thinkid;
  }
}

export function formatThinkReferenceTag(think: { thinkid: string; category?: string; title?: string }): string {
  const prefix = think.category && think.category !== 'memo' ? `${think.category}:` : '';
  return `[${prefix}${think.thinkid}]`;
}
