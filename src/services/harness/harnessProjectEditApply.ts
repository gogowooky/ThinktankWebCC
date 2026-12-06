/**
 * harnessProjectEditApply.ts
 * project の変更の提案（harnessProjectEdits.ts）を承認・却下し、承認したものを projectファイルへ書く。
 * ハーネスの実行（harnessRun）からは読み込まない（定刻の読み取りが harnessLoop を経てハーネスの実行に戻り、読み込みが循環するため）。
 */

import type { TTVault } from '../../models/TTVault';
import type { TTThink } from '../../models/TTThink';
import { formatLocalDate } from '../../utils/aiViewFormat';
import { addProjectTargets, parseProject } from '../../utils/thinkFormat';
import {
  removeProjectTargets, setProjectConditions, setProjectRuleField, setProjectSchedule, setProjectTitle,
} from '../../utils/projectEditFormat';
import { ensureHarnessAiWork } from './harnessAiWork';
import { appendHarnessChatTurn } from './harnessChat';
import { parseScheduleConditions } from './harnessSchedule';
import { snapshotBeforeWrite } from './aiWorkVersions';
import {
  PROJECT_EDITS_KEY, describeProjectEdit, readProjectEdits, type HarnessProjectEdit, type ProjectEditCandidate, type ProjectEditKind,
} from './harnessProjectEdits';

const RULE_LABELS: Partial<Record<ProjectEditKind, string>> = { purpose: '目的', doneCriteria: '完了条件', approach: '進め方' };
/** 材料にしない種別（project は配下になってしまい、chat は会話の原本のため） */
const NOT_TARGET_TYPES = new Set(['project', 'bundle', 'chat']);

/** 変更を本文に当てる。当てられない（材料が無い・定刻が読めない）ときは理由を投げる */
export function applyProjectEdit(vault: TTVault, content: string, e: ProjectEditCandidate): string {
  const list = Array.isArray(e.value) ? e.value : [e.value];
  const rule = RULE_LABELS[e.kind];
  if (rule) return setProjectRuleField(content, rule, list[0] ?? '');
  switch (e.kind) {
    case 'title': return setProjectTitle(content, list[0] ?? '');
    case 'conditions': return setProjectConditions(content, list);
    case 'targetsAdd': {
      const items = list.map(id => {
        const think = vault.GetThink(id);
        if (!think) throw new Error(`材料「${id}」が Vault に見つかりません。`);
        if (NOT_TARGET_TYPES.has(think.ContentType)) throw new Error(`「${think.Name}」は材料にできない種別（${think.ContentType}）です。`);
        return { id, contentType: think.ContentType, title: think.Name };
      });
      return addProjectTargets(content, items);
    }
    case 'targetsRemove': return removeProjectTargets(content, list);
    case 'schedule': {
      const schedule = list[0] ?? '';
      if (schedule && parseScheduleConditions(`定刻: ${schedule}`).schedules.length === 0) {
        throw new Error(`定期実行「${schedule}」は読み取れません（例: 毎日 08:00）。`);
      }
      return setProjectSchedule(content, schedule);
    }
    default: return content;
  }
}

/** 承認した変更を decision に残す（ハーネスが次の回から決まったこととして読む） */
async function recordDecision(vault: TTVault, project: TTThink, e: HarnessProjectEdit, now: Date): Promise<void> {
  const decision = await ensureHarnessAiWork(vault, project, 'decision');
  if (decision.IsMetaOnly) await decision.LoadContent();
  await snapshotBeforeWrite(decision);
  const previous = decision.Content;
  decision.Content = `${previous.replace(/\s+$/, '')}\n- ［project の変更］${describeProjectEdit(vault, e)}`
    + `（${formatLocalDate(now)}、根拠:「${e.userQuote.replace(/\r?\n/g, ' ')}」${e.reason ? `、理由: ${e.reason.replace(/\r?\n/g, ' ')}` : ''}）`;
  try { await decision.SaveContent(); } catch (error) { decision.Content = previous; throw error; }
}

/**
 * 提案を承認・却下する。承認すると projectファイルを書き換え、decision に残し、chat に結果を残す。
 * projectファイルが編集中（未保存）なら承認しない
 */
export async function decideProjectEdit(
  vault: TTVault, project: TTThink, chat: TTThink, editId: string, decision: 'approve' | 'reject', now = new Date(),
): Promise<HarnessProjectEdit> {
  const list = readProjectEdits(chat);
  const target = list.find(e => e.id === editId);
  if (!target || target.status !== 'pending') throw new Error('この提案は見つからないか、すでに決まっています。');
  const decided: HarnessProjectEdit = { ...target, status: decision === 'approve' ? 'approved' : 'rejected', decidedAt: now.toISOString() };

  if (decision === 'approve') {
    if (project.IsMetaOnly) await project.LoadContent();
    if (project.IsDirty) throw new Error('projectファイルを保存してから承認してください。');
    const previous = project.Content;
    const next = applyProjectEdit(vault, previous, target);
    project.Content = next;
    try { await project.SaveContent(); } catch (error) { project.Content = previous; throw error; }
    if (target.kind === 'targetsAdd') await vault.SyncParentProjectIds(project.ID, parseProject(previous).ids, parseProject(next).ids);
    await recordDecision(vault, project, decided, now);
  }

  chat.Metadata = { ...chat.Metadata, [PROJECT_EDITS_KEY]: list.map(e => (e.id === editId ? decided : e)) };
  const message = decision === 'approve'
    ? `project を変更しました: ${describeProjectEdit(vault, target)}`
    : `project の変更の提案を見送りました: ${describeProjectEdit(vault, target)}`;
  await appendHarnessChatTurn(vault, chat, { question: '（アプリ）', model: 'Thinktank', createdAt: now.toISOString(), reply: message });
  vault.NotifyUpdated(false);
  return decided;
}
