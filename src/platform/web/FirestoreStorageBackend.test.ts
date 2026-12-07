import { beforeEach, expect, it, vi } from 'vitest';
import { SNAPSHOT_MAX_PER_THINK } from '../../../shared/snapshotPolicy';
import { FirestoreStorageBackend, firestoreThinkDocumentBytes } from './FirestoreStorageBackend';
import { StorageConflictError } from '../../services/storage/IStorageBackend';

vi.mock('./FirebaseAuthService', () => ({
  FirebaseAuthService: {
    getAuth: vi.fn(async () => ({ uid: 'user-1', idToken: 'token-1' })),
  },
}));

function storedDocument(updatedAt = '2026-10-19T00:00:00.000Z') {
  return {
    name: 'projects/demo/databases/(default)/documents/users/user-1/vaults/vault_ver2/thinks/a',
    updateTime: '2026-10-19T00:00:00.100Z',
    fields: {
      thinkid: { stringValue: 'a' },
      category: { stringValue: 'memo' },
      title: { stringValue: '題名' },
      body: { stringValue: '本文' },
      keywords: { stringValue: 'key' },
      relatedIds: { stringValue: '' },
      metadataJson: { stringValue: '{}' },
      sizeBytes: { integerValue: '12' },
      isDeleted: { booleanValue: false },
      createdAt: { stringValue: '2026-10-18T00:00:00.000Z' },
      updatedAt: { stringValue: updatedAt },
    },
  };
}

beforeEach(() => {
  vi.unstubAllGlobals();
  const values = new Map<string, string>([['thinktank.web.firebaseProjectId', 'demo']]);
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
    clear: () => values.clear(),
  });
});

it('writes a new Think to the user vault as the canonical Firestore document', async () => {
  let commitFields: Record<string, { stringValue?: string; mapValue?: { fields?: Record<string, unknown> } }> = {};
  vi.stubGlobal('fetch', vi.fn(async (input: string | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith('/thinks/a') && !init?.method) return new Response('{}', { status: 404 });
    if (url.endsWith('/documents:commit')) {
      const body = JSON.parse(String(init?.body || '{}')) as {
        writes?: Array<{ update?: { fields?: Record<string, { stringValue?: string }> } }>;
      };
      commitFields = body.writes?.[0]?.update?.fields ?? {};
      return new Response('{}', { status: 200 });
    }
    throw new Error(`unexpected request: ${url}`);
  }));

  const saved = await new FirestoreStorageBackend().save({
    thinkid: 'a',
    category: 'memo',
    fullContent: '題名\n本文',
    keywords: 'key',
    relatedIds: '',
    metadata: { source: 'test', state: { done: false, count: 2, ratio: 0.5, empty: null, tags: ['a', { id: 1 }] } },
  });

  expect(saved).toMatchObject({ thinkid: 'a', title: '題名', isDeleted: false });
  expect(commitFields.title.stringValue).toBe('題名');
  expect(commitFields.body.stringValue).toBe('本文');
  expect(commitFields.metadata).toEqual({ mapValue: { fields: {
    source: { stringValue: 'test' },
    state: { mapValue: { fields: {
      done: { booleanValue: false }, count: { integerValue: '2' },
      ratio: { doubleValue: 0.5 }, empty: { nullValue: null },
      tags: { arrayValue: { values: [{ stringValue: 'a' }, { mapValue: { fields: { id: { integerValue: '1' } } } }] } },
    } } },
  } } });
  expect(commitFields.metadataJson).toBeUndefined();
});

it('reads native metadata maps and legacy JSON metadata without losing nested values', async () => {
  const legacy = storedDocument();
  legacy.fields.metadataJson.stringValue = JSON.stringify({ legacy: { enabled: true } });
  const native = {
    ...storedDocument(),
    fields: { ...storedDocument().fields, metadata: { mapValue: { fields: {
      state: { mapValue: { fields: {
        count: { integerValue: '0' }, active: { booleanValue: false },
        items: { arrayValue: { values: [{ doubleValue: 1.5 }, { nullValue: null }] } },
      } } },
    } } } },
  };
  const responses = [legacy, native];
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(responses.shift()), { status: 200 })));
  const backend = new FirestoreStorageBackend();
  expect((await backend.getRecord('a'))?.meta.metadata).toEqual({ legacy: { enabled: true } });
  expect((await backend.getRecord('a'))?.meta.metadata).toEqual({ state: { count: 0, active: false, items: [1.5, null] } });
});

