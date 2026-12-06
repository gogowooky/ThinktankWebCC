/**
 * harnessIntake.ts
 * project を作る前の「相談」。利用者が見出しの書き分けを知らなくても頼めるよう、AI が聞き取って project の案を返す。
 * AI は読むだけ（作成・更新とも MCP が拒否する）で、案は応答の JSON の "projectDraft" に入れる。
 * project を作るのは、利用者が案を承認したときのアプリ（harnessIntakeCreate.ts）。
 * 会話は chat ファイルに残し、project ができたらその project の chat として引き継ぐ。
 * docs/261206/相談からproject作成_計画.md
 */

import type { TTVault } from '../../models/TTVault';
import type { TTThink } from '../../models/TTThink';
import type { PanelRoleKey } from '../../../shared/domainProfile';
import { extractJsonFromCliOutput } from '../../../shared/responseValidator';
import { DomainProfileManager } from '../../platform/DomainProfileManager';
import { PROJECT_OUTLOOKS, isRootProjectTitle, projectHarnessIds } from '../../utils/thinkFormat';
import { appendHarnessChatTurn, recentHarnessChatText } from './harnessChat';
import { RECEIPT_HEADINGS, MAX_RECEIPT_CHOICES } from './harnessReceipt';
import { bodyOf, findRootProject } from './harnessRoot';
import { requestHarnessReply, type HarnessRequestReply } from './harnessRun';
import type { HarnessCliName } from './harnessRoles';

export const HARNESS_INTAKE_METADATA_KEY = 'harnessIntake';
export const INTAKE_CHAT_TITLE = '新しい相談｜chat';

/** AI が返す project の案。見出しの名前ではなく、中身の言葉で受け取る */
export interface ProjectDraft {
  title: string;
  outlook?: string;
  /** やりたいこと（目的） */
  purpose: string;
  /** できあがりの目安（完了条件） */
  doneCriteria: string;
  /** 進め方（任意） */
  approach?: string;
  /** 守ること */
  conditions: string[];
  /** 材料（Think の ID） */
  targets: string[];
  /** 定期実行（例: 毎日 08:00） */
  schedule?: string;
  /** project を作ったあと、ハーネスへの最初の依頼 */
  firstRequest?: string;
}

export interface IntakeMark {
  state: 'open' | 'created' | 'closed';
  projectId?: string;
  draft?: ProjectDraft;
}

const AI_TIMEOUT_MS = 600_000;
const CHAT_MESSAGES = 12;
const MAX_PROJECT_LIST = 80;
const MAX_PROFILE_CHARS = 3_000;

export function readIntakeMark(chat: TTThink | null | undefined): IntakeMark | null {
  const raw = chat?.Metadata?.[HARNESS_INTAKE_METADATA_KEY];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const mark = raw as Partial<IntakeMark>;
  if (mark.state !== 'open' && mark.state !== 'created' && mark.state !== 'closed') return null;
  return mark as IntakeMark;
}

/** 続いている相談の chat（新しいものを優先）。無ければ null */
export function findOpenIntakeChat(vault: TTVault): TTThink | null {
  return vault.GetThinks()
    .filter(t => t.ContentType === 'chat' && readIntakeMark(t)?.state === 'open')
    .sort((a, b) => b.ID.localeCompare(a.ID))[0] ?? null;
}

export async function ensureIntakeChat(vault: TTVault): Promise<TTThink> {
  const existing = findOpenIntakeChat(vault);
  if (existing) {
    if (existing.IsMetaOnly) await existing.LoadContent();
    return existing;
  }
  const chat = await vault.CreateChatThink(INTAKE_CHAT_TITLE);
  chat.Metadata = { ...chat.Metadata, [HARNESS_INTAKE_METADATA_KEY]: { state: 'open' } satisfies IntakeMark };
  await chat.SaveContent();
  vault.NotifyUpdated(false);
  return chat;
}

export async function writeIntakeMark(vault: TTVault, chat: TTThink, mark: IntakeMark): Promise<void> {
  const previous = chat.Metadata;
  chat.Metadata = { ...chat.Metadata, [HARNESS_INTAKE_METADATA_KEY]: mark };
  try { await chat.SaveContent(); }
  catch (error) { chat.Metadata = previous; throw error; }
  vault.NotifyUpdated(false);
}

/** 相談をやめる（chat は残し、次の相談は新しい chat で始める） */
export async function closeIntake(vault: TTVault, chat: TTThink): Promise<void> {
  const mark = readIntakeMark(chat);
  await writeIntakeMark(vault, chat, { ...(mark ?? {}), state: 'closed' });
}

