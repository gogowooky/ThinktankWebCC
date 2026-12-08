/**
 * panelAiOptions.ts
 * project を AI に任せるときの AI CLI・モデル・パネルの役割を、その project をロードしているパネルの Default AI から決める。
 * Thinktank パネルがロードしている project なら Thinktank の設定、それ以外は Seeds の設定を使う。
 * ハーネスの起動と Skill の実行（定刻・手動）が共通で使う。
 */

import type { TTApplication } from '../views/TTApplication';
import { resolveHarnessCliFromProvider } from './harness/harnessRun';
import type { HarnessCliName } from './harness/harnessRoles';

export interface PanelAiOptions {
  cliName?: HarnessCliName;
  model?: string;
  panelRole: 'Thinktank' | 'Seeds';
}

export function resolvePanelAiOptions(app: TTApplication, projectId: string): PanelAiOptions {
  const isThinktank = app.ThinktankPanel.ProjectID === projectId;
  const providerName = isThinktank ? app.ThinktankPanel.AIChatProviderName : app.SeedsPanel.AIChatProviderName;
  const panelRole = isThinktank ? 'Thinktank' : 'Seeds';
  try {
    return { ...resolveHarnessCliFromProvider(providerName), panelRole };
  } catch {
    return { panelRole };
  }
}
