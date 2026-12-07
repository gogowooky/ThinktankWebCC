/**
 * shared/snapshotPolicy.ts
 * スナップショット（Think の版）の残し方。Firestore とローカル運用モードの両方が同じ決まりで残す。
 *
 * - 取る: いまの版が最新のスナップショットと同じ内容なら新しく取らず、最新を返す（同じ版を重ねない）。
 * - 残す: 1つの Think に SNAPSHOT_MAX_PER_THINK 件まで。超えた分は古いものから消す。
 *   ただし最古の1件は起点として残す（実績要約が「最初の版からの変化」を読むため。src/services/projectSummary.ts）。
 */

/** 1つの Think に残すスナップショットの上限（最古の1件を含む） */
export const SNAPSHOT_MAX_PER_THINK = 20;

export interface SnapshotOrderKey {
  /** 同じ Think の中で版を見分ける ID。Firestore は文書名の末尾、ローカルはファイル名（拡張子なし） */
  snapshotId: string;
  snapshotAt: string;
}

export interface SnapshotContent {
  title: string;
  body: string;
  metadata?: Record<string, unknown>;
}

// Firestore の時刻は小数部の桁数が揃わない（0/3/6/9桁）ので、文字列ではなく時刻として比べる
function timeOf(value: string): number {
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? 0 : ms;
}

/** 古い順に並べる。同じ時刻なら ID の順 */
export function sortSnapshotsAsc<T extends SnapshotOrderKey>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => timeOf(a.snapshotAt) - timeOf(b.snapshotAt) || a.snapshotId.localeCompare(b.snapshotId));
}

/** 上限を超えた分のうち消すもの（古い順）。最古の1件と、新しいものから max-1 件を残す */
export function snapshotsToPrune<T extends SnapshotOrderKey>(items: readonly T[], max: number = SNAPSHOT_MAX_PER_THINK): T[] {
  const limit = Math.max(1, Math.floor(max));
  const sorted = sortSnapshotsAsc(items);
  if (sorted.length <= limit) return [];
  if (limit === 1) return sorted.slice(0, -1);
  return sorted.slice(1, sorted.length - (limit - 1));
}

/** 本文・タイトル・metadata が同じなら同じ版とみなす */
export function sameSnapshotContent(a: SnapshotContent, b: SnapshotContent): boolean {
  return a.title === b.title && a.body === b.body
    && JSON.stringify(a.metadata ?? {}) === JSON.stringify(b.metadata ?? {});
}
