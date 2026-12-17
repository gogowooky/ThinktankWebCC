/**
 * vite.lite.config.ts
 * 簡易版（Thinktank Tiny）の画面のビルド設定。本体の vite.config.ts とは別に、src/lite/index.html を入口にする。
 * （ファイル名は履歴の都合で lite のまま。画面ソースは src/lite に置いたまま tiny が使う）
 *   npm run tiny:dev   … ブラウザで画面を確かめる（ホストはメモリ上の見本）
 *   npm run tiny:build … release-tiny/ThinktankTiny/ に Windows 用の配布一式を作る
 */
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));

// 画面のファイル以外は読み込まない（Think の本文に紛れた HTML から外へ通信させない）。
// 開発サーバーは React の更新用にインラインのスクリプトを差し込むので、ビルドだけに付ける。
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "worker-src 'self' blob:",
  "connect-src 'self'",
].join('; ');

function liteCsp(): Plugin {
  return {
    name: 'thinktank-lite-csp',
    apply: 'build',
    transformIndexHtml: (html) =>
      html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`),
  };
}

export default defineConfig({
  root: fileURLToPath(new URL('./src/lite', import.meta.url)),
  base: './',
  plugins: [react(), liteCsp()],
  publicDir: false,
  build: {
    outDir: process.env.TT_LITE_OUT_DIR ?? fileURLToPath(new URL('./release-tiny/web', import.meta.url)),
    emptyOutDir: true,
    // Monaco を含むので 1 ファイルが大きくなる（ローカルから読むので分割の利点が小さい）
    chunkSizeWarningLimit: 8000,
  },
  server: {
    port: 5174,
    fs: { allow: [repoRoot] },
  },
});
