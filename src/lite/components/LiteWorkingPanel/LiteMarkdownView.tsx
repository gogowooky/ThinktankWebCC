/**
 * LiteMarkdownView.tsx
 * Markdown の表示（読み取り専用）。本体の MarkdownMedia と同じ描画（renderMarkdownSections: marked + DOMPurify）と
 * 見出し単位の <details> 折り畳みを使い、畳んだ位置はエディタと同じ closedHeadings で共有する。
 */
import { useEffect, useRef, useState } from 'react';
import { renderMarkdownSections } from '../../../utils/markdownSanitize';
import { editorLineOffset, parseClosedHeadings, serializeClosedHeadings } from '../../../utils/markdownSections';
import { injectInlineStyleCss } from '../../../utils/defaultColor';
import type { LiteEditorSettings } from './liteEditorStyles';
import '../../../components/WorkingPanel/media/MarkdownMedia.css';

interface Props {
  content: string;
  closedHeadings: string | undefined;
  settings: LiteEditorSettings;
  onClosedHeadingsChange?(closedHeadings: string): void;
  onOpenText(text: string): void;
}

// 簡易版の Think は種別に関わらずエディタにタイトル行を含めるので、表示の行番号との差は本体と同じ
const LINE_OFFSET = editorLineOffset('memo');

export function LiteMarkdownView({ content, closedHeadings, settings, onClosedHeadingsChange, onOpenText }: Props) {
  const [html, setHtml] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  const closedRef = useRef(closedHeadings);
  closedRef.current = closedHeadings;

  useEffect(() => { injectInlineStyleCss(settings.inlineStyles); }, [settings.inlineStyles]);

  useEffect(() => {
    const body = content.replace(/^[^\n]*\n?/, '');
    const closed = new Set([...parseClosedHeadings(closedRef.current)].map((line) => line - LINE_OFFSET));
    let cancelled = false;
    // renderMarkdownSections の中で DOMPurify を通している（本体の MarkdownMedia と同じ経路）
    void renderMarkdownSections(body, closed, LINE_OFFSET).then((result) => { if (!cancelled) setHtml(result); });
    return () => { cancelled = true; };
  }, [content]);

  useEffect(() => {
    const el = ref.current;
    if (!el || !onClosedHeadingsChange) return;
    const handleToggle = () => {
      const closed = new Set<number>();
      const known = new Set<number>();
      el.querySelectorAll<HTMLDetailsElement>('details.md-section[data-tt-line]').forEach((details) => {
        const line = Number(details.dataset.ttLine);
        if (!Number.isFinite(line)) return;
        known.add(line);
        if (!details.open) closed.add(line);
      });
      // 表示に無い見出し（タイトル行など）の畳みはエディタ側だけの状態なので引き継ぐ
      for (const line of parseClosedHeadings(closedRef.current)) if (!known.has(line)) closed.add(line);
      onClosedHeadingsChange(serializeClosedHeadings(closed));
    };
    // toggle はバブルしないので capture で受ける
    el.addEventListener('toggle', handleToggle, true);
    return () => el.removeEventListener('toggle', handleToggle, true);
  }, [onClosedHeadingsChange]);

  // 表示の中のリンクで画面ごと別ページへ移らないよう、外部で開く
  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const anchor = (e.target as HTMLElement).closest('a');
    const href = anchor?.getAttribute('href');
    if (!href) return;
    e.preventDefault();
    if (!href.startsWith('#')) onOpenText(href);
  };

  return (
    <div
      ref={ref}
      tabIndex={-1}
      className="markdown-media lite-markdown-view"
      onClick={handleClick}
      // html は renderMarkdownSections → DOMPurify を通している（src/utils/markdownSanitize.ts）
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
