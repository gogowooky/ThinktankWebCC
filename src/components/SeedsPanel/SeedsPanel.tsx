/**
 * SeedsPanel.tsx
 * SeedsPanel 統合コンポーネント。
 *
 * 構造: [SeedsTabBar] [PanelArea > SeedsArea] [Splitter]
 */

import { useCallback, useState } from 'react';
import { TTApplication } from '../../views/TTApplication';
import { useAppUpdate } from '../../hooks/useAppUpdate';
import { PanelArea } from '../Layout/PanelArea';
import { Splitter } from '../Layout/Splitter';
import { SeedsTabBar } from './SeedsTabBar';
import { SeedsArea } from './SeedsArea';
import { useNativeDragCleanup } from '../WorkingPanel/useNativeDragCleanup';
import { addFilesToProject } from '../../utils/projectReferences';
import './SeedsPanel.css';
import { keySubPanels } from '../../utils/keyFocus';

const MIN_WIDTH = 160;

interface Props {
  app: TTApplication;
  width: number;
  onResize: (delta: number) => void;
}

export function SeedsPanel({ app, width, onResize }: Props) {
  const panel = app.SeedsPanel;
  const vault = app.Models.Vault;
  useAppUpdate(panel);
  useAppUpdate(vault);

  const [refreshKey, setRefreshKey] = useState(0);

  const handleRefresh = useCallback(() => {
    setRefreshKey(k => k + 1);
    app.RefreshAll().catch(e => console.error('[SeedsPanel] RefreshAll failed:', e));
  }, [app]);

  const handleToggle = useCallback(() => panel.ToggleArea(), [panel]);
  const [isDragOver, setIsDragOver] = useState(false);
  useNativeDragCleanup(() => setIsDragOver(false));

  const handleBundleDrop = useCallback(async (id: string) => {
    const dropped = vault.GetThink(id);
    if (!dropped) return;

    const checkedIds = app.ThinktankPanel.CheckedThoughtIDs;
    const isMultipleDrag = checkedIds.length > 0 && checkedIds.includes(id);

    // 1ファイルのD&DでかつProjectであった場合、または複数選択されておらずドラッグされたのがProjectの場合
    if (!isMultipleDrag && dropped.ContentType === 'project') {
      panel.OpenProject(id, 'datagrid');
    } else {
      // 複数ファイルがチェックされている状態でドラッグされた場合、
      // または単体ファイルでかつproject以外がドラッグされた場合
      if (panel.ProjectID) {
        const targetBundle = vault.GetThink(panel.ProjectID);
        if (targetBundle && targetBundle.ContentType === 'project') {
          // 追加対象のファイルIDリスト（自分自身のProjectは除外）
          const droppedIds = (isMultipleDrag ? checkedIds : [id]).filter(tid => tid !== panel.ProjectID);
          if (droppedIds.length === 0) return;

          if (targetBundle.IsMetaOnly) await targetBundle.LoadContent();

          // ほかの project に所属するファイルは所属を移さず # 参照 へ（所属は1つだけ）
          const nextContent = addFilesToProject(targetBundle.Content, targetBundle.ID, droppedIds, {
            itemOf: tid => {
              const t = vault.GetThink(tid);
              return { id: tid, contentType: t?.ContentType ?? 'memo', title: t?.Name };
            },
            ownerOf: tid => vault.GetOwnerProjectId(tid),
          });
          if (nextContent === targetBundle.Content) return;
          targetBundle.Content = nextContent;

          await targetBundle.SaveContent();

          // キャッシュ更新と画面再ロード
          await vault.GetProjectTargetsAsync(targetBundle.ID);
          setRefreshKey(k => k + 1);
          vault.NotifyUpdated();
        }
      }
    }
  }, [vault, panel, app]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    if (e.dataTransfer.types.includes('application/x-thought-id')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      setIsDragOver(true);
    }
  }, []);

  // 検索条件欄は自分で Drop を受けて dragover を止めるため、パネル全体のゴーストはここで消す
  const handleDragOverCapture = useCallback((e: React.DragEvent) => {
    if ((e.target as Element).closest('[data-think-drop-field]')) setIsDragOver(false);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
      setIsDragOver(false);
    }
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const id = e.dataTransfer.getData('application/x-thought-id');
    if (id) {
      void handleBundleDrop(id);
    }
  }, [handleBundleDrop]);

  const handleViewMode = useCallback((mode: Parameters<typeof panel.SetViewMode>[0]) => {
    if (!panel.IsAreaOpen) {
      panel.SetViewMode(mode);
      panel.OpenArea();
    } else if (panel.ViewMode === mode) {
      panel.CloseArea();
    } else {
      panel.SetViewMode(mode);
    }
  }, [panel]);
  const handleToggleSettings = useCallback(() => {
    handleViewMode('settings');
  }, [handleViewMode]);

  return (
    <div
      className={`seeds-panel${isDragOver ? ' seeds-panel--drag-over' : ''}`}
      data-key-panel="Seeds"
      data-key-subpanel={panel.IsAreaOpen ? keySubPanels[panel.ViewMode] : 'None'}
      onDragOverCapture={handleDragOverCapture}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <SeedsTabBar
        isOpen={panel.IsAreaOpen}
        viewMode={panel.ViewMode}
        onToggle={handleToggle}
        onViewMode={handleViewMode}
        onToggleSettings={handleToggleSettings}
        projectName={panel.ProjectID ? (vault.GetThink(panel.ProjectID)?.Name ?? panel.ProjectID) : undefined}
      />
      <PanelArea
        panelId="seeds"
        isOpen={panel.IsAreaOpen}
        width={Math.max(MIN_WIDTH, width)}
      >
        <SeedsArea app={app} showSettings={panel.ViewMode === 'settings'} refreshKey={refreshKey} />
      </PanelArea>
      {panel.IsAreaOpen && (
        <Splitter onResize={onResize} />
      )}
    </div>
  );
}