it('rejects a stale baseUpdatedAt before overwriting another PC change', async () => {
  vi.stubGlobal('fetch', vi.fn(async (input: string | URL) => {
    const url = String(input);
    if (url.endsWith('/thinks/a')) {
      return new Response(JSON.stringify(storedDocument()), { status: 200 });
    }
    throw new Error(`unexpected request: ${url}`);
  }));

  await expect(new FirestoreStorageBackend().save({
    thinkid: 'a', category: 'memo', fullContent: '題名\n変更', keywords: '', relatedIds: '',
    baseUpdatedAt: '2026-10-18T00:00:00.000Z',
  })).rejects.toBeInstanceOf(StorageConflictError);
});

it('excludes soft-deleted documents from the canonical list', async () => {
  const deleted = storedDocument();
  deleted.fields.isDeleted = { booleanValue: true };
  vi.stubGlobal('fetch', vi.fn(async () =>
    new Response(JSON.stringify({ documents: [storedDocument(), deleted] }), { status: 200 }),
  ));

  const listed = await new FirestoreStorageBackend().listMeta();
  expect(listed).toHaveLength(1);
  expect(listed[0].thinkid).toBe('a');
});

it('returns the list before syncing PC backups and compares them through the local index', async () => {
  const other = storedDocument('2026-10-20T00:00:00.000Z');
  other.fields.thinkid = { stringValue: 'b' };
  vi.stubGlobal('fetch', vi.fn(async () =>
    new Response(JSON.stringify({ documents: [storedDocument(), other] }), { status: 200 }),
  ));
  let releaseIndex = () => {};
  const indexRead = new Promise<void>((resolve) => { releaseIndex = resolve; });
  const writeBackup = vi.fn(async () => {});
  const getRecord = vi.fn();
  vi.stubGlobal('window', { electronAPI: { storage: {
    writeBackup,
    getRecord,
    listMeta: vi.fn(async () => {
      await indexRead;
      return [{ thinkid: 'a', updatedAt: '2026-10-19T00:00:00.000Z' }, { thinkid: 'b', updatedAt: '2026-10-01T00:00:00.000Z' }];
    }),
  } } });

  const listed = await new FirestoreStorageBackend().listMeta();
  expect(listed.map((meta) => meta.thinkid)).toEqual(['b', 'a']);
  expect(writeBackup).not.toHaveBeenCalled();

  releaseIndex();
  await vi.waitFor(() => expect(writeBackup).toHaveBeenCalledTimes(1));
  expect(writeBackup).toHaveBeenCalledWith(expect.objectContaining({ thinkid: 'b' }));
  expect(getRecord).not.toHaveBeenCalled();
});

it('migrates legacy bundle documents in Firestore to project category during listMeta', async () => {
  const bundleDoc = storedDocument();
  bundleDoc.fields.category = { stringValue: 'bundle' };
  let committedWrites: unknown[] = [];
  vi.stubGlobal('fetch', vi.fn(async (input: string | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith('/documents:commit')) {
      const body = JSON.parse(String(init?.body || '{}')) as { writes?: unknown[] };
      committedWrites = body.writes ?? [];
      return new Response('{}', { status: 200 });
    }
    return new Response(JSON.stringify({ documents: [bundleDoc] }), { status: 200 });
  }));

  const listed = await new FirestoreStorageBackend().listMeta();
  expect(listed).toHaveLength(1);
  expect(listed[0].category).toBe('project');
  expect(committedWrites).toEqual([
    {
      update: {
        name: 'projects/demo/databases/(default)/documents/users/user-1/vaults/vault_ver2/thinks/a',
        fields: { category: { stringValue: 'project' } },
      },
      updateMask: { fieldPaths: ['category'] },
    },
  ]);
});

