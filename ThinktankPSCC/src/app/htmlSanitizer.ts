/**
 * Offline-safe HTML sanitizer & Think Markdown HTML extractor for ThinktankPSCC HTML Panes.
 *
 * Security policy (Stage 2 decision):
 * - Scripts are DISABLED by default (`<script>`, inline `on*` handlers, `javascript:` URLs stripped + CSP `script-src 'none'`).
 * - ZERO external network connections: every external URL (`http:`, `https:`, `//`, `ws:`, `wss:`, `ftp:`)
 *   in HTML attributes and CSS `@import`/`url(...)` is stripped/neutralized and reported in `blockedExternalRefs`,
 *   backed by a strict `<meta http-equiv="Content-Security-Policy">` header AND `<iframe sandbox="" referrerPolicy="no-referrer">`.
 */

export interface ExtractedThinkHtml {
  readonly html: string;
  readonly foundHtml: boolean;
}

export interface PreparedHtmlResult {
  readonly safeHtml: string;
  readonly blockedExternalRefs: readonly string[];
  readonly strippedScriptCount: number;
  readonly scriptsDisabled: true;
}

export const STRICT_OFFLINE_HTML_CSP =
  "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; media-src 'none'; connect-src 'none'; frame-src 'none'; object-src 'none'; script-src 'none'; form-action 'none'; base-uri 'none';";

const EXTERNAL_URL_SCHEME_RE = /^\s*(?:https?:|wss?:|ftp:|\/\/)/i;
const DANGEROUS_URL_SCHEME_RE = /^\s*(?:javascript:|vbscript:|data\s*:\s*text\/html)/i;

/** Extract HTML blocks from a Think Markdown body (```html fenced blocks or raw HTML markup). */
export function extractHtmlFromThinkBody(body: string): ExtractedThinkHtml {
  const blocks: string[] = [];
  const fenceRe = /```(?:html?|HTML?)\s*\r?\n([\s\S]*?)```/g;
  let m: RegExpExecArray | null;
  while ((m = fenceRe.exec(body)) !== null) {
    const snippet = m[1].trim();
    if (snippet) blocks.push(snippet);
  }
  if (blocks.length > 0) {
    return { html: blocks.join('\n<hr />\n'), foundHtml: true };
  }

  const rawHtmlRe = /^(?:<!doctype\s+html|<html\b|<div\b|<section\b|<article\b|<table\b|<style\b|<svg\b|<p\b|<h[1-6]\b)/i;
  const trimmed = body.trim();
  if (rawHtmlRe.test(trimmed)) {
    return { html: trimmed, foundHtml: true };
  }
  // Support `page` Think format where line 1 is the title and line 2+ starts with raw HTML markup
  const firstNl = trimmed.indexOf('\n');
  if (firstNl !== -1) {
    const afterTitle = trimmed.slice(firstNl + 1).trim();
    if (rawHtmlRe.test(afterTitle)) {
      return { html: afterTitle, foundHtml: true };
    }
  }

  return {
    html:
      '<div style="font-family:sans-serif;padding:16px;color:#64748b;">' +
      '<p style="margin:0 0 6px;font-weight:600;">HTMLブロックが見つかりませんでした</p>' +
      '<p style="margin:0;font-size:13px;">Think本文に <code>```html ... ```</code> ブロックを書くか、上部の選択から Vault 内の <code>.html</code> ファイルを選んでください。</p>' +
      '</div>',
    foundHtml: false,
  };
}

