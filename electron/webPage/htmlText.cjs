'use strict';

/**
 * electron/webPage/htmlText.cjs
 * Web ページの HTML を、AI が読むための文字だけにする。前に取った本文との違い（増えた行・消えた行）も出す。
 * 依存ライブラリを増やさないため、DOM は組み立てず正規表現で削る。崩れた HTML でも止まらないことを優先する。
 */

const DROP_BLOCK_RE = /<(script|style|noscript|template|svg|head|iframe|object|canvas|math)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;
const COMMENT_RE = /<!--[\s\S]*?-->/g;
const CDATA_RE = /<!\[CDATA\[([\s\S]*?)\]\]>/g;
const BLOCK_TAGS = [
  'address', 'article', 'aside', 'blockquote', 'dd', 'details', 'div', 'dl', 'dt', 'fieldset', 'figcaption',
  'figure', 'footer', 'form', 'header', 'hr', 'main', 'nav', 'ol', 'p', 'pre', 'section', 'summary', 'table',
  'tbody', 'thead', 'tfoot', 'tr', 'ul', 'caption',
  // RSS・Atom は1件ずつ行を分ける
  'item', 'entry', 'title', 'description', 'summary', 'pubdate', 'updated', 'published',
];
const BLOCK_RE = new RegExp(`<\\/?(?:${BLOCK_TAGS.join('|')})\\b[^>]*>`, 'gi');

const NAMED_ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ensp: ' ', emsp: ' ', thinsp: ' ',
  copy: '©', reg: '®', trade: '™', hellip: '…', mdash: '—', ndash: '–', middot: '·', bull: '•',
  laquo: '«', raquo: '»', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', yen: '¥', times: '×', divide: '÷',
};

function decodeEntities(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (whole, name) => {
    if (name[0] === '#') {
      const code = name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return whole;
      try {
        return String.fromCodePoint(code);
      } catch {
        return whole;
      }
    }
    const hit = NAMED_ENTITIES[name.toLowerCase()];
    return hit === undefined ? whole : hit;
  });
}

function attrOf(tag, name) {
  const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'));
  return m ? decodeEntities(m[1] ?? m[2] ?? m[3] ?? '') : '';
}

/** 相対 URL を絶対にする。http(s) でなければ空 */
function absoluteHttpUrl(href, baseUrl) {
  const raw = String(href || '').trim();
  if (!raw || raw.startsWith('#')) return '';
  try {
    const u = new URL(raw, baseUrl || undefined);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : '';
  } catch {
    return '';
  }
}

function stripTags(html) {
  return html.replace(/<[^>]*>/g, '');
}

function cleanInline(text) {
  return decodeEntities(stripTags(text)).replace(/\s+/g, ' ').trim();
}

/** HTML の <title>。無ければ空 */
function htmlTitle(html) {
  const m = String(html || '').match(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i);
  return m ? cleanInline(m[1]) : '';
}

/**
 * HTML を文字にする。見出しは「#」、箇条は「- 」、リンクは [文字](URL) にして、行の区切りを保つ。
 * @param {{ html: string, baseUrl?: string }} params
 * @returns {{ title: string, text: string }}
 */
function htmlToText({ html, baseUrl }) {
  const source = String(html || '');
  const title = htmlTitle(source);
  let s = source.replace(COMMENT_RE, '').replace(CDATA_RE, '$1').replace(DROP_BLOCK_RE, '');

  s = s.replace(/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi, (_whole, attrs, inner) => {
    const label = cleanInline(inner);
    if (!label) return ' ';
    const url = absoluteHttpUrl(attrOf(`<a ${attrs}>`, 'href'), baseUrl);
    return url ? ` [${label}](${url}) ` : ` ${label} `;
  });
  s = s.replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1\s*>/gi, (_whole, level, inner) => {
    const label = decodeEntities(stripTags(inner)).replace(/\s+/g, ' ').trim();
    return label ? `\n${'#'.repeat(Number(level))} ${label}\n` : '\n';
  });
  s = s
    .replace(/<li\b[^>]*>/gi, '\n- ')
    .replace(/<\/li\s*>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?(?:td|th)\b[^>]*>/gi, ' ')
    .replace(BLOCK_RE, '\n');
  s = decodeEntities(stripTags(s));

  const lines = [];
  for (const raw of s.split(/\r?\n/)) {
    const line = raw.replace(/[\t\f\v  　]+/g, ' ').trim();
    if (!line || line === '-') continue;
    lines.push(line);
  }
  return { title, text: lines.join('\n') };
}

/**
 * 前の本文と今の本文の、増えた行と消えた行。行の並びの入れ替わりは違いとみなさない
 * （更新の見分けでは「新しく出た項目」を知りたいので、行ごとの出現回数で比べる）。
 * @returns {{ added: string[], removed: string[] }}
 */
function diffLines(previousText, nextText) {
  const countOf = (text) => {
    const counts = new Map();
    for (const raw of String(text || '').split(/\r?\n/)) {
      const line = raw.trim();
      if (line) counts.set(line, (counts.get(line) || 0) + 1);
    }
    return counts;
  };
  const before = countOf(previousText);
  const after = countOf(nextText);
  const pick = (lines, base, other) => {
    const out = [];
    const seen = new Map();
    for (const raw of String(lines || '').split(/\r?\n/)) {
      const line = raw.trim();
      if (!line) continue;
      const n = (seen.get(line) || 0) + 1;
      seen.set(line, n);
      if (n > (other.get(line) || 0) && n <= (base.get(line) || 0)) out.push(line);
    }
    return out;
  };
  return {
    added: pick(nextText, after, before),
    removed: pick(previousText, before, after),
  };
}

module.exports = {
  htmlToText,
  htmlTitle,
  decodeEntities,
  diffLines,
};