function mockDocumentStore() {
  const documents = new Map<string, { name: string; fields: Record<string, unknown>; updateTime: string }>();
  const writes: string[] = [];
  let rejectParts = false;
  vi.stubGlobal('fetch', vi.fn(async (input: string | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith('/documents:commit')) {
      const body = JSON.parse(String(init?.body)) as {
        writes: Array<{ update: { name: string; fields: Record<string, unknown> } }>;
      };
      for (const { update } of body.writes) {
        if (rejectParts && update.name.includes('/payloadParts/')) return new Response('{}', { status: 503 });
        documents.set(update.name, { ...update, updateTime: new Date().toISOString() });
        writes.push(update.name);
      }
      return new Response('{}', { status: 200 });
    }
    const name = decodeURIComponent(url.split('/v1/')[1]);
    const document = documents.get(name);
    return new Response(JSON.stringify(document ?? {}), { status: document ? 200 : 404 });
  }));
  return { documents, writes, failParts: () => { rejectParts = true; } };
}

it('measures stored values rather than the escaped REST JSON size', async () => {
  expect(firestoreThinkDocumentBytes('users/u/thinks/a', { body: { stringValue: 'あ' } })).toBe(74);
  const store = mockDocumentStore();
  const body = '"'.repeat(940 * 1024);
  const backend = new FirestoreStorageBackend();
  await backend.save({ thinkid: 'a', category: 'memo', fullContent: `title\n${body}`, keywords: '', relatedIds: '' });
  expect(store.writes).toHaveLength(1);
  expect((await backend.getRecord('a'))?.body).toBe(body);
});

it('round-trips oversized body and nested typed metadata through immutable child documents', async () => {
  const store = mockDocumentStore();
  const body = '日本語😀\n'.repeat(100_000);
  const metadata = {
    state: { done: false, missing: null, ratio: 0.5 },
    history: [{ reply: '長い応答😀'.repeat(60_000), count: 2 }, { empty: [], object: {} }],
  };
  const backend = new FirestoreStorageBackend();
  await backend.save({ thinkid: 'a', category: 'memo', fullContent: `title\n${body}`, keywords: '', relatedIds: '', metadata });
  expect(store.writes.length).toBeGreaterThan(2);
  expect(store.writes.at(-1)).toMatch(/\/thinks\/a$/);
  const restored = await backend.getRecord('a');
  expect(restored?.body).toBe(body);
  expect(restored?.meta.metadata).toEqual(metadata);
  const root = store.documents.get(store.writes.at(-1)!);
  expect(root?.fields.metadata).toEqual({ mapValue: { fields: {} } });
  expect(root?.fields.payloadParts).toBeDefined();

  store.failParts();
  await expect(backend.save({ thinkid: 'a', category: 'memo', fullContent: `new title\n${body}`, keywords: '', relatedIds: '', metadata })).rejects.toThrow('分割データ保存');
  expect((await backend.getRecord('a'))?.meta.title).toBe('title');
}, 15_000);

it('skips legacy system settings before making any Firestore requests', async () => {
  vi.stubGlobal('window', { electronAPI: { storage: {
    listMeta: vi.fn(async () => [{ thinkid: '__tt_ui_state__' }, { thinkid: '__tt_shortcuts__' }]),
  } } });
  const fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  const onProgress = vi.fn();
  const result = await new FirestoreStorageBackend().importElectronMarkdownBackup(onProgress);
  expect(result).toMatchObject({ imported: 0, skipped: 2, systemSkipped: 2, failedIds: [] });
  expect(fetchMock).not.toHaveBeenCalled();
  expect(onProgress.mock.calls).toEqual([[0, 2], [1, 2], [2, 2]]);
});

