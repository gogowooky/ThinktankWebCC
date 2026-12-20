/**
 * useTooltipFit.ts
 * [data-tip] のツールチップを、パネルの中に収める。共通の CSS（index.css）はアイコンの真上に中央寄せで出すだけなので、
 * 右端のアイコンでは右へはみ出し、上端のアイコンでは上へはみ出して、PanelArea や設定画面のスクロール枠（overflow）に切られる。
 * そこでホバー／フォーカスの時に、見えている範囲（切り取る祖先の矩形の共通部分）を測り、
 * 左右（中央・左揃え・右揃え・折り返し）と上下（上・下）の出し方を data 属性で指定する。見た目は liteTooltip.css。
 * 本体のツールチップには手を入れない（この属性が付いた要素だけに効く）。
 */
import { useEffect } from 'react';

/** 範囲の端とツールチップの間に空ける余白 */
const EDGE = 4;
/** ツールチップと要素の間隔（index.css の 8px と同じ） */
const GAP = 8;

interface Box { left: number; top: number; right: number; bottom: number }

/** el の ::after を切り取る祖先（overflow が visible でないもの）とビューポートの共通部分 */
function visibleBounds(el: HTMLElement): Box {
  const box: Box = { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight };
  for (let p = el.parentElement; p; p = p.parentElement) {
    const cs = getComputedStyle(p);
    if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
    const r = p.getBoundingClientRect();
    box.left = Math.max(box.left, r.left);
    box.top = Math.max(box.top, r.top);
    box.right = Math.min(box.right, r.right);
    box.bottom = Math.min(box.bottom, r.bottom);
  }
  return box;
}

const pseudoPx = (el: HTMLElement, prop: 'width' | 'height'): number => parseFloat(getComputedStyle(el, '::after')[prop]) || 0;

export function fitTooltip(el: HTMLElement): void {
  const tip = el.dataset.tip;
  if (!tip) return;
  // 前回の指定を外し、折り返さない自然な幅を測り直す（余白＝左右 padding 7px ずつ）
  delete el.dataset.tipFit;
  el.style.removeProperty('--tip-max');
  const natural = pseudoPx(el, 'width') + 14;
  const bounds = visibleBounds(el);
  const r = el.getBoundingClientRect();
  const center = (r.left + r.right) / 2;

  let h: 'center' | 'start' | 'end';
  let max = Infinity;
  if (center - natural / 2 >= bounds.left + EDGE && center + natural / 2 <= bounds.right - EDGE) h = 'center';
  else if (r.left + natural <= bounds.right - EDGE) h = 'start';
  else if (r.right - natural >= bounds.left + EDGE) h = 'end';
  else {
    // 横幅が足りないときは、広く取れる側へ寄せて折り返す
    const toRight = bounds.right - EDGE - r.left;
    const toLeft = r.right - (bounds.left + EDGE);
    h = toRight >= toLeft ? 'start' : 'end';
    max = Math.max(60, Math.max(toRight, toLeft));
  }
  if (Number.isFinite(max)) el.style.setProperty('--tip-max', `${Math.floor(max)}px`);
  el.dataset.tipFit = '';
  el.dataset.tipH = h;
  el.dataset.tipV = 'above';

  // 高さは折り返しが決まってから測る。上に収まらなければ下、下も無理なら広い方
  const height = pseudoPx(el, 'height') + 6;
  const above = r.top - bounds.top - GAP;
  const below = bounds.bottom - r.bottom - GAP;
  el.dataset.tipV = above >= height || above >= below ? 'above' : 'below';
}

export function useTooltipFit(): void {
  useEffect(() => {
    const onEnter = (e: Event) => {
      const el = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-tip]') : null;
      // data-tip-side を明示した要素・縦型タブバー（パネルの外へ横に出す設計）は、そのままにする
      if (!el || el.dataset.tipSide || el.closest('.vertical-tab-bar')) return;
      fitTooltip(el);
    };
    document.addEventListener('mouseover', onEnter);
    document.addEventListener('focusin', onEnter);
    return () => {
      document.removeEventListener('mouseover', onEnter);
      document.removeEventListener('focusin', onEnter);
    };
  }, []);
}
