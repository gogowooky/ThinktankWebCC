/**
 * GasSettingsPanel.tsx
 * Thinktank > 設定 > GAS。自分の Google Apps Script を使う連携の設定をひとつの節にまとめる。
 * 配下の枠: リンクタイトル取得 / GOOGLE WORKSPACE連携（Electron 版のみ）。
 */

import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { usePanelSectionsSetAll } from '../../hooks/usePanelSectionsSetAll';
import { LinkTitleGasCard } from './LinkTitleGasSettingsPanel';
import { GoogleWorkspaceGasCard } from './GoogleWorkspaceGasSettingsPanel';
import { TEXT_MAIN } from './settingsPanelStyles';

export const GasSettingsPanel: React.FC = () => {
  const [isOpen, setIsOpen] = useState(true);
  usePanelSectionsSetAll('thinktank', [setIsOpen]);

  return (
    <section className="tt-settings-section" style={{ color: TEXT_MAIN }}>
      <div className="tt-settings-section__header" onClick={() => setIsOpen(v => !v)}>
        {isOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        <h2 className="tt-settings-section__title">GAS</h2>
      </div>

      {isOpen && (
        <div style={{ marginTop: '4px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <LinkTitleGasCard />
          <GoogleWorkspaceGasCard />
        </div>
      )}
    </section>
  );
};
