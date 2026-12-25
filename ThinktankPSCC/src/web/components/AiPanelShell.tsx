import { useState } from 'react';
import type { CollapsiblePanelId } from '../../app/panelLayout.ts';
import type { PsccController, PsccSnapshot } from '../../app/psccController.ts';

const SUMMARY_LABEL: Readonly<Record<CollapsiblePanelId, string>> = {
  Thinktank: '現状要約',
  Seeds: '現状要約',
  WorkingSetting: '進捗要約',
  Harvest: '実績要約',
};

const MODEL_STATUS_ID: Readonly<Record<CollapsiblePanelId, string>> = {
  Thinktank: 'ThinktankPanel.AIChat.ModelName',
  Seeds: 'SeedsPanel.AIChat.ModelName',
  WorkingSetting: 'WorkingSettingPanel.AIChat.ModelName',
  Harvest: 'HarvestPanel.AIChat.ModelName',
};

const AI_PROVIDERS = ['Claude', 'OpenAI', 'Gemini', 'GNB'] as const;

export interface AiPanelShellProps {
  readonly panel: CollapsiblePanelId;
  readonly mode: 'Aiview' | 'Aichat';
  readonly snap: PsccSnapshot;
  readonly controller: PsccController;
}

/**
 * AIView / AIChat panel shell shared by Harvest, Thinktank, Seeds, and WorkingSetting.
 * Wires provider selection (`*.AIChat.ModelName`) and linked Bundle resolution;
 * CLI-backed execution buttons provide immediate feedback until Stage D connects the CLI runner.
 */
export function AiPanelShell({ panel, mode, snap, controller }: AiPanelShellProps) {
  const modelStatusId = MODEL_STATUS_ID[panel];
  const provider = controller.store.getString(modelStatusId);
  const linkedList = panel === 'Thinktank' ? snap.panelLists.Thinktank : snap.panelLists.Seeds;
  const linkedProject = linkedList.projectDoc;
  const summaryLabel = SUMMARY_LABEL[panel];
  const [draft, setDraft] = useState('');

  if (mode === 'Aiview') {
    return (
      <div
        className="pscc-ai-shell"
        data-aiview-panel={panel}
        data-ai-stage="stageC-shell"
      >
        <div className="pscc-menu-ribbon" role="toolbar" aria-label={`${panel} AIViewリボン`}>
          <button
            type="button"
            className="pscc-ribbon-btn"
            title={`${summaryLabel}を作成`}
            onClick={() =>
              controller.notifyUnimplemented(`${panel} ${summaryLabel}を作成`, 'AI CLI要約生成')
            }
          >
            {summaryLabel}を作成
          </button>
          <button
            type="button"
            className="pscc-ribbon-btn"
            title="版の比較"
            onClick={() => controller.notifyUnimplemented(`${panel} 版の比較`, 'AIView版比較')}
          >
            版の比較
          </button>
          <span className="pscc-ribbon-spacer" />
          <select
            className="pscc-ribbon-select"
            aria-label={`${panel} AIプロバイダ`}
            value={provider}
            onChange={(e) => controller.executeExpression(`set ${modelStatusId} ${e.target.value}`)}
          >
            {AI_PROVIDERS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>

        <div className="pscc-ai-context-bar">
          <span>対象Bundle:</span>
          <strong>{linkedProject ? linkedProject.title : '未選択'}</strong>
        </div>

        <div className="pscc-ai-body" tabIndex={-1} data-focus-primary="true">
          <div className="pscc-stage-shell-title">{summaryLabel}</div>
          <p className="pscc-stage-note">
            {linkedProject
              ? `「${linkedProject.title}」（対象 ${linkedList.projectTargetIds.length}件 / 参照 ${linkedList.projectReferenceIds.length}件）の${summaryLabel}はまだ作成されていません。`
              : 'Bundle（project）を選択すると、対象Think群の要約を表示できます。'}
          </p>
        </div>
      </div>
    );
  }

  const handleSend = () => {
    const text = draft.trim();
    controller.notifyUnimplemented(
      text ? `${panel} AI相談送信 (${provider})` : `${panel} AI相談送信`,
      'CLI経由の単発相談',
    );
  };

  return (
    <div
      className="pscc-ai-shell"
      data-aichat-panel={panel}
      data-ai-stage="stageC-shell"
    >
      <div className="pscc-menu-ribbon" role="toolbar" aria-label={`${panel} AIChatリボン`}>
        <select
          className="pscc-ribbon-select"
          aria-label={`${panel} AIプロバイダ`}
          value={provider}
          onChange={(e) => controller.executeExpression(`set ${modelStatusId} ${e.target.value}`)}
        >
          {AI_PROVIDERS.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        <span className="pscc-ribbon-spacer" />
        <button
          type="button"
          className="pscc-ribbon-btn"
          title="新規相談"
          onClick={() => {
            setDraft('');
            controller.notifyUnimplemented(`${panel} 新規相談`, 'AIChatセッション初期化');
          }}
        >
          新規相談
        </button>
      </div>

      <div className="pscc-ai-context-bar">
        <span>相談コンテキスト:</span>
        <strong>{linkedProject ? linkedProject.title : 'Bundle未選択'}</strong>
      </div>

      <div className="pscc-ai-messages" aria-label={`${panel} AI相談履歴`}>
        <div className="pscc-stage-shell-title">AI相談（要約＋単発相談）</div>
        <p className="pscc-stage-note">
          {linkedProject
            ? `「${linkedProject.title}」を対象に ${provider} で相談を行えます。`
            : `${provider} へ質問を入力して相談を開始します。`}
        </p>
      </div>

      <div className="pscc-ai-composer">
        <textarea
          className="pscc-ai-input"
          data-focus-primary="true"
          rows={2}
          value={draft}
          placeholder="メッセージを入力..."
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              handleSend();
            }
          }}
        />
        <button type="button" className="pscc-btn primary mini" onClick={handleSend}>
          送信
        </button>
      </div>
    </div>
  );
}
