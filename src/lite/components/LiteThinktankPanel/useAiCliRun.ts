/**
 * useAiCliRun.ts
 * AI CLI の実行（ホストが裏で動かす）の状態。実行の依頼はすぐ返り、出力と終了は後からイベントで届くので、
 * jobId と CLI の対応を持ち、届いた出力を CLI ごとに溜める。画面はこの状態を描くだけで、CLI の終了を待って固まらない。
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { CliJobEvent, LiteHost } from '../../host/hostTypes';

export type AiCliRunApi = Pick<LiteHost, 'cliRun' | 'cliCancel' | 'onCliEvent'>;

export interface AiCliRun {
  jobId: number | null;
  /** starting: 依頼を送ってから jobId が返るまで */
  phase: 'starting' | 'running' | 'done' | 'failed';
  stdout: string;
  stderr: string;
  exitCode: number | null;
  canceled: boolean;
  timedOut: boolean;
  error: string | null;
}

/** 溜める出力の上限（長い出力で再描画が重くならないよう、超えたら先頭を捨てる） */
const MAX_CHARS = 200_000;

const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err));
const capped = (text: string) => (text.length > MAX_CHARS ? text.slice(text.length - MAX_CHARS) : text);

const STARTING: AiCliRun = {
  jobId: null, phase: 'starting', stdout: '', stderr: '', exitCode: null, canceled: false, timedOut: false, error: null,
};

function applyEvent(run: AiCliRun, event: CliJobEvent): AiCliRun {
  if (event.event === 'cliOutput') {
    return event.stream === 'stdout'
      ? { ...run, phase: 'running', stdout: capped(run.stdout + event.text) }
      : { ...run, phase: 'running', stderr: capped(run.stderr + event.text) };
  }
  return { ...run, phase: 'done', exitCode: event.exitCode, canceled: event.canceled, timedOut: event.timedOut, error: event.error };
}

export function useAiCliRun(api: AiCliRunApi) {
  const [runs, setRuns] = useState<Record<string, AiCliRun>>({});
  const runsRef = useRef(runs);
  runsRef.current = runs;
  const cliOfJob = useRef(new Map<number, string>());
  /** jobId が分かる前に届いたイベント（応答より先に出力が届いても取りこぼさない） */
  const early = useRef(new Map<number, CliJobEvent[]>());
  const pending = useRef(0);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    const jobs = cliOfJob.current;
    return () => {
      mounted.current = false;
      for (const jobId of jobs.keys()) void api.cliCancel(jobId).catch(() => {});
      jobs.clear();
    };
  }, [api]);

  const apply = useCallback((cliId: string, event: CliJobEvent) => {
    setRuns((prev) => (prev[cliId] ? { ...prev, [cliId]: applyEvent(prev[cliId], event) } : prev));
  }, []);

  useEffect(() => api.onCliEvent((event) => {
    const cliId = cliOfJob.current.get(event.jobId);
    if (cliId) {
      apply(cliId, event);
      if (event.event === 'cliDone') cliOfJob.current.delete(event.jobId);
      return;
    }
    // 別パネルで起動したジョブの出力を保持し続けない。
    if (!pending.current) return;
    early.current.set(event.jobId, [...(early.current.get(event.jobId) ?? []), event]);
  }), [api, apply]);

  const start = useCallback(async (cliId: string, prompt: string) => {
    const current = runsRef.current[cliId];
    if (current && (current.phase === 'starting' || current.phase === 'running')) return;
    setRuns((prev) => ({ ...prev, [cliId]: STARTING }));
    pending.current++;
    try {
      const { jobId } = await api.cliRun(cliId, prompt);
      if (!mounted.current) {
        void api.cliCancel(jobId).catch(() => {});
        return;
      }
      cliOfJob.current.set(jobId, cliId);
      setRuns((prev) => ({ ...prev, [cliId]: { ...(prev[cliId] ?? STARTING), jobId, phase: 'running' } }));
      for (const event of early.current.get(jobId) ?? []) {
        apply(cliId, event);
        if (event.event === 'cliDone') cliOfJob.current.delete(jobId);
      }
      early.current.delete(jobId);
    } catch (err) {
      setRuns((prev) => ({ ...prev, [cliId]: { ...STARTING, phase: 'failed', error: errorText(err) } }));
    } finally {
      pending.current--;
      if (!pending.current) early.current.clear();
    }
  }, [api, apply]);

  const cancel = useCallback((cliId: string) => {
    const jobId = runsRef.current[cliId]?.jobId;
    if (jobId !== null && jobId !== undefined) void api.cliCancel(jobId).catch(() => {});
  }, [api]);

  /** 終わった実行の結果（ログ）を画面から消す。実行中は消さない */
  const clear = useCallback((cliId: string) => {
    setRuns((prev) => {
      const run = prev[cliId];
      if (!run || run.phase === 'starting' || run.phase === 'running') return prev;
      const { [cliId]: _removed, ...rest } = prev;
      return rest;
    });
  }, []);

  return { runs, start, cancel, clear };
}
