/**
 * 簡易版の保存が本体と食い違わないことを、本体の VaultEngine（ローカル運用）と同じフォルダで確かめる。
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFsLiteHost } from '../testing/fsLiteHost';
import { LiteVault, editorValueOf, generateThinkId, liteDeviceId, parseHeads } from './LiteVault';
import { parseMdRecord } from '../../../shared/vaultFormat';

const require = createRequire(import.meta.url);
const fs = require('node:fs') as typeof import('node:fs');

interface Meta { thinkid: string; title: string; updatedAt: string; metadata?: Record<string, unknown> }
interface Engine {
  saveRecord(payload: Record<string, unknown>): Meta;
  listMeta(): Meta[];
  getRecord(id: string): { meta: Meta; body: string; support: Record<string, unknown> } | null;
}
const { VaultEngine } = require('../../../electron/vaultEngine.cjs') as { VaultEngine: new (opts: Record<string, unknown>) => Engine };

const ID = '2026-12-01-090000';
let tempRoot: string;
let localRoot: string;
let userDataDir: string;

function mainEngine(): Engine {
  return new VaultEngine({
    userDataDir, appRootDir: tempRoot, defaultVaultDir: join(tempRoot, 'backup'),
    deviceIdPrefix: 'test', autoIndexRefresh: false, localVaultRoot: localRoot,
  });
}

async function openLite(): Promise<LiteVault> {
  const host = createFsLiteHost(localRoot);
  return new LiteVault(host, await host.openVault(localRoot), liteDeviceId('TEST-PC'));
}

beforeEach(() => {
  tempRoot = fs.mkdtempSync(join(tmpdir(), 'tt-lite-'));
  localRoot = join(tempRoot, 'thinkfiles');
  userDataDir = join(tempRoot, 'userData');
  for (const d of ['thinks', 'trash', 'snapshots', join('system', 'index')]) fs.mkdirSync(join(localRoot, d), { recursive: true });
});

afterEach(() => {
  fs.rmSync(tempRoot, { recursive: true, force: true });
});

describe('LiteVault と本体の互換', () => {
  it('本体が書いた Think を開き、簡易版で直した本文と折り畳みを本体が読める（他のメタデータは残る）', async () => {
    const engine = mainEngine();
    engine.saveRecord({ thinkid: ID, category: 'memo', fullContent: '元のタイトル\n# 見出し\n本文', keywords: 'kw', relatedIds: '',
      metadata: { foo: 1, editor: { closedHeadings: '2' } } });
    engine.listMeta();

    const lite = await openLite();
    const list = await lite.list();
    expect(list.map((m) => m.title)).toEqual(['元のタイトル']);
    const doc = (await lite.load(ID))!;
    expect(doc.content).toBe('元のタイトル\n# 見出し\n本文');
    expect(doc.editorState.closedHeadings).toBe('2');

    const result = await lite.save(doc, '新しいタイトル\n# 見出し\n本文を直した', { closedHeadings: '2,3' });
    expect(result.kind).toBe('saved');

    const record = mainEngine().getRecord(ID)!;
    expect(record.meta.title).toBe('新しいタイトル');
    expect(record.body).toBe('# 見出し\n本文を直した');
    expect(record.support.foo).toBe(1);
    expect((record.support.editor as Record<string, unknown>).closedHeadings).toBe('2,3');
    expect(record.meta.updatedAt > doc.updatedAt).toBe(true);
    // 本体が前に読んだ一覧の記録（overlay）が残っていても、簡易版の索引シャードで新しいタイトルに気づく
    expect(mainEngine().listMeta().find((m) => m.thinkid === ID)?.title).toBe('新しいタイトル');
    expect(fs.existsSync(join(localRoot, 'system', 'index', 'shard-lite-TEST-PC.json'))).toBe(true);
  });

  it('他で更新されていたら保存せず、上書きを選ぶと他の版を trash に残してから書く', async () => {
    const engine = mainEngine();
    engine.saveRecord({ thinkid: ID, category: 'memo', fullContent: 'タイトル\n最初', keywords: '', relatedIds: '' });
    const lite = await openLite();
    const doc = (await lite.load(ID))!;

    engine.saveRecord({ thinkid: ID, category: 'memo', fullContent: 'タイトル\n本体で直した', keywords: '', relatedIds: '' });
    expect((await lite.save(doc, 'タイトル\n簡易版で直した', {})).kind).toBe('conflict');
    expect(mainEngine().getRecord(ID)!.body).toBe('本体で直した');

    expect((await lite.save(doc, 'タイトル\n簡易版で直した', {}, true)).kind).toBe('saved');
    expect(mainEngine().getRecord(ID)!.body).toBe('簡易版で直した');
    const stashed = fs.readdirSync(join(localRoot, 'trash')).filter((f) => f.startsWith(`${ID}.overwritten-`));
    expect(stashed).toHaveLength(1);
    expect(fs.readFileSync(join(localRoot, 'trash', stashed[0]), 'utf8')).toContain('本体で直した');
  });

  it('折り畳みだけ変えたときは .md を書き直さず、.support.json だけを書く', async () => {
    mainEngine().saveRecord({ thinkid: ID, category: 'memo', fullContent: 'T\n# A\na\n# B\nb', keywords: '', relatedIds: '' });
    const before = fs.readFileSync(join(localRoot, 'thinks', `${ID}.md`), 'utf8');
    const lite = await openLite();
    const doc = (await lite.load(ID))!;
    expect((await lite.save(doc, doc.content, { closedHeadings: '2' })).kind).toBe('saved');
    expect(fs.readFileSync(join(localRoot, 'thinks', `${ID}.md`), 'utf8')).toBe(before);
    const support = JSON.parse(fs.readFileSync(join(localRoot, 'thinks', `${ID}.support.json`), 'utf8')) as { metadata: { editor: { closedHeadings: string } } };
    expect(support.metadata.editor.closedHeadings).toBe('2');
    expect((await lite.save((await lite.load(ID))!, doc.content, { closedHeadings: '2' })).kind).toBe('unchanged');
  });

  it('作った Think と削除（trash へ移す）が本体の一覧に反映される', async () => {
    const lite = await openLite();
    const id = await lite.create(new Set(), '');
    expect(id).toMatch(/^\d{4}-\d{2}-\d{2}-\d{6}$/);
    const doc = (await lite.load(id))!;
    await lite.save(doc, '簡易版のメモ\n本文', {});
    expect(mainEngine().listMeta().map((m) => m.title)).toContain('簡易版のメモ');

    await lite.trash(id);
    expect(mainEngine().listMeta().map((m) => m.thinkid)).not.toContain(id);
    expect(fs.readdirSync(join(localRoot, 'trash')).some((f) => f.startsWith(`${id}.deleted-`))).toBe(true);
  });

  it('Markdownバックアップ（backup）は閲覧のみで、保存しようとすると止める', async () => {
    const host = createFsLiteHost(localRoot);
    const info = { ...(await host.openVault(localRoot)), kind: 'backup' as const };
    const lite = new LiteVault(host, info, 'lite-x');
    mainEngine().saveRecord({ thinkid: ID, category: 'memo', fullContent: 'T\nb', keywords: '', relatedIds: '' });
    const doc = (await lite.load(ID))!;
    expect(lite.readOnly).toBe(true);
    await expect(lite.save(doc, 'T\nchanged', {})).rejects.toThrow('閲覧専用');
  });
});

describe('LiteVault の部品', () => {
  it('一覧は削除済みを除き、更新の新しい順に並べ、frontmatter の無い .md は1行目をタイトルにする', () => {
    const metas = parseHeads([
      { id: 'a', head: '---\nthinkid: a\ntitle: 古い\nupdated_at: 2026-01-01T00:00:00.000Z\n---\n', mtimeMs: 0, size: 1, hasSupport: false },
      { id: 'b', head: '---\nthinkid: b\ntitle: 新しい\nupdated_at: 2026-02-01T00:00:00.000Z\n---\n', mtimeMs: 0, size: 1, hasSupport: false },
      { id: 'c', head: '---\nthinkid: c\ntitle: 消した\nis_deleted: true\n---\n', mtimeMs: 0, size: 1, hasSupport: false },
      { id: 'plain', head: '手で置いたメモ\n', mtimeMs: Date.parse('2025-01-01T00:00:00Z'), size: 1, hasSupport: false },
    ]);
    expect(metas.map((m) => [m.id, m.title])).toEqual([['b', '新しい'], ['a', '古い'], ['plain', '手で置いたメモ']]);
  });

  it('ID は本体と同じ形で、重なるときは1秒前にずらす', () => {
    const date = new Date(2026, 11, 15, 9, 30, 5);
    expect(generateThinkId(new Set(), date)).toBe('2026-12-15-093005');
    expect(generateThinkId(new Set(['2026-12-15-093005']), date)).toBe('2026-12-15-093004');
  });

  it('エディタの値は本体と同じく「タイトル\\n本文」（本文が空ならタイトルだけ）', () => {
    expect(editorValueOf(parseMdRecord('---\ntitle: T\n---\n', 'x'))).toBe('T');
    expect(editorValueOf(parseMdRecord('---\ntitle: T\n---\nbody', 'x'))).toBe('T\nbody');
  });

  it('端末名は索引シャードの名前に使える文字だけにする', () => {
    expect(liteDeviceId('MY PC(1)')).toBe('lite-MYPC1');
    expect(liteDeviceId('日本語')).toBe('lite-pc');
  });
});
