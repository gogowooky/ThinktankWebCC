/**
 * mockCli.ts
 * ブラウザ確認と自動テスト用の、AI CLI の見本。実ホスト（tiny/host/HostCli*.ps1）と同じ非同期の形で振る舞う:
 * 状態確認は遅れて返り、実行はすぐ jobId を返して出力を少しずつ流し、終了と中止はイベントで知らせる。
 * 終わらない実行（中止の確認用）にするには、プロンプトに SLEEP を含めるか、テストが window.__ttLiteMockCliSlow を立てる。
 */
import type { CliJobEvent, CliLogin, CliLoginState, CliStatus, LiteHost } from './hostTypes';

declare global {
  interface Window {
    __ttLiteMockCliSlow?: boolean;
    __ttLiteMockLoginWait?: Promise<void>;
  }
}

interface MockCliDef { id: string; installed: boolean; runnable: boolean; login: CliLoginState }

/** 在/不在・ログインのひと通りを見せる（未インストール／未ログイン／ログイン済み／不明＋実行不可） */
const MOCK_CLIS: readonly MockCliDef[] = [
  { id: 'antigravity', installed: false, runnable: false, login: 'unknown' },
  { id: 'codex', installed: true, runnable: true, login: 'logged-out' },
  { id: 'claude', installed: true, runnable: true, login: 'logged-in' },
  { id: 'geminiNotebook', installed: true, runnable: false, login: 'unknown' },
];

export type MockCliApi = Pick<LiteHost, 'cliStatus' | 'cliLoginCheck' | 'cliRun' | 'cliCancel' | 'onCliEvent'>;

export function createMockCli(record: (run: { id: string; prompt: string }) => void): MockCliApi {
  const handlers: ((event: CliJobEvent) => void)[] = [];
  const jobs = new Map<number, ReturnType<typeof setTimeout>[]>();
  let nextJobId = 1;
  const emit = (event: CliJobEvent) => { for (const h of [...handlers]) h(event); };

  return {
    cliStatus: async (): Promise<CliStatus[]> => MOCK_CLIS.map(({ id, installed, runnable }) => ({ id, installed, runnable })),
    cliLoginCheck: async (id): Promise<CliLogin> => {
      await (window.__ttLiteMockLoginWait ?? new Promise((resolve) => setTimeout(resolve, 300)));
      return { id, login: MOCK_CLIS.find((c) => c.id === id)?.login ?? 'unknown' };
    },
    cliRun: async (id, prompt) => {
      if (!MOCK_CLIS.find((c) => c.id === id)?.runnable) throw new Error(`この AI CLI は tiny から実行できません: ${id}`);
      record({ id, prompt });
      const jobId = nextJobId++;
      const timers: ReturnType<typeof setTimeout>[] = [];
      jobs.set(jobId, timers);
      if (!prompt.includes('SLEEP') && window.__ttLiteMockCliSlow !== true) {
        const chunks = ['モック応答\n', `受け取った内容: ${prompt.slice(0, 40)}\n`, 'おわり\n'];
        chunks.forEach((text, i) => {
          timers.push(setTimeout(() => emit({ event: 'cliOutput', jobId, stream: 'stdout', text }), 40 * (i + 1)));
        });
        timers.push(setTimeout(() => {
          jobs.delete(jobId);
          emit({ event: 'cliDone', jobId, exitCode: 0, timedOut: false, canceled: false, error: null });
        }, 40 * (chunks.length + 1)));
      }
      return { jobId };
    },
    cliCancel: async (jobId) => {
      const timers = jobs.get(jobId);
      if (!timers) return false;
      for (const t of timers) clearTimeout(t);
      jobs.delete(jobId);
      setTimeout(() => emit({ event: 'cliDone', jobId, exitCode: null, timedOut: false, canceled: true, error: null }), 20);
      return true;
    },
    onCliEvent: (handler) => {
      handlers.push(handler);
      return () => {
        const i = handlers.indexOf(handler);
        if (i >= 0) handlers.splice(i, 1);
      };
    },
  };
}
