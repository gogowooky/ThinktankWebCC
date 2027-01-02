import { useEffect, useRef, useState } from 'react';
import {
  AI_CLI_PROVIDERS,
  AI_PROVIDER_NAMES,
  getAiCliMetaByProvider,
  type AiCliProviderMeta,
} from '../../app/aiCli.ts';
import type { CollapsiblePanelId } from '../../app/panelLayout.ts';
import type {
  AiCliRuntimeStatus,
  PsccController,
  PsccSnapshot,
} from '../../app/psccController.ts';

const SUMMARY_LABEL: Readonly<Record<CollapsiblePanelId, string>> = {
  Thinktank: '現状要約',
  Seeds: '現状要約',
  WorkingSetting: '進捗要約',
  Harvest: '実績要約',
};

const MODEL_STATUS_ID: Readonly<Record<CollapsiblePanelId, string>> = {
  Thinktank: 'ThinktankPanel.AIChat.ModelName',
  Seeds: 'SeedsPanel.AIChat.ModelName',
  WorkingSetting: 'WorkingSettingPanel.AIChat.ModelName',
  Harvest: 'HarvestPanel.AIChat.ModelName',
};

interface CliBadgeInfo {
  readonly label: string;
  readonly tone: 'ok' | 'warn' | 'muted' | 'checking';
  readonly title: string;
}

export function describeCliStatusBadge(
  status: AiCliRuntimeStatus,
  meta: AiCliProviderMeta,
): CliBadgeInfo {
  if (!status.checkedOnce) {
    return {
      label: '未確認',
      tone: 'muted',
      title: `${meta.label} (${meta.exe}) の導入状態を確認していません`,
    };
  }
  if (!status.installed) {
    return {
      label: '未導入',
      tone: 'warn',
      title: `${meta.label} (${meta.exe}) が PATH 上に見つかりません`,
    };
  }
  if (status.login === 'checking') {
    return {
      label: '確認中…',
      tone: 'checking',
      title: `${meta.label} のログイン状態を確認しています`,
    };
  }
  if (status.login === 'logged-in') {
    return {
      label: meta.supportsRun ? 'ログイン済' : '確認済(参照専用)',
      tone: 'ok',
      title: meta.supportsRun
        ? `${meta.label} は導入・ログイン済みです`
        : `${meta.label} はログイン済みです（単発相談は非対応）`,
    };
  }
  if (status.login === 'logged-out') {
    return {
      label: '未ログイン',
      tone: 'warn',
      title: meta.loginHint,
    };
  }
  return {
    label: meta.supportsRun ? '導入済' : '確認専用',
    tone: 'muted',
    title: meta.supportsRun
      ? `${meta.label} は導入済みです（「確認」でログイン状態を確認できます）`
      : `${meta.label} は状態確認専用です`,
  };
}

export interface CliStatusSectionProps {
  readonly snap: PsccSnapshot;
  readonly controller: PsccController;
  readonly collapsible?: boolean;
  readonly subPanel?: string;
  readonly sectionId?: string;
  readonly sectionIndex?: number;
  readonly defaultOpen?: boolean;
}

