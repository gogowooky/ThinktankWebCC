import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  assertPathInsideDir,
  assertSafeThinkIdInput,
  resolveThinkMdPath,
  resolveThinkSupportPath,
  resolveVaultLayout,
  VaultBoundaryError,
  type VaultLayout,
} from './boundary.ts';
import {
  generateThinkId,
  isSafeThinkId,
  normalizeCategory,
  parseMdRecord,
  serializeMdRecord,
} from './mdFormat.ts';

export interface VaultThinkSummary {
  readonly thinkid: string;
  readonly title: string;
  readonly category: string;
  readonly keywords: string;
  readonly relatedIds: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly mtimeMs: number;
  readonly sizeBytes: number;
  readonly snippet?: string;
}

export interface VaultThinkDocument extends VaultThinkSummary {
  readonly body: string;
  readonly rawMd: string;
  readonly isReadOnly: boolean;
}

export interface VaultSearchOptions {
  readonly query?: string;
  readonly category?: string;
  readonly limit?: number;
}

export interface VaultSearchResult {
  readonly count: number;
  readonly totalMatched: number;
  readonly truncated: boolean;
  readonly items: readonly VaultThinkSummary[];
}

export interface CreateThinkInput {
  readonly title: string;
  readonly body: string;
  readonly category?: string;
  readonly keywords?: string | null;
  readonly relatedIds?: string | null;
  readonly thinkid?: string;
}

export interface CreateThinkResult {
  readonly thinkid: string;
  readonly relativePath: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly mtimeMs: number;
}

export interface UpdateThinkInput {
  readonly thinkid: string;
  readonly title?: string;
  readonly body?: string;
  readonly category?: string;
  readonly keywords?: string | null;
  readonly relatedIds?: string | null;
  readonly expectedUpdatedAt?: string;
  readonly backupReason?: string;
}

export interface UpdateThinkResult {
  readonly thinkid: string;
  readonly relativePath: string;
  readonly updatedAt: string;
  readonly mtimeMs: number;
  readonly backupFile: string;
  readonly backupRelativePath: string;
}

export interface ThinkBackupVersion {
  readonly fileName: string;
  readonly relativePath: string;
  readonly thinkid: string;
  readonly reason: string;
  readonly timestamp: string;
  readonly sizeBytes: number;
  readonly mtimeMs: number;
}

function formatUtcFileStamp(date: Date = new Date()): string {
  const pad = (n: number, len = 2) => String(n).padStart(len, '0');
  return (
    `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}-${pad(date.getUTCMinutes())}-${pad(date.getUTCSeconds())}-${pad(date.getUTCMilliseconds(), 3)}Z`
  );
}

