/**
 * scripts/tiny-run.mjs
 * 開発用フォルダから Thinktank Tiny を直接起動する（zip を作って展開しなくてよい）。Windows 用。
 *   npm run tiny:run          … 開発サーバー（vite、保存すると画面が差し替わる）の画面を、本物の PowerShell ホストで表示する
 *   npm run tiny:run -- --dist … 画面だけビルドして（release-tiny/ThinktankTiny/web）、同じく開発フォルダのホストで起動する
 * ホストは tiny/host/*.ps1 をそのまま読むので、ps1 を直したら窓を閉じて起動し直すだけでよい。
 * 初回だけ WebView2 SDK（release-tiny/ThinktankTiny/lib）が要るので、無ければ一度だけ tiny:build を走らせる。
 */
import { spawn, execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distMode = process.argv.includes('--dist');
const PORT = 5174;
const hostPs1 = path.join(rootDir, 'tiny', 'host', 'ThinktankTiny.ps1');
const node = process.execPath;

function log(msg) {
  console.log(`[tiny-run] ${msg}`);
}

if (process.platform !== 'win32') {
  console.error('[tiny-run] 本物のホストは Windows 専用です。ブラウザで画面だけ確かめるなら npm run tiny:dev を使ってください。');
  process.exit(1);
}

function waitForPort(port, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    const attempt = () => {
      const socket = net.connect(port, '127.0.0.1');
      socket.once('connect', () => { socket.destroy(); resolve(); });
      socket.once('error', () => {
        socket.destroy();
        if (Date.now() > deadline) reject(new Error(`開発サーバー（ポート ${port}）が起動しませんでした`));
        else setTimeout(attempt, 200);
      });
    };
    attempt();
  });
}

// WebView2 SDK が無ければ、配布フォルダを一度だけ組み立てる（SDK の取得もここで済む）
if (!existsSync(path.join(rootDir, 'release-tiny', 'ThinktankTiny', 'lib', 'Microsoft.Web.WebView2.Core.dll'))) {
  log('初回のため tiny:build を一度実行します（WebView2 SDK の用意）');
  execFileSync(node, [path.join(rootDir, 'scripts', 'build-tiny.mjs')], { cwd: rootDir, stdio: 'inherit' });
}

const hostArgs = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-STA', '-File', hostPs1];
let vite = null;

if (distMode) {
  log('画面をビルドします（release-tiny/ThinktankTiny/web）');
  execFileSync(node, [path.join(rootDir, 'node_modules', 'vite', 'bin', 'vite.js'), 'build', '-c', 'vite.lite.config.ts'], {
    cwd: rootDir,
    stdio: 'inherit',
    env: { ...process.env, TT_LITE_OUT_DIR: path.join(rootDir, 'release-tiny', 'ThinktankTiny', 'web') },
  });
} else {
  log(`開発サーバーを起動します（http://localhost:${PORT}/）`);
  vite = spawn(node, [path.join(rootDir, 'node_modules', 'vite', 'bin', 'vite.js'), '-c', 'vite.lite.config.ts', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], {
    cwd: rootDir,
    stdio: 'inherit',
  });
  vite.once('exit', (code) => { if (code) { console.error(`[tiny-run] 開発サーバーが止まりました（コード ${code}）`); process.exit(code); } });
  await waitForPort(PORT, 30_000);
  hostArgs.push('-DevUrl', `http://localhost:${PORT}/`);
}

log('ホストを起動します（この窓を閉じるか、Tiny の窓を閉じると終わります）');
const host = spawn('powershell.exe', hostArgs, { cwd: rootDir, stdio: 'inherit' });
const stopAll = () => { vite?.kill(); };
host.once('exit', (code) => { stopAll(); process.exit(code ?? 0); });
process.once('SIGINT', () => { host.kill(); stopAll(); process.exit(130); });
