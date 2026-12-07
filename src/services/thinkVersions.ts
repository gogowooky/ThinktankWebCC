/**
 * thinkVersions.ts
 * Think の版。書き換える直前にスナップショットを残し、版どうしを比べ、前の版へ戻す。
 * 残し方（同じ内容は重ねない・上限）は shared/snapshotPolicy.ts。
 */

import type { TTVault } from '../models/TTVault';
import type { TTThink } from '../models/TTThink';
import { StorageManager } from './storage/StorageManager';
import type { ThinkSnapshotRecord } from './storage/StorageManager';
import { readColHeader } from '../utils/tableFormat';

type VersionContent = Pick<ThinkSnapshotRecord, 'title' | 'body'> & { metadata?: Record<string, unknown> };

/**
 * 版を比べるときの文字列。table は列ヘッダーを metadata（colheader）に持つので、2行目に「列: …」として加える。
 * 列の変更も差分に出すため。
 */
export function versionCompareText(contentType: string, content: string, metadata: unknown): string {
  if (contentType !== 'table') return content;
  const header = readColHeader(metadata);
  if (header === undefined) return content;
  const [title, ...rest] = content.split('\n');
  return [title, `列: ${header}`, ...rest].join('\n');
}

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

/**
 * Think を指定の版の内容に戻す。戻す前の内容もスナップショットに残す。
 * 戻すのはタイトルと本文。table は列ヘッダー（metadata の colheader）も戻す。ほかの metadata（所属など）は今のまま。
 * 画面で保存していない編集があるときは、その編集を失わないよう戻さない。
 */
export async function restoreThinkVersion(vault: TTVault, think: TTThink, version: VersionContent): Promise<void> {
  if (think.IsDirty) throw new Error('保存していない編集があります。保存してから戻してください。');
  const restored = snapshotContent(version);
  if (think.IsMetaOnly) await think.LoadContent();
  const versionHeader = think.ContentType === 'table' ? readColHeader(version.metadata) : undefined;
  const headerChanged = versionHeader !== undefined && versionHeader !== readColHeader(think.Metadata);
  if (sameContent(restored, think.Content) && !headerChanged) return;
  await snapshotBeforeWrite(think);
  const previous = think.Content;
  const previousMetadata = think.Metadata;
  if (headerChanged) think.Metadata = { ...think.Metadata, colheader: versionHeader };
  think.Content = restored;
  try { await think.SaveContent(); }
  catch (error) { think.Content = previous; think.Metadata = previousMetadata; throw error; }
  vault.NotifyUpdated(false);
}
