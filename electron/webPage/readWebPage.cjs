'use strict';

/**
 * electron/webPage/readWebPage.cjs
 * MCP の道具 thinktank_web_read_page の本体。linkファイルのリンク先のページを取り、本文の文字を返す。
 *
 * - 読めるのは、人が作った linkファイルのリンク先だけ。AI が作った・書き換えた linkファイルは読まない。
 *   AI が URL を自由に選べると、Vault の内容を URL に載せて外へ送れてしまうため（AI CLI の隔離をゆるめない）。
 * - 取った本文は linkファイルごとに1つの「ページの写し」（memo）に保存し、前の写しとの違い（増えた行・消えた行）を返す。
 *   写しの保存はアプリが行う。AI に既存の Think の書き換えを許さない依頼（定刻の実行）でも、更新を見分けられる。
 */

const shared = require('../shared-dist/index.js');
const { fetchWebPage, parseHttpUrl } = require('./pageFetch.cjs');
const { diffLines } = require('./htmlText.cjs');

const DEFAULT_MAX_CHARS = 12_000;
const MAX_MAX_CHARS = 30_000;
/** 写しに残す本文の上限。DB の1件を大きくし過ぎない */
const PAGE_COPY_MAX_CHARS = 100_000;
const PAGE_COPY_TITLE_SUFFIX = '（ページの写し）';

// このアプリの起動中に AI（MCP）が作った・書き換えた linkファイル。依頼をまたいでも読ませない
const aiTouchedLinkIds = new Set();

function markAiTouchedLink(thinkid) {
  if (thinkid) aiTouchedLinkIds.add(String(thinkid));
}

function isAiTouchedLink(thinkid) {
  return aiTouchedLinkIds.has(String(thinkid));
}

function codedError(code, message) {
  const err = new Error(message);
  err.code = code;
  return err;
}

function clampChars(raw) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_MAX_CHARS;
  return Math.min(Math.floor(n), MAX_MAX_CHARS);
}

function truncateText(text, maxChars) {
  return text.length > maxChars ? { text: text.slice(0, maxChars), truncated: true } : { text, truncated: false };
}

/** 行の一覧を、合計の文字数が上限に収まるところまで */
function capLines(lines, maxChars) {
  const out = [];
  let total = 0;
  for (const line of lines) {
    if (total + line.length + 1 > maxChars) return { lines: out, truncated: true };
    out.push(line);
    total += line.length + 1;
  }
  return { lines: out, truncated: false };
}

function isLinksCategory(category) {
  return shared.normalizeCategory(String(category || '')) === 'links';
}

/** linkファイルの「ページの写し」。metadata.webPageOf でたどる */
function findPageCopyMeta(vaultEngine, linkId) {
  return vaultEngine.listMeta().find((m) =>
    !m.isDeleted && m.metadata && typeof m.metadata === 'object' && m.metadata.webPageOf === linkId) || null;
}

/**
 * @param {{
 *   vaultEngine: object,
 *   isThinkDirty?: (thinkid: string) => Promise<boolean> | boolean,
 *   onRecordMutated?: (event: object) => Promise<void> | void,
 *   generateId: (existingIds: Set<string>) => string,
 *   fetchImpl?: typeof fetch,
 *   now?: () => Date,
 * }} deps
 * @param {{ linkId: string, maxChars?: number }} params
 */
