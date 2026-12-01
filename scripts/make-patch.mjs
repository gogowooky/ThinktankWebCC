/**
 * scripts/make-patch.mjs
 * インストール済みの Electron 版を、インストーラを使わずにファイルの入れ換えだけで更新するための zip を作る。
 * 普段は `npm run patch:make`（ビルドしてからこのスクリプトを実行する）を使う。
 *
 *   node scripts/make-patch.mjs [--out <フォルダ>] [--force]
 *     --out    出力先（既定: release/patch）
 *     --force  ビルド結果が古い・コミットしていない変更がある、という確認を無視して作る
 *
 * 手順と制約は docs/261201/差分パッチによる更新.md を参照。
 */
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readBuildInfo } from './buildInfo.mjs';
import { buildManifest, findStaleBuildOutputs, listPayloadFiles, toWindowsText } from './patch/payload.mjs';
import { createZip } from './patch/zipWriter.mjs';

const rootDir = fileURLToPath(new URL('..', import.meta.url));
const patchToolsDir = join(rootDir, 'scripts', 'patch');

function parseArgs(argv) {
  const options = { out: join(rootDir, 'release', 'patch'), force: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--force') options.force = true;
    else if (argv[i] === '--out') options.out = resolve(argv[++i] ?? '');
    else throw new Error(`知らないオプションです: ${argv[i]}`);
  }
  return options;
}

function main() {
  const options = parseArgs(process.argv.slice(2));

  const stale = findStaleBuildOutputs(rootDir);
  if (stale.length > 0 && !options.force) {
    console.error('ビルド結果が古いので、パッチを作りません:');
    for (const p of stale) console.error(`  - ${p}`);
    console.error('`npm run patch:make` でビルドから作り直してください（確認を無視するなら --force）。');
    process.exitCode = 1;
    return;
  }

  const buildInfo = readBuildInfo(rootDir);
  if (buildInfo.commitId.endsWith('+')) {
    const message = 'コミットしていない変更を含んでいます（画面の版表示のコミット番号に + が付きます）。';
    if (!options.force) {
      console.error(`${message}\nコミットしてから作り直してください（このまま作るなら --force）。`);
      process.exitCode = 1;
      return;
    }
    console.warn(`注意: ${message}`);
  }

  const files = listPayloadFiles(rootDir);
  const manifest = buildManifest(rootDir, buildInfo, files.length);
  const top = `thinktank-patch-v${manifest.version}`;

  const tool = name => readFileSync(join(patchToolsDir, name), 'utf8');
  const entries = [
    { name: `${top}/apply-patch.cmd`, data: toWindowsText(tool('apply-patch.cmd'), { bom: false }) },
    { name: `${top}/rollback-patch.cmd`, data: toWindowsText(tool('rollback-patch.cmd'), { bom: false }) },
    { name: `${top}/apply-patch.ps1`, data: toWindowsText(tool('apply-patch.ps1'), { bom: true }) },
    { name: `${top}/README.txt`, data: toWindowsText(tool('README.txt'), { bom: true }) },
    { name: `${top}/patch-manifest.json`, data: Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`, 'utf8') },
    ...files.map(rel => {
      const full = join(rootDir, rel);
      return { name: `${top}/payload/${rel}`, data: readFileSync(full), mtime: statSync(full).mtime };
    }),
  ];

  mkdirSync(options.out, { recursive: true });
  const zipPath = join(options.out, `${top}.zip`);
  const zip = createZip(entries);
  writeFileSync(zipPath, zip);

  console.log(`パッチを作りました: ${zipPath}`);
  console.log(`  版: v${manifest.version}（${manifest.commitId} ${manifest.commitMessage}）`);
  console.log(`  ファイル: ${files.length} 件 / ${(zip.length / 1024 / 1024).toFixed(1)} MB`);
  console.log(`  Electron: ${manifest.electronVersion || manifest.electronRange}、dependencies: ${JSON.stringify(manifest.dependencies)}`);
  console.log('  これらがインストール済みの版と違うときは、適用スクリプトが止まります（インストーラで更新してください）。');
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
