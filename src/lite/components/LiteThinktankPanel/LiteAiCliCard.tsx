/**
 * LiteAiCliCard.tsx
 * AI CLI 1つ分の表示。在/不在とログイン状態のバッジ、ダウンロード／ログインのリンク、動作確認（テスト送信）の実行と出力。
 * 動作確認は CLI をホストが裏で動かし、出力を少しずつ受けて出す（終わるまで画面は固まらない）。
 */
import type { CliLoginState, CliStatus } from '../../host/hostTypes';
import type { AiCliDef } from './aiCliDefs';
import { formatCliOutput } from './cliOutput';
import type { AiCliRun } from './useAiCliRun';

export type LoginView = 'checking' | CliLoginState;

interface Props {
  def: AiCliDef;
  status: CliStatus | undefined;
  /** インストール済みの CLI だけ。確認が終わるまでは 'checking' */
  login: LoginView | undefined;
  run: AiCliRun | undefined;
  onOpenExternal(target: string): void;
  onRun(): void;
  onCancel(): void;
  onClear(): void;
}

const BADGE: Record<'absent' | LoginView, { text: string; tone: string }> = {
  absent: { text: '未インストール', tone: 'absent' },
  checking: { text: '確認中…', tone: 'pending' },
  'logged-in': { text: 'ログイン済み', tone: 'in' },
  'logged-out': { text: '未ログイン', tone: 'out' },
  unknown: { text: 'ログイン状態 不明', tone: 'out' },
};

function runSummary(run: AiCliRun): string {
  if (run.phase === 'starting') return '送信中…';
  if (run.phase === 'running') return '実行中…';
  if (run.phase === 'failed') return `実行できませんでした: ${run.error ?? ''}`;
  if (run.canceled) return '中止しました';
  if (run.timedOut) return '時間切れで止めました';
  if (run.error) return `失敗しました: ${run.error}`;
  return run.exitCode === 0 ? '完了' : `終了コード ${run.exitCode ?? '不明'} で終わりました`;
}

export function LiteAiCliCard({ def, status, login, run, onOpenExternal, onRun, onCancel, onClear }: Props) {
  const installed = status?.installed ?? false;
  const loginView: LoginView = login ?? 'checking';
  const badge = installed ? BADGE[loginView] : BADGE.absent;
  const busy = run?.phase === 'starting' || run?.phase === 'running';
  const finished = run?.phase === 'done' || run?.phase === 'failed';
  const shown = run ? formatCliOutput(def.id, run.stdout, finished) : null;
  const canRun = installed && (status?.runnable ?? false) && loginView !== 'checking' && loginView !== 'logged-out';

  return (
    <section className="tt-settings-section" data-cli={def.id}>
      <div className="tt-settings-section__header lite-aicli__header">
        <h2 className="tt-settings-section__title">{def.name}</h2>
        <span className="lite-aicli__badge" data-tone={badge.tone}>{badge.text}</span>
      </div>
      <div className="lite-aicli__body">
        {!installed && (
          <>
            <p className="tt-settings-section__desc">インストールされていません。</p>
            <button className="lite-aicli__link" onClick={() => onOpenExternal(def.downloadUrl)}>ダウンロード ↗</button>
          </>
        )}
        {installed && loginView === 'checking' && <p className="tt-settings-section__desc">ログイン状態を確認しています…</p>}
        {installed && loginView === 'logged-in' && <p className="tt-settings-section__desc">ログイン済みです。</p>}
        {installed && (loginView === 'logged-out' || loginView === 'unknown') && (
          <>
            <p className="tt-settings-section__desc">{def.loginHint}</p>
            {def.loginUrl && (
              <button className="lite-aicli__link" onClick={() => onOpenExternal(def.loginUrl as string)}>ログイン ↗</button>
            )}
          </>
        )}
        {canRun && (
          <div className="lite-aicli__actions">
            {/* 実行中は「中止」、ログが出ている間は「ログ消去」、それ以外は「動作確認」（どれも枠なしのリンク） */}
            {busy
              ? <button className="lite-aicli__link" onClick={onCancel} disabled={run?.phase === 'starting'}>中止</button>
              : run
                ? <button className="lite-aicli__link" onClick={onClear} data-tip="この実行結果のログを消します">ログ消去</button>
                : <button className="lite-aicli__link" onClick={onRun} data-tip={`「${def.smokePrompt}」を送って、裏で実行できるか確かめます`}>動作確認</button>}
            {run && <span className="lite-aicli__run-state" aria-label={`${def.name} の実行状態`}>{runSummary(run)}</span>}
          </div>
        )}
        {run && shown && (shown.text || shown.error || run.stderr) && (
          <pre className="lite-aicli__output" aria-label={`${def.name} の出力`}>
            {shown.text}
            {shown.error && `\n${shown.error}`}
            {run.stderr && `\n${run.stderr}`}
          </pre>
        )}
      </div>
    </section>
  );
}
