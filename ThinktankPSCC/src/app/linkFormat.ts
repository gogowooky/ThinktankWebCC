/**
 * ThinktankPSCC: Canonical `links` Think file format and Link reference tag utilities.
 * Ported from canonical `src/utils/linkFormat.ts` and `shared/linkTarget.ts`
 * (`docs/261030/linkファイル仕様.md`).
 *
 * Supported Link reference tags (only when value is a ThinkID):
 *   [gmail:ID], [gdrive:ID], [gphoto:ID], [gnb:ID], [file:ID], [dir:ID], [link:ID]
 */

export type LinkTagName = 'gmail' | 'gdrive' | 'gphoto' | 'gnb' | 'file' | 'dir' | 'link';

export const LINK_TAG_NAMES: readonly LinkTagName[] = [
  'gmail',
  'gdrive',
  'gphoto',
  'gnb',
  'file',
  'dir',
  'link',
];

export type LinkKind = Exclude<LinkTagName, 'file' | 'dir'> | 'path';

const HOST_TAGS: readonly { readonly tag: LinkKind; readonly hosts: readonly string[] }[] = [
  { tag: 'gmail', hosts: ['mail.google.com'] },
  { tag: 'gdrive', hosts: ['drive.google.com', 'docs.google.com'] },
  { tag: 'gphoto', hosts: ['photos.google.com', 'photos.app.goo.gl'] },
  { tag: 'gnb', hosts: ['notebook.google.com', 'notebooklm.google.com'] },
];

const WINDOWS_DRIVE_RE = /^[a-zA-Z]:[\\/]/;
const UNC_RE = /^\\\\[^\\]+\\[^\\]+/;
const URL_SCHEME_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;
const SECTION_HEADING_RE = /^#\s+(Caption|Link|Affiliation|Abstract)\s*$/i;
const LEGACY_ITEM_RE = /^\[([^\]]+)\]\(([^)]+)\)$/;
const LINK_THINK_ID_RE = /^\d{4}-\d{2}-\d{2}-\d{6}(?:-\d+)?$/;

export const UNKNOWN_PC_NAME = 'unknown';
export const LINK_TITLE_RULE = '='.repeat(30);

const CAPTIONED_TAGS: readonly LinkTagName[] = ['gmail', 'gdrive', 'link', 'file', 'dir'];

const GOOGLE_TITLE_SUFFIX_RE =
  /\s+[-–]\s+Google\s*(?:ドライブ|Drive|ドキュメント|Docs|スプレッドシート|Sheets|スライド|Slides|フォーム|Forms|フォト|Photos)\s*$/i;
const GMAIL_TITLE_SUFFIX_RE = /(?:\s+[-–]\s+[^\s@]+@[^\s@]+)?\s+[-–]\s+Gmail\s*$/i;

const NUMERIC_DATE_RE = /(\d{4})\s*[/年.-]\s*(\d{1,2})\s*[/月.-]\s*(\d{1,2})/;
const ENGLISH_DATE_RE = /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.? (\d{1,2}),? (\d{4})/i;
const DAY_FIRST_DATE_RE = /\b(\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?,? (\d{4})/i;
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

export function isLocalPathTarget(target: string): boolean {
  const s = target.trim();
  if (!s) return false;
  if (WINDOWS_DRIVE_RE.test(s) || s.startsWith('\\\\') || s.startsWith('/')) return true;
  if (/^file:/i.test(s)) return true;
  return !URL_SCHEME_RE.test(s);
}

export function unquoteLinkValue(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return trimmed.slice(1, -1).replace(/""/g, '"');
  }
  return trimmed;
}