/** Reusable local AI CLI status and login-check section for Thinktank / Harvest settings panels. */
export function CliStatusSection({
  snap,
  controller,
  collapsible = false,
  subPanel = 'ThinktankConfig',
  sectionId = 'cli',
  sectionIndex,
  defaultOpen = true,
}: CliStatusSectionProps) {
  const anyChecking = AI_CLI_PROVIDERS.some(
    (m) => snap.cliStatuses[m.cliId]?.login === 'checking',
  );
  const isOpen = collapsible
    ? controller.getConfigSectionState(subPanel, sectionId, defaultOpen)
    : true;
  const isFocused =
    collapsible &&
    sectionIndex !== undefined &&
    snap.configSectionFocus[subPanel] === sectionIndex;

  return (
    <section
      className={`pscc-settings-section${isFocused ? ' section-focused' : ''}`}
      data-cli-status-section="true"
      data-settings-section={sectionId}
    >
      {collapsible ? (
        <div className="pscc-section-header-row">
          <button
            type="button"
            className="pscc-section-header-btn"
            aria-expanded={isOpen}
            data-tip="クリック: 開閉 / Shift+クリック: 全項目を開閉"
            onClick={(e) => controller.toggleConfigSection(subPanel, sectionId, defaultOpen, { all: e.shiftKey })}
          >
            <span>{isOpen ? '▾' : '▸'}</span>
            <span>ローカル AI CLI</span>
          </button>
          {isOpen && (
            <button
              type="button"
              className="pscc-btn mini"
              disabled={anyChecking}
              onClick={() => void controller.refreshCliStatus({ checkLogin: true, forceLogin: true })}
            >
              {anyChecking ? '確認中…' : 'すべて確認'}
            </button>
          )}
        </div>
      ) : (
        <div className="pscc-settings-heading-row">
          <span className="pscc-settings-heading">ローカル AI CLI</span>
          <button
            type="button"
            className="pscc-btn mini"
            disabled={anyChecking}
            onClick={() => void controller.refreshCliStatus({ checkLogin: true, forceLogin: true })}
          >
            {anyChecking ? '確認中…' : 'すべて確認'}
          </button>
        </div>
      )}
      {isOpen && (
        <div className="pscc-cli-status-list">
          {AI_CLI_PROVIDERS.map((meta) => {
            const st = snap.cliStatuses[meta.cliId];
            const badge = describeCliStatusBadge(st, meta);
            return (
              <div key={meta.cliId} className="pscc-cli-status-row" data-cli-row={meta.cliId}>
                <div className="pscc-cli-status-main">
                  <span className="pscc-cli-status-name">
                    {meta.label}
                    <code className="pscc-cli-exe">{meta.exe}</code>
                  </span>
                  <span
                    className={`pscc-cli-badge ${badge.tone}`}
                    data-tip={badge.title}
                    data-cli-badge={meta.cliId}
                  >
                    {badge.label}
                  </span>
                </div>
                <div className="pscc-cli-status-actions">
                  <button
                    type="button"
                    className="pscc-btn mini"
                    disabled={st.login === 'checking'}
                    onClick={() => void controller.checkCliLogin(meta.cliId, true)}
                  >
                    確認
                  </button>
                  {st.checkedOnce && !st.installed && (
                    <button
                      type="button"
                      className="pscc-btn mini"
                      onClick={() => void controller.openExternalLink(meta.downloadUrl)}
                    >
                      導入
                    </button>
                  )}
                  {st.installed && st.login === 'logged-out' && meta.loginUrl && (
                    <button
                      type="button"
                      className="pscc-btn mini"
                      onClick={() => void controller.openExternalLink(meta.loginUrl!)}
                    >
                      ログイン
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export interface AiPanelShellProps {
  readonly panel: CollapsiblePanelId;
  readonly mode: 'Aiview' | 'Aichat';
  readonly snap: PsccSnapshot;
  readonly controller: PsccController;
}

/**
 * AIView / AIChat panel shared by Harvest, Thinktank, Seeds, and WorkingSetting.
 * Stage D-1 connects AIChat to local AI CLIs (streaming output, cancel, login check, chat Think save).
 * AIView summary generation remains staged for Stage D-2.
 */
export function AiPanelShell({ panel, mode, snap, controller }: AiPanelShellProps) {
  const modelStatusId = MODEL_STATUS_ID[panel];
  const provider = controller.store.getString(modelStatusId);
  const meta = getAiCliMetaByProvider(provider);
  const cliStatus = snap.cliStatuses[meta.cliId];
  const badge = describeCliStatusBadge(cliStatus, meta);
  const session = snap.aiChats[panel];

  const linkedList = panel === 'Thinktank' ? snap.panelLists.Thinktank : snap.panelLists.Seeds;
  const linkedProject = linkedList.projectDoc;
  const summaryLabel = SUMMARY_LABEL[panel];

  const [draft, setDraft] = useState('');
  const [includeBundle, setIncludeBundle] = useState(true);
  const messagesRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = messagesRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [session.messages.length, session.streamingText, session.running, session.lastError]);

  if (mode === 'Aiview') {
    return (
      <div
        className="pscc-ai-shell"
        data-aiview-panel={panel}
        data-ai-stage="stageC-shell"
      >
        <div className="pscc-menu-ribbon" role="toolbar" aria-label={`${panel} AIViewリボン`}>
          <button
            type="button"
            className="pscc-ribbon-btn"
            data-tip={`${summaryLabel}を作成`}
            onClick={() =>
              controller.notifyUnimplemented(`${panel} ${summaryLabel}を作成`, 'AI CLI要約生成')
            }
          >
            {summaryLabel}を作成
          </button>
          <button
            type="button"
            className="pscc-ribbon-btn"
            data-tip="版の比較"
            onClick={() => controller.notifyUnimplemented(`${panel} 版の比較`, 'AIView版比較')}
          >
            版の比較
          </button>
          <span className="pscc-ribbon-spacer" />
          <select
            className="pscc-ribbon-select"
            aria-label={`${panel} AIプロバイダ`}
            value={provider}
            onChange={(e) => controller.executeExpression(`set ${modelStatusId} ${e.target.value}`)}
          >
            {AI_PROVIDER_NAMES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>

        <div className="pscc-ai-context-bar">
          <span>対象Project:</span>
          <strong>{linkedProject ? linkedProject.title : '未選択'}</strong>
        </div>

        <div className="pscc-ai-body" tabIndex={-1} data-focus-primary="true">
          <div className="pscc-stage-shell-title">{summaryLabel}</div>
          <p className="pscc-stage-note">
            {linkedProject
              ? `「${linkedProject.title}」（対象 ${linkedList.projectTargetIds.length}件 / 参照 ${linkedList.projectReferenceIds.length}件）の${summaryLabel}はまだ作成されていません。`
              : 'Projectを選択すると、対象Think群の要約を表示できます。'}
          </p>
        </div>
      </div>
    );
  }

  const handleSend = () => {
    const text = draft.trim();
    if (!text || session.running) return;
    setDraft('');
    void controller.sendAiChatMessage(panel, text, {
      includeBundle: Boolean(linkedProject && includeBundle),
    });
  };

  const canSave =
    !session.running &&
    session.messages.length > 0 &&
    Boolean(snap.vault && !snap.vault.isReadOnly);

  const hasTimelineContent =
    session.messages.length > 0 || session.running || Boolean(session.lastError);

  return (
    <div
      className="pscc-ai-shell"
      data-aichat-panel={panel}
      data-ai-stage="stageD-cli"
    >
      <div className="pscc-menu-ribbon" role="toolbar" aria-label={`${panel} AIChatリボン`}>
        <select
          className="pscc-ribbon-select"
          aria-label={`${panel} AIプロバイダ`}
          value={provider}
          disabled={session.running}
          onChange={(e) => controller.executeExpression(`set ${modelStatusId} ${e.target.value}`)}
        >
          {AI_PROVIDER_NAMES.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        <span
          className={`pscc-cli-badge on-ribbon ${badge.tone}`}
          data-tip={badge.title}
          data-cli-status={badge.tone}
        >
          {badge.label}
        </span>
        <button
          type="button"
          className="pscc-ribbon-btn"
          data-tip={`${meta.label} のログイン状態を確認`}
          disabled={cliStatus.login === 'checking'}
          onClick={() => void controller.checkCliLogin(meta.cliId, true)}
        >
          確認
        </button>
        <span className="pscc-ribbon-spacer" />
        <button
          type="button"
          className="pscc-ribbon-btn"
          data-tip="会話履歴を chat Think として Vault に保存"
          disabled={!canSave}
          onClick={() => void controller.saveAiChatAsThink(panel, { openInPane: true })}
        >
          Chat保存
        </button>
        <button
          type="button"
          className="pscc-ribbon-btn"
          data-tip="新規相談（履歴クリア）"
          onClick={() => {
            setDraft('');
            controller.resetAiChat(panel);
          }}
        >
          新規相談
        </button>
      </div>

      <div className="pscc-ai-context-bar">
        <span>相談コンテキスト:</span>
        <strong>{linkedProject ? linkedProject.title : 'Project未選択'}</strong>
        {linkedProject && (
          <label className="pscc-ai-context-toggle" data-tip="質問に現在Projectの内容を含める">
            <input
              type="checkbox"
              checked={includeBundle}
              onChange={(e) => setIncludeBundle(e.target.checked)}
            />
            <span>Projectを含める</span>
          </label>
        )}
      </div>

      {!meta.supportsRun && (
        <div className="pscc-ai-hint" data-ai-hint="unsupported">
          <span>
            {meta.label} ({meta.exe}) は状態確認専用です。単発相談は Claude / OpenAI / Gemini を選択してください。
          </span>
        </div>
      )}

      {meta.supportsRun && cliStatus.checkedOnce && !cliStatus.installed && (
        <div className="pscc-ai-hint warn" data-ai-hint="not-installed">
          <span>
            {meta.label} (<code>{meta.exe}</code>) が見つかりません。
          </span>
          <button
            type="button"
            className="pscc-btn mini"
            onClick={() => void controller.openExternalLink(meta.downloadUrl)}
          >
            導入ページ
          </button>
        </div>
      )}

      {meta.supportsRun && cliStatus.installed && cliStatus.login === 'logged-out' && (
        <div className="pscc-ai-hint warn" data-ai-hint="logged-out">
          <span>{meta.loginHint}</span>
          {meta.loginUrl && (
            <button
              type="button"
              className="pscc-btn mini"
              onClick={() => void controller.openExternalLink(meta.loginUrl!)}
            >
              ログインページ
            </button>
          )}
        </div>
      )}

      <div
        ref={messagesRef}
        className={`pscc-ai-messages${hasTimelineContent ? ' has-messages' : ''}`}
        aria-label={`${panel} AI相談履歴`}
      >
        {!hasTimelineContent ? (
          <>
            <div className="pscc-stage-shell-title">AI相談（要約＋単発相談）</div>
            <p className="pscc-stage-note">
              {linkedProject
                ? `「${linkedProject.title}」を対象に ${meta.label} (${provider}) で単発相談を行えます。`
                : `${meta.label} (${provider}) へ質問を入力して単発相談を開始します（Ctrl+Enter で送信）。`}
            </p>
          </>
        ) : (
          <>
            {session.messages.map((msg, idx) => (
              <div
                key={msg.id}
                className={`pscc-ai-msg ${msg.role}${session.selectedIndex === idx ? ' selected' : ''}`}
                data-ai-msg-role={msg.role}
                data-ai-msg-selected={session.selectedIndex === idx ? 'true' : undefined}
              >
                <div className="pscc-ai-msg-role">
                  {msg.role === 'user' ? 'あなた' : msg.provider ?? meta.label}
                </div>
                <div className="pscc-ai-msg-text">{msg.text}</div>
              </div>
            ))}

            {session.running && (
              <div className="pscc-ai-msg assistant streaming" data-ai-streaming="true">
                <div className="pscc-ai-msg-role">{meta.label}（応答中…）</div>
                <div className="pscc-ai-msg-text">
                  {session.streamingText || 'AI CLI 応答待ち…'}
                </div>
              </div>
            )}

            {session.lastError && (
              <div className="pscc-ai-error" role="alert" data-ai-error="true">
                {session.lastError}
              </div>
            )}
          </>
        )}
      </div>

      <div className="pscc-ai-composer">
        <textarea
          className="pscc-ai-input"
          data-focus-primary="true"
          rows={2}
          value={draft}
          disabled={session.running}
          placeholder={
            meta.supportsRun
              ? `${meta.label} に質問を入力... (Ctrl+Enter で送信)`
              : '単発相談は Claude / OpenAI / Gemini を選択してください'
          }
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              handleSend();
            }
          }}
        />
        {session.running ? (
          <button
            type="button"
            className="pscc-btn danger mini"
            onClick={() => void controller.cancelAiChat(panel)}
          >
            中断
          </button>
        ) : (
          <button
            type="button"
            className="pscc-btn primary mini"
            disabled={!draft.trim() || !meta.supportsRun}
            onClick={handleSend}
          >
            送信
          </button>
        )}
      </div>
    </div>
  );
}

