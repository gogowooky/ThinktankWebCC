import { build } from 'vite';
import { fileURLToPath } from 'node:url';

export default async function buildLiteForTests() {
  await build({
    configFile: fileURLToPath(new URL('../../vite.lite.config.ts', import.meta.url)),
    build: { outDir: fileURLToPath(new URL('../../tmp/lite-e2e-web', import.meta.url)) },
    logLevel: 'warn',
  });
}
