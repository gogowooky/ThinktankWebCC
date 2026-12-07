/**
 * projectReferences.ts
 * project の # 参照（docs/261030/projectファイル仕様.md §3.1）。
 * 1つのファイルが所属する project は1つだけ（# 対象 に載せた project。記録は metadata.parentProjectid）。
 * ほかの project に所属するファイルを使いたいときは、所属を移さずに # 参照 に載せる。
 * # 参照 は parseProject().ids に含めないので、親 project の記録（SyncParentProjectIds）の対象にならない。
 */

import {
  PROJECT_REFERENCE_HEADING, formatProjectTargetLine, isProjectThinkLine, parseProject, projectSectionRange,
  projectTargetIds, projectThinkRef, updateProjectTargets, type ProjectTargetItem,
} from './thinkFormat';

/** # 参照 に直接記載された Think ID */
export function projectReferenceIds(content: string): string[] {
  return parseProject(content).referenceIds;
}

/**
 * # 参照 の Think 参照の行を items で書き直す。URL などの Think 参照でない行は残す。
 * 見出しが無ければ # 対象 の値の直後（# 対象 も無ければ末尾）に作る。書く行が無くなったら見出しごと消す。
 */
export function setProjectReferences(content: string, items: ProjectTargetItem[]): string {
  const lines = content.split(/\r?\n/);
  const range = projectSectionRange(lines, PROJECT_REFERENCE_HEADING);
  const sectionLines = range ? lines.slice(range.start, range.end) : [];
  // [gdrive:ID] のように手で付けた詳しい Link タグは書き直しで失わない（# 対象 と同じ扱い）
  const existingTags = new Map(sectionLines.flatMap(l => {
    const ref = projectThinkRef(l);
    return ref ? [[ref.id, ref.tag] as const] : [];
  }));
  const formatLine = (item: ProjectTargetItem): string => {
    const existing = existingTags.get(item.id);
    const line = formatProjectTargetLine(item);
    return item.contentType === 'links' && existing ? line.replace(/^\[[^:\]]*:/, `[${existing}:`) : line;
  };
  const unique = items.filter((item, idx) => items.findIndex(i => i.id === item.id) === idx);
  const otherLines = sectionLines.filter(l => l.trim() !== '' && !isProjectThinkLine(l));
  const nextLines = [...unique.map(formatLine), ...otherLines];

  if (range) {
    // 見出しは値の範囲の1行前にある
    if (nextLines.length === 0) return [...lines.slice(0, range.start - 1), ...lines.slice(range.end)].join('\n');
    return [...lines.slice(0, range.start), ...nextLines, ...lines.slice(range.end)].join('\n');
  }
  if (nextLines.length === 0) return content;
  const targets = projectSectionRange(lines, '対象');
  const at = targets ? targets.end : lines.length;
  return [...lines.slice(0, at), `# ${PROJECT_REFERENCE_HEADING}`, ...nextLines, ...lines.slice(at)].join('\n');
}

export interface ProjectFileLookup {
  /** # 対象・# 参照 の行を作るための種別とタイトル */
  itemOf: (id: string) => ProjectTargetItem;
  /** そのファイルが所属する project の ID（所属が無ければ undefined） */
  ownerOf: (id: string) => string | undefined;
}

/**
 * Seeds へのドロップなどで、ファイルを project に加える。
 * ほかの project に所属しているファイルは # 参照 へ、どこにも所属していない（またはこの project に所属する）ファイルは # 対象 へ。
 * # 対象 へ移したファイルは # 参照 から外す（1つの project の中で重ねない）。
 */
export function addFilesToProject(content: string, projectId: string, ids: string[], lookup: ProjectFileLookup): string {
  const ownedElsewhere = (id: string) => {
    const owner = lookup.ownerOf(id);
    return !!owner && owner !== projectId;
  };
  const candidates = [...new Set(ids)].filter(id => id !== projectId);
  const existingTargets = projectTargetIds(content);
  const existingRefs = projectReferenceIds(content);
  const freshTargets = candidates.filter(id => !ownedElsewhere(id) && !existingTargets.includes(id));
  const freshRefs = candidates.filter(id => ownedElsewhere(id) && !existingTargets.includes(id) && !existingRefs.includes(id));
  if (freshTargets.length === 0 && freshRefs.length === 0) return content;

  let next = content;
  if (freshTargets.length > 0) next = updateProjectTargets(next, [...existingTargets, ...freshTargets].map(lookup.itemOf));
  const targetIds = new Set(projectTargetIds(next));
  const keptRefs = existingRefs.filter(id => !targetIds.has(id));
  if (keptRefs.length !== existingRefs.length || freshRefs.length > 0) {
    next = setProjectReferences(next, [...keptRefs, ...freshRefs].map(lookup.itemOf));
  }
  return next;
}
