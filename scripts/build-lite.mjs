/**
 * scripts/build-lite.mjs
 * 簡易版（Thinktank Lite）の配布フォルダ release-lite/ThinktankLite/ を組み立てる。
 *   web/      … vite.lite.config.ts でビルドした画面
 *   host/     … 起動時に ps1 がコンパイルする C#
 *   lib/      … WebView2 SDK の DLL（--no-sdk のときや取得に失敗したときは作らず、初回起動時に ps1 が取りにいく）
 *   ThinktankLite.ps1 / ThinktankLite.cmd / version.txt
 * 本体の dist/ や release/ には触れない。
 */

import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const outRoot = path.join(rootDir, 'release-lite', 'ThinktankLite');
const liteDir = path.join(rootDir, 'lite');
const args = new Set(process.argv.slice(2));

function log(msg) {
  console.log(`[build-lite] ${msg}`);
}

// 前回の web/ や host/ が残ると消したファイルが配布物に混ざるので作り直す。lib/ は取得し直しを避けるため残す
for (const sub of ['web', 'host']) rmSync(path.join(outRoot, sub), { recursive: true, force: true });
mkdirSync(path.join(outRoot, 'host'), { recursive: true });

log('画面をビルドします');
execFileSync(process.execPath, [path.join(rootDir, 'node_modules', 'vite', 'bin', 'vite.js'), 'build', '-c', 'vite.lite.config.ts'], {
  cwd: rootDir,
  stdio: 'inherit',
  env: { ...process.env, TT_LITE_OUT_DIR: path.join(outRoot, 'web') },
});

for (const name of readdirSync(path.join(liteDir, 'host'))) {
  const src = path.join(liteDir, 'host', name);
  if (name.endsWith('.cs')) copyFileSync(src, path.join(outRoot, 'host', name));
  else if (name.endsWith('.ps1') || name.endsWith('.cmd')) copyFileSync(src, path.join(outRoot, name));
}
const cmdText = readFileSync(path.join(outRoot, 'ThinktankLite.cmd'), 'latin1');
if (!cmdText.includes('\r\n')) {
  // git の設定次第で LF になって届くと cmd.exe が行を読み違えるので、配布物では必ず CRLF にする
  writeFileSync(path.join(outRoot, 'ThinktankLite.cmd'), cmdText.replace(/\r?\n/g, '\r\n'), 'latin1');
}

const pkg = JSON.parse(readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
writeFileSync(path.join(outRoot, 'version.txt'), `${pkg.version}\n`, 'utf8');

const ps1 = readFileSync(path.join(liteDir, 'host', 'ThinktankLite.ps1'), 'utf8');
const sdkVersion = /\$WebView2SdkVersion\s*=\s*'([^']+)'/.exec(ps1)?.[1];
if (!sdkVersion) throw new Error('ThinktankLite.ps1 から $WebView2SdkVersion を読めません');

if (args.has('--no-sdk')) {
  log('--no-sdk のため WebView2 SDK は同梱しません（初回起動時に取得します）');
} else {
  try {
    await prepareSdk(sdkVersion);
  } catch (e) {
    log(`WebView2 SDK を用意できませんでした（初回起動時に ps1 が取得します）: ${e instanceof Error ? e.message : String(e)}`);
  }
}
log(`できました: ${outRoot}`);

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

  const cacheDir = path.join(rootDir, 'tmp', 'lite-sdk');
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
