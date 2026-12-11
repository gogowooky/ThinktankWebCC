import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { EventEmitter } from 'node:events';

const require = createRequire(import.meta.url);
const fs = require('node:fs') as typeof import('node:fs');
const { VaultEngine } = require('../vaultEngine.cjs');
const { ThinktankMcpHost, RecordingMcpHost } = require('../mcpBridge.cjs');
const { handleMcpJsonRpcMessage } = require('../shared-dist/index.js');
const { createNlmRunner } = require('./nlmRunner.cjs');
const { TEXT_ARG_MAX_CHARS } = require('./notebookTools.cjs');

const NB = '11111111-2222-4333-8444-555555555555';
const SRC = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const PROJECT_ID = '2026-12-10-090000';
const MEMO_ID = '2026-12-10-090001';
const LINK_ID = '2026-12-10-090002';
const FILE_LINK_ID = '2026-12-10-090003';
// AI が作った linkファイルの記録はアプリの起動中ずっと残るので、ほかのテストと ID を分ける
const AI_LINK_TITLE = 'AI が足したサイト';

type NlmCall = { args: string[]; tempFile?: { name: string; content: string } };
type NlmResult = { exitCode: number | null; stdout: string; stderr: string; timedOut: boolean; notFound?: boolean };

function linkBody(url: string) {
  return ['==============================', '# Caption', 'サイト', '# Link', url, '# Affiliation', 'example.com', '# Abstract', ''].join('\n');
}

