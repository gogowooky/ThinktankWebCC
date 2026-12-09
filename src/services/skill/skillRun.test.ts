// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

const storage = vi.hoisted(() => {
  let n = 0;
  return {
    supportsSnapshots: false,
    save: vi.fn(async () => ({ updatedAt: `2026-12-08T00:${String(Math.floor(++n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}Z` })),
    updateMetadata: vi.fn(async (_id: string, patch: Record<string, unknown>) => ({ updatedAt: '2026-12-08T01:00:00Z', metadata: patch })),
    delete: vi.fn(async () => undefined),
    getRecord: vi.fn(async () => null),
  };
});
vi.mock('../storage/StorageManager', () => ({ StorageManager: { instance: storage } }));

import { TTVault } from '../../models/TTVault';
import { parseChat, parseProject, projectTargetIds } from '../../utils/thinkFormat';
import { SKILL_CHAT_METADATA_KEY, isSkillRunning, onSkillRunsChange, runSkill } from './skillRun';
import type { AiConversationResponse } from '../aiConversation';

let vault: TTVault;
beforeEach(() => {
  vi.clearAllMocks();
  vault = new TTVault('vault');
});

const SKILL = `朝の準備
---
name: morning-prep
description: 今日の予定ごとに準備をまとめる。
---
# 手順
1. 今日の予定を取る`;

async function setup() {
  const material = await vault.CreateBlankThink('memo', '取引先メモ\n本文');
  const project = await vault.CreateProjectFromIds([material.ID]);
  const skill = await vault.CreateBlankThink('skill', SKILL);
  return { project, skill, material };
}

const now = () => new Date(2026, 11, 8, 8, 0);
const chatBody = (content: string) => parseChat(content.split('\n').slice(1).join('\n'));

describe('runSkill', () => {
  it('Skill の手順と project の材料を渡し、作られた Think を # 対象 に加え、会話を chat に残す', async () => {
    const { project, skill, material } = await setup();
    let created = '';
    const requestReply = vi.fn(async (_payload: Record<string, unknown>): Promise<AiConversationResponse> => {
      created = (await vault.CreateBlankThink('html', '今日の予定\n<!doctype html><p>予定</p>')).ID;
      return { reply: '今日の予定を html にまとめました。', modelLabel: 'Claude', harnessRecord: { createdThinkIds: [created], updatedThinkIds: [] } };
    });

    const result = await runSkill({ vault, projectId: project.ID, skillId: skill.ID, trigger: '定刻 08:00', requestReply, now, cliName: 'claude' });

    const payload = requestReply.mock.calls[0][0];
    expect(payload.harness).toEqual({ writableIds: [], allowCreate: true });
    expect(payload.cliName).toBe('claude');
    const message = String(payload.userMessage);
    expect(message).toContain('（定刻 08:00）Skill「朝の準備」');
    expect(message).toContain('説明: 今日の予定ごとに準備をまとめる。');
    expect(message).toContain('1. 今日の予定を取る');
    expect(message).toContain(`[memo:${material.ID}] 取引先メモ`);
    expect(message).toContain('今日の日時: 2026-12-08 08:00');

    expect(result).toEqual({ ok: true, chatId: result.chatId, createdIds: [created] });
    expect(projectTargetIds(project.Content)).toEqual([material.ID, created]);
    const chat = vault.GetThink(result.chatId)!;
    expect(parseProject(project.Content).aiDiscussionIds).toEqual([chat.ID]);
    expect(chat.Metadata[SKILL_CHAT_METADATA_KEY]).toEqual({ projectId: project.ID, skillId: skill.ID });
    const messages = chatBody(chat.Content);
    expect(messages[0]).toMatchObject({ role: 'user', content: '（定刻 08:00）Skill「朝の準備」を実行' });
    expect(messages[1].content).toContain(`作った Think: [html:${created}]`);
  });

  it('同じ project と Skill の2回目は同じ chat に足す', async () => {
    const { project, skill } = await setup();
    const requestReply = vi.fn(async (): Promise<AiConversationResponse> => ({ reply: '済み' }));
    const first = await runSkill({ vault, projectId: project.ID, skillId: skill.ID, trigger: '定刻 08:00', requestReply, now });
    const second = await runSkill({ vault, projectId: project.ID, skillId: skill.ID, trigger: '定刻 08:00', requestReply, now });
    expect(second.chatId).toBe(first.chatId);
    expect(chatBody(vault.GetThink(first.chatId)!.Content).filter(m => m.role === 'user')).toHaveLength(2);
  });

  it('AI の失敗は chat に残して ok: false を返す', async () => {
    const { project, skill } = await setup();
    const requestReply = vi.fn(async (): Promise<AiConversationResponse> => { throw new Error('CLI が見つかりません'); });
    const result = await runSkill({ vault, projectId: project.ID, skillId: skill.ID, trigger: '定刻 08:00', requestReply, now });
    expect(result).toMatchObject({ ok: false, error: 'CLI が見つかりません' });
    expect(chatBody(vault.GetThink(result.chatId)!.Content)[1].content).toContain('実行できませんでした: CLI が見つかりません');
  });

  it('project を編集中なら chat も作らずに止める。Skill でない ID も止める', async () => {
    const { project, skill, material } = await setup();
    const requestReply = vi.fn(async (): Promise<AiConversationResponse> => ({ reply: '' }));
    await expect(runSkill({ vault, projectId: project.ID, skillId: material.ID, trigger: 't', requestReply })).rejects.toThrow(/Skill が見つかりません/);
    const chats = () => vault.GetThinks().filter(t => t.ContentType === 'chat').length;
    project.Content = `${project.Content}\n書きかけ`;
    await expect(runSkill({ vault, projectId: project.ID, skillId: skill.ID, trigger: 't', requestReply })).rejects.toThrow(/編集中/);
    expect(chats()).toBe(0);
    expect(requestReply).not.toHaveBeenCalled();
  });
});

