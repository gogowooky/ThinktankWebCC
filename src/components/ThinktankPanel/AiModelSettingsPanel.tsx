/**
 * AiModelSettingsPanel.tsx
 * Thinktank>設定>AIモデル。プロバイダごとに使うモデルを CSV で入力する。
 * 値は Status AIChat.ModelNames.{OpenAI|Gemini|Claude}（先頭が送信に使う値）に保存する。
 * GeminiNotebook はログイン状態と Notebook へのリンクだけを出す（Notebook ID は Status AIChat.ModelNames.GNB）。
 * Local は表示しない。
 */

import { useCallback, useEffect, useReducer, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { TTUIStateManager, type ConfigKey } from '../../views/TTUIStateManager';
import { getModelNames, mergeDiscoveredModels, modelIdsOf, normalizeModelNames, onModelNamesChange, type AiChatProviderName } from '../../services/aiChatModelStatus';
import { geminiNotebookUrl } from '../../services/chatAiSetting';
import type { ElectronAiAuthStatus, ElectronAiProviderAuthStatus } from '../../services/storage/ElectronStorageBackend';

const PROVIDERS: Array<{ name: AiChatProviderName; label: string }> = [
  { name: 'OpenAI', label: 'ChatGPT' },
  { name: 'Gemini', label: 'Gemini' },
  { name: 'Claude', label: 'Claude' },
  { name: 'GNB',    label: 'GeminiNotebook(GNB)' },
];

const LOGIN_URLS: Record<AiChatProviderName, string> = {
  OpenAI: 'https://chatgpt.com/auth/login',
  Gemini: 'https://accounts.google.com/ServiceLogin?continue=https%3A%2F%2Fgemini.google.com%2F',
  Claude: 'https://claude.ai/login',
  GNB: 'https://accounts.google.com/ServiceLogin?continue=https%3A%2F%2Fnotebook.google.com%2F',
  Local: '',
};

const DEFAULT_AUTH_STATUS: ElectronAiAuthStatus = {
  OpenAI: { available: false, loggedIn: false, loginUrl: LOGIN_URLS.OpenAI },
  Gemini: { available: false, loggedIn: false, loginUrl: LOGIN_URLS.Gemini },
  Claude: { available: false, loggedIn: false, loginUrl: LOGIN_URLS.Claude },
  GNB: { available: false, loggedIn: false, loginUrl: LOGIN_URLS.GNB },
  Local: { available: false, loggedIn: false, loginUrl: '' },
};

// Status 経由で保存しないと、再起動や他端末で入力が失われる。
// 空欄や末尾のカンマは Status の検証で弾かれるので、先に整える（空欄は None）。
function saveModelNames(name: AiChatProviderName, csv: string): void {
  TTUIStateManager.instance.applyProperty(`AIChat.ModelNames.${name}`, normalizeModelNames(csv));
}

function ProviderModels({
  name,
  label,
  auth,
  onLogin,
}: {
  name: AiChatProviderName;
  label: string;
  auth: ElectronAiProviderAuthStatus;
  onLogin: (name: AiChatProviderName, event: ReactMouseEvent<HTMLAnchorElement>) => void;
}) {
  const ids = modelIdsOf(getModelNames(name));
  const saved = ids.join(',');
  const [draft, setDraft] = useState(saved);
  const isGnb = name === 'GNB';
  const notebookHref = isGnb ? geminiNotebookUrl(ids[0] ?? '') : '';

  // Status 側の編集を入力欄に反映する
  useEffect(() => { setDraft(saved); }, [saved]);

  const commit = () => {
    if (normalizeModelNames(draft) !== getModelNames(name)) saveModelNames(name, draft);
    else setDraft(saved);
  };

  const handleLoginClick = (event: ReactMouseEvent<HTMLAnchorElement>) => {
    if (!isGnb) commit();
    onLogin(name, event);
  };

  return (
    <div className="tt-ai-model">
      <div className="tt-ai-model__header">
        <div className="tt-ai-model__label">
          {notebookHref
            ? <a className="tt-ai-model__label-link" href={notebookHref} target="_blank" rel="noopener noreferrer">{label}</a>
            : label}
        </div>
        {auth.loggedIn
          ? (
            <span className="tt-ai-model__auth tt-ai-model__auth--logged-in">
              ログイン済（
              <a
                className="tt-ai-model__auth--login-link"
                href={auth.loginUrl || LOGIN_URLS[name]}
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleLoginClick}
              >再ログイン</a>
              ）
            </span>
          )
          : <a
            className="tt-ai-model__auth tt-ai-model__auth--login-link"
            href={auth.loginUrl || LOGIN_URLS[name]}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleLoginClick}
          >未ログイン</a>}
      </div>
      {!isGnb && (
        <input
          className="tt-settings-input"
          aria-label={`${label}のモデル（CSV）`}
          placeholder="モデルIDをカンマ区切りで入力"
          value={draft}
          onChange={e => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) commit();
          }}
        />
      )}
    </div>
  );
}

