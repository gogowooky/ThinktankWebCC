import { afterEach, describe, expect, it } from 'vitest';
import { parseAiTag, resolveAiTag } from './aiTag';
import { applyDictionaryOverride, resetDictionaryOverride } from './defaultDictionary';

const UUID = '0123abcd-4567-89ef-0123-456789abcdef';

afterEach(() => { resetDictionaryOverride(); });

describe('parseAiTag', () => {
  it('タグ名の大文字小文字を問わず、gpt は chatgpt の別名', () => {
    expect(parseAiTag('[Gemini:abc]')).toEqual({ service: 'gemini', value: 'abc' });
    expect(parseAiTag('[CLAUDE: 設計 ]')).toEqual({ service: 'claude', value: '設計' });
    expect(parseAiTag('[gpt:>]')).toEqual({ service: 'chatgpt', value: '>' });
    expect(parseAiTag('[gnb:AS:公開情報]')).toEqual({ service: 'gnb', value: 'AS:公開情報' });
  });

  it('[ai:...] は AI 名の新規会話、名前が無い・不明なら Gemini', () => {
    expect(parseAiTag('[ai:>]')).toEqual({ service: 'gemini', value: '>' });
    expect(parseAiTag('[ai:claude]')).toEqual({ service: 'claude', value: '>' });
    expect(parseAiTag('[ai]')).toEqual({ service: 'gemini', value: '>' });
  });

  it('AIタグでなければ null', () => {
    expect(parseAiTag('[think:abc]')).toBeNull();
    expect(parseAiTag('gemini:abc')).toBeNull();
  });
});

describe('resolveAiTag', () => {
  it('「>」は新規会話。Claude・ChatGPT は URL で質問を渡す', () => {
    expect(resolveAiTag({ service: 'claude', value: '>' }, 'こんにちは 世界')).toMatchObject({
      kind: 'query', url: `https://claude.ai/new?q=${encodeURIComponent('こんにちは 世界')}`, viaClipboard: false,
    });
    expect(resolveAiTag({ service: 'chatgpt', value: '>' }, 'a&b')).toMatchObject({ url: 'https://chatgpt.com/?q=a%26b' });
  });

  it('Gemini・GNB はトップを開き、質問はクリップボードで渡す', () => {
    expect(resolveAiTag({ service: 'gemini', value: '>' }, '質問')).toEqual({
      kind: 'query', service: 'gemini', url: 'https://gemini.google.com/app', query: '質問', viaClipboard: true,
    });
    expect(resolveAiTag({ service: 'gnb', value: '>' }, '質問')).toMatchObject({ url: 'https://notebook.google.com/', viaClipboard: true });
  });

  it('質問が無ければ新規会話画面だけ開き、クリップボードは使わない', () => {
    expect(resolveAiTag({ service: 'gemini', value: '>' })).toMatchObject({ kind: 'query', query: '', viaClipboard: false });
    expect(resolveAiTag({ service: 'claude', value: '' })).toMatchObject({ kind: 'query', url: 'https://claude.ai/new' });
  });

  it('「>」の後ろの語も質問の先頭に加える', () => {
    expect(resolveAiTag({ service: 'gemini', value: '>要約して' }, '本文')).toMatchObject({ query: '要約して 本文' });
  });

  it('名前は Dictionary の対応表から ID を引いてそのセッションを開く', () => {
    applyDictionaryOverride({
      ai_settings: {
        gemini: { sessionid: { 旅行計画: 'a1b2c3d4e5f60718' } },
        claude: { sessionid: { 設計相談: UUID } },
        chatgpt: { sessionid: { Recipe: UUID } },
        gnb: { notebookid: { 'AS:公開情報': UUID } },
      },
    });
    expect(resolveAiTag({ service: 'gemini', value: '旅行計画' })).toEqual({
      kind: 'session', service: 'gemini', url: 'https://gemini.google.com/app/a1b2c3d4e5f60718', id: 'a1b2c3d4e5f60718', from: 'name',
    });
    expect(resolveAiTag({ service: 'claude', value: '設計相談' })).toMatchObject({ url: `https://claude.ai/chat/${UUID}`, from: 'name' });
    expect(resolveAiTag({ service: 'chatgpt', value: 'recipe' })).toMatchObject({ url: `https://chatgpt.com/c/${UUID}`, from: 'name' });
    expect(resolveAiTag({ service: 'gnb', value: 'AS:公開情報' })).toMatchObject({ url: `https://notebook.google.com/notebook/${UUID}` });
  });

  it('ID の形式ならそのまま開く', () => {
    expect(resolveAiTag({ service: 'claude', value: UUID })).toMatchObject({ kind: 'session', url: `https://claude.ai/chat/${UUID}`, from: 'id' });
    expect(resolveAiTag({ service: 'gemini', value: 'A1B2C3D4E5F60718' })).toMatchObject({ kind: 'session', from: 'id' });
    expect(resolveAiTag({ service: 'gnb', value: UUID })).toMatchObject({ url: `https://notebook.google.com/notebook/${UUID}` });
  });

  it('URL は非対応でトップページ', () => {
    expect(resolveAiTag({ service: 'claude', value: `https://claude.ai/chat/${UUID}` })).toEqual({
      kind: 'top', service: 'claude', url: 'https://claude.ai/new', reason: 'url',
    });
    expect(resolveAiTag({ service: 'gnb', value: 'www.example.com' })).toMatchObject({ kind: 'top', reason: 'url' });
  });

  it('名前にも ID にも当たらなければトップページ', () => {
    expect(resolveAiTag({ service: 'gemini', value: '未登録' })).toMatchObject({ kind: 'top', url: 'https://gemini.google.com/app', reason: 'unknown' });
    expect(resolveAiTag({ service: 'chatgpt', value: 'abc' })).toMatchObject({ kind: 'top', url: 'https://chatgpt.com/' });
    expect(resolveAiTag({ service: 'gnb', value: '未登録' })).toMatchObject({ kind: 'top', url: 'https://notebook.google.com/' });
  });

  it('Dictionary の値が URL ならその名前は使わない', () => {
    applyDictionaryOverride({ ai_settings: { claude: { sessionid: { 誤登録: `https://claude.ai/chat/${UUID}` } } } });
    expect(resolveAiTag({ service: 'claude', value: '誤登録' })).toMatchObject({ kind: 'top', reason: 'unknown' });
  });
});
