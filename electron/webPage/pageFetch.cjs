'use strict';

/**
 * electron/webPage/pageFetch.cjs
 * Web ページを1枚取り、本文の文字にして返す。取るのは Electron（Chromium）の通信で、
 * PC のプロキシや証明書の設定に従う。JavaScript で後から描くページは、取った HTML にある分しか読めない。
 */

const { htmlToText } = require('./htmlText.cjs');

const DEFAULT_TIMEOUT_MS = 20_000;
const DEFAULT_MAX_BYTES = 3 * 1024 * 1024;

function codedError(code, message) {
  const err = new Error(message);
  err.code = code;
  return err;
}

/** http(s) の URL だけを受け付ける。それ以外（file: など）は読まない */
function parseHttpUrl(raw) {
  try {
    const u = new URL(String(raw || '').trim());
    return u.protocol === 'http:' || u.protocol === 'https:' ? u : null;
  } catch {
    return null;
  }
}

/** Electron の main プロセスなら Chromium の通信（net.fetch）、ほかの環境では Node の fetch */
function defaultFetchImpl() {
  try {
    const electron = require('electron');
    if (electron && typeof electron === 'object' && electron.net && typeof electron.net.fetch === 'function') {
      return electron.net.fetch.bind(electron.net);
    }
  } catch {
    // Electron の外（テスト・CLI）
  }
  return globalThis.fetch;
}

function mimeOf(contentType) {
  return String(contentType || '').split(';')[0].trim().toLowerCase();
}

/** 文字として読める種類か。種類が書かれていないものは HTML とみなす */
function isTextualMime(mime) {
  if (!mime) return true;
  return mime.startsWith('text/')
    || mime === 'application/xhtml+xml'
    || mime === 'application/xml'
    || mime.endsWith('+xml')
    || mime === 'application/json';
}

function isHtmlLike(mime, head) {
  if (mime === 'text/html' || mime === 'application/xhtml+xml') return true;
  if (mime.includes('xml')) return true;
  if (!mime) return /<(?:!doctype\s+html|html|body|head)\b/i.test(head);
  return false;
}

/** 文字コード: Content-Type → BOM → <meta charset> の順。分からなければ UTF-8 */
function detectCharset(contentType, bytes) {
  const fromHeader = String(contentType || '').match(/charset\s*=\s*["']?([\w.:-]+)/i);
  if (fromHeader) return fromHeader[1];
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return 'utf-8';
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) return 'utf-16le';
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) return 'utf-16be';
  const head = Buffer.from(bytes.subarray(0, 4096)).toString('latin1');
  const meta = head.match(/<meta[^>]+charset\s*=\s*["']?([\w.:-]+)/i)
    || head.match(/<\?xml[^>]+encoding\s*=\s*["']([\w.:-]+)/i);
  return meta ? meta[1] : 'utf-8';
}

function decodeBytes(bytes, charset) {
  try {
    return new TextDecoder(charset).decode(bytes);
  } catch {
    return new TextDecoder('utf-8').decode(bytes);
  }
}

/** 本文を上限まで読む。上限を超えたら打ち切る（巨大なページで PC のメモリを使い切らない） */
async function readBodyLimited(res, maxBytes) {
  const declared = Number(res.headers?.get?.('content-length'));
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw codedError('INVALID_ARGUMENT', `ページが大き過ぎます（${Math.round(declared / 1024)}KB。上限 ${Math.round(maxBytes / 1024)}KB）。`);
  }
  if (res.body && typeof res.body.getReader === 'function') {
    const reader = res.body.getReader();
    const chunks = [];
    let total = 0;
    let truncated = false;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = value instanceof Uint8Array ? value : new Uint8Array(value);
      if (total + chunk.length > maxBytes) {
        chunks.push(chunk.subarray(0, maxBytes - total));
        total = maxBytes;
        truncated = true;
        try { await reader.cancel(); } catch { /* 打ち切り済み */ }
        break;
      }
      chunks.push(chunk);
      total += chunk.length;
    }
    const out = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) { out.set(c, offset); offset += c.length; }
    return { bytes: out, truncated };
  }
  const buf = new Uint8Array(await res.arrayBuffer());
  return buf.length > maxBytes ? { bytes: buf.subarray(0, maxBytes), truncated: true } : { bytes: buf, truncated: false };
}

/**
 * @param {{ url: string, fetchImpl?: typeof fetch, timeoutMs?: number, maxBytes?: number }} params
 * @returns {Promise<{ url: string, finalUrl: string, status: number, contentType: string, title: string, text: string, bytesTruncated: boolean }>}
 */
async function fetchWebPage({ url, fetchImpl, timeoutMs = DEFAULT_TIMEOUT_MS, maxBytes = DEFAULT_MAX_BYTES }) {
  const target = parseHttpUrl(url);
  if (!target) {
    throw codedError('INVALID_ARGUMENT', `http(s) の URL ではないため読めません: ${String(url || '').slice(0, 200)}`);
  }
  const doFetch = fetchImpl || defaultFetchImpl();
  if (typeof doFetch !== 'function') {
    throw codedError('INTERNAL_ERROR', 'この実行環境では Web のページを取れません（fetch がありません）。');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let res;
    try {
      res = await doFetch(target.href, {
        method: 'GET',
        redirect: 'follow',
        signal: controller.signal,
        headers: {
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8,*/*;q=0.5',
          'Accept-Language': 'ja,en;q=0.8',
        },
      });
    } catch (err) {
      if (err && err.name === 'AbortError') throw err;
      throw codedError('INTERNAL_ERROR', `ページを取れませんでした: ${err && err.message ? err.message : err}`);
    }
    const finalUrl = typeof res.url === 'string' && res.url ? res.url : target.href;
    if (!parseHttpUrl(finalUrl)) {
      throw codedError('INVALID_ARGUMENT', `転送先が http(s) ではないため読めません: ${finalUrl.slice(0, 200)}`);
    }
    if (!res.ok) {
      throw codedError(res.status === 404 || res.status === 410 ? 'NOT_FOUND' : 'INTERNAL_ERROR',
        `ページを取れませんでした（HTTP ${res.status}）: ${finalUrl}`);
    }
    const contentType = res.headers?.get?.('content-type') || '';
    const mime = mimeOf(contentType);
    if (!isTextualMime(mime)) {
      throw codedError('INVALID_ARGUMENT', `文字で読める種類のページではありません（${mime}）: ${finalUrl}`);
    }
    const { bytes, truncated } = await readBodyLimited(res, maxBytes);
    const raw = decodeBytes(bytes, detectCharset(contentType, bytes));
    const { title, text } = isHtmlLike(mime, raw.slice(0, 2048))
      ? htmlToText({ html: raw, baseUrl: finalUrl })
      : { title: '', text: raw.replace(/\r\n?/g, '\n').trim() };
    return { url: target.href, finalUrl, status: res.status, contentType, title, text, bytesTruncated: truncated };
  } catch (err) {
    if (err && err.name === 'AbortError') {
      throw codedError('INTERNAL_ERROR', `ページの取得がタイムアウトしました（${Math.round(timeoutMs / 1000)}秒）: ${target.href}`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

module.exports = {
  fetchWebPage,
  parseHttpUrl,
  detectCharset,
  DEFAULT_TIMEOUT_MS,
  DEFAULT_MAX_BYTES,
};
