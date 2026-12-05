/**
 * HarnessAiLabel.tsx
 * Panel の AIChat の入力欄の最下行に出す、この project のハーネスが使う AI。
 * Pane の AIChat（ChatAiLabel）と同じく、AI の種別を押すと選べ、末尾の「web」はその Web サイトへのリンク。
 * projectファイルの # setting に「AI:」があればそれが優先されるので、そのときは選べないようにして出所を示す。
 */

import { TTApplication } from '../../views/TTApplication';
import { TTUIStateManager } from '../../views/TTUIStateManager';
import { useAppUpdate } from '../../hooks/useAppUpdate';
import { NO_MODEL, selectionFor, type AiChatProviderName } from '../../services/aiChatModelStatus';
import { aiProviderLabel, aiProviderSiteUrl } from '../../services/chatAiSetting';
import type { AiProvider } from '../../services/aiModels';
import type { SummaryPanelKey } from '../../services/projectSummary';
import { parseAiConditions, type HarnessCliName } from '../../services/harness/harnessRoles';
import { readProjectSettingsText } from '../../utils/thinkFormat';
import { showMonacoMenu } from '../../utils/monacoMenu';

/** ハーネスで使える AI（AI CLI のある3社）。GNB・Local は使えない */
const HARNESS_PROVIDER_NAMES: AiChatProviderName[] = ['Claude', 'OpenAI', 'Gemini'];

const CLI_PROVIDER: Record<HarnessCliName, AiProvider> = { claude: 'anthropic', codex: 'openai', antigravity: 'gemini' };

const PANEL_STATUS_KEY: Record<SummaryPanelKey, string> = {
  thinktank: 'ThinktankPanel.AIChat.ModelName',
  seeds: 'SeedsPanel.AIChat.ModelName',
  working: 'WorkingSettingPanel.AIChat.ModelName',
  harvest: 'HarvestPanel.AIChat.ModelName',
};

export function providerNameOfPanel(app: TTApplication, panelKey: SummaryPanelKey): AiChatProviderName {
  if (panelKey === 'thinktank') return app.ThinktankPanel.AIChatProviderName;
  if (panelKey === 'working') return app.WorkingPanel.SettingAIChatProviderName;
  if (panelKey === 'harvest') return app.HarvestPanel.AIChatProviderName;
  return app.SeedsPanel.AIChatProviderName;
}

function modelText(model: string | undefined): string {
  return model && model !== NO_MODEL ? model : 'CLI の既定モデル';
}

export function HarnessAiLabel({ panelKey, projectContent }: { panelKey: SummaryPanelKey; projectContent: string }) {
  const app = TTApplication.Instance;
  // 選び直しは Status の変更として app に通知される
  useAppUpdate(app);
  const panelName = providerNameOfPanel(app, panelKey);
  const panelSelection = selectionFor(panelName);
  const setting = parseAiConditions(readProjectSettingsText(projectContent));

  if (setting.cli) {
    const provider = CLI_PROVIDER[setting.cli];
    // パネルのモデルを使うのは、パネルと同じ CLI のときだけ（harnessRun と同じ決め方）
    const model = setting.model ?? (provider === panelSelection.provider ? panelSelection.model : undefined);
    const siteUrl = aiProviderSiteUrl({ provider, model: model ?? NO_MODEL });
    return (
      <span className="ai-chat__ai">
        <span data-tip={`projectファイルの # setting で指定（モデル: ${modelText(model)}）。変えるときは # setting を直してください`}>
          {aiProviderLabel(provider)}（# setting）
        </span>
        {siteUrl && <>{' '}<a className="ai-chat__site" href={siteUrl} target="_blank" rel="noopener noreferrer" data-tip={siteUrl}>web</a></>}
      </span>
    );
  }

  const choose = async (anchor: HTMLElement) => {
    const name = await showMonacoMenu({
      title: 'この Panel の AI',
      nodes: HARNESS_PROVIDER_NAMES.map(n => ({
        key: '', label: aiProviderLabel(selectionFor(n).provider), value: n,
        detail: n === panelName ? '選択中' : undefined,
      })),
      anchor,
    });
    if (!name || name === panelName) return;
    TTUIStateManager.instance.applyProperty(PANEL_STATUS_KEY[panelKey], name);
  };
  const siteUrl = aiProviderSiteUrl(panelSelection);
  return (
    <span className="ai-chat__ai">
      <button type="button" className="ai-chat__ai-choice" onClick={e => void choose(e.currentTarget)}
        data-tip={`この Panel の AI を選ぶ（モデル: ${modelText(panelSelection.model)}）`}>
        {aiProviderLabel(panelSelection.provider)}
      </button>
      {siteUrl && <>{' '}<a className="ai-chat__site" href={siteUrl} target="_blank" rel="noopener noreferrer" data-tip={siteUrl}>web</a></>}
    </span>
  );
}