function sanitizeCssText(css: string, blocked: string[]): string {
  // Neutralize @import rules referencing external or remote URLs
  let out = css.replace(/@import\s+(?:url\(\s*)?['"]?([^'")\s;]+)['"]?\s*\)?[^;]*;/gi, (_full, url: string) => {
    const trimmed = url.trim();
    if (EXTERNAL_URL_SCHEME_RE.test(trimmed) || !trimmed.startsWith('data:')) {
      blocked.push(trimmed);
    }
    return '/* blocked css import */';
  });

  // Neutralize url(...) referencing external schemes (allow only data: URIs for safe inline assets)
  out = out.replace(/url\(\s*(['"]?)([^')]+)\1\s*\)/gi, (full, _q: string, url: string) => {
    const trimmed = url.trim();
    if (EXTERNAL_URL_SCHEME_RE.test(trimmed) || DANGEROUS_URL_SCHEME_RE.test(trimmed)) {
      blocked.push(trimmed);
      return 'none';
    }
    // Also block relative network/file fetches that cannot resolve inside srcdoc without external access
    if (!trimmed.startsWith('data:') && !trimmed.startsWith('#')) {
      blocked.push(trimmed);
      return 'none';
    }
    return full;
  });

  return out;
}

/**
 * Prepare raw HTML for safe offline display inside `<iframe sandbox="" srcDoc={...}>`.
 * Strips scripts, event handlers, embedded frames/objects, and ALL external resource references,
 * and prepends a strict offline-only Content-Security-Policy meta tag.
 */
