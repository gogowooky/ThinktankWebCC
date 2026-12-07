/**
 * shared/linkTarget.ts
 * linkファイル（links 種別Think）のリンク先（# Link の値）を読み、同じリンク先かを比べる。
 * 画面（src/utils/linkFormat.ts・TTVault）と Electron の MCP ホスト（electron/mcpBridge.cjs）の両方で使い、
 * 「同じ # Link の linkファイルは作らず既存を使う」判定を揃える。書式は docs/261030/linkファイル仕様.md。
 */

const WINDOWS_DRIVE_RE = /^[a-zA-Z]:[\\/]/;
const URL_SCHEME_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;
const SECTION_HEADING_RE = /^#\s+(Caption|Link|Affiliation|Abstract)\s*$/i;
const LEGACY_ITEM_RE = /^\[([^\]]+)\]\(([^)]+)\)$/;

/** ローカルのファイルパスか。ブラウザ版のファイルD&Dではファイル名しか取れないため、スキーム無しも含める。 */
export function isLocalPathTarget(target: string): boolean {
  const s = target.trim();
  if (!s) return false;
  if (WINDOWS_DRIVE_RE.test(s) || s.startsWith('\\\\') || s.startsWith('/')) return true;
  if (/^file:/i.test(s)) return true;
  return !URL_SCHEME_RE.test(s);
}

/** linkファイルの値の引用符（"…"、中の " は "" ）を外す */
export function unquoteLinkValue(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return trimmed.slice(1, -1).replace(/""/g, '"');
  }
  return trimmed;
}

/**
 * 同じリンク先かを比べるためのキー。URL は前後の空白を除いた完全一致、
 * Windowsのパスは区切り・大文字小文字・末尾の区切りを問わない
 */
export function linkTargetKey(target: string): string {
  const s = target.trim();
  if (!isLocalPathTarget(s)) return s;
  const unquoted = s.length >= 2 && s.startsWith('"') && s.endsWith('"') ? s.slice(1, -1) : s;
  if (WINDOWS_DRIVE_RE.test(unquoted) || unquoted.startsWith('\\\\')) {
    return unquoted.replace(/\//g, '\\').replace(/(?<!^[a-zA-Z]:)\\+$/, '').toLowerCase();
  }
  return unquoted.length > 1 ? unquoted.replace(/\/+$/, '') : unquoted;
}

/**
 * linkファイル本文（1行目がタイトル）のリンク先。# Link の最初の空でない行（引用符は外す）。
 * # Link が無い旧書式（「* [タイトル](URL)」の箇条書き）は先頭のリンク。読めなければ空文字。
 */
export function linkTargetOfLinkContent(content: string): string {
  const lines = String(content ?? '').split(/\r?\n/).slice(1);
  let inLink = false;
  for (const line of lines) {
    const heading = line.trim().match(SECTION_HEADING_RE);
    if (heading) { inLink = heading[1].toLowerCase() === 'link'; continue; }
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
