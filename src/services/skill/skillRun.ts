/**
 * skillRun.ts
 * Skill（ContentType = 'skill'）の手順で、project を対象に AI CLI を1回動かす。ハーネスを通らない。
 * NoHarness 開発方針 §10・§11、docs/261207/skillファイル仕様.md §4。
 *
 * - AI は成果物を新しい Think として作るだけで、既存の Think は書き換えない（MCP で書き換えを許さない）。
 * - AI が実際に作った Think（MCP の呼び出しの記録）を、アプリが project の # 対象 に加える（D15）。
 * - 依頼と返答は、project の # AIView に載せた「projectタイトル｜Skillタイトル」の chat に残す。失敗も残す。
 */

import type { TTVault } from '../../models/TTVault';
import type { TTThink } from '../../models/TTThink';
import type { PanelRoleKey } from '../../../shared/domainProfile';
import { DomainProfileManager } from '../../platform/DomainProfileManager';
import { formatLocalDateTime } from '../../utils/aiViewFormat';
import { getErrorMessage } from '../../utils/errorMessage';
import { parseSkill } from '../../utils/skillFormat';
import { addProjectDiscussionId, addProjectTargets, parseProject } from '../../utils/thinkFormat';
import { requestAiConversation, type AiConversationResponse } from '../aiConversation';
import { appendChatTurn } from '../chatTurns';

export const SKILL_CHAT_METADATA_KEY = 'skillChat';
const AI_TIMEOUT_MS = 600_000;
/** AI に一覧で渡す project の材料の上限（多いときは件数だけ伝える） */
const MAX_LISTED_MATERIALS = 80;

export interface RunSkillOptions {
  vault: TTVault;
  projectId: string;
  skillId: string;
  /** 依頼のきっかけ（例: 「定刻 08:00」）。chat の発言の先頭に書く */
  trigger: string;
  cliName?: string;
  model?: string;
  panelRole?: PanelRoleKey;
  requestReply?: (payload: Record<string, unknown>) => Promise<AiConversationResponse>;
  now?: () => Date;
}

export interface SkillRunResult {
  ok: boolean;
  chatId: string;
  /** AI が作り、project の # 対象 に加えた Think */
  createdIds: string[];
  error?: string;
}

// 実行中の「projectId:skillId」。同じ project で同じ Skill を重ねて動かさない（定刻と手動の両方）
const activeRuns = new Set<string>();
const runListeners = new Set<() => void>();
const runKey = (projectId: string, skillId: string) => `${projectId}:${skillId}`;

export function isSkillRunning(projectId: string, skillId: string): boolean {
  return activeRuns.has(runKey(projectId, skillId));
}

/** 実行中の一覧が変わったときに呼ぶ。止める関数を返す */
export function onSkillRunsChange(listener: () => void): () => void {
  runListeners.add(listener);
  return () => { runListeners.delete(listener); };
}

function setRunning(key: string, value: boolean): void {
  if (value) activeRuns.add(key); else activeRuns.delete(key);
  for (const listener of [...runListeners]) listener();
}

function isSkillChatOf(think: TTThink | undefined, projectId: string, skillId: string): think is TTThink {
  if (!think || think.ContentType !== 'chat') return false;
  const mark = think.Metadata?.[SKILL_CHAT_METADATA_KEY] as { projectId?: unknown; skillId?: unknown } | undefined;
  return mark?.projectId === projectId && mark?.skillId === skillId;
}

/** この project でこの Skill を実行した記録の chat。無ければ作り、project の # AIView に載せる */
export async function ensureSkillChat(vault: TTVault, project: TTThink, skill: TTThink): Promise<TTThink> {
  for (const id of [...parseProject(project.Content).aiDiscussionIds].reverse()) {
    const think = vault.GetThink(id);
    if (isSkillChatOf(think, project.ID, skill.ID)) {
      if (think.IsMetaOnly) await think.LoadContent();
      return think;
    }
  }
  if (project.IsDirty) throw new Error('projectファイルを編集中のため、記録の chat を # AIView に載せられません。保存してから実行してください。');
  const projectTitle = parseProject(project.Content).title;
  const chat = await vault.CreateChatThink(`${projectTitle}｜${skill.Name}`);
  chat.Metadata = {
    ...chat.Metadata,
    taskContext: { schemaVersion: 1, bundleId: project.ID },
    [SKILL_CHAT_METADATA_KEY]: { projectId: project.ID, skillId: skill.ID },
  };
  await chat.SaveContent();
  const previous = project.Content;
  project.Content = addProjectDiscussionId(previous, chat.ID);
  try { await project.SaveContent(); }
  catch (error) { project.Content = previous; throw error; }
  vault.NotifyUpdated(false);
  return chat;
}

function materialLines(vault: TTVault, project: TTThink): string[] {
  const parsed = parseProject(project.Content);
  const ids = [...new Set([...parsed.ids, ...parsed.referenceIds])]
    .filter(id => !parsed.aiDiscussionIds.includes(id) && !parsed.aiSummaryIds.includes(id));
  if (ids.length === 0) return ['なし'];
  const lines = ids.slice(0, MAX_LISTED_MATERIALS).map(id => {
    const think = vault.GetThink(id);
    return `- [${think?.ContentType ?? 'memo'}:${id}] ${think?.Name ?? '（一覧に無いファイル）'}`;
  });
  if (ids.length > MAX_LISTED_MATERIALS) lines.push(`- ほか ${ids.length - MAX_LISTED_MATERIALS} 件（thinktank_list_meta で projectId を指定すると一覧できます）`);
  return lines;
}

