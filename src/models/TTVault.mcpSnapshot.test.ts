// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';

const storage = vi.hoisted(() => {
  const order: string[] = [];
  return {
    order,
    storageMode: 'firestore' as 'firestore' | 'local',
    supportsSnapshots: true,
    save: vi.fn(async (_r: { fullContent: string }) => { order.push('save'); return { updatedAt: '2026-12-11T00:00:01Z' }; }),
    updateMetadata: vi.fn(async () => ({ updatedAt: '2026-12-11T00:00:02Z', metadata: {} })),
    delete: vi.fn(async () => undefined),
    getRecord: vi.fn(async () => null),
    getSnapshot: vi.fn(async () => null),
    createSnapshot: vi.fn(async (_id: string) => { order.push('snapshot'); return {}; }),
    listSnapshots: vi.fn(async () => []),
  };
});
vi.mock('../services/storage/StorageManager', () => ({ StorageManager: { instance: storage } }));
import { TTVault } from './TTVault';

let vault: TTVault;
beforeEach(() => {
  vi.clearAllMocks();
  storage.order.length = 0;
  storage.storageMode = 'firestore';
  vault = new TTVault('vault');
});

const record = (thinkid: string, body: string) => ({
  meta: { thinkid, category: 'memo', title: '企画', updatedAt: '2026-12-11T00:00:00Z' },
  body,
});

async function existingMemo() {
  const think = await vault.CreateBlankThink('memo', '企画');
  think.Content = '企画\n最初の案';
  await think.SaveContent();
  storage.order.length = 0;
  vi.clearAllMocks();
  return think;
}

it('AI が書き換えたレコードは、Firestore に反映する前に書き換え前の版を残す', async () => {
  const think = await existingMemo();
  await vault.ApplyMcpRecordSync(record(think.ID, '二つ目の案'), { snapshotBefore: true });
  expect(storage.createSnapshot).toHaveBeenCalledWith(think.ID);
  expect(storage.order).toEqual(['snapshot', 'save']);
  expect(think.Content).toBe('企画\n二つ目の案');
});

it('ローカル運用モードでは残さない（PC 側が書き換えの前に残している）', async () => {
  const think = await existingMemo();
  storage.storageMode = 'local';
  await vault.ApplyMcpRecordSync(record(think.ID, '二つ目の案'), { snapshotBefore: true });
  expect(storage.createSnapshot).not.toHaveBeenCalled();
});

it('AI の書き換えでない反映（作成・project への追加など）と、まだ無い Think では残さない', async () => {
  const think = await existingMemo();
  await vault.ApplyMcpRecordSync(record(think.ID, '二つ目の案'));
  await vault.ApplyMcpRecordSync(record('2026-12-11-235959', '新しい'), { snapshotBefore: true });
  expect(storage.createSnapshot).not.toHaveBeenCalled();
});
