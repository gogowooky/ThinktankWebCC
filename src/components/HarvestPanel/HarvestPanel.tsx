/**
 * HarvestPanel.tsx
 * HarvestPanel 統合コンポーネント。
 *
 * 構造（右側パネル）: [Splitter] [PanelArea > HarvestArea] [HarvestTabBar]
 * Think/Bundle の次の展開について AI と相談するパネル。
 */

import { useCallback } from 'react';
import { TTApplication } from '../../views/TTApplication';
import { useAppUpdate } from '../../hooks/useAppUpdate';
import { PanelArea } from '../Layout/PanelArea';
import { Splitter } from '../Layout/Splitter';
import { HarvestTabBar, type HarvestViewMode } from './HarvestTabBar';
import { HarvestArea } from './HarvestArea';
import './HarvestPanel.css';
import { keySubPanels } from '../../utils/keyFocus';

const MIN_WIDTH = 160;

interface Props {
  app: TTApplication;
  width: number;
  onResize: (delta: number) => void;
}

export function HarvestPanel({ app, width, onResize }: Props) {
  const panel = app.HarvestPanel;
  const seedsPanel = app.SeedsPanel;
  const vault = app.Models.Vault;
  useAppUpdate(panel);
  useAppUpdate(seedsPanel);
  useAppUpdate(vault);

  const projectName = seedsPanel.ProjectID
    ? (vault.GetThink(seedsPanel.ProjectID)?.Name ?? seedsPanel.ProjectID)
    : undefined;

  const handleToggle  = useCallback(() => panel.ToggleArea(), [panel]);
  const handleSetMode = useCallback(
    (mode: HarvestViewMode) => {
      if (!panel.IsAreaOpen) {
        panel.SetViewMode(mode);
        panel.OpenArea();
      } else if (panel.ViewMode === mode) {
        panel.CloseArea();
      } else {
        panel.SetViewMode(mode);
      }
    },
    [panel]
  );

  const handleResize = useCallback((dx: number) => {
    onResize(dx);
  }, [onResize]);

  return (
    <div className="harvest-panel" data-key-panel="Harvest"
      data-key-subpanel={panel.IsAreaOpen ? keySubPanels[panel.ViewMode === 'project' ? 'aiview' : panel.ViewMode] : 'None'}>
      {panel.IsAreaOpen && (
        <Splitter onResize={handleResize} />
      )}
      <PanelArea
        panelId="harvest"
        isOpen={panel.IsAreaOpen}
        width={Math.max(MIN_WIDTH, width)}
      >
        <HarvestArea app={app} viewMode={panel.ViewMode} />
      </PanelArea>
      <HarvestTabBar
        isOpen={panel.IsAreaOpen}
        viewMode={panel.ViewMode}
        onToggle={handleToggle}
        onSetMode={handleSetMode}
        projectName={projectName}
      />
    </div>
  );
}
