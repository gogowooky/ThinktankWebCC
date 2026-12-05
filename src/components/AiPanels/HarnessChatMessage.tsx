/**
 * HarnessChatMessage.tsx
 * Panel の AIChat の1発言。AI の返答は Markdown として、Working の Markdown 表示と同じ見た目で描く。
 * 本文中の Think の参照タグ（[aiwork:ID] など）は押すと Working で開くボタンにする。
 */

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { renderMarkdown } from '../../utils/markdownSanitize';
import { THINK_ID_RE } from '../../utils/thinkFormat';
import '../WorkingPanel/media/MarkdownMedia.css';

const THINK_REF_RE = /\[(?:(?:aiwork|aiview|chat|project|memo|think):)?([\w-]+)\]/gi;

/** 文字列の中の参照タグをボタンにする（利用者の発言・status など、Markdown にしない文に使う） */
export function renderThinkReferences(text: string, open: (id: string) => void): ReactNode {
  const parts: ReactNode[] = [];
  let end = 0;
  for (const match of text.matchAll(THINK_REF_RE)) {
    const id = match[1];
    if (!THINK_ID_RE.test(id)) continue;
    parts.push(text.slice(end, match.index));
    parts.push(<button key={match.index} type="button" className="ai-chat__think-ref"
      title="Workingで開く" onClick={() => open(id)}>{match[0]}</button>);
    end = match.index + match[0].length;
  }
  return parts.length ? [...parts, text.slice(end)] : text;
}

/**
 * 描いた HTML の文字の中の参照タグを、ボタンに置き換える。
 * Markdown へ書き込む前に置き換えるとサニタイズで属性が落ちるため、描いた後の DOM で行う。
 * コードの中とリンクの中は、書かれたままにする。
 */
function linkThinkReferences(root: HTMLElement): void {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: node => (node.parentElement?.closest('code, pre, a, button')
      ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  const targets: Text[] = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) targets.push(n as Text);
  for (const node of targets) {
    const text = node.data;
    const matches = [...text.matchAll(THINK_REF_RE)].filter(m => THINK_ID_RE.test(m[1]));
    if (!matches.length) continue;
    const fragment = document.createDocumentFragment();
    let end = 0;
    for (const m of matches) {
      fragment.append(text.slice(end, m.index));
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'ai-chat__think-ref';
      button.title = 'Workingで開く';
      button.dataset.thinkId = m[1];
      button.textContent = m[0];
      fragment.append(button);
      end = m.index + m[0].length;
    }
    fragment.append(text.slice(end));
    node.replaceWith(fragment);
  }
}

function MarkdownBody({ content, open }: { content: string; open: (id: string) => void }) {
  const [html, setHtml] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let cancelled = false;
    void Promise.resolve(renderMarkdown(content, { breaks: true })).then(h => { if (!cancelled) setHtml(h); });
    return () => { cancelled = true; };
  }, [content]);
  useEffect(() => {
    if (ref.current) linkThinkReferences(ref.current);
  }, [html]);
  return (
    <div ref={ref} className="markdown-media ai-chat__markdown"
      onClick={e => {
        const id = (e.target as HTMLElement).closest<HTMLElement>('[data-think-id]')?.dataset.thinkId;
        if (id) open(id);
      }}
      dangerouslySetInnerHTML={{ __html: html }} />
  );
}

export function HarnessChatMessage({ role, content, open }: { role: string; content: string; open: (id: string) => void }) {
  return (
    <div className={`ai-chat__message ai-chat__message--${role}`}>
      {role === 'assistant' ? <MarkdownBody content={content} open={open} /> : renderThinkReferences(content, open)}
    </div>
  );
}
