import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

const psccRoot = fileURLToPath(new URL('.', import.meta.url));

function readBuildInfo() {
  const safeGit = (cmd: string, fallback: string): string => {
    try {
      const out = execSync(cmd, { cwd: psccRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
      return out || fallback;
    } catch {
      return fallback;
    }
  };
  let version = '0.1.0';
  try {
    const pkg = JSON.parse(readFileSync(fileURLToPath(new URL('./package.json', import.meta.url)), 'utf8')) as {
      version?: string;
    };
    if (pkg.version) version = pkg.version;
  } catch {
    // ignore
  }
  const remoteUrl = safeGit('git remote get-url origin', 'ThinktankWebCC');
  const repoMatch = remoteUrl.match(/[:/]([^/:]+\/[^/]+?)(?:\.git)?$/);
  const repo = repoMatch ? repoMatch[1] : remoteUrl.replace(/\.git$/, '');
  const branch = safeGit('git rev-parse --abbrev-ref HEAD', 'local');
  const updatedAt = safeGit('git log -1 --format=%cs', new Date().toISOString().slice(0, 10));
  return {
    repo,
    branch,
    updatedAt,
    version,
    copyright: '© Thinktank',
  };
}

const BUILD_INFO = readBuildInfo();

// Strict CSP for production build inside WebView2: zero external network connections.
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
].join('; ');

function psccCsp(): Plugin {
  return {
    name: 'thinktank-pscc-csp',
    apply: 'build',
    transformIndexHtml: (html) =>
      html.replace(
        '<meta charset="UTF-8" />',
        `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`,
      ),
  };
}

export default defineConfig({
  root: fileURLToPath(new URL('./src/web', import.meta.url)),
  base: './',
  define: {
    __PSCC_BUILD_INFO__: JSON.stringify(BUILD_INFO),
  },
  plugins: [react(), psccCsp()],
  publicDir: false,
  build: {
    outDir: process.env.TT_PSCC_OUT_DIR ?? fileURLToPath(new URL('./dist/web', import.meta.url)),
    emptyOutDir: true,
  },
  server: {
    host: '127.0.0.1',
    port: 5175,
    fs: { allow: [psccRoot] },
  },
});
