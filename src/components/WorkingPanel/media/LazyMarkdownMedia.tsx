/**
 * LazyMarkdownMedia.tsx
 * Markdown 表示は marked・highlight.js（コードの色分け）などで約250KBあり、開かない日も多いので、
 * 起動時のバンドルから外し、Markdown 表示に切り替えたときに読み込む。
 */

import { Suspense, forwardRef, lazy } from 'react';
import type { MarkdownMediaRef } from './MarkdownMedia';
import type { MediaProps } from './types';

const MarkdownMediaImpl = lazy(async () => ({ default: (await import('./MarkdownMedia')).MarkdownMedia }));

export const MarkdownMedia = forwardRef<MarkdownMediaRef, MediaProps>(function LazyMarkdownMedia(props, ref) {
  return (
    <Suspense fallback={<div className="working-area__loading">Markdown 読み込み中…</div>}>
      <MarkdownMediaImpl ref={ref} {...props} />
    </Suspense>
  );
});