export function buildSkillRunMessage(params: {
  trigger: string; dateTime: string; projectId: string; projectTitle: string; skill: TTThink; materials: string[];
}): string {
  const skill = parseSkill(params.skill.Content);
  return [
    `（${params.trigger}）Skill「${skill.title}」の手順で、project「${params.projectTitle}」（projectId: ${params.projectId}）の作業をしてください。`,
    `今日の日時: ${params.dateTime}`,
    '',
    '## Skill の手順',
    ...(skill.description ? [`説明: ${skill.description}`, ''] : []),
    skill.body.trim() || '（手順の本文がありません）',
    '',
    '## project の材料（# 対象・# 参照）',
    ...params.materials,
    '',
    '## 決まり',
    '- 成果物は thinktank_create_think で新しい Think として作る。内容に合わせて種類を選ぶ: 文章（考え・経緯・報告）は memo、項目×属性の一覧や比較は table、1枚の図や配置で見せるものは html。',
    '- 既存の Think は書き換えない（この実行では書き換えが許されていません）。',
    '- 作った Think は Thinktank が project の # 対象 に加えるので、projectId を指定しなくてよい。',
    '- reply には、何をしたか・作った Think・確かめられなかったことを短く書く。',
  ].join('\n');
}

async function addCreatedToProject(vault: TTVault, project: TTThink, ids: string[]): Promise<{ added: string[]; note?: string }> {
  if (ids.length === 0) return { added: [] };
  const thinks = (await Promise.all(ids.map(id => vault.GetOrLoadThink(id)))).filter((t): t is TTThink => !!t);
  if (thinks.length === 0) return { added: [], note: '作られた Think を読み込めず、# 対象 に加えていません。' };
  if (project.IsDirty) return { added: [], note: 'projectファイルを編集中だったため、作った Think を # 対象 に加えていません。' };
  const previous = project.Content;
  const next = addProjectTargets(previous, thinks.map(t => ({ id: t.ID, contentType: t.ContentType, title: t.Name })));
  if (next !== previous) {
    project.Content = next;
    try { await project.SaveContent(); }
    catch (error) {
      project.Content = previous;
      return { added: [], note: `作った Think を # 対象 に加えられませんでした: ${getErrorMessage(error)}` };
    }
  }
  return { added: thinks.map(t => t.ID) };
}

/**
 * Skill を1回実行する。AI の失敗は chat に残して ok: false を返す。
 * chat を用意できないとき・同じ project で同じ Skill を実行中のときは例外にする
 */
export async function runSkill(options: RunSkillOptions): Promise<SkillRunResult> {
  const key = runKey(options.projectId, options.skillId);
  if (activeRuns.has(key)) throw new Error('この project でこの Skill を実行しています。終わるまで待ってください。');
  setRunning(key, true);
  try {
    return await runSkillOnce(options);
  } finally {
    setRunning(key, false);
  }
}

async function runSkillOnce(options: RunSkillOptions): Promise<SkillRunResult> {
  const { vault, projectId, skillId, trigger, requestReply = requestAiConversation, now = () => new Date() } = options;
  const project = await vault.GetOrLoadThink(projectId);
  if (!project || project.ContentType !== 'project') throw new Error(`project が見つかりません: ${projectId}`);
  if (project.IsMetaOnly) await project.LoadContent();
  const skill = await vault.GetOrLoadThink(skillId);
  if (!skill || skill.ContentType !== 'skill') throw new Error(`Skill が見つかりません: ${skillId}`);
  if (skill.IsMetaOnly) await skill.LoadContent();

  const chat = await ensureSkillChat(vault, project, skill);
  const question = `（${trigger}）Skill「${skill.Name}」を実行`;
  const projectTitle = parseProject(project.Content).title;
  const userMessage = buildSkillRunMessage({
    trigger, dateTime: formatLocalDateTime(now()), projectId: project.ID, projectTitle, skill,
    materials: materialLines(vault, project),
  });

  let response: AiConversationResponse;
  try {
    response = await requestReply({
      requestId: crypto.randomUUID(),
      profileId: DomainProfileManager.activeProfile.id,
      panelRole: options.panelRole ?? 'Seeds',
      ...(options.cliName ? { cliName: options.cliName } : {}),
      ...(options.model ? { model: options.model } : {}),
      bundleId: project.ID,
      projectId: project.ID,
      bundleTitle: projectTitle,
      relatedDocuments: [],
      userMessage,
      timeoutMs: AI_TIMEOUT_MS,
      harness: { writableIds: [], allowCreate: true },
    });
  } catch (error) {
    const message = getErrorMessage(error);
    await appendChatTurn(vault, chat, { question, model: 'Thinktank', createdAt: now().toISOString(), reply: `実行できませんでした: ${message}` });
    return { ok: false, chatId: chat.ID, createdIds: [], error: message };
  }

  const created = response.harnessRecord?.createdThinkIds ?? [];
  const { added, note } = await addCreatedToProject(vault, project, created);
  const tags = created.map(id => `[${vault.GetThink(id)?.ContentType ?? 'memo'}:${id}]`);
  const reply = [
    response.reply,
    ...(tags.length ? ['', `作った Think: ${tags.join(' ')}`] : []),
    ...(note ? ['', note] : []),
  ].join('\n');
  await appendChatTurn(vault, chat, { question, model: response.modelLabel || 'AI', createdAt: now().toISOString(), reply });
  return { ok: true, chatId: chat.ID, createdIds: added };
}