/** Atomic write via temp file in same directory + rename (never leaves half-written `.md`). */
function writeFileAtomic(targetPath: string, content: string): void {
  const dir = path.dirname(targetPath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpName = `.${path.basename(targetPath)}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  const tmpPath = path.join(dir, tmpName);
  fs.writeFileSync(tmpPath, content, 'utf8');
  try {
    fs.renameSync(tmpPath, targetPath);
  } catch (err) {
    try {
      fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup error
    }
    throw err;
  }
}

function buildSnippet(body: string, terms: readonly string[]): string {
  const clean = body.replace(/\r?\n/g, ' ').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  if (terms.length === 0) return clean.slice(0, 140);
  const lower = clean.toLowerCase();
  for (const term of terms) {
    const idx = lower.indexOf(term);
    if (idx >= 0) {
      const start = Math.max(0, idx - 40);
      const end = Math.min(clean.length, idx + term.length + 80);
      const prefix = start > 0 ? '…' : '';
      const suffix = end < clean.length ? '…' : '';
      return `${prefix}${clean.slice(start, end)}${suffix}`;
    }
  }
  return clean.slice(0, 140);
}

/**
 * Local filesystem Vault service with strict boundary enforcement and pre-overwrite version backup.
 */
export class FsVault {
  readonly layout: VaultLayout;

  constructor(rootDir: string) {
    this.layout = resolveVaultLayout(rootDir);
  }

  private assertWritable(): void {
    if (this.layout.isReadOnly) {
      throw new VaultBoundaryError('READ_ONLY_VAULT', 'Backup vault is read-only');
    }
  }

  /** Save a copy of the existing Think into `<vault>/trash/<thinkid>.<reason>-<timestamp>.md` before overwriting. */
  private backupExistingVersion(thinkid: string, reasonInput = 'before-update'): {
    fileName: string;
    relativePath: string;
  } {
    const { filePath: mdPath } = resolveThinkMdPath(this.layout, thinkid);
    if (!fs.existsSync(mdPath)) {
      throw new VaultBoundaryError('NOT_FOUND', `Cannot backup non-existent Think "${thinkid}"`);
    }
    const reason = isSafeThinkId(reasonInput) ? reasonInput : 'before-update';
    fs.mkdirSync(this.layout.trashDir, { recursive: true });
    const stamp = formatUtcFileStamp();
    let fileName = `${thinkid}.${reason}-${stamp}.md`;
    let dest = assertPathInsideDir(this.layout.trashDir, fileName);
    for (let n = 1; fs.existsSync(dest); n++) {
      fileName = `${thinkid}.${reason}-${stamp}-${n}.md`;
      dest = assertPathInsideDir(this.layout.trashDir, fileName);
    }
    fs.copyFileSync(mdPath, dest);

    const { filePath: supPath } = resolveThinkSupportPath(this.layout, thinkid);
    if (fs.existsSync(supPath)) {
      const supName = fileName.replace(/\.md$/, '.support.json');
      const supDest = assertPathInsideDir(this.layout.trashDir, supName);
      fs.copyFileSync(supPath, supDest);
    }

    return {
      fileName,
      relativePath: path.relative(this.layout.root, dest).split(path.sep).join('/'),
    };
  }

  listThinks(): VaultThinkSummary[] {
    if (!fs.existsSync(this.layout.thinksDir)) return [];
    const entries = fs.readdirSync(this.layout.thinksDir, { withFileTypes: true });
    const items: VaultThinkSummary[] = [];

    for (const entry of entries) {
      if (!entry.name.endsWith('.md')) continue;
      const id = entry.name.slice(0, -3);
      if (!isSafeThinkId(id)) continue;

      let filePath: string;
      try {
        filePath = assertPathInsideDir(this.layout.thinksDir, entry.name);
      } catch {
        // Ignore any symlink escaping outside the Vault
        continue;
      }

      try {
        const stat = fs.statSync(filePath);
        if (!stat.isFile()) continue;
        const raw = fs.readFileSync(filePath, 'utf8');
        const parsed = parseMdRecord(raw, id);
        if (parsed.isDeleted) continue;
        const mtimeIso = new Date(stat.mtimeMs).toISOString();
        items.push({
          thinkid: id,
          title: parsed.title || id,
          category: parsed.category,
          keywords: parsed.keywords ?? '',
          relatedIds: parsed.relatedIds ?? '',
          createdAt: parsed.createdAt || mtimeIso,
          updatedAt: parsed.updatedAt || mtimeIso,
          mtimeMs: Math.floor(stat.mtimeMs),
          sizeBytes: stat.size,
        });
      } catch {
        // Skip unreadable files
      }
    }

    items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.thinkid.localeCompare(a.thinkid));
    return items;
  }

  searchThinks(options: VaultSearchOptions = {}): VaultSearchResult {
    const rawQuery = (options.query ?? '').trim();
    const terms = rawQuery
      ? rawQuery
          .toLowerCase()
          .split(/\s+/)
          .filter(Boolean)
      : [];
    const categoryFilter = options.category?.trim() ? normalizeCategory(options.category) : null;
    const limit = Math.max(1, Math.min(200, Math.floor(options.limit ?? 50)));

    const all = this.listThinks();
    const matched: VaultThinkSummary[] = [];

    for (const item of all) {
      if (categoryFilter && item.category !== categoryFilter) continue;

      if (terms.length === 0) {
        matched.push(item);
        continue;
      }

      const { filePath } = resolveThinkMdPath(this.layout, item.thinkid);
      const raw = fs.readFileSync(filePath, 'utf8');
      const parsed = parseMdRecord(raw, item.thinkid);
      const haystack = `${item.thinkid}\n${item.title}\n${item.keywords}\n${parsed.body}`.toLowerCase();
      if (terms.every((t) => haystack.includes(t))) {
        matched.push({
          ...item,
          snippet: buildSnippet(parsed.body, terms),
        });
      }
    }

    const sliced = matched.slice(0, limit);
    return {
      count: sliced.length,
      totalMatched: matched.length,
      truncated: matched.length > sliced.length,
      items: sliced,
    };
  }

  readThink(rawThinkId: string): VaultThinkDocument {
    const { thinkid, filePath } = resolveThinkMdPath(this.layout, rawThinkId);
    if (!fs.existsSync(filePath)) {
      throw new VaultBoundaryError('NOT_FOUND', `Think "${thinkid}" not found`);
    }
    const stat = fs.statSync(filePath);
    if (!stat.isFile()) {
      throw new VaultBoundaryError('NOT_FOUND', `Think "${thinkid}" is not a regular file`);
    }
    const rawMd = fs.readFileSync(filePath, 'utf8');
    const parsed = parseMdRecord(rawMd, thinkid);
    const mtimeIso = new Date(stat.mtimeMs).toISOString();

    return {
      thinkid,
      title: parsed.title || thinkid,
      category: parsed.category,
      keywords: parsed.keywords ?? '',
      relatedIds: parsed.relatedIds ?? '',
      createdAt: parsed.createdAt || mtimeIso,
      updatedAt: parsed.updatedAt || mtimeIso,
      mtimeMs: Math.floor(stat.mtimeMs),
      sizeBytes: stat.size,
      body: parsed.body,
      rawMd,
      isReadOnly: this.layout.isReadOnly,
    };
  }

  createThink(input: CreateThinkInput): CreateThinkResult {
    this.assertWritable();
    const now = new Date();
    const nowIso = now.toISOString();

    let thinkid: string;
    if (input.thinkid !== undefined && input.thinkid.trim() !== '') {
      thinkid = assertSafeThinkIdInput(input.thinkid);
    } else {
      const base = generateThinkId(now);
      thinkid = base;
      let seq = 1;
      while (fs.existsSync(path.join(this.layout.thinksDir, `${thinkid}.md`))) {
        thinkid = `${base}-${seq++}`;
      }
    }

    const { filePath } = resolveThinkMdPath(this.layout, thinkid);
    if (fs.existsSync(filePath)) {
      throw new VaultBoundaryError('ALREADY_EXISTS', `Think "${thinkid}" already exists`);
    }

    const md = serializeMdRecord({
      thinkid,
      category: normalizeCategory(input.category),
      title: input.title,
      keywords: input.keywords ?? null,
      relatedIds: input.relatedIds ?? null,
      createdAt: nowIso,
      updatedAt: nowIso,
      body: input.body ?? '',
    });

    writeFileAtomic(filePath, md);
    const stat = fs.statSync(filePath);
    return {
      thinkid,
      relativePath: path.relative(this.layout.root, filePath).split(path.sep).join('/'),
      createdAt: nowIso,
      updatedAt: nowIso,
      mtimeMs: Math.floor(stat.mtimeMs),
    };
  }

  updateThink(input: UpdateThinkInput): UpdateThinkResult {
    this.assertWritable();
    const current = this.readThink(input.thinkid);
    if (input.expectedUpdatedAt && input.expectedUpdatedAt !== current.updatedAt) {
      throw new VaultBoundaryError(
        'VERSION_CONFLICT',
        `Expected updatedAt "${input.expectedUpdatedAt}" but current is "${current.updatedAt}"`,
      );
    }

    // Always preserve the previous version before overwriting an existing Think
    const backup = this.backupExistingVersion(current.thinkid, input.backupReason ?? 'mcp-before-update');

    const nowIso = new Date().toISOString();
    const nextMd = serializeMdRecord({
      thinkid: current.thinkid,
      category: input.category !== undefined ? normalizeCategory(input.category) : current.category,
      title: input.title !== undefined ? input.title : current.title,
      keywords: input.keywords !== undefined ? input.keywords : current.keywords || null,
      relatedIds: input.relatedIds !== undefined ? input.relatedIds : current.relatedIds || null,
      createdAt: current.createdAt || nowIso,
      updatedAt: nowIso,
      body: input.body !== undefined ? input.body : current.body,
    });

    const { filePath } = resolveThinkMdPath(this.layout, current.thinkid);
    writeFileAtomic(filePath, nextMd);
    const stat = fs.statSync(filePath);

    return {
      thinkid: current.thinkid,
      relativePath: path.relative(this.layout.root, filePath).split(path.sep).join('/'),
      updatedAt: nowIso,
      mtimeMs: Math.floor(stat.mtimeMs),
      backupFile: backup.fileName,
      backupRelativePath: backup.relativePath,
    };
  }

  listVersions(rawThinkId: string): ThinkBackupVersion[] {
    const thinkid = assertSafeThinkIdInput(rawThinkId);
    if (!fs.existsSync(this.layout.trashDir)) return [];

    const prefix = `${thinkid}.`;
    const entries = fs.readdirSync(this.layout.trashDir, { withFileTypes: true });
    const versions: ThinkBackupVersion[] = [];

    for (const entry of entries) {
      if (!entry.name.startsWith(prefix) || !entry.name.endsWith('.md')) continue;
      let filePath: string;
      try {
        filePath = assertPathInsideDir(this.layout.trashDir, entry.name);
      } catch {
        continue;
      }
      const stat = fs.statSync(filePath);
      if (!stat.isFile()) continue;

      const middle = entry.name.slice(prefix.length, -3);
      const stampMatch = /^(.*)-(\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z(?:-\d+)?)$/.exec(middle);
      versions.push({
        fileName: entry.name,
        relativePath: path.relative(this.layout.root, filePath).split(path.sep).join('/'),
        thinkid,
        reason: stampMatch?.[1] ?? middle,
        timestamp: stampMatch?.[2] ?? new Date(stat.mtimeMs).toISOString(),
        sizeBytes: stat.size,
        mtimeMs: Math.floor(stat.mtimeMs),
      });
    }

    versions.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
    return versions;
  }

  restoreVersion(rawThinkId: string, backupFileName: string): {
    readonly thinkid: string;
    readonly restoredFrom: string;
    readonly preRestoreBackupFile: string;
  } {
    this.assertWritable();
    const thinkid = assertSafeThinkIdInput(rawThinkId);
    if (!backupFileName || backupFileName.includes('/') || backupFileName.includes('\\') || backupFileName.includes('..')) {
      throw new VaultBoundaryError('PATH_OUTSIDE_VAULT', `Invalid backup filename: "${backupFileName}"`);
    }
    if (!backupFileName.startsWith(`${thinkid}.`) || !backupFileName.endsWith('.md')) {
      throw new VaultBoundaryError('INVALID_THINK_ID', `Backup "${backupFileName}" does not match thinkid "${thinkid}"`);
    }
    const backupPath = assertPathInsideDir(this.layout.trashDir, backupFileName);
    if (!fs.existsSync(backupPath)) {
      throw new VaultBoundaryError('NOT_FOUND', `Backup file not found: "${backupFileName}"`);
    }

    const preRestore = this.backupExistingVersion(thinkid, 'before-restore');
    const content = fs.readFileSync(backupPath, 'utf8');
    const { filePath } = resolveThinkMdPath(this.layout, thinkid);
    writeFileAtomic(filePath, content);

    return {
      thinkid,
      restoredFrom: backupFileName,
      preRestoreBackupFile: preRestore.fileName,
    };
  }
}
