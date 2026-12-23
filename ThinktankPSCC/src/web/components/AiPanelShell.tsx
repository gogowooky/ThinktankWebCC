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
 * Stage C AIView / AIChat structural shell shared by Harvest (and Thinktank / Seeds / WorkingSetting).
 * Wires provider selection (`*.AIChat.ModelName`) and linked Project resolution (Harvest & WorkingSetting follow Seeds),
 * while reserving execution (summary generation + single-turn consultation via CLI) for Stage D.
 */
export function AiPanelShell({ panel, mode, snap, controller }: AiPanelShellProps) {
  const modelStatusId = MODEL_STATUS_ID[panel];
  const provider = controller.store.getString(modelStatusId);
  const linkedList = panel === 'Thinktank' ? snap.panelLists.Thinktank : snap.panelLists.Seeds;
  const linkedProject = linkedList.projectDoc;
  const summaryLabel = SUMMARY_LABEL[panel];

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
            className="pscc-btn mini primary"
            disabled
            title="要約作成は段階D（CLI連携）で実装予定です"
          >
            {summaryLabel}を作成
          </button>
          <button
            type="button"
            className="pscc-btn mini"
            disabled
            title="版の比較は段階Dで実装予定です"
          >
            版の比較
          </button>
          <span className="pscc-ribbon-spacer" />
          <select
            className="pscc-select pscc-ai-provider-select"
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
          <span className="pscc-badge stub">段階D接続予定</span>
        </div>

        <div className="pscc-ai-body" tabIndex={-1} data-focus-primary="true">
          <div className="pscc-stage-shell-title">
            {panel} AIView（{summaryLabel}）
          </div>
          <p className="pscc-stage-note">
            {linkedProject
              ? `「${linkedProject.title}」（対象 ${linkedList.projectTargetIds.length}件 / 参照 ${linkedList.projectReferenceIds.length}件）の${summaryLabel}を表示する読み取り専用領域です。CLI連携による要約生成は段階Dで実装します。`
              : 'SeedsにBundle（project）をロードすると、対象Think群の要約がここに表示されます（実行機能は段階D）。'}
          </p>
        </div>
      </div>
    );
  }

  // mode === 'Aichat' (scoped to 要約＋単発相談 per Q4 decision)
  return (
    <div
      className="pscc-ai-shell"
      data-aichat-panel={panel}
      data-ai-stage="stageC-shell"
    >
      <div className="pscc-menu-ribbon" role="toolbar" aria-label={`${panel} AIChatリボン`}>
        <select
          className="pscc-select pscc-ai-provider-select"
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
        <button type="button" className="pscc-btn mini" disabled title="新規相談は段階Dで実装予定です">
          新規相談
        </button>
      </div>

      <div className="pscc-ai-context-bar">
        <span>相談コンテキスト:</span>
        <strong>{linkedProject ? linkedProject.title : 'Bundle未選択'}</strong>
        <span className="pscc-badge stub">要約＋単発相談（段階D）</span>
      </div>

      <div className="pscc-ai-messages" aria-label={`${panel} AI相談履歴`}>
        <div className="pscc-stage-shell-title">{panel} AIChat（要約＋単発相談）</div>
        <p className="pscc-stage-note">
          プロバイダ（{provider}）と対象Bundleコンテキストの器を配置済みです。CLI経由の単発相談・要約実行は段階Dで接続します。
        </p>
      </div>

      <div className="pscc-ai-composer">
        <textarea
          className="pscc-ai-input"
          data-focus-primary="true"
          rows={2}
          disabled
          placeholder="段階DでCLI経由の単発相談を入力できます..."
        />
        <button type="button" className="pscc-btn primary mini" disabled>
          送信
        </button>
      </div>
    </div>
  );
}
