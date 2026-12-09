import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { htmlToText, diffLines } = require('./htmlText.cjs');
const { fetchWebPage, detectCharset } = require('./pageFetch.cjs');

function htmlResponse(body: string | Uint8Array, init: { status?: number; contentType?: string; url?: string } = {}) {
  const res = new Response(body, {
    status: init.status ?? 200,
    headers: { 'content-type': init.contentType ?? 'text/html; charset=utf-8' },
  });
  if (init.url) Object.defineProperty(res, 'url', { value: init.url });
  return res;
}

describe('htmlToText', () => {
  it('本文の文字だけにし、見出し・箇条・リンクの形を残す', () => {
    const html = `<!doctype html><html><head><title>お知らせ &amp; 更新</title><style>p{color:red}</style>
      <script>var secret = 1;</script></head><body>
      <nav><a href="/">ホーム</a></nav>
      <h2>新着<!-- 隠し --></h2>
      <ul><li><a href="/news/1">第1回&nbsp;説明会</a></li><li>第2回 <b>準備中</b></li></ul>
      <p>連絡先:<br>info@example.com</p>
      <a href="javascript:void(0)">押す</a>
      </body></html>`;
    const { title, text } = htmlToText({ html, baseUrl: 'https://example.com/top/' });
    expect(title).toBe('お知らせ & 更新');
    expect(text.split('\n')).toEqual([
      '[ホーム](https://example.com/)',
      '## 新着',
      '- [第1回 説明会](https://example.com/news/1)',
      '- 第2回 準備中',
      '連絡先:',
      'info@example.com',
      '押す',
    ]);
    expect(text).not.toContain('secret');
    expect(text).not.toContain('color');
  });

  it('RSS は項目ごとに行を分ける', () => {
    const xml = `<?xml version="1.0"?><rss><channel><item><title>記事A</title><pubDate>Mon, 07 Dec 2026</pubDate></item>
      <item><title><![CDATA[記事B]]></title></item></channel></rss>`;
    expect(htmlToText({ html: xml }).text.split('\n')).toEqual(['記事A', 'Mon, 07 Dec 2026', '記事B']);
  });
});

describe('diffLines', () => {
  it('増えた行と消えた行を出し、並びの入れ替えは違いとみなさない', () => {
    const before = ['見出し', '記事1', '記事2', '記事2'].join('\n');
    const after = ['見出し', '記事3', '記事2', '記事1'].join('\n');
    expect(diffLines(before, after)).toEqual({ added: ['記事3'], removed: ['記事2'] });
    expect(diffLines('a\nb', 'b\na')).toEqual({ added: [], removed: [] });
  });
});

describe('fetchWebPage', () => {
  it('Shift_JIS のページを文字コードを読んで本文にする', async () => {
    const sjis = Uint8Array.from([0x82, 0xa0, 0x82, 0xa2]); // 「あい」
    const html = new Uint8Array([
      ...Buffer.from('<html><head><meta charset="Shift_JIS"></head><body><p>'),
      ...sjis,
      ...Buffer.from('</p></body></html>'),
    ]);
    expect(detectCharset('text/html', html)).toBe('Shift_JIS');
    const page = await fetchWebPage({
      url: 'https://example.jp/',
      fetchImpl: async () => htmlResponse(html, { contentType: 'text/html' }),
    });
    expect(page.text).toBe('あい');
  });

  it('http(s) 以外・失敗・文字でない種類は読まない', async () => {
    const ok = async () => htmlResponse('<p>x</p>');
    await expect(fetchWebPage({ url: 'file:///etc/passwd', fetchImpl: ok })).rejects.toMatchObject({ code: 'INVALID_ARGUMENT' });
    await expect(fetchWebPage({ url: 'https://example.com/', fetchImpl: async () => htmlResponse('x', { status: 404 }) }))
      .rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(fetchWebPage({ url: 'https://example.com/a.pdf', fetchImpl: async () => htmlResponse('x', { contentType: 'application/pdf' }) }))
      .rejects.toThrow('文字で読める種類のページではありません');
  });

  it('上限を超えた本文は打ち切る', async () => {
    const page = await fetchWebPage({
      url: 'https://example.com/',
      maxBytes: 10,
      fetchImpl: async () => new Response(new ReadableStream({
        start(c) { c.enqueue(new TextEncoder().encode('0123456789abcdef')); c.close(); },
      }), { headers: { 'content-type': 'text/plain' } }),
    });
    expect(page.text).toBe('0123456789');
    expect(page.bytesTruncated).toBe(true);
  });

  it('時間切れはタイムアウトとして返す', async () => {
    const hang = (_url: string, init: { signal: AbortSignal }) => new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
    });
    await expect(fetchWebPage({ url: 'https://example.com/', fetchImpl: hang, timeoutMs: 20 })).rejects.toThrow('タイムアウト');
  });
});
