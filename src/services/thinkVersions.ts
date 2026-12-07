/**
 * thinkVersions.ts
 * Think の版。書き換える直前にスナップショットを残し、版どうしを比べ、前の版へ戻す。
 * 残し方（同じ内容は重ねない・上限）は shared/snapshotPolicy.ts。
 */

import type { TTVault } from '../models/TTVault';
import type { TTThink } from '../models/TTThink';
import { StorageManager } from './storage/StorageManager';
import type { ThinkSnapshotRecord } from './storage/StorageManager';

export function snapshotContent(snapshot: Pick<ThinkSnapshotRecord, 'title' | 'body'>): string {
  return snapshot.body ? `${snapshot.title}\n${snapshot.body}` : snapshot.title;
}

function sameContent(a: string, b: string): boolean {
  return a.replace(/\s+$/, '') === b.replace(/\s+$/, '');
}

/**
 * 書き換える直前の Think をスナップショットに残す。
 * 最新のスナップショットと同じ内容・タイトル行しかない・保存されていない編集がある・スナップショット非対応のときは作らない。
 * 失敗しても書き換えは止めない（警告だけ）。作ったら true。
 */
export async function snapshotBeforeWrite(think: TTThink): Promise<boolean> {
  const storage = StorageManager.instance;
  if (!storage.supportsSnapshots) return false;
  try {
    if (think.IsMetaOnly) await think.LoadContent();
    if (think.IsMetaOnly || think.IsDirty) return false;
    if (!think.Content.trim().includes('\n')) return false;
    const latest = await storage.getSnapshot(think.ID);
    if (latest && sameContent(snapshotContent(latest), think.Content)) return false;
    await storage.createSnapshot(think.ID);
    return true;
  } catch (error) {
    console.warn(`[thinkVersions] 書き換え前のスナップショットを作れませんでした (${think.ID})`, error);
    return false;
  }
}

/** この環境で版を残し比べられるか（画面のボタンの表示に使う） */
export function thinkVersionsAvailable(): boolean {
  try { return StorageManager.instance.supportsSnapshots === true; }
  catch { return false; }
}

/** 版の一覧（古い順）。非対応なら空 */
export async function listThinkVersions(think: TTThink): Promise<ThinkSnapshotRecord[]> {
  const storage = StorageManager.instance;
  if (!storage.supportsSnapshots) return [];
  return storage.listSnapshots(think.ID);
}

/** Think を指定の版の内容に戻す。戻す前の内容もスナップショットに残す */
export async function restoreThinkVersion(vault: TTVault, think: TTThink, version: Pick<ThinkSnapshotRecord, 'title' | 'body'>): Promise<void> {
  const restored = snapshotContent(version);
  if (think.IsMetaOnly) await think.LoadContent();
  if (sameContent(restored, think.Content)) return;
  await snapshotBeforeWrite(think);
  const previous = think.Content;
  think.Content = restored;
  try { await think.SaveContent(); }
  catch (error) { think.Content = previous; throw error; }
  vault.NotifyUpdated(false);
}
