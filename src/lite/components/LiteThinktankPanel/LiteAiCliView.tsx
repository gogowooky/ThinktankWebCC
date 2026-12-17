/**
 * LiteAiCliView.tsx
 * Thinktank>AI CLI。ローカルにインストールされた各 AI CLI の在/不在とログイン状態を出す。
 * 未インストールならダウンロード先を、インストール済みならログイン状態とログインの手引き（リンク）を出す。
 * 在/不在・ログイン状態はホストが調べる（CLI 本体は起動しない）。表示名・URL は aiCliDefs.ts。
 */
import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type { CliLoginState, CliStatus } from '../../host/hostTypes';
import { AI_CLI_DEFS } from './aiCliDefs';
import '../../../components/ThinktankPanel/ThinktankSettingsView.css';
import './LiteAiCliView.css';

interface Props {
  onLoadStatus(): Promise<CliStatus[]>;
  onOpenExternal(target: string): void;
}

type Load =
  | { state: 'loading' }
  | { state: 'error'; message: string }
  | { state: 'ready'; byId: Record<string, CliStatus> };

const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err));

const BADGE: Record<'absent' | CliLoginState, { text: string; tone: string }> = {
  absent: { text: '未インストール', tone: 'absent' },
  'logged-in': { text: 'ログイン済み', tone: 'in' },
  'logged-out': { text: '未ログイン', tone: 'out' },
  unknown: { text: 'ログイン状態 不明', tone: 'out' },
};

export function LiteAiCliView({ onLoadStatus, onOpenExternal }: Props) {
  const [load, setLoad] = useState<Load>({ state: 'loading' });

  const reload = useCallback(() => {
    let cancelled = false;
    setLoad({ state: 'loading' });
    void (async () => {
      try {
        const list = await onLoadStatus();
        if (cancelled) return;
        const byId: Record<string, CliStatus> = {};
        for (const s of list) byId[s.id] = s;
        setLoad({ state: 'ready', byId });
      } catch (err) {
        if (!cancelled) setLoad({ state: 'error', message: errorText(err) });
      }
    })();
    return () => { cancelled = true; };
  }, [onLoadStatus]);

  useEffect(() => reload(), [reload]);

  return (
    <div className="tt-settings-view lite-aicli">
      <div className="lite-aicli__toolbar">
        <span className="tt-settings-section__desc">ローカルの AI CLI</span>
        <button className="tt-settings-icon-btn" onClick={reload} data-tip="状態を調べ直す" aria-label="状態を調べ直す">
          <RefreshCw size={14} className={load.state === 'loading' ? 'spin' : undefined} />
        </button>
      </div>

      {load.state === 'loading' && <p className="tt-settings-section__desc">確認中…</p>}
      {load.state === 'error' && (
        <p className="tt-settings-section__desc lite-aicli__error">状態を取得できませんでした: {load.message}</p>
      )}

      {load.state === 'ready' && AI_CLI_DEFS.map((def) => {
        const st = load.byId[def.id];
        const installed = st?.installed ?? false;
        const badge = installed ? BADGE[st?.login ?? 'unknown'] : BADGE.absent;
        const showLogin = installed && (st?.login === 'logged-out' || st?.login === 'unknown');
        return (
          <section className="tt-settings-section" key={def.id}>
            <div className="tt-settings-section__header lite-aicli__header">
              <h2 className="tt-settings-section__title">{def.name}</h2>
              <span className="lite-aicli__badge" data-tone={badge.tone}>{badge.text}</span>
            </div>
            {!installed ? (
              <div className="lite-aicli__body">
                <p className="tt-settings-section__desc">インストールされていません。</p>
                <button className="lite-aicli__link" onClick={() => onOpenExternal(def.downloadUrl)}>
                  ダウンロード ↗
                </button>
              </div>
            ) : (
              <div className="lite-aicli__body">
                {st?.login === 'logged-in' && <p className="tt-settings-section__desc">ログイン済みです。</p>}
                {showLogin && (
                  <>
                    <p className="tt-settings-section__desc">{def.loginHint}</p>
                    {def.loginUrl && (
                      <button className="lite-aicli__link" onClick={() => onOpenExternal(def.loginUrl as string)}>
                        ログイン ↗
                      </button>
                    )}
                  </>
                )}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
