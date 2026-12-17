/**
 * aiCliDefs.ts
 * 「Thinktank>AI CLI」に並べる AI CLI の表示名・ダウンロード先・ログインの手引き。
 * 在/不在とログイン状態はホスト（tiny/host/HostCli.ps1）が id ごとに調べて返す。
 * ── 確証の薄い既定値あり（changeable）──
 *   Antigravity の CLI コマンド名・ダウンロード先と、各 CLI のログイン判定（認証ファイルの場所）は
 *   実機（Windows）での確認が要る。URL はここで、認証ファイルの場所は HostCli.ps1 で直せる。
 */

export interface AiCliDef {
  /** CliStatus.id と一致させる */
  id: string;
  name: string;
  /** 未インストール時に案内するダウンロード先（http/https） */
  downloadUrl: string;
  /** ログイン手引きのページ。なければ null（手引き文だけ出す） */
  loginUrl: string | null;
  /** ログイン方法のひとこと（端末で打つコマンドなど） */
  loginHint: string;
}

export const AI_CLI_DEFS: readonly AiCliDef[] = [
  {
    id: 'antigravity',
    name: 'Antigravity',
    downloadUrl: 'https://antigravity.google/',
    loginUrl: 'https://antigravity.google/',
    loginHint: 'Antigravity を起動し、Google アカウントでログインします。',
  },
  {
    id: 'codex',
    name: 'Codex',
    downloadUrl: 'https://github.com/openai/codex',
    loginUrl: 'https://platform.openai.com/',
    loginHint: '端末で `codex login` を実行し、ChatGPT でログインします。',
  },
  {
    id: 'claude',
    name: 'Claude Code',
    downloadUrl: 'https://claude.com/claude-code',
    loginUrl: 'https://claude.com/',
    loginHint: '端末で `claude` を実行し、`/login` でログインします。',
  },
  {
    id: 'gemini',
    name: 'Gemini',
    downloadUrl: 'https://github.com/google-gemini/gemini-cli',
    loginUrl: null,
    loginHint: '端末で `gemini` を実行し、Google アカウントでログインします。',
  },
];