it('creates a lightweight tombstone with timestamp deletedAt and 90-day expireAt on delete', async () => {
  let commitBody: {
    writes?: Array<{
      delete?: string;
      update?: { name?: string; fields?: Record<string, { stringValue?: string; booleanValue?: boolean; timestampValue?: string; integerValue?: string; mapValue?: unknown }> };
    }>;
  } = {};

  vi.stubGlobal('fetch', vi.fn(async (input: string | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes('/thinks/to-delete/snapshots?')) return new Response('{}');
    if (url.endsWith('/thinks/to-delete') && !init?.method) {
      return new Response(JSON.stringify({
        ...storedDocument(),
        fields: {
          ...storedDocument().fields,
          thinkid: { stringValue: 'to-delete' },
          title: { stringValue: '削除予定タイトル' },
          body: { stringValue: '削除予定本文' },
          metadata: { mapValue: { fields: { secret: { stringValue: 'private' } } } },
        },
      }), { status: 200 });
    }
    if (url.endsWith('/documents:commit')) {
      commitBody = JSON.parse(String(init?.body || '{}'));
      return new Response('{}', { status: 200 });
    }
    throw new Error(`unexpected request: ${url}`);
  }));

  const backend = new FirestoreStorageBackend();
  await backend.delete('to-delete');

  expect(commitBody.writes).toBeDefined();
  const updateWrite = commitBody.writes?.find((w) => w.update);
  expect(updateWrite).toBeDefined();
  const fields = updateWrite?.update?.fields;
  expect(fields?.isDeleted).toEqual({ booleanValue: true });
  expect(fields?.title).toEqual({ stringValue: '' });
  expect(fields?.body).toEqual({ stringValue: '' });
  expect(fields?.metadata).toEqual({ mapValue: { fields: {} } });
  expect(fields?.sizeBytes).toEqual({ integerValue: '0' });

  // deletedAt は timestampValue 型
  expect(fields?.deletedAt?.timestampValue).toBeDefined();
  const deletedAtMs = Date.parse(fields!.deletedAt!.timestampValue!);
  expect(Number.isFinite(deletedAtMs)).toBe(true);

  // expireAt は timestampValue 型で、deletedAt の約90日後
  expect(fields?.expireAt?.timestampValue).toBeDefined();
  const expireAtMs = Date.parse(fields!.expireAt!.timestampValue!);
  expect(Number.isFinite(expireAtMs)).toBe(true);
  const diffDays = (expireAtMs - deletedAtMs) / (1000 * 60 * 60 * 24);
  expect(Math.round(diffDays)).toBe(90);
});

it('deletes child payloadParts together when soft-deleting an oversized Think', async () => {
  let commitWrites: Array<Record<string, unknown>> = [];

  vi.stubGlobal('fetch', vi.fn(async (input: string | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes('/thinks/oversized-to-delete/snapshots?')) return new Response('{}');
    if (url.endsWith('/thinks/oversized-to-delete') && !init?.method) {
      return new Response(JSON.stringify({
        ...storedDocument(),
        fields: {
          ...storedDocument().fields,
          thinkid: { stringValue: 'oversized-to-delete' },
          payloadParts: {
            mapValue: {
              fields: {
                revision: { stringValue: 'rev-xyz' },
                count: { integerValue: '2' },
              },
            },
          },
        },
      }), { status: 200 });
    }
    if (url.endsWith('/documents:commit')) {
      const body = JSON.parse(String(init?.body || '{}')) as { writes?: Array<Record<string, unknown>> };
      commitWrites = body.writes ?? [];
      return new Response('{}', { status: 200 });
    }
    throw new Error(`unexpected request: ${url}`);
  }));

  const backend = new FirestoreStorageBackend();
  await backend.delete('oversized-to-delete');

  const deleteWrites = commitWrites.filter((w) => typeof w.delete === 'string');
  expect(deleteWrites.some((w) => String(w.delete).endsWith('/snapshots/current'))).toBe(true);
  expect(deleteWrites.some((w) => String(w.delete).endsWith('/payloadParts/rev-xyz_0'))).toBe(true);
  expect(deleteWrites.some((w) => String(w.delete).endsWith('/payloadParts/rev-xyz_1'))).toBe(true);
});

