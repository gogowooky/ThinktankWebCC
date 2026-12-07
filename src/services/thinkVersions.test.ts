// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';
type Snap = { thinkid: string; snapshotId: string; title: string; body: string; metadata: Record<string, unknown>; sourceUpdatedAt: string; snapshotAt: string };
const storage = vi.hoisted(() => {
  let n = 0;
  return {
    supportsSnapshots: true,
    save: vi.fn(async () => ({ updatedAt: `2026-12-07T00:00:${String(++n).padStart(2, '0')}Z` })),
    updateMetadata: vi.fn(async (_id: string, patch: Record<string, unknown>) => ({ updatedAt: '2026-12-07T01:00:00Z', metadata: patch })),
    delete: vi.fn(async () => undefined),
    getRecord: vi.fn(async () => null),
    getSnapshot: vi.fn(async (_id: string): Promise<Snap | null> => null),
    createSnapshot: vi.fn(async (_id: string) => ({}) as Snap),
    listSnapshots: vi.fn(async (_id: string): Promise<Snap[]> => []),
  };
});
vi.mock('./storage/StorageManager', () => ({ StorageManager: { instance: storage } }));
import { TTVault } from '../models/TTVault';
import { restoreThinkVersion, versionCompareText } from './thinkVersions';

let vault: TTVault;
beforeEach(() => {
  vi.clearAllMocks();
  vault = new TTVault('vault');
});
const snap = (title: string, body: string, metadata: Record<string, unknown> = {}): Snap => ({
  thinkid: 'x', snapshotId: 's1', title, body, metadata, sourceUpdatedAt: '', snapshotAt: '2026-12-06T00:00:00Z',
});

it('memo を前の版へ戻し、戻す前の内容も残す', async () => {
  const think = await vault.CreateBlankThink('memo', '企画');
  think.Content = '企画\n新しい案';
  await think.SaveContent();
  await restoreThinkVersion(vault, think, snap('企画', '古い案'));
  expect(storage.createSnapshot).toHaveBeenCalledWith(think.ID);
  expect(think.Content).toBe('企画\n古い案');
});

it('table は列ヘッダー（colheader）も戻し、ほかの metadata は今のまま', async () => {
  const think = await vault.CreateBlankThink('table', '比較表', undefined, { colheader: '名前,価格,評価' });
  think.Metadata = { ...think.Metadata, parentProjectid: 'P' };
  think.Content = '比較表\nA,100,良';
  await think.SaveContent();
  await restoreThinkVersion(vault, think, snap('比較表', 'A,100', { colheader: '名前,価格' }));
  expect(think.Content).toBe('比較表\nA,100');
  expect(think.Metadata.colheader).toBe('名前,価格');
  expect(think.Metadata.parentProjectid).toBe('P');
});

it('保存していない編集があるときは戻さない', async () => {
  const think = await vault.CreateBlankThink('memo', '企画');
  think.Content = '企画\n書きかけ';
  await expect(restoreThinkVersion(vault, think, snap('企画', '古い案'))).rejects.toThrow('保存していない編集');
  expect(think.Content).toBe('企画\n書きかけ');
});

it('table の比較では列ヘッダーを2行目に出す。ほかの種類はそのまま', () => {
  expect(versionCompareText('table', '比較表\nA,100', { colheader: '名前,価格' })).toBe('比較表\n列: 名前,価格\nA,100');
  expect(versionCompareText('memo', '題\n本文', { colheader: 'x' })).toBe('題\n本文');
  expect(versionCompareText('table', '比較表\nA,100', {})).toBe('比較表\nA,100');
});
