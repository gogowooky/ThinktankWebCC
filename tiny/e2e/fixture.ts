import { test as base } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const webRoot = fileURLToPath(new URL('../../tmp/lite-e2e-web/', import.meta.url));

// WebView2 と同じ仮想ホストから、配布用の HTML・JS・worker をローカルで読む。
export const test = base.extend({
  context: async ({ context }, use) => {
    await context.route('https://thinktank-lite.example/**', async (route) => {
      const { pathname } = new URL(route.request().url());
      const file = path.resolve(webRoot, '.' + decodeURIComponent(pathname));
      if (path.relative(webRoot, file).startsWith('..')) return route.abort();
      await route.fulfill({ path: file });
    });
    await use(context);
  },
});
export { expect, type Page } from '@playwright/test';
