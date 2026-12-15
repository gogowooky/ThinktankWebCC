/**
 * 簡易版が作る linkファイルが本体と食い違わないこと（本体の VaultEngine で読める・同じリンク先は作り直さない）。
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFsLiteHost } from '../testing/fsLiteHost';
import { LiteVault, liteDeviceId } from './LiteVault';
import { getOrCreateLinkThink, linkTagOfResult } from './liteLinkFiles';
import { parseLinkFile } from '../../utils/linkFormat';

const require = createRequire(import.meta.url);
const fs = require('node:fs') as typeof import('node:fs');

interface Engine {
  saveRecord(payload: Record<string, unknown>): unknown;
  getRecord(id: string): { meta: { category?: string; title: string }; body: string; support: Record<string, unknown> } | null;
}
const { VaultEngine } = require('../../../electron/vaultEngine.cjs') as { VaultEngine: new (opts: Record<string, unknown>) => Engine };

let tempRoot: string;
let localRoot: string;

function mainEngine(): Engine {
  return new VaultEngine({
    userDataDir: join(tempRoot, 'userData'), appRootDir: tempRoot, defaultVaultDir: join(tempRoot, 'backup'),
    deviceIdPrefix: 'test', autoIndexRefresh: false, localVaultRoot: localRoot,
  });
}

async function openLite() {
  const host = createFsLiteHost(localRoot);
  const vault = new LiteVault(host, await host.openVault(localRoot), liteDeviceId('TEST-PC'));
  return { host, vault };
}

beforeEach(() => {
  tempRoot = fs.mkdtempSync(join(tmpdir(), 'tt-lite-link-'));
  localRoot = join(tempRoot, 'thinkfiles');
  for (const d of ['thinks', 'trash', 'snapshots', join('system', 'index')]) fs.mkdirSync(join(localRoot, d), { recursive: true });
});

afterEach(() => {
  fs.rmSync(tempRoot, { recursive: true, force: true });
});

describe('getOrCreateLinkThink', () => {
  it('URL の linkファイルを本体と同じ形で作り、参照タグ（Caption 付き）を返す', async () => {
    const { host, vault } = await openLite();
    const source = { target: 'https://example.com/docs/guide', title: 'guide' };
    const result = await getOrCreateLinkThink(host, vault, await vault.list(), source, 'TEST-PC');
    expect(result.created).toBe(true);
    expect(linkTagOfResult(result, source)).toBe(`[link:${result.id}] example.com`);

    const record = mainEngine().getRecord(result.id)!;
    expect(record.meta.category).toBe('links');
    expect(record.meta.title).toBe('guide');
    expect(record.support.linkTarget).toBe('https://example.com/docs/guide');
    expect(parseLinkFile(`${record.meta.title}\n${record.body}`)?.link).toBe('https://example.com/docs/guide');
  });

  it('同じリンク先の linkファイルがあれば作らずに使う（パスは区切り・大文字小文字を問わない）', async () => {
    mainEngine().saveRecord({
      thinkid: '2026-12-01-090000', category: 'links', keywords: '', relatedIds: '',
      fullContent: 'a.txt\n==============================\n# Caption\na.txt\n# Link\n"C:\\Work\\a.txt"\n# Affiliation\n# Abstract',
    });
    const { host, vault } = await openLite();
    const result = await getOrCreateLinkThink(host, vault, await vault.list(), { target: 'c:/work/A.txt', title: 'A.txt' }, 'TEST-PC');
    expect(result).toMatchObject({ id: '2026-12-01-090000', created: false });
    expect((await vault.list()).filter((m) => m.category === 'links')).toHaveLength(1);
  });
});
