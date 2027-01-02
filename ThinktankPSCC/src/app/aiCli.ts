/**
 * ThinktankPSCC Stage D: Local AI CLI provider mapping, Antigravity stream-json response parser,
 * Bundle-context prompt builder, and `chat` Think body serializer.
 * Zero API keys / zero external LLM REST SDKs — talks exclusively to local AI CLIs via the host.
 */

export type AiProviderName = 'Claude' | 'OpenAI' | 'Gemini' | 'GNB';
export type AiCliId = 'claude' | 'codex' | 'antigravity' | 'geminiNotebook';
export type AiCliLoginState = 'unknown' | 'checking' | 'logged-in' | 'logged-out';

export interface AiCliProviderMeta {
  readonly provider: AiProviderName;
  readonly cliId: AiCliId;
  readonly label: string;
  readonly exe: string;
  readonly supportsRun: boolean;
  readonly downloadUrl: string;
  readonly loginUrl: string | null;
  readonly loginHint: string;
  readonly smokePrompt: string;
}

const SMOKE_PROMPT = '「OK」とだけ返してください。';

export const AI_CLI_PROVIDERS: readonly AiCliProviderMeta[] = [
  {
    provider: 'Claude',
    cliId: 'claude',
    label: 'Claude Code',
    exe: 'claude',
    supportsRun: true,
    downloadUrl: 'https://claude.com/claude-code',
    loginUrl: 'https://claude.ai/login',
    loginHint: '端末で `claude auth login` を実行し、ブラウザでログインします。',
    smokePrompt: SMOKE_PROMPT,
  },
  {
    provider: 'OpenAI',
    cliId: 'codex',
    label: 'Codex',
    exe: 'codex',
    supportsRun: true,
    downloadUrl: 'https://github.com/openai/codex',
    loginUrl: 'https://chatgpt.com/auth/login',
    loginHint: '端末で `codex login` を実行し、ChatGPT でログインします。',
    smokePrompt: SMOKE_PROMPT,
  },
  {
    provider: 'Gemini',
    cliId: 'antigravity',
    label: 'Antigravity',
    exe: 'agy',
    supportsRun: true,
    downloadUrl: 'https://antigravity.google/',
    loginUrl: 'https://accounts.google.com/ServiceLogin?continue=https%3A%2F%2Fgemini.google.com%2F',
    loginHint: '端末で `agy` を実行し、Google アカウントでログインします。',
    smokePrompt: SMOKE_PROMPT,
  },
  {
    provider: 'GNB',
    cliId: 'geminiNotebook',
    label: 'Gemini Notebook',
    exe: 'nlm',
    supportsRun: false,
    downloadUrl: 'https://github.com/tmc/nlm',
    loginUrl: 'https://accounts.google.com/ServiceLogin?continue=https%3A%2F%2Fnotebook.google.com%2F',
    loginHint: '端末で `nlm login` を実行し、Google アカウントでログインします。',
    smokePrompt: SMOKE_PROMPT,
  },
];

export const AI_PROVIDER_NAMES: readonly AiProviderName[] = ['Claude', 'OpenAI', 'Gemini', 'GNB'];

export function getAiCliMetaByProvider(provider: string): AiCliProviderMeta {
  const norm = provider.trim().toLowerCase();
  const found = AI_CLI_PROVIDERS.find(
    (m) => m.provider.toLowerCase() === norm || m.cliId.toLowerCase() === norm,
  );
  return found ?? AI_CLI_PROVIDERS[0];
}

export function getAiCliMetaById(cliId: string): AiCliProviderMeta | null {
  const norm = cliId.trim().toLowerCase();
  return AI_CLI_PROVIDERS.find((m) => m.cliId.toLowerCase() === norm) ?? null;
}

export function providerToCliId(provider: string): AiCliId {
  return getAiCliMetaByProvider(provider).cliId;
}

export function cliIdToProvider(cliId: string): AiProviderName {
  return getAiCliMetaById(cliId)?.provider ?? 'Claude';
}

export interface CliOutputView {
  readonly text: string;
  readonly error?: string;
}

