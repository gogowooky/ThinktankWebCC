/**
 * PanelAiSettingsPanel.tsx
 * Thinktank>設定>Default AI。パネルごとの会話に使う AI（プロバイダ）をドロップダウンで選ぶ。
 * 値は Status {Panel}.AIChat.ModelName に保存し、送るモデルは AIモデルで入力した CSV の先頭になる。
 */

import { TTApplication } from '../../views/TTApplication';
import { TTUIStateManager } from '../../views/TTUIStateManager';
import { useAppUpdate } from '../../hooks/useAppUpdate';
import type { AiChatProviderName } from '../../services/aiChatModelStatus';

// Working の会話は WorkingSetting パネル側、Panes は Working の各 Pane の AIChat
const PANELS: Array<{ label: string; key: string }> = [
  { label: 'Thinktank', key: 'ThinktankPanel.AIChat.ModelName' },
  { label: 'Seeds',     key: 'SeedsPanel.AIChat.ModelName' },
  { label: 'Working',   key: 'WorkingSettingPanel.AIChat.ModelName' },
  { label: 'Harvest',   key: 'HarvestPanel.AIChat.ModelName' },
  { label: 'Panes',     key: 'WorkingPanel.AIChat.ModelName' },
];

const PROVIDERS: Array<{ name: AiChatProviderName; label: string }> = [
  { name: 'OpenAI', label: 'ChatGPT' },
  { name: 'Claude', label: 'Claude' },
  { name: 'Gemini', label: 'Gemini' },
];

// GNB・Local は選択肢に出さない。保存済みの値がそれらなら、表示がずれないようその値だけ残す
const HIDDEN_PROVIDERS: Record<string, string> = { GNB: 'GNB', Local: 'Local' };

function providerOptions(current: string): Array<{ name: string; label: string }> {
  return current in HIDDEN_PROVIDERS ? [...PROVIDERS, { name: current, label: HIDDEN_PROVIDERS[current] }] : PROVIDERS;
}

export function PanelAiSettingsPanel() {
  const app = TTApplication.Instance;
  useAppUpdate(app);
  const manager = TTUIStateManager.instance;

  return (
    <div className="tt-panel-ai">
      {PANELS.map(({ label, key }) => {
        const current = manager.getProperty(key);
        return (
          <label key={key} className="tt-panel-ai__row">
            <span className="tt-panel-ai__label">{label}</span>
            <select
              className="tt-panel-ai__select"
              aria-label={`${label}のAI`}
              value={current}
              onChange={e => manager.applyProperty(key, e.target.value)}
            >
              {providerOptions(current).map(p => <option key={p.name} value={p.name}>{p.label}</option>)}
            </select>
          </label>
        );
      })}
    </div>
  );
}
