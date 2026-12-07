import { describe, expect, it } from 'vitest';
import { sameSnapshotContent, snapshotsToPrune, sortSnapshotsAsc } from './snapshotPolicy';

const at = (id: string, snapshotAt: string) => ({ snapshotId: id, snapshotAt });

describe('snapshotPolicy', () => {
  it('小数部の桁数が違う時刻も時刻の順に並べる', () => {
    const sorted = sortSnapshotsAsc([at('b', '2026-01-01T00:00:00.5Z'), at('a', '2026-01-01T00:00:00Z')]);
    expect(sorted.map(s => s.snapshotId)).toEqual(['a', 'b']);
  });

  it('上限以下なら消さない', () => {
    expect(snapshotsToPrune([at('a', '2026-01-01T00:00:00Z'), at('b', '2026-01-02T00:00:00Z')], 2)).toEqual([]);
  });

  it('最古の1件と新しいものを残し、間の古いものから消す', () => {
    const items = ['1', '2', '3', '4', '5'].map(d => at(d, `2026-01-0${d}T00:00:00Z`));
    expect(snapshotsToPrune(items, 3).map(s => s.snapshotId)).toEqual(['2', '3']);
  });

  it('上限1なら最新だけ残す', () => {
    const items = ['1', '2', '3'].map(d => at(d, `2026-01-0${d}T00:00:00Z`));
    expect(snapshotsToPrune(items, 1).map(s => s.snapshotId)).toEqual(['1', '2']);
  });

  it('タイトル・本文・metadata が同じなら同じ版', () => {
    expect(sameSnapshotContent({ title: 't', body: 'b', metadata: { x: 1 } }, { title: 't', body: 'b', metadata: { x: 1 } })).toBe(true);
    expect(sameSnapshotContent({ title: 't', body: 'b' }, { title: 't', body: 'b', metadata: {} })).toBe(true);
    expect(sameSnapshotContent({ title: 't', body: 'b' }, { title: 't', body: 'c' })).toBe(false);
  });
});
