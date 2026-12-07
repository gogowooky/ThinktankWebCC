import { describe, expect, it } from 'vitest';
import { linkTargetKey, linkTargetOfLinkContent } from './linkTarget';

describe('linkTargetOfLinkContent', () => {
  it('# Link の最初の空でない行を読み、引用符は外す', () => {
    expect(linkTargetOfLinkContent('資料\n=\n# Caption\n資料\n# Link\n\nhttps://example.com/a\n# Affiliation\nexample.com')).toBe('https://example.com/a');
    expect(linkTargetOfLinkContent('plan\n=\n# link\n"C:\\My Docs\\plan.md"\n# Abstract')).toBe('C:\\My Docs\\plan.md');
  });

  it('見出しの大文字小文字と CRLF を問わず、他の見出しの中身は読まない', () => {
    expect(linkTargetOfLinkContent('t\r\n=\r\n# Caption\r\nhttps://caption.example\r\n# LINK\r\nhttps://example.com/b\r\n')).toBe('https://example.com/b');
  });

  it('# Link が無い旧書式は先頭の箇条書きのリンク', () => {
    expect(linkTargetOfLinkContent('リンク集\n* [A](https://a.example)\n* [B](https://b.example)')).toBe('https://a.example');
  });

  it('リンク先が読めなければ空文字（1行目のタイトルはリンク先として読まない）', () => {
    expect(linkTargetOfLinkContent('https://title.example')).toBe('');
    expect(linkTargetOfLinkContent('t\n=\n# Link\n\n# Affiliation\nx')).toBe('');
  });
});

describe('linkTargetKey', () => {
  it('URL は前後の空白だけを除いた完全一致、Windows のパスは区切り・大文字小文字・末尾の区切りを問わない', () => {
    expect(linkTargetKey(' https://example.com/a ')).toBe('https://example.com/a');
    expect(linkTargetKey('https://example.com/A')).not.toBe(linkTargetKey('https://example.com/a'));
    expect(linkTargetKey('"C:\\Docs\\Plan.md"')).toBe(linkTargetKey('c:/docs/plan.md'));
    expect(linkTargetKey('C:\\Docs\\')).toBe(linkTargetKey('c:\\docs'));
  });
});
