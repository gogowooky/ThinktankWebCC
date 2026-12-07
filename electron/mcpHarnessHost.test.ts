import { afterEach, beforeEach, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const fs = require('node:fs') as typeof import('node:fs');
const { VaultEngine } = require('./vaultEngine.cjs');
const { ThinktankMcpHost, RecordingMcpHost } = require('./mcpBridge.cjs');
const { handleMcpJsonRpcMessage } = require('./shared-dist/index.js');

const LOG = '2026-11-22-100001';
const PROFILE = '2026-11-22-100002';
let tempRoot: string;
let vaultEngine: InstanceType<typeof VaultEngine>;

beforeEach(() => {
  tempRoot = fs.mkdtempSync(join(tmpdir(), 'tt-harness-host-'));
  const userDataDir = join(tempRoot, 'userData');
  const vaultDir = join(tempRoot, 'vault_ver2');
  fs.mkdirSync(userDataDir, { recursive: true });
  fs.mkdirSync(vaultDir, { recursive: true });
  vaultEngine = new VaultEngine({
    userDataDir, appRootDir: resolve(__dirname, '..'), defaultVaultDir: vaultDir, deviceIdPrefix: 'test', autoIndexRefresh: false,
  });
  vaultEngine.saveRecord({ thinkid: LOG, category: 'aiview', title: 'P｜log', body: '' });
  vaultEngine.saveRecord({ thinkid: PROFILE, category: 'aiview', title: 'Thinktank｜PROFILE', body: '- 判断が要るものを先に' });
});

afterEach(() => { fs.rmSync(tempRoot, { recursive: true, force: true }); });

function update(host: unknown, id: number, thinkid: string, body: string) {
  return handleMcpJsonRpcMessage({
    jsonrpc: '2.0', id, method: 'tools/call',
    params: { name: 'thinktank_update_think', arguments: { thinkid, expectedVersion: vaultEngine.getRecord(thinkid).updatedAt, body } },
  }, host);
}

it('書き換えを許した AIWork だけを更新でき、ほかは PERMISSION_DENIED で拒否して記録する', async () => {
  const host = new RecordingMcpHost(new ThinktankMcpHost({ vaultEngine }), { writableIds: [LOG] });

  const ok = await update(host, 1, LOG, '# [2026-11-22 10:00] 実行 abcd1234\n判断と理由');
  expect(ok.result.isError).toBeUndefined();
  expect(vaultEngine.getRecord(LOG).body).toContain('判断と理由');

  const denied = await update(host, 2, PROFILE, '書き換え');
  expect(denied.result.isError).toBe(true);
  expect(denied.result.content[0].text).toContain('PERMISSION_DENIED');
  expect(vaultEngine.getRecord(PROFILE).body).toBe('- 判断が要るものを先に');

  expect(host.recorded.updatedThinkIds).toEqual([LOG]);
  expect(host.recorded.deniedThinkIds).toEqual([PROFILE]);
});

it('writableIds を渡さなければ従来どおり制限しない', async () => {
  const host = new RecordingMcpHost(new ThinktankMcpHost({ vaultEngine }));
  const res = await update(host, 3, PROFILE, '更新');
  expect(res.result.isError).toBeUndefined();
});

it('allowCreate: false では新規作成も PERMISSION_DENIED で拒否する（相談は読むだけ）', async () => {
  const host = new RecordingMcpHost(new ThinktankMcpHost({ vaultEngine }), { writableIds: [], allowCreate: false });
  const before = vaultEngine.listMeta().length;
  const res = await handleMcpJsonRpcMessage({
    jsonrpc: '2.0', id: 4, method: 'tools/call',
    params: { name: 'thinktank_create_think', arguments: { title: 'メモ', body: '本文' } },
  }, host);
  expect(res.result.isError).toBe(true);
  expect(res.result.content[0].text).toContain('PERMISSION_DENIED');
  expect(vaultEngine.listMeta().length).toBe(before);
  expect(host.recorded.createdThinkIds).toEqual([]);
});

function createLinks(host: unknown, id: number, title: string, link: string, projectId?: string) {
  return handleMcpJsonRpcMessage({
    jsonrpc: '2.0', id, method: 'tools/call',
    params: {
      name: 'thinktank_create_think',
      arguments: { title, category: 'links', body: `=\n# Caption\n${title}\n# Link\n${link}\n# Affiliation\nexample.com\n# Abstract\n`, ...(projectId ? { projectId } : {}) },
    },
  }, host);
}
const linkCount = () => vaultEngine.listMeta().filter((m: { category: string }) => m.category === 'links').length;
const createdOf = (res: { result: { content: Array<{ text: string }> } }) => JSON.parse(res.result.content[0].text).created;

it('linkファイルは同じ # Link のものがあれば作らずそれを返し（reused）、使った材料として記録する', async () => {
  const host = new RecordingMcpHost(new ThinktankMcpHost({ vaultEngine }));
  const first = createdOf(await createLinks(host, 5, '資料', 'https://example.com/doc'));
  expect(first.reused).toBeUndefined();
  expect(vaultEngine.getRecord(first.thinkid).support.linkTarget).toBe('https://example.com/doc');

  const second = createdOf(await createLinks(host, 6, '別名', 'https://example.com/doc'));
  expect(second).toMatchObject({ thinkid: first.thinkid, reused: true });
  expect(linkCount()).toBe(1);
  expect(host.recorded.createdThinkIds).toEqual([first.thinkid]);
  expect(host.recorded.usedSourceIds).toEqual([first.thinkid]);

  const other = createdOf(await createLinks(host, 7, '別', 'https://example.com/other'));
  expect(other.thinkid).not.toBe(first.thinkid);
  expect(linkCount()).toBe(2);
});

it('控えの無い旧 linkファイルも本文の # Link で見つけ、既存を使うときも Project に載せる', async () => {
  const OLD = '2026-11-22-100003';
  const PROJECT = '2026-11-22-100004';
  vaultEngine.saveRecord({ thinkid: OLD, category: 'links', title: '旧', body: '=\n# Link\n"C:\\Docs\\Plan.md"\n' });
  vaultEngine.saveRecord({ thinkid: PROJECT, category: 'project', title: 'P', body: '# 対象\n' });
  const host = new ThinktankMcpHost({ vaultEngine });
  const res = createdOf(await createLinks(host, 8, 'plan', 'c:/docs/plan.md', PROJECT));
  expect(res).toMatchObject({ thinkid: OLD, reused: true });
  expect(linkCount()).toBe(1);
  expect(vaultEngine.getRecord(PROJECT).body).toContain(`[link:${OLD}]`);
});

it('AI が linkファイルの # Link を書き換えると、控え（linkTarget）も合わせる', async () => {
  const host = new ThinktankMcpHost({ vaultEngine });
  const created = createdOf(await createLinks(host, 9, '資料', 'https://example.com/old'));
  const res = await update(host, 10, created.thinkid, '=\n# Link\nhttps://example.com/new\n');
  expect(res.result.isError).toBeUndefined();
  expect(vaultEngine.getRecord(created.thinkid).support.linkTarget).toBe('https://example.com/new');
  expect(createdOf(await createLinks(host, 11, '新', 'https://example.com/new')).thinkid).toBe(created.thinkid);
  expect(createdOf(await createLinks(host, 12, '旧', 'https://example.com/old')).thinkid).not.toBe(created.thinkid);
});
