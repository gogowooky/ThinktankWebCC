import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export type FloatingTooltipPlacement = 'above' | 'below' | 'right' | 'left';

export interface FloatingTooltipState {
  readonly text: string;
  readonly left: number;
  readonly top: number;
  readonly placement: FloatingTooltipPlacement;
}

function computeTooltipState(
  el: HTMLElement,
  text: string,
  preferPlacement: FloatingTooltipPlacement = 'above',
): FloatingTooltipState {
  const rect = el.getBoundingClientRect();
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 900;

  let placement = preferPlacement;
  if (placement === 'above' && rect.top < 44) {
    placement = 'below';
  } else if (placement === 'below' && rect.bottom + 44 > vh) {
    placement = 'above';
  } else if (placement === 'right' && rect.right + 140 > vw) {
    placement = 'left';
  } else if (placement === 'left' && rect.left < 140) {
    placement = 'right';
  }

  if (placement === 'right') {
    return {
      text,
      left: rect.right + 10,
      top: rect.top + rect.height / 2,
      placement,
    };
  }
  if (placement === 'left') {
    return {
      text,
      left: rect.left - 10,
      top: rect.top + rect.height / 2,
      placement,
    };
  }
  return {
    text,
    left: rect.left + rect.width / 2,
    top: placement === 'above' ? rect.top - 10 : rect.bottom + 14,
    placement,
  };
}

export function useFloatingTooltip() {
  const [tip, setTip] = useState<FloatingTooltipState | null>(null);

  const showTip = useCallback(
    (el: HTMLElement, text: string, preferPlacement: FloatingTooltipPlacement = 'above') => {
      if (!text) return;
      setTip(computeTooltipState(el, text, preferPlacement));
    },
    [],
  );

  const hideTip = useCallback(() => {
    setTip(null);
  }, []);

  return { tip, showTip, hideTip };
}

export function FloatingTooltipPortal({ tip }: { tip: FloatingTooltipState | null }) {
  const tipRef = useRef<HTMLDivElement | null>(null);
  const [adjusted, setAdjusted] = useState<{ left: number; top: number } | null>(null);

  useEffect(() => {
    if (!tip) {
      setAdjusted(null);
      return;
    }
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 900;
    const el = tipRef.current;
    const width = el ? el.offsetWidth : 120;
    const height = el ? el.offsetHeight : 24;
    const margin = 8;

    let left = tip.left;
    let top = tip.top;

    if (tip.placement === 'above' || tip.placement === 'below') {
      const halfW = width / 2;
      const minCenter = halfW + margin;
      const maxCenter = Math.max(minCenter, vw - halfW - margin);
      left = Math.max(minCenter, Math.min(maxCenter, left));
      if (tip.placement === 'above') {
        top = Math.max(height + margin, top);
      } else {
        top = Math.min(vh - height - margin, top);
      }
    } else {
      const halfH = height / 2;
      const minMid = halfH + margin;
      const maxMid = Math.max(minMid, vh - halfH - margin);
      top = Math.max(minMid, Math.min(maxMid, top));
      if (tip.placement === 'right') {
        left = Math.min(vw - width - margin, left);
      } else {
        left = Math.max(width + margin, left);
      }
    }

    setAdjusted({ left, top });
  }, [tip]);

  if (!tip || typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={tipRef}
      className={`pscc-floating-tooltip pscc-floating-tooltip--${tip.placement}`}
      role="tooltip"
      style={{
        left: adjusted?.left ?? tip.left,
        top: adjusted?.top ?? tip.top,
      }}
    >
      {tip.text}
    </div>,
    document.body,
  );
}

const TIP_SELECTOR = '[data-tip], [data-tb-tip], [data-swatch-tip]';

function getTipText(el: HTMLElement): string {
  return (
    el.getAttribute('data-tip') ??
    el.getAttribute('data-tb-tip') ??
    el.getAttribute('data-swatch-tip') ??
    ''
  ).trim();
}

function resolvePreferredPlacement(el: HTMLElement): FloatingTooltipPlacement {
  const vtab = el.closest('.pscc-vtab[data-side]') as HTMLElement | null;
  if (vtab) {
    return vtab.getAttribute('data-side') === 'right' ? 'left' : 'right';
  }
  const side = (el.getAttribute('data-tip-side') ?? '').trim().toLowerCase();
  if (side === 'right') return 'right';
  if (side === 'left') return 'left';
  if (side.startsWith('bottom')) return 'below';
  return 'above';
}

/**
 * Global delegated floating tooltip rendered into document.body with position: fixed.
 * Prevents tooltips from ever being obscured by the mouse cursor or clipped by panel overflow.
 */
export function GlobalFloatingTooltip() {
  const [tip, setTip] = useState<FloatingTooltipState | null>(null);
  const activeElRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (typeof document === 'undefined') return;

    const showForTarget = (target: EventTarget | null) => {
      const node = target instanceof HTMLElement ? target : (target as Node | null)?.parentElement ?? null;
      const anchor = node?.closest?.(TIP_SELECTOR) as HTMLElement | null;
      if (!anchor) {
        if (activeElRef.current) {
          activeElRef.current = null;
          setTip(null);
        }
        return;
      }
      const text = getTipText(anchor);
      if (!text) {
        activeElRef.current = null;
        setTip(null);
        return;
      }
      activeElRef.current = anchor;
      setTip(computeTooltipState(anchor, text, resolvePreferredPlacement(anchor)));
    };

    const handleMouseOver = (e: MouseEvent) => {
      showForTarget(e.target);
    };

    const handleMouseOut = (e: MouseEvent) => {
      if (!activeElRef.current) return;
      const next = e.relatedTarget as Node | null;
      if (next && activeElRef.current.contains(next)) return;
      activeElRef.current = null;
      setTip(null);
    };

    const handleFocusIn = (e: FocusEvent) => {
      showForTarget(e.target);
    };

    const handleClear = () => {
      if (!activeElRef.current) return;
      activeElRef.current = null;
      setTip(null);
    };

    document.addEventListener('mouseover', handleMouseOver);
    document.addEventListener('mouseout', handleMouseOut);
    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('focusout', handleClear);
    document.addEventListener('mousedown', handleClear);
    document.addEventListener('scroll', handleClear, true);
    window.addEventListener('blur', handleClear);

    return () => {
      document.removeEventListener('mouseover', handleMouseOver);
      document.removeEventListener('mouseout', handleMouseOut);
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('focusout', handleClear);
      document.removeEventListener('mousedown', handleClear);
      document.removeEventListener('scroll', handleClear, true);
      window.removeEventListener('blur', handleClear);
    };
  }, []);

  return <FloatingTooltipPortal tip={tip} />;
}