export function fileUriToPath(target: string): string {
  const trimmed = unquoteLinkValue(target);
  if (!/^file:\/\//i.test(trimmed)) return trimmed;
  try {
    return decodeURIComponent(new URL(trimmed).pathname)
      .replace(/^\/([a-zA-Z]:)/, '$1')
      .replace(/\//g, '\\');
  } catch {
    return trimmed;
  }
}

export function linkTargetKey(target: string): string {
  const s = target.trim();
  if (!isLocalPathTarget(s)) return s;
  const unquoted = unquoteLinkValue(s);
  if (WINDOWS_DRIVE_RE.test(unquoted) || unquoted.startsWith('\\\\')) {
    return unquoted.replace(/\//g, '\\').replace(/(?<!^[a-zA-Z]:)\\+$/, '').toLowerCase();
  }
  return unquoted.length > 1 ? unquoted.replace(/\/+$/, '') : unquoted;
}

export function linkTargetOfLinkContent(content: string): string {
  const lines = String(content ?? '').split(/\r?\n/).slice(1);
  let inLink = false;
  for (const line of lines) {
    const heading = line.trim().match(SECTION_HEADING_RE);
    if (heading) {
      inLink = heading[1].toLowerCase() === 'link';
      continue;
    }
    if (inLink && line.trim()) return unquoteLinkValue(line);
  }
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('* ')) continue;
    const body = trimmed.slice(2).trim();
    const match = body.match(LEGACY_ITEM_RE);
    const url = (match ? match[2] : body).trim();
    if (url) return url;
  }
  return '';
}

function parseUrl(target: string): URL | null {
  try {
    return new URL(target.trim());
  } catch {
    return null;
  }
}

export function linkKindOf(target: string): LinkKind {
  if (isLocalPathTarget(target)) return 'path';
  const url = parseUrl(target);
  if (!url || url.protocol !== 'https:') return 'link';
  const host = url.hostname.toLowerCase();
  return HOST_TAGS.find((h) => h.hosts.includes(host))?.tag ?? 'link';
}

export function parentFolderOf(target: string): string {
  let s = fileUriToPath(target);
  if (!WINDOWS_DRIVE_RE.test(s) && !s.startsWith('\\\\') && !s.startsWith('/')) return '';
  const driveRoot = /^[a-zA-Z]:[\\/]$/.test(s);
  const unixRoot = s === '/';
  if (!driveRoot && !unixRoot) s = s.replace(/[\\/]+$/, '');
  const lastSeparator = Math.max(s.lastIndexOf('\\'), s.lastIndexOf('/'));
  if (lastSeparator < 0) return '';
  if (/^[a-zA-Z]:/.test(s) && lastSeparator === 2) return s.slice(0, 3);
  if (lastSeparator === 0) return '/';
  return s.slice(0, lastSeparator);
}

export function linkAffiliationOf(target: string, pcName: string): string {
  if (isLocalPathTarget(target)) {
    return `(${pcName || UNKNOWN_PC_NAME})${parentFolderOf(target)}`;
  }
  return parseUrl(target)?.host ?? '';
}

export function baseNameOf(target: string): string {
  const s = unquoteLinkValue(target).replace(/[\\/]+$/, '');
  return s.split(/[\\/]/).filter(Boolean).pop() ?? s;
}

export function inferUrlTitle(url: string): string {
  try {
    const u = new URL(url.trim());
    const last = u.pathname.split('/').filter(Boolean).pop();
    return last ? decodeURIComponent(last) : u.hostname;
  } catch {
    return url.trim();
  }
}

export function photoDateOf(text: string): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const valid = (y: string, m: number, d: number) =>
    m >= 1 && m <= 12 && d >= 1 && d <= 31 ? `${y}-${pad(m)}-${pad(d)}` : '';
  const numeric = text.match(NUMERIC_DATE_RE);
  if (numeric) return valid(numeric[1], Number(numeric[2]), Number(numeric[3]));
  const english = text.match(ENGLISH_DATE_RE);
  if (english) return valid(english[3], MONTHS.indexOf(english[1].toLowerCase()) + 1, Number(english[2]));
  const dayFirst = text.match(DAY_FIRST_DATE_RE);
  if (dayFirst) return valid(dayFirst[3], MONTHS.indexOf(dayFirst[2].toLowerCase()) + 1, Number(dayFirst[1]));
  return '';
}

export interface LinkFile {
  readonly title: string;
  readonly caption: string;
  readonly link: string;
  readonly affiliation: string;
  readonly abstract: string;
}

export interface LinkSource {
  readonly target: string;
  readonly title: string;
  readonly pageTitle?: string;
  readonly isDirectory?: boolean;
}

function cleanPageTitle(tag: LinkKind, pageTitle: string | undefined, target: string): string {
  let s = (pageTitle ?? '').replace(/\s+/g, ' ').trim();
  if (!s || s === target.trim()) return '';
  if (tag === 'gmail') s = s.replace(GMAIL_TITLE_SUFFIX_RE, '').trim();
  else s = s.replace(GOOGLE_TITLE_SUFFIX_RE, '').trim();
  return s;
}

function photoTitleOf(source: LinkSource): string {
  const date = photoDateOf(source.pageTitle ?? '') || photoDateOf(source.title);
  if (!date) return '';
  const [y, m, d] = date.split('-');
  return `${y}年${m}月${d}日撮影`;
}

export function linkCaptionOf(source: LinkSource, affiliation: string): string {
  const tag = linkKindOf(source.target);
  if (tag === 'path') {
    const isDirectory = source.isDirectory ?? /[\\/]$/.test(source.target.trim());
    return `${isDirectory ? 'Folder' : 'File'}:${baseNameOf(source.target)}`;
  }
  const title = cleanPageTitle(tag, source.pageTitle, source.target);
  if (tag === 'gphoto') return photoTitleOf(source) || title || affiliation;
  return title || affiliation;
}