export function AiModelSettingsPanel() {
  const [, rerender] = useReducer((x: number) => x + 1, 0);
  const [authStatus, setAuthStatus] = useState<ElectronAiAuthStatus>(DEFAULT_AUTH_STATUS);
  const [discovering, setDiscovering] = useState(false);
  const [discoverMessage, setDiscoverMessage] = useState<string | null>(null);
  useEffect(() => onModelNamesChange(rerender), []);

  const handleDiscoverModels = useCallback(async () => {
    const listModels = window.electronAPI?.ai?.listModels;
    if (!listModels || discovering) return;
    setDiscovering(true);
    setDiscoverMessage('各 CLI から最新モデルを取得しています…');
    try {
      const found = await listModels();
      const entries: [ConfigKey, string][] = [];
      let addedCount = 0;
      for (const p of ['OpenAI', 'Gemini', 'Claude'] as const) {
        const current = getModelNames(p);
        const merged = mergeDiscoveredModels(current, found[p] ?? []);
        if (merged !== current) {
          addedCount += modelIdsOf(merged).length - modelIdsOf(current).length;
          entries.push([`AIChat.ModelNames.${p}`, merged]);
        }
      }
      if (entries.length > 0) {
        TTUIStateManager.instance.applyProperties(entries);
        setDiscoverMessage(`最新のモデル候補を反映しました（${addedCount}件追加）。`);
      } else {
        const total = (found.OpenAI?.length ?? 0) + (found.Gemini?.length ?? 0) + (found.Claude?.length ?? 0);
        setDiscoverMessage(total > 0 ? 'すでに最新のモデル候補が登録されています。' : 'CLI からモデル候補を取得できませんでした。');
      }
    } catch (err) {
      setDiscoverMessage(`取得に失敗しました: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setDiscovering(false);
    }
  }, [discovering]);

  const refreshAuthStatus = useCallback(async () => {
    const getAuthStatus = window.electronAPI?.ai?.getAuthStatus;
    if (!getAuthStatus) return;
    try {
      setAuthStatus(await getAuthStatus());
    } catch {
      setAuthStatus(DEFAULT_AUTH_STATUS);
    }
  }, []);

  useEffect(() => {
    void refreshAuthStatus();
    const onFocus = () => { void refreshAuthStatus(); };
    window.addEventListener('focus', onFocus);
    const unsubscribeAuthChanged = window.electronAPI?.ai?.onAuthChanged?.(() => { void refreshAuthStatus(); });
    return () => {
      window.removeEventListener('focus', onFocus);
      unsubscribeAuthChanged?.();
    };
  }, [refreshAuthStatus]);

  const startLogin = useCallback(async (
    name: AiChatProviderName,
    event: ReactMouseEvent<HTMLAnchorElement>,
  ) => {
    const login = window.electronAPI?.ai?.login;
    if (!login) return; // Web版では href の認証ページをそのまま開く
    event.preventDefault();
    try {
      await login(name);
      await refreshAuthStatus();
    } catch {
      window.open(LOGIN_URLS[name], '_blank', 'noopener,noreferrer');
    }
  }, [refreshAuthStatus]);

  const canDiscover = typeof window !== 'undefined' && !!window.electronAPI?.ai?.listModels;

  return (
    <div className="tt-ai-models">
      {canDiscover && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '6px' }}>
          <span style={{ fontSize: 'calc(10.5px * var(--tt-font-scale, 1))', opacity: 0.8 }} role="status" aria-live="polite">
            {discoverMessage ?? '先頭値がDEFAULT AIとして使われます'}
          </span>
          <button
            type="button"
            disabled={discovering}
            onClick={() => void handleDiscoverModels()}
            style={{ padding: '4px 8px', fontSize: 'calc(11px * var(--tt-font-scale, 1))', cursor: discovering ? 'wait' : 'pointer', whiteSpace: 'nowrap' }}
          >
            {discovering ? '取得中…' : '最新モデルを取得'}
          </button>
        </div>
      )}
      {PROVIDERS.map(p => (
        <ProviderModels
          key={p.name}
          name={p.name}
          label={p.label}
          auth={authStatus[p.name]}
          onLogin={startLogin}
        />
      ))}
    </div>
  );
}