export function prepareSafeHtmlDocument(
  rawHtml: string,
  opts: { title?: string } = {},
): PreparedHtmlResult {
  const blocked: string[] = [];
  let strippedScriptCount = 0;

  let html = rawHtml ?? '';

  // 1. Strip <script>...</script> (and self-closing <script .../>) and record any external src
  html = html.replace(/<script\b([^>]*)>[\s\S]*?<\/script\s*>/gi, (_full, attrs: string) => {
    strippedScriptCount++;
    const srcMatch = /\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs);
    const src = srcMatch ? (srcMatch[1] ?? srcMatch[2] ?? srcMatch[3] ?? '').trim() : '';
    if (src && EXTERNAL_URL_SCHEME_RE.test(src)) blocked.push(src);
    return '';
  });
  html = html.replace(/<script\b([^>]*)\/?>/gi, (_full, attrs: string) => {
    strippedScriptCount++;
    const srcMatch = /\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs);
    const src = srcMatch ? (srcMatch[1] ?? srcMatch[2] ?? srcMatch[3] ?? '').trim() : '';
    if (src && EXTERNAL_URL_SCHEME_RE.test(src)) blocked.push(src);
    return '';
  });

  // 2. Strip dangerous tags that can load external resources or hijack navigation
  html = html.replace(/<(?:iframe|object|embed|applet|frame|frameset)\b([^>]*)>[\s\S]*?<\/(?:iframe|object|embed|applet|frame|frameset)\s*>/gi, (_full, attrs: string) => {
    const srcMatch = /\b(?:src|data)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs);
    const url = srcMatch ? (srcMatch[1] ?? srcMatch[2] ?? srcMatch[3] ?? '').trim() : '';
    if (url && EXTERNAL_URL_SCHEME_RE.test(url)) blocked.push(url);
    return '<!-- blocked embedded frame/object -->';
  });
  html = html.replace(/<(?:iframe|object|embed|applet|frame|base)\b([^>]*)\/?>/gi, (_full, attrs: string) => {
    const urlMatch = /\b(?:src|data|href)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs);
    const url = urlMatch ? (urlMatch[1] ?? urlMatch[2] ?? urlMatch[3] ?? '').trim() : '';
    if (url && EXTERNAL_URL_SCHEME_RE.test(url)) blocked.push(url);
    return '';
  });

  // 3. Strip <meta http-equiv="refresh" ...> and any existing CSP meta that could weaken ours
  html = html.replace(/<meta\b[^>]*http-equiv\s*=\s*(?:"(?:refresh|content-security-policy)"|'(?:refresh|content-security-policy)'|(?:refresh|content-security-policy))[^>]*>/gi, '');

  // 4. Strip external <link ... href="..."> (e.g., Google Fonts, external CSS)
  html = html.replace(/<link\b([^>]*)\/?>/gi, (full, attrs: string) => {
    const hrefMatch = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs);
    const href = hrefMatch ? (hrefMatch[1] ?? hrefMatch[2] ?? hrefMatch[3] ?? '').trim() : '';
    if (href) {
      blocked.push(href);
      return '<!-- blocked external link -->';
    }
    return full;
  });

  // 5. Sanitize inline <style>...</style> blocks
  html = html.replace(/<style\b([^>]*)>([\s\S]*?)<\/style\s*>/gi, (_full, attrs: string, css: string) => {
    return `<style${attrs}>${sanitizeCssText(css, blocked)}</style>`;
  });

  // 6. Strip inline event handler attributes (onclick=, onload=, onerror=, etc.)
  html = html.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, () => {
    strippedScriptCount++;
    return '';
  });

  // 7. Sanitize style="..." attributes for external url(...)
  html = html.replace(/\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/gi, (_full, dq: string | undefined, sq: string | undefined) => {
    const rawCss = dq ?? sq ?? '';
    const cleaned = sanitizeCssText(rawCss, blocked).replace(/"/g, '&quot;');
    return `style="${cleaned}"`;
  });

  // 8. Neutralize srcset="..." external URLs
  html = html.replace(/\bsrcset\s*=\s*(?:"([^"]*)"|'([^']*)')/gi, (_full, dq: string | undefined, sq: string | undefined) => {
    const rawVal = (dq ?? sq ?? '').trim();
    if (rawVal) {
      for (const entry of rawVal.split(',')) {
        const u = entry.trim().split(/\s+/)[0];
        if (u && (EXTERNAL_URL_SCHEME_RE.test(u) || !u.startsWith('data:'))) {
          blocked.push(u);
        }
      }
    }
    return 'data-blocked-srcset="1"';
  });

  // 9. Neutralize external/dangerous URL attributes (src, href, poster, action, formaction, data, xlink:href, background)
  html = html.replace(
    /\b(src|href|poster|action|formaction|data|xlink:href|background)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi,
    (full, attrName: string, dq: string | undefined, sq: string | undefined, bare: string | undefined) => {
      const val = (dq ?? sq ?? bare ?? '').trim();
      const lowerAttr = attrName.toLowerCase();

      if (DANGEROUS_URL_SCHEME_RE.test(val)) {
        strippedScriptCount++;
        return `${attrName}="#blocked-script"`;
      }

      if (EXTERNAL_URL_SCHEME_RE.test(val)) {
        blocked.push(val);
        if (lowerAttr === 'href') {
          const escaped = val.replace(/"/g, '&quot;');
          return `href="#external-blocked" data-blocked-href="${escaped}" title="外部URLは遮断されました: ${escaped}"`;
        }
        return `data-blocked-${lowerAttr}="${val.replace(/"/g, '&quot;')}"`;
      }

      // For resource-loading attributes, allow only safe inline data: URIs (except data:text/html already blocked) or fragment #
      if (lowerAttr !== 'href' && val && !val.startsWith('data:') && !val.startsWith('#')) {
        blocked.push(val);
        return `data-blocked-${lowerAttr}="${val.replace(/"/g, '&quot;')}"`;
      }

      return full;
    },
  );

  const cspMeta = `<meta http-equiv="Content-Security-Policy" content="${STRICT_OFFLINE_HTML_CSP}">`;
  let safeHtml: string;

  if (/<head\b[^>]*>/i.test(html)) {
    safeHtml = html.replace(/<head\b([^>]*)>/i, `<head$1>\n  ${cspMeta}`);
  } else if (/<html\b[^>]*>/i.test(html)) {
    safeHtml = html.replace(/<html\b([^>]*)>/i, `<html$1>\n<head>\n  <meta charset="UTF-8">\n  ${cspMeta}\n</head>`);
  } else {
    const safeTitle = (opts.title ?? 'HTML Pane').replace(/[<>]/g, '');
    safeHtml =
      `<!doctype html>\n<html lang="ja">\n<head>\n  <meta charset="UTF-8">\n  ${cspMeta}\n  <title>${safeTitle}</title>\n</head>\n<body>\n${html}\n</body>\n</html>\n`;
  }

  // Deduplicate blockedExternalRefs while preserving order
  const uniqueBlocked = [...new Set(blocked)];

  return {
    safeHtml,
    blockedExternalRefs: uniqueBlocked,
    strippedScriptCount,
    scriptsDisabled: true,
  };
}
