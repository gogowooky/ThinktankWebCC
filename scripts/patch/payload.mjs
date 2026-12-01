/**
 * scripts/patch/payload.mjs
 * 差分パッチに入れるファイルの一覧と、適用前の確認に使う manifest を作る。
 * インストール済みの resources/app/ は asar を使わない普通のファイルなので（package.json の build.asar = false）、
 * electron-builder が入れるのと同じファイルを入れ換えれば版を上げられる。
 * ただし Electron 本体・node_modules（dependencies）は入れ換えないので、それが変わる版はインストーラで更新する。
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

/** 入れ換える単位。dist は Vite がファイル名に内容のハッシュを付けるので、ファイル単位ではなくフォルダごと入れ換える */
export const PAYLOAD_ITEMS = ['electron', 'dist', '.thinktank', 'package.json'];

/** package.json の build.files がこの形から変わったら、PAYLOAD_ITEMS と除外の決まりも見直す（テストで確かめる） */
export const EXPECTED_BUILD_FILES = [
  'electron/**/*',
  '!electron/**/*.test.ts',
  'dist/**/*',
  '.thinktank/**/*',
  'package.json',
];

/**
 * 利用者の PC にだけ置くファイル。パッチには入れず、適用時はインストール済みのものを残す。
 * google-oauth-desktop.json は Google Cloud からダウンロードする OAuth クライアントで、git で管理していない。
 */
export const KEEP_FILES = ['electron/google-oauth-desktop.json'];

function isExcluded(relPath) {
  if (relPath.endsWith('.test.ts')) return true;
  return KEEP_FILES.includes(relPath);
}

function walk(rootDir, dir, out) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walk(rootDir, full, out);
    else if (entry.isFile()) {
      const rel = relative(rootDir, full).split(sep).join('/');
      if (!isExcluded(rel)) out.push(rel);
    }
  }
}

/** @returns {string[]} リポジトリ直下からの / 区切りの相対パス（並びは一定） */
export function listPayloadFiles(rootDir) {
  const out = [];
  for (const item of PAYLOAD_ITEMS) {
    const full = join(rootDir, item);
    if (!existsSync(full)) continue;
    if (statSync(full).isDirectory()) walk(rootDir, full, out);
    else out.push(item);
  }
  return out.sort();
}

function newestMtime(dir, skip) {
  let newest = 0;
  if (!existsSync(dir)) return newest;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (skip(full)) continue;
    if (entry.isDirectory()) newest = Math.max(newest, newestMtime(full, skip));
    else if (entry.isFile()) newest = Math.max(newest, statSync(full).mtimeMs);
  }
  return newest;
}

/**
 * ビルド結果が元のファイルより古くないかを確かめる。
 * electron/shared-dist と dist は git で管理していないので、作り直し忘れはここでしか気づけない。
 * @returns {string[]} 問題の説明（空なら問題なし）
 */
export function findStaleBuildOutputs(rootDir) {
  const problems = [];
  const distIndex = join(rootDir, 'dist', 'index.html');
  const sharedDist = join(rootDir, 'electron', 'shared-dist');
  if (!existsSync(distIndex)) problems.push('dist/index.html がありません');
  if (!existsSync(sharedDist)) problems.push('electron/shared-dist がありません');
  if (problems.length > 0) return problems;

  const isTest = full => full.endsWith('.test.ts') || full.endsWith('.test.tsx');
  const distTime = statSync(distIndex).mtimeMs;
  const sourcesForDist = Math.max(
    newestMtime(join(rootDir, 'src'), isTest),
    newestMtime(join(rootDir, 'shared'), isTest),
    statSync(join(rootDir, 'index.html')).mtimeMs,
    statSync(join(rootDir, 'package.json')).mtimeMs,
  );
  if (sourcesForDist > distTime) problems.push('src/・shared/・package.json が dist/ より新しい（画面を作り直していない）');

  const sharedDistTime = newestMtime(sharedDist, () => false);
  if (newestMtime(join(rootDir, 'shared'), isTest) > sharedDistTime) {
    problems.push('shared/ が electron/shared-dist/ より新しい（build:electron-shared を実行していない）');
  }
  return problems;
}

/**
 * 適用スクリプト（apply-patch.ps1）が、インストール済みの版と比べて入れ換えてよいかを判断する材料。
 * @param {string} rootDir
 * @param {{ commitId: string, commitDateTime: string, commitMessage: string }} buildInfo
 * @param {number} fileCount
 */
export function buildManifest(rootDir, buildInfo, fileCount) {
  const pkg = JSON.parse(readFileSync(join(rootDir, 'package.json'), 'utf8'));
  let electronVersion = '';
  try {
    electronVersion = JSON.parse(readFileSync(join(rootDir, 'node_modules', 'electron', 'package.json'), 'utf8')).version;
  } catch {
    // node_modules が無い場所でも作れるようにする（適用時は electronRange で比べる）
  }
  return {
    format: 1,
    app: pkg.name,
    version: pkg.version,
    commitId: buildInfo.commitId,
    commitDateTime: buildInfo.commitDateTime,
    commitMessage: buildInfo.commitMessage,
    createdAt: new Date().toISOString(),
    electronRange: pkg.devDependencies?.electron ?? '',
    electronVersion,
    dependencies: pkg.dependencies ?? {},
    payload: PAYLOAD_ITEMS,
    keep: KEEP_FILES,
    fileCount,
  };
}

/** PowerShell 5.1 は BOM の無いスクリプトを ANSI（日本語環境では CP932）で読み、日本語が化けるので BOM を付ける */
export function toWindowsText(text, { bom }) {
  const crlf = text.replace(/\r?\n/g, '\r\n');
  return Buffer.concat([bom ? Buffer.from([0xef, 0xbb, 0xbf]) : Buffer.alloc(0), Buffer.from(crlf, 'utf8')]);
}
