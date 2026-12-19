/**
 * aiCliDefs.ts
 * 「Thinktank>AI CLI」に並べる AI CLI の表示名・ダウンロード先・ログインの手引き。
 * 在/不在とログイン状態はホスト（tiny/host/HostCli.ps1）が id ごとに調べて返す。id はホストの表と一致させる。
 * CLI の呼び名（claude / codex / agy / nlm）と、ログインページの URL は本体（electron/aiCli/cliDetection.cjs）に合わせてある。
 * ── 確証の薄い既定値（changeable）──
 *   ダウンロード先 URL は、リポジトリに入手先の記述が無いため私の推定（特に Antigravity と Gemini Notebook の nlm）。ここで直せる。
 */

export interface AiCliDef {
  /** CliStatus.id / ホストの表の id と一致させる */
  id: string;
  name: string;
  /** 未インストール時に案内するダウンロード先（http/https） */
  downloadUrl: string;
  /** ブラウザでログインするページ。なければ null（手引き文だけ出す） */
  loginUrl: string | null;
  /** ログイン方法のひとこと（端末で打つコマンドなど） */
  loginHint: string;
  /** 動作確認（テスト送信）で送る内容。実行できない CLI（Gemini Notebook）は使わない */
  smokePrompt: string;
}

const SMOKE_PROMPT = '「OK」とだけ返してください。';

export const AI_CLI_DEFS: readonly AiCliDef[] = [
  {
    id: 'antigravity',
    name: 'Antigravity',
    downloadUrl: 'https://antigravity.google/',
    loginUrl: 'https://accounts.google.com/ServiceLogin?continue=https%3A%2F%2Fgemini.google.com%2F',
    loginHint: '端末で `agy` を実行し、Google アカウントでログインします。',
    smokePrompt: SMOKE_PROMPT,
  },
  {
    id: 'codex',
    name: 'Codex',
    downloadUrl: 'https://github.com/openai/codex',
    loginUrl: 'https://chatgpt.com/auth/login',
    loginHint: '端末で `codex login` を実行し、ChatGPT でログインします。',
    smokePrompt: SMOKE_PROMPT,
  },
  {
    id: 'claude',
    name: 'Claude Code',
    downloadUrl: 'https://claude.com/claude-code',
    loginUrl: 'https://claude.ai/login',
    loginHint: '端末で `claude auth login` を実行し、ブラウザでログインします。',
    smokePrompt: SMOKE_PROMPT,
  },
  {
    id: 'geminiNotebook',
    name: 'Gemini Notebook',
    downloadUrl: 'https://github.com/tmc/nlm',
    loginUrl: 'https://accounts.google.com/ServiceLogin?continue=https%3A%2F%2Fnotebook.google.com%2F',
    loginHint: '端末で `nlm login` を実行し、Google アカウントでログインします。',
    smokePrompt: SMOKE_PROMPT,
  },
];