async function readWebPage(deps, params) {
  const { vaultEngine, isThinkDirty, onRecordMutated, generateId, fetchImpl } = deps;
  const now = deps.now || (() => new Date());
  const linkId = String(params.linkId || '').trim();
  const maxChars = clampChars(params.maxChars);

  const link = vaultEngine.getRecord(linkId);
  if (!link || link.meta.isDeleted) {
    throw codedError('NOT_FOUND', `linkファイルが見つかりません: ${linkId}`);
  }
  if (!isLinksCategory(link.meta.category)) {
    throw codedError('INVALID_ARGUMENT', `${linkId} は linkファイルではありません（種別: ${link.meta.category}）。読めるのは linkファイルのリンク先だけです。`);
  }
  if (isAiTouchedLink(linkId)) {
    throw codedError('PERMISSION_DENIED', `linkファイル ${linkId} は AI が作った・書き換えたものなので読めません。読めるのは人が作った linkファイルのリンク先だけです。`);
  }
  const target = shared.linkTargetOfLinkContent(`${link.meta.title}\n${link.body}`);
  if (!parseHttpUrl(target)) {
    throw codedError('INVALID_ARGUMENT', `linkファイル ${linkId} のリンク先が http(s) の URL ではありません: ${target || '（空）'}`);
  }

  const page = await fetchWebPage({ url: target, fetchImpl });
  const fetchedAt = now().toISOString();
  const fullText = page.text.slice(0, PAGE_COPY_MAX_CHARS);

  const copyMeta = findPageCopyMeta(vaultEngine, linkId);
  const copy = copyMeta ? vaultEngine.getRecord(copyMeta.thinkid) : null;
  const previousText = copy ? copy.body : null;
  const previousFetchedAt = copy && copy.support && typeof copy.support.fetchedAt === 'string'
    ? copy.support.fetchedAt
    : (copyMeta && copyMeta.metadata && typeof copyMeta.metadata.fetchedAt === 'string' ? copyMeta.metadata.fetchedAt : null);
  const diff = previousText === null ? { added: [], removed: [] } : diffLines(previousText, fullText);
  const changed = previousText === null || diff.added.length > 0 || diff.removed.length > 0;

  let pageCopyId = copy ? copy.meta.thinkid : null;
  let saved = false;
  let note;
  if (changed) {
    const dirty = pageCopyId && isThinkDirty ? await isThinkDirty(pageCopyId) : false;
    if (dirty) {
      note = `ページの写し ${pageCopyId} は画面で編集中のため、今回の本文を保存しませんでした。次に読むときも同じ違いが出ます。`;
    } else {
      const metadata = { webPageOf: linkId, webPageUrl: page.finalUrl, fetchedAt };
      if (copy) {
        vaultEngine.saveRecord({
          thinkid: pageCopyId,
          title: copy.meta.title,
          body: fullText,
          category: copy.meta.category,
          keywords: copy.meta.keywords,
          relatedIds: copy.meta.relatedIds,
          metadata: { ...(copy.support || {}), ...metadata },
        });
        if (onRecordMutated) await onRecordMutated({ action: 'update', thinkid: pageCopyId });
      } else {
        pageCopyId = generateId(new Set(vaultEngine.listMeta().map((m) => m.thinkid)));
        vaultEngine.saveRecord({
          thinkid: pageCopyId,
          title: `${(link.meta.title || page.title || target).replace(/[\r\n]+/g, ' ').trim()}${PAGE_COPY_TITLE_SUFFIX}`,
          body: fullText,
          category: 'memo',
          keywords: '',
          relatedIds: linkId,
          metadata,
        });
        if (onRecordMutated) await onRecordMutated({ action: 'create', thinkid: pageCopyId });
      }
      saved = true;
    }
  }

  const text = truncateText(page.text, maxChars);
  const added = capLines(diff.added, maxChars);
  const removed = capLines(diff.removed, Math.floor(maxChars / 2));
  return {
    ok: true,
    linkId,
    url: page.url,
    finalUrl: page.finalUrl,
    title: page.title,
    fetchedAt,
    pageCopyId,
    firstRead: previousText === null,
    changed,
    previousFetchedAt,
    added: added.lines,
    addedCount: diff.added.length,
    removed: removed.lines,
    removedCount: diff.removed.length,
    text: text.text,
    textTruncated: text.truncated || page.bytesTruncated,
    saved,
    ...(note ? { note } : {}),
  };
}

module.exports = {
  readWebPage,
  markAiTouchedLink,
  isAiTouchedLink,
  findPageCopyMeta,
  DEFAULT_MAX_CHARS,
  MAX_MAX_CHARS,
  PAGE_COPY_MAX_CHARS,
};
