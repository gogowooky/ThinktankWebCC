/**
 * ThinktankPSCC/scripts/build-pscc.mjs
 * Assemble release/ThinktankPSCC/ (web/ + host/ + optional WebView2 SDK lib/ + .cmd).
 * Zero self-compiled C#/DLLs — uses only Microsoft-signed WebView2 SDK and Windows WinForms.
 *
 * Usage:
 *   node scripts/build-pscc.mjs            # build web + copy BOM-checked host/*.ps1 + fetch WebView2 SDK
 *   node scripts/build-pscc.mjs --no-sdk   # skip NuGet download (fully offline build)
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const psccRoot = path.resolve(__dirname, '..');
const outRoot = path.join(psccRoot, 'release', 'ThinktankPSCC');
const args = new Set(process.argv.slice(2));

function log(msg) {
  console.log(`[build-pscc] ${msg}`);
}

for (const sub of ['web', 'host']) {
  rmSync(path.join(outRoot, sub), { recursive: true, force: true });
}
mkdirSync(path.join(outRoot, 'host'), { recursive: true });

log('Building React UI (Vite)...');
execFileSync(process.execPath, [path.join(psccRoot, 'node_modules', 'vite', 'bin', 'vite.js'), 'build'], {
  cwd: psccRoot,
  stdio: 'inherit',
  env: { ...process.env, TT_PSCC_OUT_DIR: path.join(outRoot, 'web') },
});

function assertBom(file) {
  const head = readFileSync(file).subarray(0, 3);
  if (!(head[0] === 0xef && head[1] === 0xbb && head[2] === 0xbf)) {
    throw new Error(`${file} is missing UTF-8 BOM (required for Windows PowerShell 5.1)`);
  }
}

for (const name of readdirSync(path.join(psccRoot, 'host'))) {
  if (name.endsWith('.ps1')) {
    const src = path.join(psccRoot, 'host', name);
    const dest = path.join(outRoot, 'host', name);
    assertBom(src);
    copyFileSync(src, dest);
  }
}

for (const cmdName of ['ThinktankPSCC.cmd', 'ThinktankPSCC-debug.cmd']) {
  const txt = readFileSync(path.join(psccRoot, cmdName), 'latin1');
  writeFileSync(path.join(outRoot, cmdName), txt.replace(/\r?\n/g, '\r\n'), 'latin1');
}

const pkg = JSON.parse(readFileSync(path.join(psccRoot, 'package.json'), 'utf8'));
writeFileSync(path.join(outRoot, 'version.txt'), `${pkg.version}\n`, 'utf8');

const ps1 = readFileSync(path.join(psccRoot, 'host', 'ThinktankPSCC.ps1'), 'utf8');
const sdkVersion = /\$WebView2SdkVersion\s*=\s*'([^']+)'/.exec(ps1)?.[1];
if (!sdkVersion) throw new Error('Could not read $WebView2SdkVersion from host/ThinktankPSCC.ps1');

if (args.has('--no-sdk')) {
  log('--no-sdk specified: skipping WebView2 SDK download (offline build).');
} else {
  try {
    await prepareSdk(sdkVersion);
  } catch (e) {
    log(`Skipped WebView2 SDK download: ${e instanceof Error ? e.message : String(e)}`);
  }
}

log(`Done: ${outRoot}`);

async function prepareSdk(version) {
  const libDir = path.join(outRoot, 'lib');
  const wanted = [
    ['lib/net462/Microsoft.Web.WebView2.Core.dll', 'Microsoft.Web.WebView2.Core.dll'],
    ['lib/net462/Microsoft.Web.WebView2.WinForms.dll', 'Microsoft.Web.WebView2.WinForms.dll'],
    ...['x64', 'x86', 'arm64'].map((arch) => [`runtimes/win-${arch}/native/WebView2Loader.dll`, `${arch}/WebView2Loader.dll`]),
  ];
  const stamp = path.join(libDir, 'sdk-version.txt');
  if (existsSync(stamp) && readFileSync(stamp, 'utf8').trim() === version && wanted.every(([, d]) => existsSync(path.join(libDir, d)))) {
    log(`WebView2 SDK ${version} already prepared.`);
    return;
  }

  const cacheDir = path.join(psccRoot, 'tmp', 'webview2-sdk');
  mkdirSync(cacheDir, { recursive: true });
  const nupkg = process.env.TT_PSCC_WEBVIEW2_NUPKG || path.join(cacheDir, `microsoft.web.webview2.${version}.nupkg`);
  if (!existsSync(nupkg)) {
    const url = `https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/${version}/microsoft.web.webview2.${version}.nupkg`;
    log(`Downloading Microsoft-signed WebView2 SDK ${version}...`);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    writeFileSync(nupkg, Buffer.from(await res.arrayBuffer()));
  }

  const work = path.join(cacheDir, `pkg-${version}`);
  rmSync(work, { recursive: true, force: true });
  mkdirSync(work, { recursive: true });
  if (process.platform === 'win32') execFileSync('tar', ['-xf', nupkg, '-C', work], { stdio: 'inherit' });
  else execFileSync('unzip', ['-q', '-o', nupkg, '-d', work], { stdio: 'inherit' });

  for (const [src, dest] of wanted) {
    const from = path.join(work, ...src.split('/'));
    if (!existsSync(from)) throw new Error(`Missing ${src} in package`);
    mkdirSync(path.dirname(path.join(libDir, dest)), { recursive: true });
    copyFileSync(from, path.join(libDir, dest));
  }
  for (const name of ['LICENSE.txt', 'NOTICE.txt']) {
    if (existsSync(path.join(work, name))) copyFileSync(path.join(work, name), path.join(libDir, `WebView2-${name}`));
  }
  writeFileSync(stamp, `${version}\n`, 'utf8');
  rmSync(work, { recursive: true, force: true });
  log(`WebView2 SDK ${version} installed into lib/`);
}
