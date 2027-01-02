/**
 * ThinktankPSCC local Markdown (.md) format parser & serializer.
 * Compatible with Thinktank local Vault schema_version 1 (`thinks/<thinkid>.md`)
 * while remaining pure TypeScript with zero external dependencies (usable in Node & WebView2).
 */

export const VAULT_SCHEMA_VERSION = 1 as const;
export const SAFE_ID_RE = /^[A-Za-z0-9_-]{1,200}$/;

export const VALID_CATEGORIES = [
  'memo',
  'aioutput',
  'project',
  'table',
  'links',
  'chat',
  'page',
  'tool',
] as const;

export type ValidCategory = (typeof VALID_CATEGORIES)[number];

export interface ParsedMdRecord {
  readonly schemaVersion: number;
  readonly thinkid: string;
  readonly category: string;
  readonly title: string;
  readonly keywords: string | null;
  readonly relatedIds: string | null;
  readonly projectIds: string | null;
  readonly parentId: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly isDeleted: boolean;
  readonly body: string;
  readonly hasFrontmatter: boolean;
}

export interface SerializeMdInput {
  readonly thinkid: string;
  readonly category?: string;
  readonly title: string;
  readonly keywords?: string | null;
  readonly relatedIds?: string | null;
  readonly projectIds?: string | null;
  readonly parentId?: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly isDeleted?: boolean;
  readonly body: string;
}

export function isSafeThinkId(id: unknown): id is string {
  return typeof id === 'string' && SAFE_ID_RE.test(id);
}

export function normalizeCategory(value: string | undefined): string {
  const v = (value ?? '').trim();
  return v || 'memo';
}

/** Generate a ThinkID in `yyyy-MM-dd-HHmmss` format. */
export function generateThinkId(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const yyyy = now.getFullYear();
  const mm = pad(now.getMonth() + 1);
  const dd = pad(now.getDate());
  const hh = pad(now.getHours());
  const mi = pad(now.getMinutes());
  const ss = pad(now.getSeconds());
  return `${yyyy}-${mm}-${dd}-${hh}${mi}${ss}`;
}

function unquoteYamlScalar(raw: string): string | null | number | boolean {
  const trimmed = raw.trim();
  if (trimmed === '' || trimmed === 'null' || trimmed === '~') return null;
  if (trimmed === 'true') return true;
  if (trimmed === 'false') return false;
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);

  if (trimmed.startsWith("'") && trimmed.endsWith("'") && trimmed.length >= 2) {
    return trimmed.slice(1, -1).replace(/''/g, "'");
  }
  if (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) {
    try {
      return JSON.parse(trimmed) as string;
    } catch {
      return trimmed.slice(1, -1);
    }
  }
  return trimmed;
}

function formatYamlScalar(value: string | number | null): string {
  if (value === null) return 'null';
  if (typeof value === 'number') return String(value);
  if (value === '') return "''";
  const needsQuote =
    /^\s|\s$/.test(value) ||
    /^(true|false|null|yes|no|on|off|~)$/i.test(value) ||
    /^-?\d+(\.\d+)?$/.test(value) ||
    /[:#[\]{},&*?|>!%@`'"\\\r\n]/.test(value) ||
    value.startsWith('- ');
  if (!needsQuote) return value;
  return JSON.stringify(value);
}

function parseSimpleFrontmatter(fmRaw: string): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  const lines = fmRaw.split(/\r?\n/);
  for (const line of lines) {
    if (!line.trim() || line.trimStart().startsWith('#')) continue;
    const colonIdx = line.indexOf(':');
    if (colonIdx <= 0) continue;
    const key = line.slice(0, colonIdx).trim();
    if (!/^[A-Za-z0-9_-]+$/.test(key)) continue;
    const valRaw = line.slice(colonIdx + 1);
    result[key] = unquoteYamlScalar(valRaw);
  }
  return result;
}

function inferTitleFromBody(body: string, fallbackId: string): string {
  const lines = body.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    return trimmed.replace(/^#+\s*/, '').slice(0, 120);
  }
  return fallbackId;
}