/** documents を Firestore の文書として扱う fetch。snapshots の一覧は1件ずつのページで返す */
function snapshotFetch(documents: Map<string, Record<string, unknown>>) {
  return vi.fn(async (input: string | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith('/documents:commit')) {
      const body = JSON.parse(String(init?.body || '{}')) as {
        writes?: Array<{
          update?: { name?: string; fields?: Record<string, unknown> };
          updateMask?: { fieldPaths: string[] };
          delete?: string;
        }>;
      };
      for (const w of body.writes ?? []) {
        if (w.update?.name) {
          const previous = w.updateMask ? documents.get(w.update.name)?.fields as Record<string, unknown> : {};
          documents.set(w.update.name, { name: w.update.name, fields: { ...previous, ...w.update.fields }, updateTime: new Date().toISOString() });
        }
        if (w.delete) {
          documents.delete(w.delete);
        }
      }
      return new Response(JSON.stringify({ writeResults: body.writes?.map(() => ({ updateTime: new Date().toISOString() })) }));
    }

    // GET: snapshots コレクションの一覧
    const listPath = url.split('?')[0];
    if (listPath.endsWith('/snapshots')) {
      const prefix = `${listPath.split('/documents/')[1]}/`;
      const found = [...documents.values()].filter((doc) => (String(doc.name).split('/documents/')[1] ?? '').startsWith(prefix));
      const params = new URL(url).searchParams;
      if (params.has('mask.fieldPaths')) return new Response(JSON.stringify({ documents: found }));
      const at = (doc: Record<string, unknown>) => (doc.fields as { snapshotAt: { timestampValue: string } }).snapshotAt.timestampValue;
      found.sort((a, b) => at(a).localeCompare(at(b)) || String(a.name).localeCompare(String(b.name)));
      if (params.get('orderBy')?.includes('desc')) found.reverse();
      const start = Number(params.get('pageToken') ?? 0);
      // 強制的に1件ずつ返し、旧形式も含めページの先まで読むことを検証する。
      return new Response(JSON.stringify({ documents: found.slice(start, start + 1),
        nextPageToken: start + 1 < found.length ? String(start + 1) : undefined }));
    }

    // GET: パスが完全一致するドキュメントを返す
    const path = url.split('/documents/')[1] ?? url.split('/v1/')[1] ?? '';
    for (const [name, doc] of documents.entries()) {
      const docPath = name.split('/documents/')[1] ?? name;
      if (docPath === path || name === url || url.endsWith('/' + docPath)) {
        return new Response(JSON.stringify(doc), { status: 200 });
      }
    }
    return new Response('{}', { status: 404 });
  });
}

