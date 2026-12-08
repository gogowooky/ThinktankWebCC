/**
 * SkillRunButton.tsx
 * Working の Pane のリボンに出す「この Skill を実行」ボタン（skillファイルを開いているときだけ）。
 * Seeds でロードしている project を対象に、定刻と同じ実行（src/services/skill/skillRun.ts）を今すぐ1回行う。
 * 結果は project の # 対象 と、# AIView の chat「projectタイトル｜Skillタイトル」に出る。
 */
import { useEffect, useState } from 'react';
import { LoaderCircle, Play } from 'lucide-react';
import type { TTThink } from '../../models/TTThink';
import type { TTVault } from '../../models/TTVault';
import { TTApplication } from '../../views/TTApplication';
import { resolvePanelAiOptions } from '../../services/panelAiOptions';
import { isSkillRunning, onSkillRunsChange, runSkill } from '../../services/skill/skillRun';
import { getErrorMessage } from '../../utils/errorMessage';
import { parseProject } from '../../utils/thinkFormat';

interface Props {
  skill: TTThink;
  vault: TTVault;
  /** Seeds でロードしている project */
  projectId?: string;
  /** Skill の編集を保存していないか */
  isDirty: boolean;
  onOpenChat: (chatId: string) => void;
}

export function canRunSkillHere(): boolean {
  return typeof window !== 'undefined' && !!window.electronAPI?.ai?.conversation;
}

function projectTitleOf(vault: TTVault, projectId: string): string {
  const project = vault.GetThink(projectId);
  if (!project) return projectId;
  return project.IsMetaOnly ? project.Name : parseProject(project.Content).title || project.Name;
}

export function SkillRunButton({ skill, vault, projectId, isDirty, onOpenChat }: Props) {
  const [, setTick] = useState(0);
  useEffect(() => onSkillRunsChange(() => setTick(n => n + 1)), []);
  const running = !!projectId && isSkillRunning(projectId, skill.ID);

  const reason = !canRunSkillHere() ? 'Skill の実行は PC版でだけできます'
    : !projectId ? 'Seeds で project をロードすると、その project で実行できます'
      : isDirty ? 'Skill の編集を保存してから実行してください'
        : running ? '実行しています…'
          : null;
  const tip = reason ?? `project「${projectTitleOf(vault, projectId!)}」でこの Skill を実行`;

  const run = async () => {
    if (reason || !projectId) return;
    const projectTitle = projectTitleOf(vault, projectId);
    if (!window.confirm(`project「${projectTitle}」で Skill「${skill.Name}」を今すぐ実行しますか？\n結果は project の # 対象 と # AIView の chat に残ります。`)) return;
    try {
      const result = await runSkill({
        vault, projectId, skillId: skill.ID, trigger: '手動',
        ...resolvePanelAiOptions(TTApplication.Instance, projectId),
      });
      const head = result.ok
        ? `Skill「${skill.Name}」の実行が終わりました（作った Think: ${result.createdIds.length} 件）。`
        : `Skill「${skill.Name}」を実行できませんでした。\n${result.error ?? ''}`;
      if (window.confirm(`${head}\n記録の chat を開きますか？`)) onOpenChat(result.chatId);
    } catch (error) {
      window.alert(`Skill「${skill.Name}」を実行できませんでした。\n${getErrorMessage(error)}`);
    }
  };

  return (
    <button type="button" className="working-menu-ribbon__media-btn" aria-label="この Skill を実行"
      disabled={!!reason} data-tip={tip} data-tip-side="bottom" onClick={() => { void run(); }}>
      {running ? <LoaderCircle size={13} className="working-menu-ribbon__spin" /> : <Play size={13} />}
    </button>
  );
}
