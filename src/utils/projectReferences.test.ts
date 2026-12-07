import { describe, expect, it } from 'vitest';
import { addFilesToProject, projectReferenceIds, setProjectReferences } from './projectReferences';
import { parseProject, projectTargetIds } from './thinkFormat';

const A = '2026-12-01-100000';
const B = '2026-12-01-110000';
const C = '2026-12-01-120000';
const P = '2026-12-01-090000';
const OTHER = '2026-11-01-090000';

const project = [
  '計画', '='.repeat(30),
  '# 状態', '進行中',
  '# 対象', `[memo:${A}]: A`,
  '# 条件', '自由記述',
].join('\n');

const lookup = (owners: Record<string, string>) => ({
  itemOf: (id: string) => ({ id, contentType: 'memo', title: id.slice(-6) }),
  ownerOf: (id: string) => owners[id],
});

describe('# 参照', () => {
  it('# 参照 は所属の判定（ids）に入れず、referenceIds で読む', () => {
    const content = setProjectReferences(project, [{ id: B, contentType: 'table', title: 'B' }]);
    const parsed = parseProject(content);
    expect(parsed.ids).toEqual([A]);
    expect(parsed.referenceIds).toEqual([B]);
    expect(projectTargetIds(content)).toEqual([A]);
  });

  it('見出しが無ければ # 対象 の直後に作り、空になったら見出しごと消す', () => {
    const added = setProjectReferences(project, [{ id: B, contentType: 'memo', title: 'B' }]);
    expect(added.split('\n')).toEqual([
      '計画', '='.repeat(30), '# 状態', '進行中', '# 対象', `[memo:${A}]: A`, '# 参照', `[memo:${B}]: B`, '# 条件', '自由記述',
    ]);
    expect(setProjectReferences(added, [])).toBe(project);
  });

  it('Think 参照でない行と詳しい Link タグは残す', () => {
    const content = [project, '# 参照', `[gdrive:${C}]`, 'https://example.com'].join('\n');
    const next = setProjectReferences(content, [{ id: C, contentType: 'links' }, { id: B, contentType: 'memo' }]);
    expect(next.split('\n').slice(-3)).toEqual([`[gdrive:${C}]`, `[memo:${B}]`, 'https://example.com']);
  });
});

describe('addFilesToProject', () => {
  it('所属の無いファイルは # 対象、ほかの project に所属するファイルは # 参照 へ', () => {
    const next = addFilesToProject(project, P, [B, C], lookup({ [C]: OTHER }));
    expect(projectTargetIds(next)).toEqual([A, B]);
    expect(projectReferenceIds(next)).toEqual([C]);
  });

  it('この project に所属するファイルは # 対象 のまま重ねない', () => {
    expect(addFilesToProject(project, P, [A], lookup({ [A]: P }))).toBe(project);
  });

  it('# 参照 にあったファイルの所属が無くなっていれば # 対象 へ移す', () => {
    const withRef = addFilesToProject(project, P, [C], lookup({ [C]: OTHER }));
    const moved = addFilesToProject(withRef, P, [C], lookup({}));
    expect(projectTargetIds(moved)).toEqual([A, C]);
    expect(projectReferenceIds(moved)).toEqual([]);
    expect(moved).not.toContain('# 参照');
  });

  it('project 自身は加えない', () => {
    expect(addFilesToProject(project, P, [P], lookup({}))).toBe(project);
  });
});
