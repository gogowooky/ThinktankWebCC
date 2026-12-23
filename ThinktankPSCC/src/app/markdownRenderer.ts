/**
 * Markdown section parser and marked + DOMPurify renderer with collapsible headings (<details>).
 * All rendered links enforce external-browser safe schemes (http/https/mailto/tel) and target="_blank".
 */
import DOMPurify from 'dompurify';
import { Marked } from 'marked';

export interface HeadingLineInfo {
  readonly level: number;
  readonly line: number; // 1-based
  readonly text: string;
}

export interface MarkdownSectionNode {
  readonly level: number;
  readonly startLine: number; // 1-based
  readonly endLine: number; // 1-based inclusive
  readonly children: readonly MarkdownSectionNode[];
}

export interface MarkdownDocSections {
  readonly preambleEndLine: number;
  readonly sections: readonly MarkdownSectionNode[];
  readonly totalLines: number;
}

const HEADING_RE = /^\s{0,3}(#{1,6})\s+(.*)$/;
const FENCE_RE = /^\s{0,3}(`{3,}|~{3,})/;
const LINK_DEF_RE = /^\s{0,3}\[[^\]]+\]:\s*\S/;
const SAFE_LINK_SCHEME = /^(?:https?|mailto|tel):/i;

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function findFrontmatterRange(source: string): { start: number; end: number } | null {
  const lines = source.split(/\r?\n/);
  if (lines.length < 2 || lines[0].trim() !== '---') return null;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].trim() === '---') {
      return { start: 1, end: i + 1 };
    }
  }
  return null;
}

/** Collect ATX headings outside fenced code blocks and YAML frontmatter (1-based line numbers). */
export function collectHeadings(source: string): HeadingLineInfo[] {
  const lines = source.split(/\r?\n/);
  const fm = findFrontmatterRange(source);
  const startIdx = fm ? fm.end : 0;

  const headings: HeadingLineInfo[] = [];
  let fenceChar: string | null = null;

  for (let i = startIdx; i < lines.length; i++) {
    const line = lines[i];
    const fence = line.match(FENCE_RE);
    if (fence) {
      const marker = fence[1][0];
      if (fenceChar === null) fenceChar = marker;
      else if (fenceChar === marker) fenceChar = null;
      continue;
    }
    if (fenceChar !== null) continue;

    const heading = line.match(HEADING_RE);
    if (heading) {
      headings.push({
        level: heading[1].length,
        line: i + 1,
        text: heading[2].trim(),
      });
    }
  }
  return headings;
}

/** Build nested heading section tree for both Monaco folding and Markdown <details> rendering. */
export function buildSectionTree(source: string): MarkdownDocSections {
  const lines = source.split(/\r?\n/);
  const totalLines = lines.length;
  const headings = collectHeadings(source);
  let idx = 0;

  const walk = (parentLevel: number): MarkdownSectionNode[] => {
    const out: MarkdownSectionNode[] = [];
    while (idx < headings.length && headings[idx].level > parentLevel) {
      const heading = headings[idx];
      idx += 1;
      const children = walk(heading.level);
      const next = headings[idx];
      out.push({
        level: heading.level,
        startLine: heading.line,
        endLine: next ? next.line - 1 : totalLines,
        children,
      });
    }
    return out;
  };

  const sections = walk(0);
  return {
    preambleEndLine: headings.length > 0 ? headings[0].line - 1 : totalLines,
    sections,
    totalLines,
  };
}

/** Folding ranges for Monaco Editor (frontmatter + headings that contain at least 1 body line). */
export function toFoldingRanges(source: string): Array<{ start: number; end: number }> {
  const ranges: Array<{ start: number; end: number }> = [];
  const fm = findFrontmatterRange(source);
  if (fm && fm.end > fm.start) ranges.push(fm);

  const visit = (sec: MarkdownSectionNode) => {
    if (sec.endLine > sec.startLine) {
      ranges.push({ start: sec.startLine, end: sec.endLine });
    }
    for (const child of sec.children) visit(child);
  };
  for (const sec of buildSectionTree(source).sections) visit(sec);
  return ranges;
}

const markedInstance = new Marked({
  gfm: true,
  breaks: false,
  renderer: {
    link({ href, title, text }) {
      const trimmed = (href ?? '').trim();
      const safeHref = SAFE_LINK_SCHEME.test(trimmed) ? escapeHtml(trimmed) : '';
      const titleAttr = title ? ` title="${escapeHtml(title)}"` : '';
      if (!safeHref) return `<span${titleAttr}>${text}</span>`;
      return `<a href="${safeHref}"${titleAttr} target="_blank" rel="noopener noreferrer" data-external-link="true">${text}</a>`;
    },
  },
});

let hookRegistered = false;
function ensurePurifyHook(): void {
  if (hookRegistered) return;
  if (typeof DOMPurify.addHook === 'function') {
    DOMPurify.addHook('afterSanitizeAttributes', (node) => {
      if (node.nodeName === 'A' && node.hasAttribute('href')) {
        node.setAttribute('target', '_blank');
        node.setAttribute('rel', 'noopener noreferrer');
        node.setAttribute('data-external-link', 'true');
      }
    });
    hookRegistered = true;
  }
}

/** Fallback sanitizer for headless/Node environments where DOMPurify has no browser DOM. */
function stripUnsafeHtmlFallback(html: string): string {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/href\s*=\s*(["'])\s*(?:javascript|vbscript|data):[^"']*\1/gi, 'href="#"');
}

export function sanitizeMarkdownHtml(html: string): string {
  if (typeof window !== 'undefined' && typeof DOMPurify.sanitize === 'function') {
    ensurePurifyHook();
    return DOMPurify.sanitize(html, {
      ALLOWED_URI_REGEXP: SAFE_LINK_SCHEME,
      ADD_ATTR: ['target', 'rel', 'data-external-link', 'data-tt-line', 'open'],
    });
  }
  return stripUnsafeHtmlFallback(html);
}

/** Render a Markdown chunk synchronously via marked + DOMPurify. */
export function renderMarkdownHtml(markdown: string): string {
  const rendered = markedInstance.parse(markdown, { async: false });
  const rawHtml = typeof rendered === 'string' ? rendered : '';
  return sanitizeMarkdownHtml(rawHtml);
}

/**
 * Render Markdown with collapsible heading sections (`<details class="md-section">`).
 * `closedLines` holds 1-based heading line numbers that should start collapsed.
 */
export function renderCollapsibleMarkdownHtml(
  markdown: string,
  closedLines: ReadonlySet<number> = new Set(),
): string {
  const lines = markdown.split(/\r?\n/);
  const { sections, preambleEndLine } = buildSectionTree(markdown);

  const linkDefs = lines.filter((line) => LINK_DEF_RE.test(line));
  const linkDefSuffix = linkDefs.length > 0 ? `\n\n${linkDefs.join('\n')}` : '';

  const renderSlice = (from: number, to: number): string => {
    if (to < from) return '';
    const chunk = lines.slice(from - 1, to).join('\n');
    if (chunk.trim() === '') return '';
    return renderMarkdownHtml(chunk + linkDefSuffix);
  };

  const renderSection = (section: MarkdownSectionNode): string => {
    const headingHtml = renderSlice(section.startLine, section.startLine);
    if (section.endLine <= section.startLine) return headingHtml;

    const parts: string[] = [];
    let cursor = section.startLine + 1;
    for (const child of section.children) {
      parts.push(renderSlice(cursor, child.startLine - 1));
      parts.push(renderSection(child));
      cursor = child.endLine + 1;
    }
    parts.push(renderSlice(cursor, section.endLine));

    const openAttr = closedLines.has(section.startLine) ? '' : ' open';
    return (
      `<details class="md-section md-section-l${section.level}" data-tt-line="${section.startLine}"${openAttr}>` +
      `<summary class="md-section-summary">${headingHtml}</summary>` +
      `<div class="md-section-body">${parts.join('')}</div>` +
      `</details>`
    );
  };

  const out: string[] = [renderSlice(1, preambleEndLine)];
  for (const sec of sections) {
    out.push(renderSection(sec));
  }
  return out.join('');
}