function str(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function strList(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(v => str(v) ?? []);
  const one = str(value);
  return one ? one.split(/\r?\n/).map(l => l.replace(/^[-・*]\s*/, '').trim()).filter(Boolean) : [];
}

/** 応答の JSON の "projectDraft" を読む。題名・目的・完了条件のどれかが無ければ案とみなさない */
export function readProjectDraft(rawText: string | undefined): ProjectDraft | null {
  if (!rawText) return null;
  const draft = extractJsonFromCliOutput(rawText)?.projectDraft;
  if (!draft || typeof draft !== 'object' || Array.isArray(draft)) return null;
  const d = draft as Record<string, unknown>;
  const title = str(d.title)?.replace(/[\r\n]+/g, ' ');
  const purpose = str(d.purpose);
  const doneCriteria = str(d.doneCriteria);
  if (!title || !purpose || !doneCriteria) return null;
  const optional = { outlook: str(d.outlook), approach: str(d.approach), schedule: str(d.schedule), firstRequest: str(d.firstRequest) };
  return {
    title, purpose, doneCriteria,
    conditions: strList(d.conditions),
    targets: [...new Set(strList(d.targets))],
    ...Object.fromEntries(Object.entries(optional).filter(([, v]) => v !== undefined)),
  };
}

/** 応答の JSON の "intake"（聞きたいこと・選択肢）を読む */
export function readIntakeQuestion(rawText: string | undefined): { question?: string; choices: string[] } {
  const intake = rawText ? extractJsonFromCliOutput(rawText)?.intake : undefined;
  if (!intake || typeof intake !== 'object' || Array.isArray(intake)) return { choices: [] };
  const i = intake as Record<string, unknown>;
  const question = str(i.question);
  return { ...(question ? { question } : {}), choices: strList(i.choices).slice(0, MAX_RECEIPT_CHOICES) };
}

/** chat に残す AI の返答。選択肢は受け取りの形と同じ書き方にして、AIChat がボタンにする */
export function formatIntakeReply(reply: string, question: { question?: string; choices: string[] }, draft: ProjectDraft | null): string {
  const lines = [reply.trim() || '（応答なし）'];
  if (draft) lines.push('', '（project の案を作りました。下の案を確かめて「この内容で始める」を押してください）');
  if (question.question || question.choices.length) {
    lines.push('', `${RECEIPT_HEADINGS.decision}${question.question ?? ''}`, ...question.choices.map((c, n) => `${n + 1}. ${c}`));
  }
  return lines.join('\n');
}

export interface IntakeContext {
  profile: string;
  projects: Array<{ id: string; title: string }>;
  chatHistory: string;
  /** 前回の案（直したいと言われたときに引き継ぐ） */
  draft?: ProjectDraft;
}

export function collectIntakeContext(vault: TTVault, chat: TTThink): IntakeContext {
  const root = findRootProject(vault);
  const profileId = root && !root.IsMetaOnly ? projectHarnessIds(root.Content, 'PROFILE')[0] : undefined;
  const profile = profileId ? vault.GetThink(profileId) : undefined;
  const projects = vault.GetProjects()
    .filter(p => !isRootProjectTitle(p.Name))
    .sort((a, b) => b.ID.localeCompare(a.ID))
    .slice(0, MAX_PROJECT_LIST)
    .map(p => ({ id: p.ID, title: p.Name }));
  const draft = readIntakeMark(chat)?.draft;
  return {
    profile: profile && !profile.IsMetaOnly ? bodyOf(profile).slice(0, MAX_PROFILE_CHARS) : '',
    projects,
    chatHistory: recentHarnessChatText(chat, CHAT_MESSAGES),
    ...(draft ? { draft } : {}),
  };
}

export function buildIntakeMessage(ctx: IntakeContext, userMessage: string): string {
  const lines: string[] = [];
  lines.push('あなたは聞き取り役です。利用者がこれから AI に任せたい仕事を聞き取り、その仕事を進めるための project の案を作ってください。');
  lines.push('利用者は project の書き方を知りません。見出しの名前や Thinktank の仕組みの言葉は使わず、仕事の言葉で話してください。');
  lines.push('この依頼では Think を作ったり書き換えたりしません（できません）。Vault を読むことはできます。');
  lines.push('');
  lines.push('# 聞き取ること');
  lines.push('- やりたいこと（目的）');
  lines.push('- できあがりの目安（何がそろえば完了か）');
  lines.push('- 成果物の形（文書・表・HTML・一覧など）');
  lines.push('- 材料（関係する Think。thinktank_search などで探し、見つかったものは thinkid を案に入れ、何を見つけたかを返答に書く）');
  lines.push('- 守ること（読み手・書いてはいけないこと・期限など）');
  lines.push('- 定期的に動かすか（毎朝など。言われなければ聞かなくてよい）');
  lines.push('');
  lines.push('# 進め方');
  lines.push('- 一度に聞くのは1〜2個まで。答えが選べるなら選択肢を付ける。');
  lines.push('- 利用者の発言と材料から分かることは聞かない。目的と完了の目安が分かったら、残りは妥当な仮の値で埋めて案を出してよい。');
  lines.push('- 案を出したら、利用者がそのまま始められるよう、返答で案の要点を短く示す。直したいと言われたら案を直して出し直す。');
  lines.push('- 似た仕事の project が下の一覧に既にあれば、新しく作らずにその project を開いて続けることも勧める。');
  lines.push('');
  if (ctx.profile) lines.push('# 利用者の好み（PROFILE）', ctx.profile, '');
  lines.push(`# 既にある project（新しい順。最大 ${MAX_PROJECT_LIST} 件）`);
  lines.push(ctx.projects.length ? ctx.projects.map(p => `- [project:${p.id}] ${p.title}`).join('\n') : '（なし）');
  lines.push('');
  if (ctx.draft) lines.push('# 前回出した案', '```json', JSON.stringify(ctx.draft, null, 2), '```', '');
  if (ctx.chatHistory) lines.push('# これまでの会話', ctx.chatHistory, '');
  lines.push('# 今回の利用者の発言', userMessage.trim(), '');
  lines.push('# 応答の JSON に加える項目');
  lines.push('聞きたいことがあるときは "intake" を入れる。');
  lines.push('```json');
  lines.push('{ "intake": { "question": "聞きたいこと", "choices": ["選べる答え（任意。2〜4個）"] } }');
  lines.push('```');
  lines.push('案を出すとき（直すときも）は "projectDraft" を入れる。');
  lines.push('```json');
  lines.push('{ "projectDraft": { "title": "仕事の名前", "outlook": "見通し", "purpose": "やりたいこと", "doneCriteria": "できあがりの目安",');
  lines.push('  "approach": "進め方（任意）", "conditions": ["守ること"], "targets": ["材料の thinkid"], "schedule": "定期実行（任意。例: 毎日 08:00）",');
  lines.push('  "firstRequest": "project ができたら最初に AI に頼むこと（利用者の言葉で）" } }');
  lines.push('```');
  lines.push(`- outlook は ${PROJECT_OUTLOOKS.filter(o => o !== '未設定').join('・')} のどれか（大きな方向づけ→1回で終わる作業の順）。`);
  lines.push('- schedule の書き方: 「毎日 08:00」「平日 09:00」「毎週 月 08:00」「毎月 1日 09:00」。');
  lines.push('- reply には利用者への返答を書く。');
  return lines.join('\n');
}

export interface RunIntakeTurnOptions {
  vault: TTVault;
  userMessage: string;
  cliName?: HarnessCliName;
  model?: string;
  panelRole?: PanelRoleKey;
  requestReply?: HarnessRequestReply;
}

export interface IntakeTurnResult {
  chat: TTThink;
  draft: ProjectDraft | null;
  choices: string[];
}

/** 相談を1往復進める。AI の呼び出しは1回 */
export async function runIntakeTurn(options: RunIntakeTurnOptions): Promise<IntakeTurnResult> {
  const { vault, userMessage, requestReply = requestHarnessReply } = options;
  const chat = await ensureIntakeChat(vault);
  const root = findRootProject(vault);
  if (root?.IsMetaOnly) await root.LoadContent();
  const ctx = collectIntakeContext(vault, chat);
  const requestId = crypto.randomUUID().replace(/-/g, '').slice(0, 8);
  const res = await requestReply({
    requestId,
    profileId: DomainProfileManager.activeProfile.id,
    panelRole: options.panelRole ?? 'Seeds',
    ...(options.cliName ? { cliName: options.cliName } : {}),
    ...(options.model ? { model: options.model } : {}),
    bundleId: chat.ID,
    bundleTitle: '新しい相談',
    relatedDocuments: [],
    userMessage: buildIntakeMessage(ctx, userMessage),
    timeoutMs: AI_TIMEOUT_MS,
    harness: { writableIds: [], allowCreate: false },
  });
  const draft = readProjectDraft(res.rawText);
  const question = readIntakeQuestion(res.rawText);
  await appendHarnessChatTurn(vault, chat, {
    question: userMessage,
    model: res.modelLabel || 'AI',
    createdAt: new Date().toISOString(),
    reply: formatIntakeReply(res.reply ?? '', question, draft),
  });
  if (draft) await writeIntakeMark(vault, chat, { state: 'open', draft });
  return { chat, draft, choices: question.choices };
}