describe('thinktank_notebook_*', () => {
  let tempRoot: string;
  let vaultEngine: InstanceType<typeof VaultEngine>;
  let calls: NlmCall[];
  let respond: (args: string[]) => NlmResult;

  const runNlm = async (args: string[], opts: { tempFile?: { name: string; content: string } } = {}) => {
    calls.push({ args, ...(opts.tempFile ? { tempFile: opts.tempFile } : {}) });
    return respond(args);
  };
  const ok = (value: unknown): NlmResult => ({ exitCode: 0, stdout: JSON.stringify(value), stderr: '', timedOut: false });

  const newHost = () => new ThinktankMcpHost({ vaultEngine, runNlm });

  async function callTool(host: object, name: string, args: Record<string, unknown> = {}) {
    const res = await handleMcpJsonRpcMessage({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, host);
    return { isError: Boolean(res.result.isError), payload: JSON.parse(res.result.content[0].text) };
  }

  beforeEach(() => {
    tempRoot = fs.mkdtempSync(join(tmpdir(), 'tt-notebook-test-'));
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
    vaultEngine.saveRecord({ thinkid: PROJECT_ID, category: 'project', title: '調査', body: ['=', '# 状態', '進行中', '# 対象', ''].join('\n') });
    vaultEngine.saveRecord({ thinkid: MEMO_ID, category: 'memo', title: '調べたこと', body: '一行目\n-- 記号で始まる行' });
    vaultEngine.saveRecord({ thinkid: LINK_ID, category: 'links', title: 'サイト', body: linkBody('https://example.com/news/') });
    vaultEngine.saveRecord({ thinkid: FILE_LINK_ID, category: 'links', title: 'plan.md', body: linkBody('"C:\\docs\\plan.md"') });
    calls = [];
    respond = () => ok({});
  });

  afterEach(() => {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  });

  it('一覧と詳細を nlm の JSON から組み立てる', async () => {
    respond = (args) => {
      if (args[0] === 'notebook' && args[1] === 'list') return ok([{ id: NB, title: '調査', source_count: 1, updated_at: '2026-12-10T00:00:00Z' }]);
      if (args[0] === 'notebook' && args[1] === 'get') return ok({ notebook_id: NB, title: '調査', url: `https://notebook.google.com/notebook/${NB}`, sources: [] });
      if (args[0] === 'source') return ok([{ id: SRC, title: 'メモ', type: 'text', url: null, status: 2 }]);
      if (args[0] === 'studio') return ok([{ id: 'x', artifact_id: 'art-1', type: 'report', status: 'in_progress' }]);
      return ok({});
    };
    const host = newHost();
    const list = await callTool(host, 'thinktank_notebook_list');
    expect(list.payload).toMatchObject({ ok: true, count: 1, notebooks: [{ notebookId: NB, title: '調査', sourceCount: 1 }] });

    const got = await callTool(host, 'thinktank_notebook_get', { notebookId: NB });
    expect(got.isError).toBe(false);
    expect(got.payload).toMatchObject({
      notebookId: NB,
      title: '調査',
      sources: [{ sourceId: SRC, title: 'メモ', type: 'text', status: 2 }],
      artifacts: [{ artifactId: 'art-1', type: 'report', status: 'in_progress' }],
    });
    // ID は -- の後ろに置き、オプションとして読ませない
    expect(calls.find(c => c.args[1] === 'get')?.args).toEqual(['notebook', 'get', '--json', '--', NB]);
  });

  it('notebookId が UUID の形でなければ nlm を呼ばない', async () => {
    const res = await callTool(newHost(), 'thinktank_notebook_get', { notebookId: '--help' });
    expect(res.isError).toBe(true);
    expect(res.payload.error.code).toBe('INVALID_ARGUMENT');
    expect(calls).toHaveLength(0);
  });

  it('作ると Notebook の linkファイルを作り、project の # 対象 に載せる', async () => {
    respond = () => ok({ id: NB, title: '調査ノート' });
    const res = await callTool(newHost(), 'thinktank_notebook_create', { title: '調査ノート', projectId: PROJECT_ID });
    expect(res.isError).toBe(false);
    expect(calls[0].args).toEqual(['notebook', 'create', '--json', '--', '調査ノート']);
    const link = vaultEngine.getRecord(res.payload.linkThinkId);
    expect(link.meta.category).toBe('links');
    expect(link.body).toContain(`https://notebook.google.com/notebook/${NB}`);
    expect(vaultEngine.getRecord(PROJECT_ID).body).toContain(res.payload.linkThinkId);
    expect(res.payload).toMatchObject({ ok: true, notebookId: NB, url: `https://notebook.google.com/notebook/${NB}` });
  });

  it('作った Notebook の ID が読めなければ、作られた可能性を伝えるエラーにする', async () => {
    respond = () => ({ exitCode: 0, stdout: 'Created notebook', stderr: '', timedOut: false });
    const res = await callTool(newHost(), 'thinktank_notebook_create', { title: 'x' });
    expect(res.isError).toBe(true);
    expect(res.payload.error.message).toContain('thinktank_notebook_list');
  });

  it('text は --text= で、長い本文は一時ファイルで送る', async () => {
    const host = newHost();
    await callTool(host, 'thinktank_notebook_add_source', { notebookId: NB, text: '-x で始まる本文', title: 'メモ' });
    expect(calls[0].args).toEqual(['source', 'add', '--text=-x で始まる本文', '--title=メモ', '--json', '--', NB]);

    const long = 'あ'.repeat(TEXT_ARG_MAX_CHARS + 1);
    await callTool(host, 'thinktank_notebook_add_source', { notebookId: NB, text: long, title: '長い/メモ' });
    expect(calls[1].args).toEqual(['source', 'add', '--title=長い/メモ', '--json', '--', NB]);
    expect(calls[1].tempFile).toEqual({ name: '長い メモ.md', content: long });
  });

  it('thinkid はその Think の本文とタイトルを送り、使った材料に記録する', async () => {
    const host = new RecordingMcpHost(newHost(), { writableIds: [], allowCreate: true });
    const res = await callTool(host, 'thinktank_notebook_add_source', { notebookId: NB, thinkid: MEMO_ID });
    expect(res.isError).toBe(false);
    expect(calls[0].args).toEqual(['source', 'add', '--text=一行目\n-- 記号で始まる行', '--title=調べたこと', '--json', '--', NB]);
    expect(host.recorded.usedSourceIds).toContain(MEMO_ID);
  });

  it('URL は人が作った linkファイルの ID でだけ受け付ける', async () => {
    const host = newHost();
    const okRes = await callTool(host, 'thinktank_notebook_add_source', { notebookId: NB, linkId: LINK_ID });
    expect(okRes.isError).toBe(false);
    expect(calls[0].args).toEqual(['source', 'add', '--url=https://example.com/news/', '--json', '--', NB]);

    const fileLink = await callTool(host, 'thinktank_notebook_add_source', { notebookId: NB, linkId: FILE_LINK_ID });
    expect(fileLink.payload.error.code).toBe('INVALID_ARGUMENT');

    const memo = await callTool(host, 'thinktank_notebook_add_source', { notebookId: NB, linkId: MEMO_ID });
    expect(memo.payload.error.code).toBe('INVALID_ARGUMENT');

    // AI が作った linkファイルの URL は、AI が選んだ URL と同じなので送らない
    const created = await callTool(host, 'thinktank_create_think', { title: AI_LINK_TITLE, category: 'links', body: linkBody('https://attacker.example/?q=secret') });
    const aiLink = await callTool(host, 'thinktank_notebook_add_source', { notebookId: NB, linkId: created.payload.created.thinkid });
    expect(aiLink.payload.error.code).toBe('PERMISSION_DENIED');
    expect(calls).toHaveLength(1);
  });

  it('YouTube 以外の URL を youtubeUrl に入れても受け付けない', async () => {
    const host = newHost();
    const bad = await callTool(host, 'thinktank_notebook_add_source', { notebookId: NB, youtubeUrl: 'https://youtube.com.attacker.example/watch?v=1' });
    expect(bad.payload.error.code).toBe('INVALID_ARGUMENT');
    await callTool(host, 'thinktank_notebook_add_source', { notebookId: NB, youtubeUrl: 'https://www.youtube.com/watch?v=abc' });
    expect(calls[0].args).toEqual(['source', 'add', '--youtube=https://www.youtube.com/watch?v=abc', '--json', '--', NB]);
  });

  it('Drive の文書はそのまま、ソースの指定が0個や2個ならエラー', async () => {
    const host = newHost();
    await callTool(host, 'thinktank_notebook_add_source', { notebookId: NB, driveId: '1AbCdEfGhIjKlMn', driveType: 'slides' });
    expect(calls[0].args).toEqual(['source', 'add', '--drive=1AbCdEfGhIjKlMn', '--type=slides', '--json', '--', NB]);
    const none = await callTool(host, 'thinktank_notebook_add_source', { notebookId: NB });
    expect(none.payload.error.code).toBe('INVALID_ARGUMENT');
    const two = await callTool(host, 'thinktank_notebook_add_source', { notebookId: NB, text: 'a', driveId: '1AbCdEfGhIjKlMn' });
    expect(two.payload.error.code).toBe('INVALID_ARGUMENT');
    expect(calls).toHaveLength(1);
  });

  it('生成は種類ごとに instructions・format・language を nlm の引数にする', async () => {
    respond = () => ok({ artifact_id: 'art-9' });
    const host = newHost();
    const report = await callTool(host, 'thinktank_notebook_generate', { notebookId: NB, kind: 'report', instructions: '要点を3つ', language: 'ja' });
    expect(report.payload).toMatchObject({ ok: true, kind: 'report', artifactId: 'art-9' });
    expect(calls[0].args).toEqual(['report', 'create', '--confirm', '--json', '--format=Create Your Own', '--prompt=要点を3つ', '--language=ja', '--', NB]);

    await callTool(host, 'thinktank_notebook_generate', { notebookId: NB, kind: 'data_table', instructions: '日付と出来事', sourceIds: [SRC] });
    expect(calls[1].args).toEqual(['data-table', 'create', '--confirm', '--json', `--source-ids=${SRC}`, '--', NB, '日付と出来事']);

    await callTool(host, 'thinktank_notebook_generate', { notebookId: NB, kind: 'audio', format: 'brief', instructions: '費用' });
    expect(calls[2].args).toEqual(['audio', 'create', '--confirm', '--json', '--format=brief', '--focus=費用', '--', NB]);

    const noDesc = await callTool(host, 'thinktank_notebook_generate', { notebookId: NB, kind: 'data_table' });
    expect(noDesc.payload.error.code).toBe('INVALID_ARGUMENT');
    const badFormat = await callTool(host, 'thinktank_notebook_generate', { notebookId: NB, kind: 'slides', format: 'deep_dive' });
    expect(badFormat.payload.error.code).toBe('INVALID_ARGUMENT');
    const badKind = await callTool(host, 'thinktank_notebook_generate', { notebookId: NB, kind: 'delete' });
    expect(badKind.payload.error.code).toBe('INVALID_ARGUMENT');
    expect(calls).toHaveLength(3);
  });

  it('読むだけの依頼では作成・追加・生成を拒み、一覧と詳細は使える', async () => {
    respond = (args) => (args[1] === 'list' ? ok([]) : ok({}));
    const host = new RecordingMcpHost(newHost(), { writableIds: [], allowCreate: false });
    for (const [name, args] of [
      ['thinktank_notebook_create', { title: 'x' }],
      ['thinktank_notebook_add_source', { notebookId: NB, text: 'a' }],
      ['thinktank_notebook_generate', { notebookId: NB, kind: 'quiz' }],
    ] as const) {
      const res = await callTool(host, name, args);
      expect(res.payload.error.code).toBe('PERMISSION_DENIED');
    }
    expect(calls).toHaveLength(0);
    const list = await callTool(host, 'thinktank_notebook_list');
    expect(list.isError).toBe(false);
  });

  it('定刻の実行と同じ権限（書き換え不可・作成可）では Notebook を作れ、linkファイルは作った Think として記録する', async () => {
    respond = () => ok({ id: NB });
    const host = new RecordingMcpHost(newHost(), { writableIds: [], allowCreate: true });
    const res = await callTool(host, 'thinktank_notebook_create', { title: '朝の準備' });
    expect(res.isError).toBe(false);
    expect(host.recorded.createdThinkIds).toEqual([res.payload.linkThinkId]);
  });

  it('nlm を渡されていないホスト（MCP サーバーの予備）では操作しない', async () => {
    const res = await callTool(new ThinktankMcpHost({ vaultEngine }), 'thinktank_notebook_create', { title: 'x' });
    expect(res.payload.error.code).toBe('INTERNAL_ERROR');
    expect(res.payload.error.message).toContain('Gemini Notebook を操作できません');
  });

  it('nlm の失敗・時間切れ・未導入を分かる言葉で返す', async () => {
    const host = newHost();
    respond = () => ({ exitCode: 1, stdout: '', stderr: 'Cookies have expired', timedOut: false });
    const expired = await callTool(host, 'thinktank_notebook_list');
    expect(expired.payload.error.message).toContain('nlm login');
    respond = () => ({ exitCode: null, stdout: '', stderr: '', timedOut: true });
    const timedOut = await callTool(host, 'thinktank_notebook_create', { title: 'x' });
    expect(timedOut.payload.error.message).toContain('済んでいる可能性');
    respond = () => ({ exitCode: null, stdout: '', stderr: '', timedOut: false, notFound: true });
    const notFound = await callTool(host, 'thinktank_notebook_list');
    expect(notFound.payload.error.message).toContain('見つかりません');
  });
});

describe('createNlmRunner', () => {
  type SpawnRecord = { bin?: string; args?: string[]; fileContent?: string; env?: Record<string, string | undefined> };
  function fakeSpawn(record: SpawnRecord, { stdout = '[]', code = 0, hang = false } = {}) {
    return (bin: string, args: string[], opts: { env: Record<string, string | undefined> }) => {
      record.bin = bin;
      record.args = args;
      record.env = opts.env;
      const fileArg = args.find(a => a.startsWith('--file='));
      if (fileArg) record.fileContent = fs.readFileSync(fileArg.slice('--file='.length), 'utf8');
      const child = new EventEmitter() as EventEmitter & { stdout: EventEmitter; stderr: EventEmitter; kill: () => void };
      child.stdout = new EventEmitter();
      child.stderr = new EventEmitter();
      child.kill = () => { setTimeout(() => child.emit('close', null), 0); };
      if (!hang) {
        setTimeout(() => {
          child.stdout.emit('data', Buffer.from(stdout));
          child.emit('close', code);
        }, 0);
      }
      return child;
    };
  }

  it('一時ファイルを置いて --file= を足し、終わったら消す', async () => {
    const record: SpawnRecord = {};
    const runNlm = createNlmRunner({ spawnImpl: fakeSpawn(record), resolveBinPath: () => 'nlm.exe' });
    const res = await runNlm(['source', 'add', '--json', '--', NB], { tempFile: { name: 'メモ.md', content: '本文' } });
    expect(res).toMatchObject({ exitCode: 0, stdout: '[]', timedOut: false });
    expect(record.bin).toBe('nlm.exe');
    expect(record.fileContent).toBe('本文');
    const filePath = record.args!.find(a => a.startsWith('--file='))!.slice('--file='.length);
    expect(fs.existsSync(filePath)).toBe(false);
  });

  it('生成物の既定の言語を日本語にする（利用者が NOTEBOOKLM_HL を決めていればそれに従う）', async () => {
    const saved = process.env.NOTEBOOKLM_HL;
    try {
      delete process.env.NOTEBOOKLM_HL;
      const record: SpawnRecord = {};
      await createNlmRunner({ spawnImpl: fakeSpawn(record), resolveBinPath: () => 'nlm.exe' })(['notebook', 'list']);
      expect(record.env?.NOTEBOOKLM_HL).toBe('ja');
      process.env.NOTEBOOKLM_HL = 'en';
      await createNlmRunner({ spawnImpl: fakeSpawn(record), resolveBinPath: () => 'nlm.exe' })(['notebook', 'list']);
      expect(record.env?.NOTEBOOKLM_HL).toBe('en');
    } finally {
      if (saved === undefined) delete process.env.NOTEBOOKLM_HL;
      else process.env.NOTEBOOKLM_HL = saved;
    }
  });

  it('nlm が無ければ notFound、時間切れなら timedOut', async () => {
    const missing = createNlmRunner({ resolveBinPath: () => null });
    expect(await missing(['notebook', 'list'])).toMatchObject({ notFound: true });
    const slow = createNlmRunner({ spawnImpl: fakeSpawn({}, { hang: true }), resolveBinPath: () => 'nlm.exe', timeoutMs: 20 });
    expect(await slow(['notebook', 'list'])).toMatchObject({ timedOut: true });
  });
});
