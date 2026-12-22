import fs from 'node:fs';
import path from 'node:path';
import { isSafeThinkId } from './mdFormat.ts';

export type VaultErrorCode =
  | 'INVALID_VAULT_ROOT'
  | 'INVALID_THINK_ID'
  | 'PATH_OUTSIDE_VAULT'
  | 'SYMLINK_ESCAPE'
  | 'READ_ONLY_VAULT'
  | 'NOT_FOUND'
  | 'ALREADY_EXISTS'
  | 'VERSION_CONFLICT';

export class VaultBoundaryError extends Error {
  readonly code: VaultErrorCode;

  constructor(code: VaultErrorCode, message: string) {
    super(`[Vault:${code}] ${message}`);
    this.name = 'VaultBoundaryError';
    this.code = code;
  }
}

export type VaultKind = 'local' | 'backup' | 'plain';

export interface VaultLayout {
  readonly root: string;
  readonly kind: VaultKind;
  readonly thinksDir: string;
  readonly trashDir: string;
  readonly indexDir: string | null;
  readonly isReadOnly: boolean;
}

/**
 * Resolve Vault directory layout matching Tiny's `VaultFiles.ps1` (`Open-Vault`).
 */
export function resolveVaultLayout(rootInput: string): VaultLayout {
  if (!rootInput || typeof rootInput !== 'string' || !rootInput.trim()) {
    throw new VaultBoundaryError('INVALID_VAULT_ROOT', 'Vault root directory is required');
  }
  const fullInitial = path.resolve(rootInput);
  if (!fs.existsSync(fullInitial) || !fs.statSync(fullInitial).isDirectory()) {
    throw new VaultBoundaryError('INVALID_VAULT_ROOT', `Vault directory does not exist: ${fullInitial}`);
  }

  let full = fs.realpathSync(fullInitial);
  const baseName = path.basename(full).toLowerCase();
  const parent = path.dirname(full);
  if (
    baseName === 'thinks' &&
    parent &&
    (fs.existsSync(path.join(parent, 'system')) || fs.existsSync(path.join(parent, 'trash')))
  ) {
    full = parent;
  }

  const thinksSub = path.join(full, 'thinks');
  if (fs.existsSync(thinksSub) && fs.statSync(thinksSub).isDirectory()) {
    return {
      root: full,
      kind: 'local',
      thinksDir: fs.realpathSync(thinksSub),
      trashDir: path.join(full, 'trash'),
      indexDir: path.join(full, 'system', 'index'),
      isReadOnly: false,
    };
  }

  if (path.basename(full).toLowerCase() === 'vault_ver2') {
    const vaultParent = path.dirname(full);
    return {
      root: full,
      kind: 'backup',
      thinksDir: full,
      trashDir: path.join(vaultParent, 'trash'),
      indexDir: path.join(vaultParent, '.thinktank', 'index'),
      isReadOnly: true,
    };
  }

  const ver2Sub = path.join(full, 'vault_ver2');
  if (fs.existsSync(ver2Sub) && fs.statSync(ver2Sub).isDirectory()) {
    return {
      root: full,
      kind: 'backup',
      thinksDir: fs.realpathSync(ver2Sub),
      trashDir: path.join(full, 'trash'),
      indexDir: path.join(full, '.thinktank', 'index'),
      isReadOnly: true,
    };
  }

  const dotThinktank = path.join(full, '.thinktank');
  if (fs.existsSync(dotThinktank) && fs.statSync(dotThinktank).isDirectory()) {
    return {
      root: full,
      kind: 'backup',
      thinksDir: full,
      trashDir: path.join(full, 'trash'),
      indexDir: path.join(full, '.thinktank', 'index'),
      isReadOnly: true,
    };
  }

  return {
    root: full,
    kind: 'plain',
    thinksDir: full,
    trashDir: path.join(full, 'trash'),
    indexDir: null,
    isReadOnly: false,
  };
}

/**
 * Initialize a new empty directory with the standard local Vault layout (`thinks/`, `trash/`, `snapshots/`, `system/index/`).
 */
export function initLocalVault(rootInput: string): VaultLayout {
  const full = path.resolve(rootInput);
  fs.mkdirSync(path.join(full, 'thinks'), { recursive: true });
  fs.mkdirSync(path.join(full, 'trash'), { recursive: true });
  fs.mkdirSync(path.join(full, 'snapshots'), { recursive: true });
  fs.mkdirSync(path.join(full, 'system', 'index'), { recursive: true });
  return resolveVaultLayout(full);
}

function isInsideOrEqual(baseRealDir: string, candidatePath: string): boolean {
  const rel = path.relative(baseRealDir, candidatePath);
  return rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
}

/**
 * Enforce strict directory boundary against both lexical path traversal (`../`, `..\\`, absolute paths)
 * and symlink escapes (`fs.realpathSync`).
 */