interface AgyResult {
  status?: unknown;
  error?: unknown;
  response?: unknown;
  denied_actions?: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** Parse Antigravity NDJSON stream-json output and extract the final `result.response`. */
export function extractAgyResponse(stdout: string): CliOutputView {
  let terminal: AgyResult | null = null;
  for (const line of stdout.split(/\r?\n/)) {
    if (!line.trim()) continue;
    try {
      const parsed: unknown = JSON.parse(line);
      if (isRecord(parsed) && parsed.event === 'result' && isRecord(parsed.result)) {
        terminal = parsed.result;
      }
    } catch {
      // Ignore non-JSON diagnostic lines
    }
  }
  if (!terminal) {
    return { text: '', error: 'Antigravity CLI の最終結果を取得できませんでした。' };
  }
  if (terminal.status !== 'SUCCESS') {
    const reason =
      typeof terminal.error === 'string' && terminal.error
        ? terminal.error
        : `Antigravity CLI が ${String(terminal.status ?? '不明な状態')} で終了しました。`;
    return { text: '', error: reason };
  }
  if (typeof terminal.response !== 'string' || !terminal.response.trim()) {
    const denied = Array.isArray(terminal.denied_actions)
      ? terminal.denied_actions
          .map((a) => (isRecord(a) ? (a.display_name ?? a.action) : null))
          .filter((s): s is string => typeof s === 'string' && s !== '')
      : [];
    return {
      text: '',
      error:
        denied.length > 0
          ? `Antigravity が許可されていない操作（${[...new Set(denied)].join('・')}）を使おうとしたため、応答できませんでした。`
          : 'Antigravity CLI の応答が空でした。',
    };
  }
  return { text: terminal.response };
}

/** Format raw stdout from a local AI CLI for display (Antigravity waits for terminal NDJSON `result`). */
export function formatCliOutput(cliId: string, stdout: string, finished: boolean): CliOutputView {
  if (cliId !== 'antigravity') return { text: stdout };
  return finished ? extractAgyResponse(stdout) : { text: '' };
}

export interface BundlePromptContext {
  readonly projectTitle: string;
  readonly projectId: string;
  readonly projectBody?: string;
  readonly targetTitles?: readonly string[];
  readonly referenceTitles?: readonly string[];
}

const MAX_CONTEXT_BODY_CHARS = 8000;

/** Build a clean single-turn consultation prompt with optional Seeds/Thinktank Bundle context. */
export function buildAiChatPrompt(
  userPrompt: string,
  bundle?: BundlePromptContext | null,
): string {
  const cleanUser = userPrompt.trim();
  if (!bundle) return cleanUser;

  const lines: string[] = [
    '以下は Thinktank の作業コンテキスト（Project）です。必要に応じて参照し、最後の質問に簡潔かつ的確に回答してください。',
    '',
    `## Project: ${bundle.projectTitle} (${bundle.projectId})`,
  ];

  if (bundle.targetTitles && bundle.targetTitles.length > 0) {
    lines.push('', '### 対象Think一覧');
    for (const t of bundle.targetTitles.slice(0, 40)) {
      lines.push(`- ${t}`);
    }
    if (bundle.targetTitles.length > 40) {
      lines.push(`- （ほか ${bundle.targetTitles.length - 40} 件）`);
    }
  }

  if (bundle.referenceTitles && bundle.referenceTitles.length > 0) {
    lines.push('', '### 参照Think一覧');
    for (const t of bundle.referenceTitles.slice(0, 20)) {
      lines.push(`- ${t}`);
    }
    if (bundle.referenceTitles.length > 20) {
      lines.push(`- （ほか ${bundle.referenceTitles.length - 20} 件）`);
    }
  }

  if (bundle.projectBody && bundle.projectBody.trim()) {
    const trimmedBody =
      bundle.projectBody.length > MAX_CONTEXT_BODY_CHARS
        ? `${bundle.projectBody.slice(0, MAX_CONTEXT_BODY_CHARS)}\n…（省略）`
        : bundle.projectBody.trim();
    lines.push('', '### Project 本文', trimmedBody);
  }

  lines.push('', '---', '## 相談・依頼', cleanUser);
  return lines.join('\n');
}

export interface AiChatSerializableMessage {
  readonly role: 'user' | 'assistant';
  readonly text: string;
  readonly provider?: string;
  readonly timestamp?: string;
}

/**
 * Serialize AIChat conversation messages into canonical `chat` Think body format
 * (`## <user prompt>` followed by assistant reply lines), directly compatible with
 * `parseChatBody()` in `paneModes.ts` and `parseChat()` in canonical `src/utils/thinkFormat.ts`.
 */
export function serializeAiChatMessagesToThinkBody(
  title: string,
  messages: readonly AiChatSerializableMessage[],
): string {
  const lines: string[] = [title.trim() || 'AI相談メモ', ''];
  for (const msg of messages) {
    if (msg.role === 'user') {
      const heading = msg.text.replace(/\r?\n+/g, ' ').trim();
      if (heading) {
        lines.push(`## ${heading}`);
      }
    } else {
      // Avoid accidental `## ` heading inside assistant replies splitting a chat turn in parseChatBody()
      const safeBody = msg.text
        .trim()
        .replace(/^##\s+/gm, '### ');
      if (safeBody) {
        const prefix = msg.provider?.trim() ? `${msg.provider.trim()}: ` : '';
        lines.push(`${prefix}${safeBody}`);
      }
      lines.push('');
    }
  }
  return lines.join('\n').trimEnd() + '\n';
}
