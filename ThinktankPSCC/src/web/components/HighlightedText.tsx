import React from 'react';
import {
  splitTextByHighlighterMatches,
  type HighlighterOptions,
} from '../../app/editorTextOps.ts';

export interface HighlightedTextProps {
  readonly text: string;
  readonly highlighterText: string;
  readonly highlighterOptions: HighlighterOptions;
}

/**
 * Renders text with inline `<mark class="pscc-hl-N">` spans matching active ToolBar Highlighter terms.
 * Used across ThinkListPanel (Thinktank & Seeds lists) so Highlighter reflects in both Editor and Lists.
 */
export function HighlightedText({
  text,
  highlighterText,
  highlighterOptions,
}: HighlightedTextProps) {
  if (!highlighterText.trim() || !text) {
    return <>{text}</>;
  }
  const segments = splitTextByHighlighterMatches(text, highlighterText, highlighterOptions);
  if (segments.length === 1 && segments[0].groupIndex === undefined) {
    return <>{text}</>;
  }
  return (
    <>
      {segments.map((seg, idx) =>
        seg.groupIndex !== undefined ? (
          <mark
            key={idx}
            className={`pscc-hl-mark pscc-hl-${(seg.groupIndex % 6) + 1}`}
            data-hl-group={seg.groupIndex + 1}
          >
            {seg.text}
          </mark>
        ) : (
          <React.Fragment key={idx}>{seg.text}</React.Fragment>
        ),
      )}
    </>
  );
}
