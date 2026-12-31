/**
 * excludeFromProject.ts
 * project ファイルの # 対象・# 参照 から指定した Think ID 群を外して保存する。
 * Thinktank / Seeds の Think一覧リボンから共通で使う。
 */

import type { TTVault } from '../models/TTVault';
import { projectTargetIds, updateProjectTargets } from './thinkFormat';
import { projectReferenceIds, setProjectReferences } from './projectReferences';

export async function excludeThinksFromProject(
  vault: TTVault,
  projectId: string,
  excludeIds: string[],
): Promise<boolean> {
  if (excludeIds.length === 0 || !projectId) return false;
  const project = vault.GetThink(projectId);
  if (!project || project.ContentType !== 'project') return false;
  if (project.IsMetaOnly) await project.LoadContent();

  // 書き換えるのはこの Project が直接参照している分だけ。配下の Project の中身をここへ展開しない
  const remaining = projectTargetIds(project.Content)
    .filter(id => !excludeIds.includes(id));
  const remainingThinks = remaining.flatMap(id => vault.GetThink(id) ?? []);

  const targetsContent = updateProjectTargets(
    project.Content,
    remainingThinks.map(t => ({ id: t.ID, contentType: t.ContentType, title: t.Name })),
  );
  // # 参照 に載っているものも外す
  const refs = projectReferenceIds(targetsContent);
  const keptRefs = refs.filter(id => !excludeIds.includes(id));
  const newContent = keptRefs.length === refs.length ? targetsContent : setProjectReferences(
    targetsContent,
    keptRefs.flatMap(id => vault.GetThink(id) ?? []).map(t => ({ id: t.ID, contentType: t.ContentType, title: t.Name })),
  );

  project.Content = newContent;
  project.RelatedIDs = remaining.join(',');
  await project.SaveContent();
  return true;
}