function toStringOrEmpty(val: unknown): string {
  if (val === null || val === undefined) return '';
  return String(val);
}

function toNullableString(val: unknown): string | null {
  if (val === null || val === undefined || val === '') return null;
  return String(val);
}

/**
 * Parse a `.md` Think file into frontmatter metadata and body.
 * Body bytes/newlines after the closing `---` are preserved verbatim.
 */
export function parseMdRecord(raw: string, fallbackId = ''): ParsedMdRecord {
  let fmRaw = '';
  let body = raw;
  let hasFrontmatter = false;

  if (raw.startsWith('---\n') || raw.startsWith('---\r\n')) {
    const firstNl = raw.indexOf('\n');
    let pos = firstNl + 1;
    let closeStart = -1;
    let bodyStart = -1;
    while (pos <= raw.length) {
      const nextNl = raw.indexOf('\n', pos);
      const lineEnd = nextNl === -1 ? raw.length : nextNl;
      const line = raw.slice(pos, lineEnd).replace(/\r$/, '');
      if (line === '---') {
        closeStart = pos;
        bodyStart = nextNl === -1 ? raw.length : nextNl + 1;
        break;
      }
      if (nextNl === -1) break;
      pos = nextNl + 1;
    }
    if (closeStart !== -1 && bodyStart !== -1) {
      fmRaw = raw.slice(firstNl + 1, closeStart);
      body = raw.slice(bodyStart);
      hasFrontmatter = true;
    }
  }

  const fm = hasFrontmatter ? parseSimpleFrontmatter(fmRaw) : {};
  const thinkid = toStringOrEmpty(fm.thinkid ?? fm.id) || fallbackId;
  const category = normalizeCategory(toStringOrEmpty(fm.category ?? fm.contentType));
  const rawTitle = fm.title !== undefined && fm.title !== null ? String(fm.title) : '';
  const title = rawTitle || (hasFrontmatter ? '' : inferTitleFromBody(body, thinkid));
  const keywords = toNullableString(fm.keywords);
  const relatedIds = toNullableString(fm.related_ids ?? fm.relatedIds);
  const projectIds = toNullableString(fm.project_ids ?? fm.projectIds);
  const parentId = toNullableString(fm.parent_id ?? fm.parentId);
  const updatedAt = toStringOrEmpty(fm.updated_at ?? fm.updatedAt);
  const createdAt = toStringOrEmpty(fm.created_at ?? fm.createdAt) || updatedAt;
  const isDeleted = Boolean(fm.is_deleted ?? fm.isDeleted ?? false);
  const schemaVersion = typeof fm.schema_version === 'number' ? fm.schema_version : 1;

  return {
    schemaVersion,
    thinkid,
    category,
    title,
    keywords,
    relatedIds,
    projectIds,
    parentId,
    createdAt,
    updatedAt,
    isDeleted,
    body,
    hasFrontmatter,
  };
}

/**
 * Serialize a Think record into schema_version 1 `.md` format.
 */
export function serializeMdRecord(input: SerializeMdInput): string {
  const lines = [
    '---',
    `schema_version: ${VAULT_SCHEMA_VERSION}`,
    `thinkid: ${formatYamlScalar(input.thinkid)}`,
    `category: ${formatYamlScalar(normalizeCategory(input.category))}`,
    `title: ${formatYamlScalar(input.title ?? '')}`,
    `keywords: ${formatYamlScalar(input.keywords ? input.keywords : null)}`,
    `related_ids: ${formatYamlScalar(input.relatedIds ? input.relatedIds : null)}`,
    `project_ids: ${formatYamlScalar(input.projectIds ? input.projectIds : null)}`,
    `parent_id: ${formatYamlScalar(input.parentId ? input.parentId : null)}`,
    `created_at: ${formatYamlScalar(input.createdAt)}`,
    `updated_at: ${formatYamlScalar(input.updatedAt)}`,
    ...(input.isDeleted ? ['is_deleted: true'] : []),
    '---',
  ];
  return `${lines.join('\n')}\n${input.body ?? ''}`;
}
