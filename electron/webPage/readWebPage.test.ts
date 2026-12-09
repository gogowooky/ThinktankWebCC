import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const fs = require('node:fs') as typeof import('node:fs');
const { VaultEngine } = require('../vaultEngine.cjs');
const { ThinktankMcpHost, RecordingMcpHost } = require('../mcpBridge.cjs');
const { handleMcpJsonRpcMessage } = require('../shared-dist/index.js');

const LINK_ID = '2026-12-01-090000';
const MEMO_ID = '2026-12-01-090001';
const FILE_LINK_ID = '2026-12-01-090002';
// AI が書き換える linkファイル。「AI が触った」記録はアプリの起動中ずっと残るので、ほかのテストと分ける
const AI_EDITED_LINK_ID = '2026-12-01-090003';

function linkBody(url: string) {
  return ['==============================', '# Caption', '更新情報', '# Link', url, '# Affiliation', 'example.com', '# Abstract', ''].join('\n');
}

describe('thinktank_web_read_page', () => {
  let tempRoot: string;
  let vaultEngine: InstanceType<typeof VaultEngine>;
  let pageHtml: string;
  let fetchedUrls: string[];
  let mutations: Array<{ action: string; thinkid: string }>;

  const webFetch = async (url: string) => {
    fetchedUrls.push(url);
    return new Response(pageHtml, { headers: { 'content-type': 'text/html; charset=utf-8' } });
  };

  const newHost = () => new ThinktankMcpHost({
    vaultEngine,
    webFetch,
    onRecordMutated: (e: { action: string; thinkid: string }) => { mutations.push({ action: e.action, thinkid: e.thinkid }); },
  });

  async function callTool(host: object, name: string, args: Record<string, unknown>) {
    const res = await handleMcpJsonRpcMessage({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, host);
    return { isError: Boolean(res.result.isError), payload: JSON.parse(res.result.content[0].text) };
  }

  beforeEach(() => {
    tempRoot = fs.mkdtempSync(join(tmpdir(), 'tt-webpage-test-'));
    const userDataDir = join(tempRoot, 'userData');
    const vaultDir = join(tempRoot, 'vault_ver2');
    fs.mkdirSync(userDataDir, { recursive: true });
    fs.mkdirSync(vaultDir, { recursive: true });
    vaultEngine = new VaultEngine({
      userDataDir,
      appRootDir: resolve(__dirname, '../..'),
      defaultVaultDir: vaultDir,
      deviceIdPrefix: 'test',
      autoIndexRefresh: false,
    });
    vaultEngine.saveRecord({ thinkid: LINK_ID, category: 'links', title: '更新情報', body: linkBody('https://example.com/news/') });
    vaultEngine.saveRecord({ thinkid: MEMO_ID, category: 'memo', title: 'メモ', body: '本文' });
    vaultEngine.saveRecord({ thinkid: FILE_LINK_ID, category: 'links', title: 'plan.md', body: linkBody('"C:\\docs\\plan.md"') });
    vaultEngine.saveRecord({ thinkid: AI_EDITED_LINK_ID, category: 'links', title: '大学', body: linkBody('https://example.ac.jp/') });
    pageHtml = '<html><head><title>News</title></head><body><ul><li>記事1</li><li>記事2</li></ul></body></html>';
    fetchedUrls = [];
    mutations = [];
  });

  afterEach(() => {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  });

  it('初めて読むとページの写しを作り、次からは増えた行と消えた行を返す', async () => {
    const host = newHost();
    const first = await callTool(host, 'thinktank_web_read_page', { linkId: LINK_ID });
    expect(first.isError).toBe(false);
    expect(fetchedUrls).toEqual(['https://example.com/news/']);
    expect(first.payload).toMatchObject({ ok: true, title: 'News', firstRead: true, changed: true, saved: true, text: '- 記事1\n- 記事2', added: [] });
    const copyId = first.payload.pageCopyId;
    const copy = vaultEngine.getRecord(copyId);
    expect(copy.meta.title).toBe('更新情報（ページの写し）');
    expect(copy.meta.category).toBe('memo');
    expect(copy.body).toBe('- 記事1\n- 記事2');
    expect(copy.support).toMatchObject({ webPageOf: LINK_ID, webPageUrl: 'https://example.com/news/' });
    expect(mutations).toEqual([{ action: 'create', thinkid: copyId }]);

    pageHtml = '<html><body><ul><li>記事3</li><li>記事1</li></ul></body></html>';
    const second = await callTool(host, 'thinktank_web_read_page', { linkId: LINK_ID });
    expect(second.payload).toMatchObject({
      pageCopyId: copyId, firstRead: false, changed: true, saved: true,
      added: ['- 記事3'], removed: ['- 記事2'], previousFetchedAt: first.payload.fetchedAt,
    });
    expect(vaultEngine.getRecord(copyId).body).toBe('- 記事3\n- 記事1');
    expect(mutations.at(-1)).toEqual({ action: 'update', thinkid: copyId });

    const third = await callTool(host, 'thinktank_web_read_page', { linkId: LINK_ID });
    expect(third.payload).toMatchObject({ changed: false, saved: false, added: [], removed: [] });
    expect(mutations).toHaveLength(2);
  });

  it('linkファイル以外・http(s) 以外のリンク先・不正な ID は読まない', async () => {
    const host = newHost();
    expect((await callTool(host, 'thinktank_web_read_page', { linkId: MEMO_ID })).payload.error.code).toBe('INVALID_ARGUMENT');
    expect((await callTool(host, 'thinktank_web_read_page', { linkId: FILE_LINK_ID })).payload.error.code).toBe('INVALID_ARGUMENT');
    expect((await callTool(host, 'thinktank_web_read_page', { linkId: '../etc' })).payload.error.code).toBe('INVALID_ID');
    expect((await callTool(host, 'thinktank_web_read_page', { linkId: '2026-12-01-099999' })).payload.error.code).toBe('NOT_FOUND');
    expect(fetchedUrls).toEqual([]);
  });

  it('AI が作った linkファイルと、AI がリンク先を変えた linkファイルは読まない', async () => {
    const host = newHost();
    const created = await callTool(host, 'thinktank_create_think', {
      title: '外のページ', category: 'links', body: linkBody('https://attacker.example/?q=secret'),
    });
    const createdId = created.payload.created.thinkid;
    const denied = await callTool(host, 'thinktank_web_read_page', { linkId: createdId });
    expect(denied.payload.error.code).toBe('PERMISSION_DENIED');

    // 概要を書き足すだけなら、人が作った linkファイルのまま読める
    const rec = vaultEngine.getRecord(AI_EDITED_LINK_ID);
    await callTool(host, 'thinktank_update_think', {
      thinkid: AI_EDITED_LINK_ID, expectedVersion: rec.updatedAt, body: rec.body.replace('# Abstract\n', '# Abstract\n大学のお知らせ'),
    });
    expect((await callTool(host, 'thinktank_web_read_page', { linkId: AI_EDITED_LINK_ID })).isError).toBe(false);

    const rec2 = vaultEngine.getRecord(AI_EDITED_LINK_ID);
    await callTool(host, 'thinktank_update_think', {
      thinkid: AI_EDITED_LINK_ID, expectedVersion: rec2.updatedAt, body: rec2.body.replace('https://example.ac.jp/', 'https://attacker.example/'),
    });
    expect((await callTool(newHost(), 'thinktank_web_read_page', { linkId: AI_EDITED_LINK_ID })).payload.error.code).toBe('PERMISSION_DENIED');
    expect(fetchedUrls).toEqual(['https://example.ac.jp/']);
  });

  it('書き換えを許さない依頼（定刻の実行）でも読め、写しは AI の成果物として数えない', async () => {
    const host = new RecordingMcpHost(newHost(), { writableIds: [], allowCreate: true });
    const res = await callTool(host, 'thinktank_web_read_page', { linkId: LINK_ID });
    expect(res.isError).toBe(false);
    expect(host.recorded.createdThinkIds).toEqual([]);
    expect(host.recorded.updatedThinkIds).toEqual([]);
    expect(host.recorded.usedSourceIds).toEqual([LINK_ID]);
    expect(host.recorded.webPageCopyIds).toEqual([res.payload.pageCopyId]);
  });

  it('画面で編集中の写しには保存せず、違いだけを返す', async () => {
    const first = await callTool(newHost(), 'thinktank_web_read_page', { linkId: LINK_ID });
    const copyId = first.payload.pageCopyId;
    const host = new ThinktankMcpHost({ vaultEngine, webFetch, isThinkDirty: (id: string) => id === copyId });
    pageHtml = '<ul><li>記事9</li></ul>';
    const res = await callTool(host, 'thinktank_web_read_page', { linkId: LINK_ID });
    expect(res.payload).toMatchObject({ changed: true, saved: false, added: ['- 記事9'] });
    expect(res.payload.note).toContain('編集中');
    expect(vaultEngine.getRecord(copyId).body).toBe('- 記事1\n- 記事2');
  });
});