describe('実行中の扱い', () => {
  it('同じ project で同じ Skill を実行中なら重ねて動かさず、終われば実行中でなくなる', async () => {
    const { project, skill } = await setup();
    let release: () => void = () => {};
    const requestReply = vi.fn(() => new Promise<AiConversationResponse>(resolve => { release = () => resolve({ reply: '済み' }); }));
    const changes = vi.fn();
    const stop = onSkillRunsChange(changes);
    const first = runSkill({ vault, projectId: project.ID, skillId: skill.ID, trigger: '手動', requestReply });
    expect(isSkillRunning(project.ID, skill.ID)).toBe(true);
    await expect(runSkill({ vault, projectId: project.ID, skillId: skill.ID, trigger: '手動', requestReply })).rejects.toThrow(/実行しています/);
    await vi.waitFor(() => expect(requestReply).toHaveBeenCalledTimes(1));
    release();
    await expect(first).resolves.toMatchObject({ ok: true });
    expect(isSkillRunning(project.ID, skill.ID)).toBe(false);
    expect(changes).toHaveBeenCalledTimes(2);
    stop();
  });
});

describe('project に属さない実行', () => {
  it('材料も # 対象 も使わず、Skill ごとの実行記録の chat に残す。2回目も同じ chat', async () => {
    const { project, skill } = await setup();
    const before = project.Content;
    let created = '';
    const requestReply = vi.fn(async (_payload: Record<string, unknown>): Promise<AiConversationResponse> => {
      created = (await vault.CreateBlankThink('memo', '今日の準備\n本文')).ID;
      return { reply: 'まとめました', harnessRecord: { createdThinkIds: [created], updatedThinkIds: [] } };
    });
    const first = await runSkill({ vault, skillId: skill.ID, trigger: '手動', requestReply, now });

    const payload = requestReply.mock.calls[0][0];
    expect(payload.projectId).toBeUndefined();
    expect(String(payload.userMessage)).toContain('この実行はどの project にも属しません');
    expect(String(payload.userMessage)).not.toContain('project の材料');
    expect(first).toEqual({ ok: true, chatId: first.chatId, createdIds: [created] });
    expect(project.Content).toBe(before);
    const chat = vault.GetThink(first.chatId)!;
    expect(chat.Name).toBe('朝の準備｜実行記録');
    expect(chat.Metadata[SKILL_CHAT_METADATA_KEY]).toEqual({ skillId: skill.ID });

    const second = await runSkill({ vault, skillId: skill.ID, trigger: '手動', requestReply, now });
    expect(second.chatId).toBe(first.chatId);
    expect(chatBody(chat.Content).filter(m => m.role === 'user')).toHaveLength(2);
  });

  it('project の下で動く Skill（metadata.project: required）は、project なしでは実行しない', async () => {
    const skill = await vault.CreateBlankThink('skill', '案件のまとめ\n---\nname: x\nmetadata:\n  project: required\n---\n# 手順');
    const requestReply = vi.fn();
    await expect(runSkill({ vault, skillId: skill.ID, trigger: '手動', requestReply, now }))
      .rejects.toThrow(/project の下で動く Skill/);
    expect(requestReply).not.toHaveBeenCalled();
    expect(isSkillRunning(undefined, skill.ID)).toBe(false);
  });
});