function quoteValue(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

export function serializeLinkFile(file: LinkFile): string {
  const isPath = isLocalPathTarget(file.link);
  const lines = [
    file.title,
    LINK_TITLE_RULE,
    '# Caption',
    ...(file.caption ? [file.caption] : []),
    '# Link',
    isPath ? quoteValue(file.link) : file.link,
    '# Affiliation',
    ...(file.affiliation ? [isPath ? quoteValue(file.affiliation) : file.affiliation] : []),
    '# Abstract',
    ...(file.abstract ? [file.abstract] : []),
  ];
  return lines.join('\n') + '\n';
}

export function createLinkFile(source: LinkSource, pcName: string): LinkFile {
  const cleanTarget = isLocalPathTarget(source.target)
    ? fileUriToPath(source.target)
    : source.target.trim();
  const normalizedSource: LinkSource = { ...source, target: cleanTarget };
  const affiliation = linkAffiliationOf(cleanTarget, pcName);
  const tag = linkKindOf(cleanTarget);
  const pageTitle = tag === 'path' ? '' : cleanPageTitle(tag, normalizedSource.pageTitle, cleanTarget);
  return {
    title:
      (tag === 'gphoto' ? photoTitleOf(normalizedSource) : '') ||
      pageTitle ||
      normalizedSource.title ||
      (tag === 'path' ? baseNameOf(cleanTarget) : inferUrlTitle(cleanTarget)),
    caption: linkCaptionOf(normalizedSource, affiliation),
    link: cleanTarget,
    affiliation,
    abstract: '',
  };
}

export function captionOfLinkFile(file: LinkFile): string {
  if (file.caption.trim()) return file.caption.trim();
  return linkCaptionOf({ target: file.link, title: file.title, pageTitle: file.title }, file.affiliation);
}

export function linkTagOfTarget(target: string, isDirectory?: boolean): LinkTagName {
  const kind = linkKindOf(target);
  if (kind !== 'path') return kind;
  return (isDirectory ?? /[\\/]$/.test(target.trim())) ? 'dir' : 'file';
}

export function linkTagOfFile(file: LinkFile): LinkTagName {
  const caption = file.caption.trim();
  return linkTagOfTarget(file.link, caption ? /^Folder:/i.test(caption) : undefined);
}

export function formatLinkTag(tag: LinkTagName, thinkId: string): string {
  return `[${tag}:${thinkId}]`;
}

/**
 * Format canonical Link reference tag with trailing Caption.
 * `gmail` / `gdrive` / `link` / `file` / `dir` include ` <caption>` (`File:` / `Folder:` stripped for file/dir).
 * `gphoto` / `gnb` emit bare `[tag:ID]`.
 */
export function formatLinkTagWithCaption(tag: LinkTagName, thinkId: string, caption: string): string {
  const base = formatLinkTag(tag, thinkId);
  let text = caption.replace(/\s+/g, ' ').trim();
  if (tag === 'file' || tag === 'dir') {
    text = text.replace(/^(?:File|Folder)\s*:\s*/i, '');
  }
  return CAPTIONED_TAGS.includes(tag) && text ? `${base} ${text}` : base;
}

/**
 * Parse a `links` Think body (`# Caption` / `# Link` / `# Affiliation` / `# Abstract`,
 * with read-only fallback for legacy `* [title](url)` list format).
 */
export function parseLinkFile(content: string): LinkFile | null {
  const lines = content.split(/\r?\n/);
  const title = lines[0] ?? '';
  const sections: Record<'Caption' | 'Link' | 'Affiliation' | 'Abstract', string[]> = {
    Caption: [],
    Link: [],
    Affiliation: [],
    Abstract: [],
  };
  let current: 'Caption' | 'Link' | 'Affiliation' | 'Abstract' | null = null;
  for (const line of lines.slice(1)) {
    const heading = line.trim().match(SECTION_HEADING_RE);
    if (heading) {
      const key = heading[1].toLowerCase();
      current =
        key === 'caption'
          ? 'Caption'
          : key === 'link'
            ? 'Link'
            : key === 'affiliation'
              ? 'Affiliation'
              : 'Abstract';
      continue;
    }
    if (current) sections[current].push(line);
  }
  const link = linkTargetOfLinkContent(content);
  if (!link) return null;
  if (!sections.Link.some((l) => l.trim())) {
    return { title, caption: '', link, affiliation: '', abstract: '' };
  }
  return {
    title,
    caption: sections.Caption.map((l) => l.trim()).filter(Boolean).join(' '),
    link,
    affiliation: unquoteLinkValue(sections.Affiliation.join('\n')),
    abstract: sections.Abstract.join('\n').trim(),
  };
}

/**
 * Parse `[gmail:ID]` / `[gdrive:ID]` / `[gphoto:ID]` / `[gnb:ID]` / `[file:ID]` / `[dir:ID]` / `[link:ID]`.
 * Only matches when the value is a ThinkID; non-ID values like `[GMail:keyword]` return null.
 */
export function parseLinkTag(text: string): { readonly tag: LinkTagName; readonly thinkId: string } | null {
  const match = text.trim().match(/^\[([A-Za-z]+):\s*([^\]]*?)\s*\]$/);
  if (!match) return null;
  const name = match[1].toLowerCase();
  const tag = LINK_TAG_NAMES.find((t) => t === name);
  if (!tag || !LINK_THINK_ID_RE.test(match[2])) return null;
  return { tag, thinkId: match[2] };
}

export function pathRootOf(path: string): string {
  const s = path.trim();
  if (WINDOWS_DRIVE_RE.test(s)) return s.slice(0, 2).toUpperCase();
  const unc = s.match(UNC_RE);
  if (unc) return unc[0];
  if (s.startsWith('/')) {
    const first = s.split('/').find(Boolean);
    return first ? `/${first}` : '/';
  }
  return '';
}
