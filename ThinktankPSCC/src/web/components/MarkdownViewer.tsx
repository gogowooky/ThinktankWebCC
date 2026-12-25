import React, { useEffect, useMemo, useRef } from 'react';
import { renderCollapsibleMarkdownHtml } from '../../app/markdownRenderer.ts';
import type { PsccController } from '../../app/psccController.ts';

export interface MarkdownViewerProps {
  readonly text: string;
  readonly paneId: string;
  readonly closedLines: readonly number[];
  readonly controller: PsccController;
}

/**
 * Marked + DOMPurify Markdown viewer with collapsible heading `<details>` sections.
 * All link clicks are intercepted and opened exclusively in the external browser (Q11).
 */
export function MarkdownViewer({ text, paneId, closedLines, controller }: MarkdownViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const closedKey = closedLines.join(',');

  const html = useMemo(() => {
    const set = new Set<number>(closedLines);
    return renderCollapsibleMarkdownHtml(text, set);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, closedKey]);

  // Persist user <details> heading fold toggles back into the pane state
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onToggle = () => {
      const nextClosed = new Set<number>();
      el.querySelectorAll<HTMLDetailsElement>('details.md-section[data-tt-line]').forEach((details) => {
        const line = Number(details.dataset.ttLine);
        if (Number.isFinite(line) && !details.open) {
          nextClosed.add(line);
        }
      });
      controller.setPaneFoldedLines(paneId, nextClosed);
    };
    el.addEventListener('toggle', onToggle, true);
    return () => el.removeEventListener('toggle', onToggle, true);
  }, [controller, paneId]);

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const anchor = (e.target as HTMLElement | null)?.closest('a[href]') as HTMLAnchorElement | null;
    if (!anchor) return;
    const href = anchor.getAttribute('href');
    if (!href) return;
    e.preventDefault();
    e.stopPropagation();
    void controller.openExternalLink(href);
  };

  return (
    <div
      ref={containerRef}
      className="pscc-reference-body pscc-markdown-media"
      tabIndex={-1}
      data-focus-primary="true"
      data-markdown-renderer="marked-collapsible"
      onClick={handleClick}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
