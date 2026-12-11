'use strict';

/**
 * electron/notebook/nlmRunner.cjs
 * MCP の Notebook の道具から nlm（GeminiNotebook CLI）を1回実行する。
 *
 * - AI CLI の実行枠（acquireCliSlot）は取らない。道具は AI CLI の実行中に呼ばれるので、枠を待つと自分の終わりを待って止まる。
 * - MCP の中継は打ち切ると別の処理でやり直すため、中継が待つ時間（electron/mcpServer.cjs の NOTEBOOK_TOOL_PIPE_TIMEOUT_MS）より短く切る。
 *   nlm は1回に10〜20秒ほどかかる（2026-12-10、v0.15.6）ので、短くし過ぎない。
 * - 引数は shell を通さずに渡す（Notebook のタイトルや本文に記号があっても、コマンドとして解釈させない）。
 */

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { resolveGeminiNotebookExecutablePath } = require('../aiCli/cliDetection.cjs');
const { createRunSandboxDir, cleanupRunSandboxDir } = require('../aiCli/sandbox.cjs');

const DEFAULT_TIMEOUT_MS = 50_000;
/** 生成物の既定の言語。指定しないと NotebookLM の既定（英語）になり、mindmap には言語の指定が無い（2026-12-11 に確かめた） */
const DEFAULT_LANGUAGE = 'ja';
const OUTPUT_LIMIT = 2 * 1024 * 1024;

/**
 * @param {{
 *   spawnImpl?: typeof spawn,
 *   resolveBinPath?: () => string | null,
 *   timeoutMs?: number,
 * }} [options]
 * @returns {(args: string[], opts?: { tempFile?: { name: string, content: string } }) =>
 *   Promise<{ exitCode: number | null, stdout: string, stderr: string, timedOut: boolean, notFound?: boolean }>}
 *   tempFile: 実行用の一時フォルダにそのファイルを置き、`--file=<そのパス>` を引数に足す（長い本文のソース追加に使う）
 */
function createNlmRunner({
  spawnImpl = spawn,
  resolveBinPath = resolveGeminiNotebookExecutablePath,
  timeoutMs = DEFAULT_TIMEOUT_MS,
} = {}) {
  return async function runNlm(args, opts = {}) {
    const binPath = resolveBinPath();
    if (!binPath) return { exitCode: null, stdout: '', stderr: '', timedOut: false, notFound: true };

    const runDir = createRunSandboxDir();
    try {
      const finalArgs = [...args];
      if (opts.tempFile) {
        const filePath = path.join(runDir, opts.tempFile.name);
        fs.writeFileSync(filePath, opts.tempFile.content, 'utf8');
        finalArgs.push(`--file=${filePath}`);
      }
      return await new Promise((resolve) => {
        let child;
        try {
          child = spawnImpl(binPath, finalArgs, {
            cwd: runDir,
            shell: false,
            windowsHide: true,
            env: {
              ...process.env,
              NO_COLOR: '1',
              CI: '1',
              PYTHONIOENCODING: 'utf-8',
              // 利用者が環境変数で決めていれば、それに従う
              NOTEBOOKLM_HL: process.env.NOTEBOOKLM_HL || DEFAULT_LANGUAGE,
            },
            stdio: ['ignore', 'pipe', 'pipe'],
          });
        } catch (err) {
          resolve({ exitCode: null, stdout: '', stderr: String(err?.message || err), timedOut: false });
          return;
        }
        let stdout = '';
        let stderr = '';
        let settled = false;
        const append = (current, chunk) => `${current}${chunk.toString('utf8')}`.slice(-OUTPUT_LIMIT);
        const finish = (result) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve(result);
        };
        const timer = setTimeout(() => {
          try { child.kill(); } catch { /* ignore */ }
          finish({ exitCode: null, stdout, stderr, timedOut: true });
        }, timeoutMs);
        child.stdout?.on('data', (chunk) => { stdout = append(stdout, chunk); });
        child.stderr?.on('data', (chunk) => { stderr = append(stderr, chunk); });
        child.on('error', (err) => finish({ exitCode: null, stdout, stderr: `${stderr}${String(err?.message || err)}`, timedOut: false }));
        child.on('close', (code) => finish({ exitCode: code, stdout, stderr, timedOut: false }));
      });
    } finally {
      cleanupRunSandboxDir(runDir);
    }
  };
}

module.exports = { createNlmRunner, DEFAULT_TIMEOUT_MS, DEFAULT_LANGUAGE };
