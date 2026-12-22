import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { afterEach, describe, expect, it } from 'vitest';
import {
  FsVault,
  initLocalVault,
  parseMdRecord,
  PsccMcpServer,
  serializeMdRecord,
  startLocalHttpMcpServer,
  VaultBoundaryError,
} from '../src/index.ts';

const tmpDirs: string[] = [];

function createTempWorkspace(): { outerDir: string; vaultDir: string; secretOutsideFile: string } {
  const outerDir = fs.mkdtempSync(path.join(os.tmpdir(), 'thinktank-pscc-test-'));
  tmpDirs.push(outerDir);
  const vaultDir = path.join(outerDir, 'vault');
  initLocalVault(vaultDir);
  const secretOutsideFile = path.join(outerDir, 'outside-secret.md');
  fs.writeFileSync(secretOutsideFile, 'TOP_SECRET_OUTSIDE_VAULT\n', 'utf8');
  return { outerDir, vaultDir, secretOutsideFile };
}

afterEach(() => {
  while (tmpDirs.length > 0) {
    const dir = tmpDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('FsVault, boundary enforcement, version backup/restore, and MCP server (stdio + localhost HTTP)', () => {
  it('round-trips schema_version 1 .md frontmatter including Japanese and YAML special chars', () => {
    const raw = serializeMdRecord({
      thinkid: '2026-12-22-120000',
      category: 'memo',
      title: 'テスト: タイトル "引用" #ハッシュ',
      keywords: 'pscc,テスト',
      relatedIds: '2026-12-22-110000',
      createdAt: '2026-12-22T03:00:00.000Z',
      updatedAt: '2026-12-22T03:00:00.000Z',
      body: '1行目\n2行目\n',
    });
    const parsed = parseMdRecord(raw);
    expect(parsed.thinkid).toBe('2026-12-22-120000');
    expect(parsed.title).toBe('テスト: タイトル "引用" #ハッシュ');
    expect(parsed.keywords).toBe('pscc,テスト');
    expect(parsed.relatedIds).toBe('2026-12-22-110000');
    expect(parsed.body).toBe('1行目\n2行目\n');
  });

  it('rejects path traversal (../, ..\\, absolute, nested, null byte) and symlink escapes outside Vault', () => {
    const { vaultDir, secretOutsideFile } = createTempWorkspace();
    const vault = new FsVault(vaultDir);

    const maliciousIds = [
      '../outside-secret',
      '../outside-secret.md',
      '../../etc/passwd',
      '..\\outside-secret',
      '/etc/passwd',
      'C:\\Windows\\win.ini',
      'subdir/note',
      'bad\0id',
      '.env',
    ];

    for (const badId of maliciousIds) {
      expect(() => vault.readThink(badId)).toThrowError(VaultBoundaryError);
      expect(() => vault.createThink({ thinkid: badId, title: 'x', body: 'y' })).toThrowError(
        VaultBoundaryError,
      );
      expect(() => vault.updateThink({ thinkid: badId, body: 'overwrite' })).toThrowError(
        VaultBoundaryError,
      );
    }

    // Symlink escape inside thinks/ pointing to a file outside the Vault
    const escapeLink = path.join(vault.layout.thinksDir, 'symlink-escape.md');
    fs.symlinkSync(secretOutsideFile, escapeLink);

    expect(() => vault.readThink('symlink-escape')).toThrowError(/SYMLINK_ESCAPE/);
    expect(() => vault.updateThink({ thinkid: 'symlink-escape', body: 'hack' })).toThrowError(
      /SYMLINK_ESCAPE/,
    );
    // Search must not leak content from the escaped symlink
    const search = vault.searchThinks({ query: 'TOP_SECRET_OUTSIDE_VAULT' });
    expect(search.count).toBe(0);
    // Outside file remains untouched
    expect(fs.readFileSync(secretOutsideFile, 'utf8')).toBe('TOP_SECRET_OUTSIDE_VAULT\n');
  });

  it('saves previous version before overwrite on update (not on create), and restores cleanly', () => {
    const { vaultDir } = createTempWorkspace();
    const vault = new FsVault(vaultDir);

    const created = vault.createThink({
      thinkid: '2026-12-22-100000',
      title: '初版タイトル',
      body: '初版本文です。\n',
      keywords: 'v1',
    });
    expect(created.thinkid).toBe('2026-12-22-100000');
    // New creation must NOT create a backup file
    expect(vault.listVersions(created.thinkid)).toEqual([]);

    // Update existing Think -> saves v1 in trash/ before writing v2
    const updated = vault.updateThink({
      thinkid: created.thinkid,
      title: '改訂版タイトル',
      body: '改訂版本文です。\n',
      expectedUpdatedAt: created.updatedAt,
    });
    expect(updated.backupFile).toMatch(/^2026-12-22-100000\.mcp-before-update-.*\.md$/);

    const docV2 = vault.readThink(created.thinkid);
    expect(docV2.title).toBe('改訂版タイトル');
    expect(docV2.body).toBe('改訂版本文です。\n');

    const versions = vault.listVersions(created.thinkid);
    expect(versions).toHaveLength(1);
    expect(versions[0].fileName).toBe(updated.backupFile);

    // Stale expectedUpdatedAt is rejected with VERSION_CONFLICT
    expect(() =>
      vault.updateThink({
        thinkid: created.thinkid,
        body: '競合更新',
        expectedUpdatedAt: created.updatedAt,
      }),
    ).toThrowError(/VERSION_CONFLICT/);

    // Restore from backup -> brings back v1 cleanly and saves v2 as before-restore
    const restored = vault.restoreVersion(created.thinkid, updated.backupFile);
    expect(restored.restoredFrom).toBe(updated.backupFile);
    const docRestored = vault.readThink(created.thinkid);
    expect(docRestored.title).toBe('初版タイトル');
    expect(docRestored.body).toBe('初版本文です。\n');
    expect(vault.listVersions(created.thinkid)).toHaveLength(2);
  });

  it('runs real stdio MCP CLI end-to-end for search, read, create, update, versions, and traversal rejection', async () => {
    const { vaultDir } = createTempWorkspace();
    const cliPath = path.resolve(process.cwd(), 'src', 'mcp', 'cli.ts');

    const child = spawn(process.execPath, ['--experimental-strip-types', cliPath, '--vault', vaultDir], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    const rl = readline.createInterface({ input: child.stdout });
    const queue: string[] = [];
    let waiter: ((line: string) => void) | null = null;
    rl.on('line', (line) => {
      if (waiter) {
        const w = waiter;
        waiter = null;
        w(line);
      } else {
        queue.push(line);
      }
    });

    const nextReply = (): Promise<Record<string, unknown>> =>
      new Promise((resolve) => {
        if (queue.length > 0) {
          resolve(JSON.parse(queue.shift()!) as Record<string, unknown>);
        } else {
          waiter = (line) => resolve(JSON.parse(line) as Record<string, unknown>);
        }
      });

    const rpc = async (id: number, method: string, params?: Record<string, unknown>) => {
      child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
      return nextReply();
    };

    try {
      // 1. initialize
      const init = await rpc(1, 'initialize', { protocolVersion: '2024-11-05', capabilities: {} });
      expect((init.result as { serverInfo: { name: string } }).serverInfo.name).toBe('thinktank-pscc');

      // 2. tools/list
      const toolsRes = await rpc(2, 'tools/list');
      const toolNames = ((toolsRes.result as { tools: { name: string }[] }).tools).map((t) => t.name);
      expect(toolNames).toEqual([
        'vault_search',
        'vault_read',
        'vault_create',
        'vault_update',
        'vault_list_versions',
      ]);

      // 3. vault_create
      const createRes = await rpc(3, 'tools/call', {
        name: 'vault_create',
        arguments: {
          thinkid: '2026-12-22-140000',
          title: 'MCP経由で作成したThink',
          body: 'AI CLI から作成した本文です。検索キーワード: 分岐点テスト\n',
          keywords: 'mcp,stage1',
        },
      });
      const createContent = createRes.result as { isError: boolean; content: { text: string }[] };
      expect(createContent.isError).toBe(false);
      const createdPayload = JSON.parse(createContent.content[0].text) as { thinkid: string };
      expect(createdPayload.thinkid).toBe('2026-12-22-140000');

      // 4. vault_search
      const searchRes = await rpc(4, 'tools/call', {
        name: 'vault_search',
        arguments: { query: '分岐点テスト' },
      });
      const searchPayload = JSON.parse(
        (searchRes.result as { content: { text: string }[] }).content[0].text,
      ) as { count: number; items: { thinkid: string }[] };
      expect(searchPayload.count).toBe(1);
      expect(searchPayload.items[0].thinkid).toBe('2026-12-22-140000');

      // 5. vault_read
      const readRes = await rpc(5, 'tools/call', {
        name: 'vault_read',
        arguments: { thinkid: '2026-12-22-140000' },
      });
      const readPayload = JSON.parse(
        (readRes.result as { content: { text: string }[] }).content[0].text,
      ) as { title: string; body: string };
      expect(readPayload.title).toBe('MCP経由で作成したThink');
      expect(readPayload.body).toContain('分岐点テスト');

      // 6. vault_update (creates prior backup)
      const updateRes = await rpc(6, 'tools/call', {
        name: 'vault_update',
        arguments: {
          thinkid: '2026-12-22-140000',
          body: 'AI CLI から修正した本文です。\n',
        },
      });
      const updatePayload = JSON.parse(
        (updateRes.result as { content: { text: string }[] }).content[0].text,
      ) as { backupFile: string };
      expect(updatePayload.backupFile).toContain('2026-12-22-140000.mcp-before-update-');

      // 7. vault_list_versions
      const versionsRes = await rpc(7, 'tools/call', {
        name: 'vault_list_versions',
        arguments: { thinkid: '2026-12-22-140000' },
      });
      const versionsPayload = JSON.parse(
        (versionsRes.result as { content: { text: string }[] }).content[0].text,
      ) as { count: number };
      expect(versionsPayload.count).toBe(1);

      // 8. Traversal attempt rejected via MCP
      const badRes = await rpc(8, 'tools/call', {
        name: 'vault_read',
        arguments: { thinkid: '../outside-secret' },
      });
      const badContent = badRes.result as { isError: boolean; content: { text: string }[] };
      expect(badContent.isError).toBe(true);
      expect(JSON.parse(badContent.content[0].text).error.code).toBe('PATH_OUTSIDE_VAULT');
    } finally {
      rl.close();
      child.kill();
    }
  });

  it('binds HTTP MCP strictly to 127.0.0.1 with Host validation and Bearer token auth', async () => {
    const { vaultDir } = createTempWorkspace();
    const vault = new FsVault(vaultDir);
    const server = new PsccMcpServer(vault);
    const ephemeralToken = 'test-ephemeral-token-not-in-status';
    const running = await startLocalHttpMcpServer(server, {
      port: 0,
      authToken: ephemeralToken,
    });

    try {
      expect(running.host).toBe('127.0.0.1');
      expect(running.url.startsWith('http://127.0.0.1:')).toBe(true);

      // Missing token -> 401
      const noAuth = await fetch(running.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }),
      });
      expect(noAuth.status).toBe(401);

      // Wrong token -> 401
      const badAuth = await fetch(running.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer wrong-token' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }),
      });
      expect(badAuth.status).toBe(401);

      // DNS rebinding / non-localhost Host header -> 403
      const badHostStatus = await new Promise<number>((resolve, reject) => {
        const req = http.request(
          {
            hostname: '127.0.0.1',
            port: running.port,
            path: '/mcp',
            method: 'POST',
            headers: {
              Host: 'evil.example.com',
              'Content-Type': 'application/json',
              Authorization: `Bearer ${ephemeralToken}`,
            },
          },
          (res) => {
            res.resume();
            resolve(res.statusCode ?? 0);
          },
        );
        req.on('error', reject);
        req.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }));
        req.end();
      });
      expect(badHostStatus).toBe(403);

      // Valid token + localhost -> 200
      const okRes = await fetch(running.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ephemeralToken}`,
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' }),
      });
      expect(okRes.status).toBe(200);
      const body = (await okRes.json()) as { result: { tools: { name: string }[] } };
      expect(body.result.tools.map((t) => t.name)).toContain('vault_update');
    } finally {
      await running.close();
    }
  });
});
