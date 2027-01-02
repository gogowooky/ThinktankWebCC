export interface PanelColorRowMeta {
  readonly statusId: string;
  readonly label: string;
  readonly tip: string;
}

export const PANEL_COLOR_ROWS: readonly PanelColorRowMeta[] = [
  { statusId: 'Thinktank.Theme', label: 'Thinktank', tip: 'Thinktankパネルの基礎色' },
  { statusId: 'Seeds.Theme', label: 'Seeds', tip: 'Seedsパネルの基礎色' },
  { statusId: 'Working.Theme', label: 'Working', tip: 'Workingパネルの基礎色' },
  { statusId: 'Harvest.Theme', label: 'Harvest', tip: 'Harvestパネルの基礎色' },
  { statusId: 'ToolBar.Theme', label: 'ToolBar', tip: 'ToolBarの基礎色' },
  { statusId: 'FocusingBorder.Theme', label: 'Border', tip: 'スプリッター強調色' },
  { statusId: 'DDGhost.Added.Theme', label: 'Added', tip: 'D&D追加ゴースト色' },
  { statusId: 'DDGhost.Divided.Theme', label: 'Divided', tip: 'D&D分割ゴースト色' },
  { statusId: 'DDGhost.Replaced.Theme', label: 'Replaced', tip: 'D&D置換ゴースト色' },
];

export type BuiltinPanelColorPresetId = 'default' | 'ocean' | 'forest' | 'warm';
export type PanelColorPresetId = BuiltinPanelColorPresetId | 'user';

export const USER_PANEL_COLOR_PRESET_ID: PanelColorPresetId = 'user';
export const USER_PANEL_COLOR_PRESET_LABEL = 'User';

export interface PanelColorPreset {
  readonly id: BuiltinPanelColorPresetId;
  readonly label: string;
  readonly colors: Readonly<Record<string, string>>;
}

export const PANEL_COLOR_PRESETS: readonly PanelColorPreset[] = [
  {
    id: 'default',
    label: 'Default',
    colors: {
      'Thinktank.Theme': '#1d618f',
      'Seeds.Theme': '#873960',
      'Working.Theme': '#382830',
      'Harvest.Theme': '#324f46',
      'ToolBar.Theme': '#2d2d2d',
      'FocusingBorder.Theme': '#5cbeff',
      'DDGhost.Added.Theme': '#00aa55',
      'DDGhost.Divided.Theme': '#00aa00',
      'DDGhost.Replaced.Theme': '#0055aa',
    },
  },
  {
    id: 'ocean',
    label: 'Ocean',
    colors: {
      'Thinktank.Theme': '#1b4965',
      'Seeds.Theme': '#2a6f97',
      'Working.Theme': '#1d2d44',
      'Harvest.Theme': '#2d6a4f',
      'ToolBar.Theme': '#1f2937',
      'FocusingBorder.Theme': '#38bdf8',
      'DDGhost.Added.Theme': '#10b981',
      'DDGhost.Divided.Theme': '#22c55e',
      'DDGhost.Replaced.Theme': '#3b82f6',
    },
  },
  {
    id: 'forest',
    label: 'Forest',
    colors: {
      'Thinktank.Theme': '#2d5a4c',
      'Seeds.Theme': '#6b705c',
      'Working.Theme': '#2b332c',
      'Harvest.Theme': '#3a5a40',
      'ToolBar.Theme': '#263029',
      'FocusingBorder.Theme': '#84cc16',
      'DDGhost.Added.Theme': '#16a34a',
      'DDGhost.Divided.Theme': '#65a30d',
      'DDGhost.Replaced.Theme': '#0d9488',
    },
  },
  {
    id: 'warm',
    label: 'Warm',
    colors: {
      'Thinktank.Theme': '#7c4d3a',
      'Seeds.Theme': '#9a4c5e',
      'Working.Theme': '#3b2b27',
      'Harvest.Theme': '#6c584c',
      'ToolBar.Theme': '#332926',
      'FocusingBorder.Theme': '#f59e0b',
      'DDGhost.Added.Theme': '#10b981',
      'DDGhost.Divided.Theme': '#84cc16',
      'DDGhost.Replaced.Theme': '#ea580c',
    },
  },
];

export function getDefaultPanelColors(): Record<string, string> {
  return { ...PANEL_COLOR_PRESETS[0].colors };
}

export function matchPanelColorPresetId(currentColors: Readonly<Record<string, string>>): PanelColorPresetId {
  for (const preset of PANEL_COLOR_PRESETS) {
    const matched = PANEL_COLOR_ROWS.every(({ statusId }) => {
      const cur = (currentColors[statusId] ?? '').toLowerCase();
      const target = (preset.colors[statusId] ?? '').toLowerCase();
      return cur === target;
    });
    if (matched) return preset.id;
  }
  return USER_PANEL_COLOR_PRESET_ID;
}