export function assertPathInsideDir(baseDir: string, targetPath: string): string {
  if (targetPath.includes('\0')) {
    throw new VaultBoundaryError('PATH_OUTSIDE_VAULT', 'Path contains null byte');
  }
  const baseReal = fs.existsSync(baseDir) ? fs.realpathSync(baseDir) : path.resolve(baseDir);
  const resolved = path.resolve(baseReal, targetPath);

  if (!isInsideOrEqual(baseReal, resolved)) {
    throw new VaultBoundaryError(
      'PATH_OUTSIDE_VAULT',
      `Path "${targetPath}" escapes vault boundary "${baseReal}"`,
    );
  }

  // Check symlink escapes on existing target or nearest existing ancestor
  if (fs.existsSync(resolved)) {
    const lstat = fs.lstatSync(resolved);
    const targetReal = fs.realpathSync(resolved);
    if (!isInsideOrEqual(baseReal, targetReal)) {
      throw new VaultBoundaryError(
        'SYMLINK_ESCAPE',
        `Symlink target "${targetReal}" points outside vault boundary "${baseReal}"`,
      );
    }
    if (lstat.isSymbolicLink() && !isInsideOrEqual(baseReal, targetReal)) {
      throw new VaultBoundaryError(
        'SYMLINK_ESCAPE',
        `Symlink "${targetPath}" points outside vault boundary`,
      );
    }
    return targetReal;
  }

  // Walk up to nearest existing parent directory and verify its realpath is inside baseReal
  let cursor = path.dirname(resolved);
  while (!fs.existsSync(cursor)) {
    const next = path.dirname(cursor);
    if (next === cursor) break;
    cursor = next;
  }
  if (fs.existsSync(cursor)) {
    const parentReal = fs.realpathSync(cursor);
    if (!isInsideOrEqual(baseReal, parentReal)) {
      throw new VaultBoundaryError(
        'SYMLINK_ESCAPE',
        `Parent directory "${parentReal}" escapes vault boundary "${baseReal}"`,
      );
    }
  }

  return resolved;
}

/**
 * Normalize and strictly validate a ThinkID (rejecting traversal, separators, null bytes, etc.).
 * Optionally strips a trailing `.md` ONLY if the base name itself is a valid SAFE_ID with no separators.
 */
export function assertSafeThinkIdInput(rawId: unknown): string {
  if (typeof rawId !== 'string') {
    throw new VaultBoundaryError('INVALID_THINK_ID', 'thinkid must be a string');
  }
  const trimmed = rawId.trim();
  if (!trimmed || trimmed.includes('\0') || trimmed.includes('/') || trimmed.includes('\\') || trimmed.includes('..')) {
    throw new VaultBoundaryError(
      'PATH_OUTSIDE_VAULT',
      `Rejected unsafe thinkid / path traversal attempt: "${rawId}"`,
    );
  }
  const candidate = trimmed.endsWith('.md') ? trimmed.slice(0, -3) : trimmed;
  if (!isSafeThinkId(candidate)) {
    throw new VaultBoundaryError(
      'INVALID_THINK_ID',
      `Invalid thinkid "${rawId}" (allowed pattern: ^[A-Za-z0-9_-]{1,200}$)`,
    );
  }
  return candidate;
}

/** Resolve `<thinksDir>/<thinkid>.md` with full boundary & symlink validation. */
export function resolveThinkMdPath(layout: VaultLayout, rawId: string): { thinkid: string; filePath: string } {
  const thinkid = assertSafeThinkIdInput(rawId);
  const filePath = assertPathInsideDir(layout.thinksDir, `${thinkid}.md`);
  return { thinkid, filePath };
}

/** Resolve `<thinksDir>/<thinkid>.support.json` with full boundary & symlink validation. */
export function resolveThinkSupportPath(layout: VaultLayout, rawId: string): { thinkid: string; filePath: string } {
  const thinkid = assertSafeThinkIdInput(rawId);
  const filePath = assertPathInsideDir(layout.thinksDir, `${thinkid}.support.json`);
  return { thinkid, filePath };
}

const HTML_EXT_RE = /\.html?$/i;

/**
 * Resolve a Vault-internal `.html` / `.htm` relative path with strict traversal & symlink checks.
 * Rejects absolute paths, `..`, null bytes, external schemes, and non-HTML extensions.
 */
export function resolveVaultHtmlPath(
  layout: VaultLayout,
  rawRelPath: string,
): { relativePath: string; filePath: string } {
  if (typeof rawRelPath !== 'string' || !rawRelPath.trim()) {
    throw new VaultBoundaryError('PATH_OUTSIDE_VAULT', 'HTML relative path is required');
  }
  const normalized = rawRelPath.trim().replace(/\\/g, '/').replace(/^\.\//, '');
  if (
    normalized.includes('\0') ||
    normalized.startsWith('/') ||
    /^[A-Za-z]:/.test(normalized) ||
    /^[A-Za-z][A-Za-z0-9+.-]*:\/\//.test(normalized)
  ) {
    throw new VaultBoundaryError('PATH_OUTSIDE_VAULT', `Rejected unsafe HTML path: "${rawRelPath}"`);
  }
  const segments = normalized.split('/').filter(Boolean);
  if (segments.length === 0 || segments.some((s) => s === '..' || s === '.')) {
    throw new VaultBoundaryError('PATH_OUTSIDE_VAULT', `Rejected traversal HTML path: "${rawRelPath}"`);
  }
  const cleanRel = segments.join('/');
  if (!HTML_EXT_RE.test(cleanRel)) {
    throw new VaultBoundaryError('PATH_OUTSIDE_VAULT', `Only .html/.htm files are allowed: "${rawRelPath}"`);
  }
  const filePath = assertPathInsideDir(layout.root, cleanRel);
  return { relativePath: cleanRel, filePath };
}
