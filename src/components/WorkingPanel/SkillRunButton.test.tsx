// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const skillRun = vi.hoisted(() => ({
  runSkill: vi.fn(),
  isSkillRunning: vi.fn(() => false),
  onSkillRunsChange: vi.fn(() => () => {}),
}));
vi.mock('../../services/skill/skillRun', () => skillRun);
vi.mock('../../services/panelAiOptions', () => ({ resolvePanelAiOptions: () => ({ cliName: 'claude', panelRole: 'Seeds' }) }));
vi.mock('../../views/TTApplication', () => ({ TTApplication: { Instance: {} } }));

import { SkillRunButton } from './SkillRunButton';
import type { TTThink } from '../../models/TTThink';
import type { TTVault } from '../../models/TTVault';

let host: HTMLDivElement;
let root: Root;
const skill = { ID: 'skill-1', Name: '朝の準備', Content: '朝の準備\n---\nname: morning\n---\n# 手順' } as TTThink;
const projectSkill = {
  ID: 'skill-2', Name: '案件のまとめ', Content: '案件のまとめ\n---\nname: x\nmetadata:\n  project: required\n---\n# 手順',
} as TTThink;
const vault = { GetThink: () => ({ IsMetaOnly: false, Name: 'p', Content: '案件A\n=' }) } as unknown as TTVault;

beforeEach(() => {
  vi.clearAllMocks();
  skillRun.isSkillRunning.mockReturnValue(false);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  (window as unknown as { electronAPI: unknown }).electronAPI = { ai: { conversation: vi.fn() } };
  host = document.createElement('div'); document.body.append(host); root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount()); host.remove();
  delete (window as unknown as { electronAPI?: unknown }).electronAPI;
  vi.unstubAllGlobals(); vi.restoreAllMocks();
});

const button = () => host.querySelector<HTMLButtonElement>('button[aria-label="この Skill を実行"]')!;

async function show(props: Partial<Parameters<typeof SkillRunButton>[0]> = {}) {
  const onOpenChat = vi.fn();
  await act(async () => root.render(<SkillRunButton skill={skill} vault={vault} projectId="proj-1" isDirty={false} onOpenChat={onOpenChat} {...props} />));
  return onOpenChat;
}

it('保存していない・PC版でないときは押せず、理由を出す', async () => {
  await show({ isDirty: true });
  expect(button().disabled).toBe(true);
  expect(button().dataset.tip).toMatch(/保存してから/);
  delete (window as unknown as { electronAPI?: unknown }).electronAPI;
  await show();
  expect(button().dataset.tip).toMatch(/PC版/);
});

it('project の下で動く Skill は、確かめてから Seeds の project で実行し、終わったら記録の chat を開ける', async () => {
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  skillRun.runSkill.mockResolvedValue({ ok: true, chatId: 'chat-1', createdIds: ['a'] });
  const onOpenChat = await show({ skill: projectSkill });
  expect(button().disabled).toBe(false);
  expect(button().dataset.tip).toBe('project「案件A」でこの Skill を実行');
  await act(async () => button().click());
  expect(skillRun.runSkill).toHaveBeenCalledWith(expect.objectContaining({
    projectId: 'proj-1', skillId: 'skill-2', trigger: '手動', cliName: 'claude', panelRole: 'Seeds',
  }));
  expect(window.confirm).toHaveBeenLastCalledWith(expect.stringContaining('作った Think: 1 件'));
  expect(onOpenChat).toHaveBeenCalledWith('chat-1');
});

it('確かめで取り消せば実行しない。実行中は押せない', async () => {
  vi.spyOn(window, 'confirm').mockReturnValue(false);
  await show();
  await act(async () => button().click());
  expect(skillRun.runSkill).not.toHaveBeenCalled();
  skillRun.isSkillRunning.mockReturnValue(true);
  await show();
  expect(button().disabled).toBe(true);
  expect(button().dataset.tip).toBe('実行しています…');
});

it('project の下で動く Skill は、project をロードしていなければ押せない', async () => {
  await show({ skill: projectSkill, projectId: undefined });
  expect(button().disabled).toBe(true);
  expect(button().dataset.tip).toMatch(/project の下で動く Skill です/);
});

it('独立した Skill は、Seeds で project をロードしていても project に属さずに実行する', async () => {
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  skillRun.runSkill.mockResolvedValue({ ok: true, chatId: 'chat-2', createdIds: [] });
  const onOpenChat = await show({ projectId: 'proj-1' });
  expect(button().disabled).toBe(false);
  expect(button().dataset.tip).toMatch(/どの project にも属さない/);
  expect(skillRun.isSkillRunning).toHaveBeenLastCalledWith(undefined, 'skill-1');
  await act(async () => button().click());
  expect(window.confirm).toHaveBeenNthCalledWith(1, expect.stringContaining('どの project にも属さずに実行します'));
  const options = skillRun.runSkill.mock.calls[0][0] as Record<string, unknown>;
  expect(options.skillId).toBe('skill-1');
  expect('projectId' in options).toBe(false);
  expect(onOpenChat).toHaveBeenCalledWith('chat-2');
});
