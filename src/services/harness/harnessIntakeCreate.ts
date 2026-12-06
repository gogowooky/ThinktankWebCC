/**
 * harnessIntakeCreate.ts
 * 相談で承認された project の案を確かめ、projectファイルを作る。AI は呼ばない。
 * 見出しへの書き分け（# 規約・# 条件・# 対象・# setting）はアプリが行い、利用者は書き分けを知らなくてよい。
 * docs/261206/相談からproject作成_計画.md
 */

import type { TTVault } from '../../models/TTVault';
import type { TTThink } from '../../models/TTThink';
import {
  PROJECT_OUTLOOKS, addProjectDiscussionId, parseProject, serializeProject, type ProjectOutlook,
} from '../../utils/thinkFormat';
import { HARNESS_CHAT_METADATA_KEY, harnessChatTitle } from './harnessChat';
import { HARNESS_INTAKE_METADATA_KEY, type IntakeMark, type ProjectDraft } from './harnessIntake';
import { ensureRootHarness } from './harnessRoot';
import { parseScheduleConditions } from './harnessSchedule';

/** 材料にしない種別（project は配下になってしまい、chat は会話の原本のため） */
const NOT_TARGET_TYPES = new Set(['project', 'bundle', 'chat']);

export interface CheckedDraft {
  draft: ProjectDraft;
  /** 案から外したものなど、利用者に知らせること */
  notices: string[];
}

/** 案を確かめる。使えない材料・読めない定刻・候補に無い見通しは外し、その旨を notices に入れる */
export function checkProjectDraft(vault: TTVault, draft: ProjectDraft): CheckedDraft {
  const notices: string[] = [];
  const targets = draft.targets.filter(id => {
    const think = vault.GetThink(id);
    if (!think) { notices.push(`材料「${id}」は Vault に見つからないので外しました。`); return false; }
    if (NOT_TARGET_TYPES.has(think.ContentType)) { notices.push(`「${think.Name}」は材料にできない種別（${think.ContentType}）なので外しました。`); return false; }
    return true;
  });
  const outlook = draft.outlook && (PROJECT_OUTLOOKS as readonly string[]).includes(draft.outlook) ? draft.outlook : undefined;
  if (draft.outlook && !outlook) notices.push(`見通し「${draft.outlook}」は候補に無いので、未設定にしました。`);
  let schedule = draft.schedule;
  if (schedule && parseScheduleConditions(`定刻: ${schedule}`).schedules.length === 0) {
    notices.push(`定期実行「${schedule}」は読み取れないので外しました（例: 毎日 08:00）。`);
    schedule = undefined;
  }
  const { outlook: _o, schedule: _s, ...rest } = draft;
  return {
    draft: { ...rest, targets, ...(outlook ? { outlook } : {}), ...(schedule ? { schedule } : {}) },
    notices,
  };
}

/** 案の「やりたいこと・できあがりの目安・進め方」を # 規約 の本文にする */
export function draftRulesText(draft: ProjectDraft): string {
  return [
    `目的: ${draft.purpose}`,
    `完了条件: ${draft.doneCriteria}`,
    ...(draft.approach ? [`進め方: ${draft.approach}`] : []),
  ].join('\n');
}

/** 案から projectファイルの本文を作る */
export function draftProjectContent(vault: TTVault, draft: ProjectDraft): string {
  return serializeProject({
    title: draft.title,
    ...(draft.outlook ? { outlook: draft.outlook as ProjectOutlook } : {}),
    status: '未着手',
    items: draft.targets.map(id => {
      const think = vault.GetThink(id);
      return { id, contentType: think?.ContentType ?? 'memo', ...(think?.Name ? { title: think.Name } : {}) };
    }),
    rules: draftRulesText(draft),
    ...(draft.conditions.length ? { conditions: draft.conditions.map(c => `- ${c}`).join('\n') } : {}),
    ...(draft.schedule ? { settings: `定刻: ${draft.schedule}` } : {}),
  });
}

/** project を作ったあとの最初の依頼 */
export function firstRequestOf(draft: ProjectDraft): string {
  return draft.firstRequest?.trim() || `「${draft.title}」を始めてください。`;
}

async function saveOrRevert(think: TTThink, apply: () => void): Promise<void> {
  const content = think.Content;
  const metadata = think.Metadata;
  apply();
  try { await think.SaveContent(); }
  catch (error) { think.Content = content; think.Metadata = metadata; throw error; }
}

/**
 * 確かめた案から projectファイルを root の下に作り、相談の chat をその project の chat として引き継ぐ。
 * # 状態 は「未着手」で作る（ハーネスを chat の発言で始めると「進行中」になる）
 */
export async function createProjectFromDraft(vault: TTVault, chat: TTThink, draft: ProjectDraft): Promise<TTThink> {
  const { root } = await ensureRootHarness(vault);
  const project = await vault.CreateProject(draft.title, root.ID);
  if (project.IsMetaOnly) await project.LoadContent();
  const content = draftProjectContent(vault, draft);
  await saveOrRevert(project, () => { project.Content = content; });
  await vault.SyncParentProjectIds(project.ID, [], parseProject(content).ids);

  if (chat.IsMetaOnly) await chat.LoadContent();
  const lines = chat.Content.split(/\r?\n/);
  await saveOrRevert(chat, () => {
    chat.Content = [harnessChatTitle(draft.title), ...lines.slice(1)].join('\n');
    chat.Metadata = {
      ...chat.Metadata,
      taskContext: { schemaVersion: 1, bundleId: project.ID },
      [HARNESS_CHAT_METADATA_KEY]: { projectId: project.ID },
      [HARNESS_INTAKE_METADATA_KEY]: { state: 'created', projectId: project.ID, draft } satisfies IntakeMark,
    };
  });
  await saveOrRevert(project, () => { project.Content = addProjectDiscussionId(project.Content, chat.ID); });
  vault.NotifyUpdated(false);
  return project;
}
