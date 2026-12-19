/**
 * scripts/build-tiny.mjs
 * PowerShell だけで動く版（Thinktank Tiny）の配布フォルダ release-tiny/ThinktankTiny/ を組み立てる。
 *   web/      … vite.lite.config.ts でビルドした画面（画面ソースは src/lite。設定ファイル名は履歴の都合で lite のまま）
 *   host/     … 起動と動作を担う PowerShell（C# は使わない）。UTF-8 BOM 付きのまま配る
 *   lib/      … WebView2 SDK の DLL（--no-sdk のときや取得に失敗したときは作らず、初回起動時に ps1 が取りにいく）
 *   ThinktankTiny.cmd / ThinktankTiny-debug.cmd / version.txt
 * 本体の dist/ や release/ には触れない。
 *
 * 使い方:
 *   node scripts/build-tiny.mjs            … 画面と SDK を用意して配布フォルダを作る
 *   node scripts/build-tiny.mjs --no-sdk   … WebView2 SDK を同梱しない
 *   node scripts/build-tiny.mjs --zip      … release-tiny/ThinktankTiny-<version>.zip も作る
 */

import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const outParent = path.join(rootDir, 'release-tiny');
const outRoot = path.join(outParent, 'ThinktankTiny');
const tinyDir = path.join(rootDir, 'tiny');
const args = new Set(process.argv.slice(2));

function log(msg) {
  console.log(`[build-tiny] ${msg}`);
}

// 前回の web/ や host/ が残ると消したファイルが配布物に混ざるので作り直す。lib/ は取得し直しを避けるため残す
for (const sub of ['web', 'host']) rmSync(path.join(outRoot, sub), { recursive: true, force: true });
mkdirSync(path.join(outRoot, 'host'), { recursive: true });

log('画面をビルドします（src/lite のフロントエンド）');
execFileSync(process.execPath, [path.join(rootDir, 'node_modules', 'vite', 'bin', 'vite.js'), 'build', '-c', 'vite.lite.config.ts'], {
  cwd: rootDir,
  stdio: 'inherit',
  env: { ...process.env, TT_LITE_OUT_DIR: path.join(outRoot, 'web') },
});

// host/*.ps1 は UTF-8 BOM 付き。copyFileSync はバイトをそのまま写すので BOM は保たれる（5.1 が CP932 誤読するのを防ぐため必須）
for (const name of readdirSync(path.join(tinyDir, 'host'))) {
  if (name.endsWith('.ps1')) {
    copyFileSync(path.join(tinyDir, 'host', name), path.join(outRoot, 'host', name));
    assertBom(path.join(outRoot, 'host', name));   // どの ps1 も BOM 必須（無いと 5.1 が CP932 と読んで日本語が壊れる）
  }
}

// 配布用の cmd は必ず CRLF にする（LF だと cmd.exe が行を読み違える）
const cmdText = readFileSync(path.join(tinyDir, 'ThinktankTiny.cmd'), 'latin1');
writeFileSync(path.join(outRoot, 'ThinktankTiny.cmd'), cmdText.replace(/\r?\n/g, '\r\n'), 'latin1');
// 窓が消えない診断用（可視・-NoExit）。本番の cmd と同じ ps1 を呼ぶが、起動失敗時に画面にエラーが残る
const debugCmd = '@echo off\r\npowershell.exe -NoProfile -ExecutionPolicy Bypass -STA -NoExit -File "%~dp0host\\ThinktankTiny.ps1"\r\n';
writeFileSync(path.join(outRoot, 'ThinktankTiny-debug.cmd'), debugCmd, 'latin1');

const pkg = JSON.parse(readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
writeFileSync(path.join(outRoot, 'version.txt'), `${pkg.version}\n`, 'utf8');

const ps1 = readFileSync(path.join(tinyDir, 'host', 'ThinktankTiny.ps1'), 'utf8');
const sdkVersion = /\$WebView2SdkVersion\s*=\s*'([^']+)'/.exec(ps1)?.[1];
if (!sdkVersion) throw new Error('ThinktankTiny.ps1 から $WebView2SdkVersion を読めません');

if (args.has('--no-sdk')) {
  log('--no-sdk のため WebView2 SDK は同梱しません（初回起動時に取得します）');
} else {
  try {
    await prepareSdk(sdkVersion);
  } catch (e) {
    log(`WebView2 SDK を用意できませんでした（初回起動時に ps1 が取得します）: ${e instanceof Error ? e.message : String(e)}`);
  }
}