it('retains legacy and new snapshots, compares against the latest and discards only that version', async () => {
  const documents = new Map<string, Record<string, unknown>>();

  // 初期ドキュメントの準備
  const thinkDoc = storedDocument();
  thinkDoc.fields.title = { stringValue: '初版タイトル' };
  thinkDoc.fields.body = { stringValue: '初版本文' };
  (thinkDoc.fields as Record<string, unknown>).metadata = { mapValue: { fields: { step: { integerValue: '1' } } } };
  documents.set(thinkDoc.name, thinkDoc);
  const legacyName = thinkDoc.name + '/snapshots/current';
  documents.set(legacyName, {
    name: legacyName, updateTime: thinkDoc.updateTime, fields: {
      ...thinkDoc.fields, title: { stringValue: '旧形式' }, snapshotAt: { timestampValue: thinkDoc.updateTime },
    },
  });

  vi.stubGlobal('fetch', snapshotFetch(documents));

  const backend = new FirestoreStorageBackend();

  // 1. スナップショット作成
  const snap = await backend.createSnapshot('a');
  expect(snap).toMatchObject({
    thinkid: 'a',
    title: '初版タイトル',
    body: '初版本文',
    metadata: { step: 1 },
    sourceUpdatedAt: '2026-10-19T00:00:00.000Z',
  });

  expect([...documents.keys()].filter(k => k.includes('/snapshots/'))).toHaveLength(2);

  // 2. スナップショット取得
  const retrieved = await backend.getSnapshot('a');
  expect(retrieved).toMatchObject({
    thinkid: 'a',
    title: '初版タイトル',
    body: '初版本文',
    metadata: { step: 1 },
  });

  expect((await backend.listSnapshots('a')).map(s => s.title)).toEqual(['旧形式', '初版タイトル']);

  // 3. 差分チェック（変更前）: hasChanges = false
  const diffBefore = await backend.getDiff('a');
  expect(diffBefore?.hasChanges).toBe(false);
  expect(diffBefore?.titleChanged).toBe(false);
  expect(diffBefore?.bodyChanged).toBe(false);

  // 4. Think を変更
  const docToUpdate = documents.get(thinkDoc.name)!;
  (docToUpdate.fields as Record<string, { stringValue?: string }>).title = { stringValue: '更新後タイトル' };
  (docToUpdate.fields as Record<string, { stringValue?: string }>).body = { stringValue: '更新後本文' };

  // 差分チェック（変更後）: hasChanges = true
  const diffAfter = await backend.getDiff('a');
  expect(diffAfter?.hasChanges).toBe(true);
  expect(diffAfter?.titleChanged).toBe(true);
  expect(diffAfter?.bodyChanged).toBe(true);
  expect(diffAfter?.latest.title).toBe('更新後タイトル');
  expect(diffAfter?.snapshot.title).toBe('初版タイトル');

  // 同じミリ秒の保存でも別の世代になる。
  vi.spyOn(Date.prototype, 'toISOString').mockReturnValue('2099-01-01T01:00:00.000Z');
  try {
    await Promise.all([backend.createSnapshot('a'), backend.createSnapshot('a')]);
  } finally {
    vi.restoreAllMocks();
  }
  expect((await backend.listSnapshots('a')).map(s => s.title)).toEqual(['旧形式', '初版タイトル', '更新後タイトル', '更新後タイトル']);
  expect((await backend.getDiff('a'))?.hasChanges).toBe(false);
  await backend.deleteSnapshot('a');
  expect(await backend.listSnapshots('a')).toHaveLength(3);
  await backend.deleteSnapshot('a');
  expect((await backend.getSnapshot('a'))?.title).toBe('初版タイトル');
  await backend.deleteSnapshot('a');
  expect((await backend.getSnapshot('a'))?.title).toBe('旧形式');
  await backend.deleteSnapshot('a');
  expect(await backend.getSnapshot('a')).toBeNull();
  expect(await backend.listSnapshots('a')).toEqual([]);
  expect(await backend.getDiff('a')).toBeNull();
  await backend.createSnapshot('a');
  await backend.createSnapshot('a');
  await backend.delete('a');
  expect([...documents.keys()].filter(k => k.includes('/snapshots/'))).toEqual([]);
});

it('keeps the oldest snapshot and trims the rest down to the limit', async () => {
  const documents = new Map<string, Record<string, unknown>>();
  const thinkDoc = storedDocument();
  documents.set(thinkDoc.name, thinkDoc);
  vi.stubGlobal('fetch', snapshotFetch(documents));
  const backend = new FirestoreStorageBackend();
  const total = SNAPSHOT_MAX_PER_THINK + 3;
  for (let i = 0; i < total; i++) {
    // スナップショットの作成で親文書が置き換わるので、毎回取り直す
    (documents.get(thinkDoc.name)!.fields as Record<string, { stringValue?: string }>).body = { stringValue: `本文${i}` };
    vi.spyOn(Date.prototype, 'toISOString').mockReturnValue(`2099-01-01T00:00:${String(i).padStart(2, '0')}.000Z`);
    try {
      await backend.createSnapshot('a');
    } finally {
      vi.restoreAllMocks();
    }
  }
  const bodies = (await backend.listSnapshots('a')).map(s => s.body);
  expect(bodies).toHaveLength(SNAPSHOT_MAX_PER_THINK);
  expect(bodies[0]).toBe('本文0');
  expect(bodies[bodies.length - 1]).toBe(`本文${total - 1}`);
  expect(bodies).not.toContain('本文1');
  // 同じ内容は重ねない
  const latest = await backend.createSnapshot('a');
  expect(latest.body).toBe(`本文${total - 1}`);
  expect(await backend.listSnapshots('a')).toHaveLength(SNAPSHOT_MAX_PER_THINK);
});
