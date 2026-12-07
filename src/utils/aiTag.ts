/**
 * aiTag.ts
 * AIタグ（[gemini:xxx] [claude:xxx] [chatgpt:xxx] [gnb:xxx] と [ai:...]）の解析と、開く URL の決定。
 * 動作は docs/261207/AIセッションタグ仕様.md。
 *
 *   値が「>」または空   … 新規会話。タグの後ろの文章を質問として渡す（Gemini・GNB はクリップボード経由）
 *   値が名前            … Dictionary の対応表（名前: ID）で ID を引いてそのセッション／Notebook を開く
 *   値が ID の形式      … そのセッション／Notebook を開く
 *   値が URL・それ以外  … トップページを開く（URL は非対応）
 *
 * 値が ThinkID の [gnb:ID] は linkファイルの参照タグなので、ここに来る前に Link として扱われる。
 */
import { lookupDictionary } from './defaultDictionary';

export type AiTagService = 'gemini' | 'claude' | 'chatgpt' | 'gnb';

/** タグ名 → サービス。gpt は chatgpt の別名 */
const TAG_SERVICES: Readonly<Record<string, AiTagService>> = {
  gemini: 'gemini', claude: 'claude', chatgpt: 'chatgpt', gpt: 'chatgpt', gnb: 'gnb',
};

/** 名前 → ID を引く Dictionary のキー */
export const AI_TAG_DICTIONARY_KEYS: Readonly<Record<AiTagService, string>> = {
  gemini: 'ai_settings.gemini.sessionid',
  claude: 'ai_settings.claude.sessionid',
  chatgpt: 'ai_settings.chatgpt.sessionid',
  gnb: 'ai_settings.gnb.notebookid',
};

export const AI_TAG_LABELS: Readonly<Record<AiTagService, string>> = {
  gemini: 'Gemini', claude: 'Claude', chatgpt: 'ChatGPT', gnb: 'GNB',
};

const TOP_URLS: Readonly<Record<AiTagService, string>> = {
  gemini: 'https://gemini.google.com/app',
  claude: 'https://claude.ai/new',
  chatgpt: 'https://chatgpt.com/',
  gnb: 'https://notebook.google.com/',
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** そのサービスの ID とみなす形式。Gemini の会話 ID は16進の英数字列、他は UUID */
const ID_PATTERNS: Readonly<Record<AiTagService, RegExp>> = {
  gemini: /^[0-9a-f]{12,32}$/i,
  claude: UUID_RE,
  chatgpt: UUID_RE,
  gnb: UUID_RE,
};

/** URL として扱わない値（スキーム付き、www. 始まり）。タグの値に URL は使えない */
const URL_LIKE_RE = /^(?:[a-z][a-z0-9+.-]*:\/\/|www\.)/i;

/** GNB（Gemini Notebook）の Notebook のページ。ID が無ければトップ */
export function geminiNotebookUrl(notebookId: string): string {
  const id = notebookId.trim();
  return id ? `https://notebook.google.com/notebook/${encodeURIComponent(id)}` : TOP_URLS.gnb;
}

function sessionUrl(service: AiTagService, id: string): string {
  const seg = encodeURIComponent(id);
  switch (service) {
    case 'gemini': return `https://gemini.google.com/app/${seg}`;
    case 'claude': return `https://claude.ai/chat/${seg}`;
    case 'chatgpt': return `https://chatgpt.com/c/${seg}`;
    case 'gnb': return geminiNotebookUrl(id);
  }
}

export interface AiTag {
  service: AiTagService;
  /** タグの「:」より後ろ（前後の空白を除く）。[ai:...] は「>」 */
  value: string;
}

/**
 * AIタグなら、サービスと値を返す。AIタグでなければ null。
 * [ai] [ai:>] は Gemini、[ai:claude] のように AI 名を書いたものはその AI の新規会話。
 */
export function parseAiTag(text: string): AiTag | null {
  const t = text.trim();
  if (!t.startsWith('[') || !t.endsWith(']')) return null;
  const inner = t.slice(1, -1);
  const colon = inner.indexOf(':');
  const name = (colon >= 0 ? inner.slice(0, colon) : inner).trim().toLowerCase();
  const value = colon >= 0 ? inner.slice(colon + 1).trim() : '';
  if (name === 'ai') {
    return { service: TAG_SERVICES[value.toLowerCase()] ?? 'gemini', value: '>' };
  }
  const service = TAG_SERVICES[name];
  return service ? { service, value } : null;
}

export type AiTagTarget =
  /** 新規会話。query は渡す質問（空なら新規会話画面だけ）。viaClipboard は URL で渡せず貼り付けてもらうもの */
  | { kind: 'query'; service: AiTagService; url: string; query: string; viaClipboard: boolean }
  /** セッション／Notebook。from は ID を名前から引いたか、値がそのまま ID だったか */
  | { kind: 'session'; service: AiTagService; url: string; id: string; from: 'name' | 'id' }
  /** トップページ。reason は URL だったか、名前も ID も当たらなかったか */
  | { kind: 'top'; service: AiTagService; url: string; reason: 'url' | 'unknown' };

/** Dictionary の対応表（名前: ID）から ID を引く。名前の大文字小文字は問わない */
export function lookupAiTagId(service: AiTagService, name: string): string | undefined {
  const table = lookupDictionary(AI_TAG_DICTIONARY_KEYS[service]);
  if (!table || typeof table !== 'object' || Array.isArray(table)) return undefined;
  const entries = Object.entries(table as Record<string, unknown>);
  const hit = entries.find(([key]) => key.trim() === name)
    ?? entries.find(([key]) => key.trim().toLowerCase() === name.toLowerCase());
  const id = hit && (typeof hit[1] === 'string' || typeof hit[1] === 'number') ? String(hit[1]).trim() : '';
  return id || undefined;
}

/**
 * AIタグの開き先を決める。sentence はタグの後ろの同じ行の文章（新規会話の質問に使う）。
 * [gemini:>語] のように「>」の後ろに書いた語も質問の先頭に加える。
 */
export function resolveAiTag(tag: AiTag, sentence = ''): AiTagTarget {
  const { service, value } = tag;
  if (!value || value.startsWith('>')) {
    const query = [value.slice(1).trim(), sentence.trim()].filter(Boolean).join(' ');
    if (service === 'claude' && query) {
      return { kind: 'query', service, url: `https://claude.ai/new?q=${encodeURIComponent(query)}`, query, viaClipboard: false };
    }
    if (service === 'chatgpt' && query) {
      return { kind: 'query', service, url: `https://chatgpt.com/?q=${encodeURIComponent(query)}`, query, viaClipboard: false };
    }
    // Gemini・GNB は URL で質問を受け付けないので、トップを開いて質問はクリップボードから貼ってもらう
    return { kind: 'query', service, url: TOP_URLS[service], query, viaClipboard: Boolean(query) };
  }
  if (URL_LIKE_RE.test(value)) return { kind: 'top', service, url: TOP_URLS[service], reason: 'url' };
  const named = lookupAiTagId(service, value);
  if (named && !URL_LIKE_RE.test(named) && !/[\s/]/.test(named)) {
    return { kind: 'session', service, url: sessionUrl(service, named), id: named, from: 'name' };
  }
  if (ID_PATTERNS[service].test(value)) {
    return { kind: 'session', service, url: sessionUrl(service, value), id: value, from: 'id' };
  }
  return { kind: 'top', service, url: TOP_URLS[service], reason: 'unknown' };
}
