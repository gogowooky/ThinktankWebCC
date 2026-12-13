/**
 * gasCardStyles.ts
 * Thinktank > 設定 > GAS 配下の枠（リンクタイトル取得・GOOGLE WORKSPACE連携）で共通の見た目。
 */

import type { CSSProperties } from 'react';
import { BORDER_COLOR, CARD_BG, TEXT_MAIN } from './settingsPanelStyles';

export const gasCardStyle: CSSProperties = {
  padding: '10px',
  borderRadius: '6px',
  border: `1px solid ${BORDER_COLOR}`,
  backgroundColor: CARD_BG,
  display: 'flex',
  flexDirection: 'column',
  gap: '8px',
};

export const gasCardTitleStyle: CSSProperties = {
  fontWeight: 700,
  fontSize: 'calc(11px * var(--tt-font-scale, 1))',
  color: TEXT_MAIN,
};
