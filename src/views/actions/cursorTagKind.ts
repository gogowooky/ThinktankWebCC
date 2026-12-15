/**
 * cursorTagKind.ts
 * カーソル位置のタグの種類を判別する（本体と簡易版で共通）。アプリの状態に触れないので、どこからでも読める。
 */
import { parseLinkTag } from '../../utils/linkFormat';

/** [THINK:yyyy-MM-dd-hhmmss] と、行番号または検索語を添えた [THINK:yyyy-MM-dd-hhmmss,nnn]。
    カンマ前後の空白を許すのは、手で書き足した指定を取りこぼさないため。 */
export const THINK_ID_RE = /^(\d{4}-\d{2}-\d{2}-\d{6})(?:\s*,\s*(\S(?:.*\S)?))?\s*$/;

/** タグの種類（DoOnCursorPos:<種類>:Open の <種類>）を判別する */
export function classifyTagSubTag(text: string): string {
  if (!text.startsWith('[') || !text.endsWith(']')) return 'Think';
  if (parseLinkTag(text)) return 'Link';
  const inner = text.slice(1, -1);
  if (inner.startsWith(':')) return 'Anchor';
  const colonIdx = inner.indexOf(':');
  if (colonIdx < 0) return 'Think'; // [TAG] プレーンタグ → Thinkフィルター
  const key = inner.slice(0, colonIdx).trim().toLowerCase();
  switch (key) {
    case 'googleroute': return 'GoogleRoute';
    case 'yahootransfer': return 'YahooTransfer';
    case 'think': case 'thinktank': case 'memo': case 'aiview': case 'aiwork': case 'skill': return 'Think';
    case 'mail': return 'Mail';
    // Project の # AIView（旧 # AI議論）に並ぶ [chat:ID] は検索ではなくそのchatを開く
    case 'chat': return THINK_ID_RE.test(inner.slice(colonIdx + 1).trim()) ? 'Think' : 'Chat';
    // 値が ThinkID の [gnb:ID] は上の parseLinkTag で Link になる。それ以外の gnb は Notebook を開く
    case 'ai':
    case 'gemini':
    case 'chatgpt':
    case 'claude':
    case 'gpt':
    case 'gnb':
      return 'AI';
    default: return 'WebSearch';
  }
}