if (args.has('--zip')) {
  const zipPath = path.join(outParent, `ThinktankTiny-${pkg.version}.zip`);
  makeZip(outParent, 'ThinktankTiny', zipPath);
  log(`zip を作りました: ${zipPath}`);
}

log(`できました: ${outRoot}`);

// host の ps1 が UTF-8 BOM で始まることを確かめる。無いと 5.1 が CP932 として誤読し、起動に失敗する
function assertBom(file) {
  const head = readFileSync(file).subarray(0, 3);
  if (!(head[0] === 0xef && head[1] === 0xbb && head[2] === 0xbf)) {
    throw new Error(`${file} に UTF-8 BOM がありません。tiny/host の ps1 は BOM 付きで保存してください`);
  }
}

function makeZip(cwd, folderName, zipPath) {
  rmSync(zipPath, { force: true });
  if (process.platform === 'win32') {
    // Windows は Compress-Archive（追加の依存を増やさない）
    execFileSync(
      'powershell.exe',
      ['-NoProfile', '-Command', `Compress-Archive -Path '${path.join(cwd, folderName)}' -DestinationPath '${zipPath}' -Force`],
      { stdio: 'inherit' },
    );
  } else {
    execFileSync('zip', ['-rq', zipPath, folderName], { cwd, stdio: 'inherit' });
  }
}

async function prepareSdk(version) {
  const libDir = path.join(outRoot, 'lib');
  const wanted = [
    ['lib/net462/Microsoft.Web.WebView2.Core.dll', 'Microsoft.Web.WebView2.Core.dll'],
    ['lib/net462/Microsoft.Web.WebView2.WinForms.dll', 'Microsoft.Web.WebView2.WinForms.dll'],
    ...['x64', 'x86', 'arm64'].map((arch) => [`runtimes/win-${arch}/native/WebView2Loader.dll`, `${arch}/WebView2Loader.dll`]),
  ];
  const stamp = path.join(libDir, 'sdk-version.txt');
  if (existsSync(stamp) && readFileSync(stamp, 'utf8').trim() === version && wanted.every(([, dest]) => existsSync(path.join(libDir, dest)))) {
    log(`WebView2 SDK ${version} は用意済みです`);
    return;
  }

  const cacheDir = path.join(rootDir, 'tmp', 'tiny-sdk');
  mkdirSync(cacheDir, { recursive: true });
  const nupkg = process.env.TT_LITE_WEBVIEW2_NUPKG || path.join(cacheDir, `microsoft.web.webview2.${version}.nupkg`);
  if (!existsSync(nupkg)) {
    const url = `https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/${version}/microsoft.web.webview2.${version}.nupkg`;
    log(`WebView2 SDK ${version} を取得します: ${url}`);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    writeFileSync(nupkg, Buffer.from(await res.arrayBuffer()));
  }

  const work = path.join(cacheDir, `pkg-${version}`);
  rmSync(work, { recursive: true, force: true });
  mkdirSync(work, { recursive: true });
  // nupkg は zip。Windows 10 以降の tar（bsdtar）と、それ以外の unzip で展開し、依存パッケージを増やさない
  if (process.platform === 'win32') execFileSync('tar', ['-xf', nupkg, '-C', work], { stdio: 'inherit' });
  else execFileSync('unzip', ['-q', '-o', nupkg, '-d', work], { stdio: 'inherit' });

  for (const [src, dest] of wanted) {
    const from = path.join(work, ...src.split('/'));
    if (!existsSync(from)) throw new Error(`パッケージに ${src} がありません`);
    mkdirSync(path.dirname(path.join(libDir, dest)), { recursive: true });
    copyFileSync(from, path.join(libDir, dest));
  }
  // SDK のライセンスは同梱 DLL と一緒に配る
  for (const name of ['LICENSE.txt', 'NOTICE.txt']) {
    if (existsSync(path.join(work, name))) copyFileSync(path.join(work, name), path.join(libDir, `WebView2-${name}`));
  }
  writeFileSync(stamp, `${version}\n`, 'utf8');
  rmSync(work, { recursive: true, force: true });
  log(`WebView2 SDK ${version} を lib/ に用意しました`);
}
