/**
 * cliOutput.ts
 * AI CLI の標準出力を、画面に出す本文へ整える（本体 electron/aiCli/cliCommand.cjs extractCliResponse と同じ規則）。
 * claude / codex は出力がそのまま本文。Antigravity は NDJSON のイベント列なので、最終の result.response だけを取り出す。
 */

export interface CliOutputView {
  /** 画面に出す本文 */
  text: string;
  /** CLI が失敗を示したときの説明 */
  error?: string;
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

/** NDJSON から最終の result イベントを取り出す。診断行など JSON でない行は無視する */
export function extractAgyResponse(stdout: string): CliOutputView {
  let terminal: AgyResult | null = null;
  for (const line of stdout.split(/\r?\n/)) {
    if (!line.trim()) continue;
    try {
      const parsed: unknown = JSON.parse(line);
      if (isRecord(parsed) && parsed.event === 'result' && isRecord(parsed.result)) terminal = parsed.result;
    } catch {
      // 診断行は無視し、機械可読な最終 result だけを採る
    }
  }
  if (!terminal) return { text: '', error: 'Antigravity CLI の最終結果を取得できませんでした。' };
  if (terminal.status !== 'SUCCESS') {
    const reason = typeof terminal.error === 'string' && terminal.error ? terminal.error : `Antigravity CLI が ${String(terminal.status ?? '不明な状態')} で終了しました。`;
    return { text: '', error: reason };
  }
  if (typeof terminal.response !== 'string' || !terminal.response.trim()) {
    // ヘッドレスでは承認を求められない操作を試みると、自動で拒否されて応答が空で終わる
    const denied = Array.isArray(terminal.denied_actions)
      ? terminal.denied_actions
        .map((a) => (isRecord(a) ? (a.display_name ?? a.action) : null))
        .filter((s): s is string => typeof s === 'string' && s !== '')
      : [];
    return {
      text: '',
      error: denied.length > 0
        ? `Antigravity が許可されていない操作（${[...new Set(denied)].join('・')}）を使おうとしたため、応答できませんでした。`
        : 'Antigravity CLI の応答が空でした。',
    };
  }
  return { text: terminal.response };
}

/** finished=false（実行中）の Antigravity は、最終結果が出るまで本文を出さない */
export function formatCliOutput(cliId: string, stdout: string, finished: boolean): CliOutputView {
  if (cliId !== 'antigravity') return { text: stdout };
  return finished ? extractAgyResponse(stdout) : { text: '' };
}
