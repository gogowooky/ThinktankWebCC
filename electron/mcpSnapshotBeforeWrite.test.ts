import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const fs = require('node:fs') as typeof import('node:fs');
const { VaultEngine } = require('./vaultEngine.cjs');
const { ThinktankMcpHost } = require('./mcpBridge.cjs');
const { handleMcpJsonRpcMessage } = require('./shared-dist/index.js');

const MEMO_ID = '2026-12-11-090000';
const TITLE_ONLY_ID = '2026-12-11-090001';

describe('AI の書き換えの前のスナップショット（D16）', () => {
  let tempRoot: string;
  let events: Array<Record<string, unknown>>;

  beforeEach(() => {
    tempRoot = fs.mkdtempSync(join(tmpdir(), 'tt-mcp-snapshot-'));
    fs.mkdirSync(join(tempRoot, 'userData'), { recursive: true });
    events = [];
  });

  afterEach(() => {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  });

  function newEngine(localMode: boolean) {
    const engine = new VaultEngine({
      userDataDir: join(tempRoot, 'userData'),
      appRootDir: resolve(__dirname, '..'),
      defaultVaultDir: join(tempRoot, 'backup', 'vault_ver2'),
      deviceIdPrefix: 'test',
      autoIndexRefresh: false,
      ...(localMode ? { localVaultRoot: join(tempRoot, 'local') } : {}),
    });
    engine.saveRecord({ thinkid: MEMO_ID, category: 'memo', title: '企画', body: '最初の案' });
    engine.saveRecord({ thinkid: TITLE_ONLY_ID, category: 'memo', title: '題だけ', body: '' });
    return engine;
  }

  async function update(engine: object, thinkid: string, body: string) {
    const host = new ThinktankMcpHost({ vaultEngine: engine, onRecordMutated: (e: Record<string, unknown>) => { events.push(e); } });
    const expectedVersion = (engine as { getRecord: (id: string) => { meta: { updatedAt: string } } }).getRecord(thinkid).meta.updatedAt;
    const res = await handleMcpJsonRpcMessage(
      { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'thinktank_update_think', arguments: { thinkid, expectedVersion, body } } },
      host,
    );
    expect(res.result.isError).toBeFalsy();
  }

  it('ローカル運用モードでは、書き換える前の本文を版として残す。同じ内容は重ねない', async () => {
    const engine = newEngine(true);
    await update(engine, MEMO_ID, '二つ目の案');
    expect(engine.listSnapshots(MEMO_ID).map((s: { body: string }) => s.body)).toEqual(['最初の案']);
    await update(engine, MEMO_ID, '三つ目の案');
    expect(engine.listSnapshots(MEMO_ID).map((s: { body: string }) => s.body)).toEqual(['最初の案', '二つ目の案']);
    expect(engine.getRecord(MEMO_ID).body).toBe('三つ目の案');
  });

  it('タイトルしかない Think は版を残さない', async () => {
    const engine = newEngine(true);
    await update(engine, TITLE_ONLY_ID, '書き足した本文');
    expect(engine.listSnapshots(TITLE_ONLY_ID)).toEqual([]);
  });

  it('Firestore が正本のときは PC では残さず、画面に「反映の前に残す」と伝える', async () => {
    const engine = newEngine(false);
    await update(engine, MEMO_ID, '二つ目の案');
    expect(fs.existsSync(join(tempRoot, 'local'))).toBe(false);
    expect(events).toEqual([{ action: 'update', thinkid: MEMO_ID, snapshotBefore: true }]);
  });
});
