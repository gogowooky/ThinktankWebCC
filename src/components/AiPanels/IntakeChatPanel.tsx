/**
 * IntakeChatPanel.tsx
 * project をロードしていないときの AIChat。AI に相談すると、AI が聞き取って project の案を出す。
 * 案を確かめて「この内容で始める」を押すと、アプリが projectファイルを作り、そのままハーネスを始める。
 * 利用者は projectファイルの見出しの書き分けを知らなくてよい。docs/261206/相談からproject作成_計画.md
 */

import { useEffect, useRef, useState } from 'react';
import { CircleAlert, LoaderCircle } from 'lucide-react';
import { TTApplication } from '../../views/TTApplication';
import { useAppUpdate } from '../../hooks/useAppUpdate';
import { parseChat } from '../../utils/thinkFormat';
import { getErrorMessage } from '../../utils/errorMessage';
import type { PanelRoleKey } from '../../../shared/domainProfile';
import { HarnessLoop } from '../../services/harness/harnessLoop';
import { resolveHarnessCliFromProvider } from '../../services/harness/harnessRun';
import { readReceiptChoices } from '../../services/harness/harnessReceipt';
import { closeIntake, findOpenIntakeChat, readIntakeMark, runIntakeTurn, type ProjectDraft } from '../../services/harness/harnessIntake';
import { checkProjectDraft, createProjectFromDraft, firstRequestOf } from '../../services/harness/harnessIntakeCreate';
import type { SummaryPanelKey } from '../../services/projectSummary';
import { ChatComposer } from '../ThoughtSupport/ChatComposer';
import { HarnessAiLabel, providerNameOfPanel } from './HarnessAiLabel';
import { HarnessChatMessage } from './HarnessChatMessage';
import './AiChatPanel.css';
import './IntakeChatPanel.css';

const PANEL_ROLE: Record<SummaryPanelKey, PanelRoleKey> = {
  thinktank: 'Thinktank', seeds: 'Seeds', working: 'Working', harvest: 'Harvest',
};

/** 相談の実行状態。パネルを切り替えても続きが見えるよう、画面の外に置く（同時に1つだけ） */
const intake = {
  running: false,
  startedAt: 0,
  error: '',
  listeners: new Set<() => void>(),
  set(patch: Partial<{ running: boolean; startedAt: number; error: string }>) {
    Object.assign(this, patch);
    this.listeners.forEach(fn => fn());
  },
};

/** テスト用 */
export function resetIntakeState(): void {
  intake.set({ running: false, startedAt: 0, error: '' });
}

function useIntakeState() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const fn = () => setTick(n => n + 1);
    intake.listeners.add(fn);
    return () => { intake.listeners.delete(fn); };
  }, []);
  return intake;
}

function useElapsed(startedAt: number | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (startedAt === null) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [startedAt]);
  return startedAt === null ? 0 : Math.max(0, Math.floor((now - startedAt) / 1000));
}

function panelAi(app: TTApplication, panelKey: SummaryPanelKey) {
  try { return resolveHarnessCliFromProvider(providerNameOfPanel(app, panelKey)); }
  catch { return undefined; }
}

function DraftCard({ draft, notices, busy, onStart, open }: {
  draft: ProjectDraft; notices: string[]; busy: boolean; onStart: () => void; open: (id: string) => void;
}) {
  const vault = TTApplication.Instance.Models.Vault;
  const rows: Array<[string, React.ReactNode]> = [
    ['名前', draft.title],
    ['やりたいこと', draft.purpose],
    ['できあがりの目安', draft.doneCriteria],
    ...(draft.approach ? [['進め方', draft.approach] as [string, React.ReactNode]] : []),
    ...(draft.conditions.length ? [['守ること', <ul>{draft.conditions.map(c => <li key={c}>{c}</li>)}</ul>] as [string, React.ReactNode]] : []),
    ...(draft.targets.length ? [['材料', <ul>{draft.targets.map(id => (
      <li key={id}><button type="button" className="ai-chat__think-ref" onClick={() => open(id)}>{vault.GetThink(id)?.Name ?? id}</button></li>
    ))}</ul>] as [string, React.ReactNode]] : []),
    ...(draft.schedule ? [['定期実行', draft.schedule] as [string, React.ReactNode]] : []),
    ['最初に頼むこと', firstRequestOf(draft)],
  ];
  return (
    <div className="intake__card" aria-label="project の案">
      <div className="intake__card-title">この内容で project を作り、AI が始めます</div>
      <dl className="intake__rows">
        {rows.map(([label, value]) => <div key={label} className="intake__row"><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
      {notices.length > 0 && <ul className="intake__notices">{notices.map(n => <li key={n}>{n}</li>)}</ul>}
      <div className="intake__actions">
        <button type="button" className="intake__start" onClick={onStart} disabled={busy}>この内容で始める</button>
        <span className="intake__hint">直したいところは、下の欄で伝えてください（もう少し相談する）。</span>
      </div>
    </div>
  );
}

export function IntakeChatPanel({ panelKey }: { panelKey: SummaryPanelKey }) {
  const app = TTApplication.Instance;
  const vault = app.Models.Vault;
  useAppUpdate(vault);
  useAppUpdate(app);
  const state = useIntakeState();
  const elapsed = useElapsed(state.running ? state.startedAt : null);
  const [text, setText] = useState('');
  const [creating, setCreating] = useState(false);
  const [, setLoaded] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  const chat = findOpenIntakeChat(vault);
  useEffect(() => {
    if (!chat?.IsMetaOnly) return;
    let cancelled = false;
    void chat.LoadContent().then(() => { if (!cancelled) setLoaded(n => n + 1); });
    return () => { cancelled = true; };
  }, [chat]);
  const messages = chat && !chat.IsMetaOnly ? parseChat(chat.Content.split(/\r?\n/).slice(1).join('\n')) : [];
  const draft = readIntakeMark(chat)?.draft ?? null;
  const checked = draft ? checkProjectDraft(vault, draft) : null;
  const last = messages[messages.length - 1];
  const choices = !state.running && last?.role === 'assistant' ? readReceiptChoices(last.content) : [];
  const busy = state.running || creating;
  const hasDraft = !!draft;

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, state.running, hasDraft]);

  const open = (id: string) => {
    if (!app.OpenThinkInWorking(id)) intake.set({ error: `${id} を開けませんでした。` });
  };

  const send = (choice?: string) => {
    const message = (choice ?? text).trim();
    if (!message || busy) return;
    if (choice === undefined) setText('');
    intake.set({ running: true, startedAt: Date.now(), error: '' });
    const ai = panelAi(app, panelKey);
    void runIntakeTurn({ vault, userMessage: message, panelRole: PANEL_ROLE[panelKey], ...(ai ?? {}) })
      .then(() => intake.set({ running: false }))
      .catch(e => {
        if (choice === undefined) setText(message);
        intake.set({ running: false, error: `AI に相談できませんでした: ${getErrorMessage(e)}` });
      });
  };

  const start = async () => {
    if (!chat || !checked || busy) return;
    setCreating(true);
    intake.set({ error: '' });
    try {
      const project = await createProjectFromDraft(vault, chat, checked.draft);
      if (panelKey === 'thinktank') app.ThinktankPanel.OpenProject(project.ID);
      else app.SeedsPanel.OpenProject(project.ID);
      const ai = panelAi(app, panelKey);
      void HarnessLoop.start(vault, project.ID, {
        userMessage: firstRequestOf(checked.draft), trigger: 'chat', panelRole: PANEL_ROLE[panelKey], ...(ai ?? {}),
      });
    } catch (e) {
      intake.set({ error: `project を作れませんでした: ${getErrorMessage(e)}` });
    } finally {
      setCreating(false);
    }
  };

  const quit = async () => {
    if (!chat || busy) return;
    try { await closeIntake(vault, chat); }
    catch (e) { intake.set({ error: `相談を終えられませんでした: ${getErrorMessage(e)}` }); }
  };

  return (
    <div className="ai-view ai-chat intake" tabIndex={-1}>
      <div className={`menu-ribbon ai-view__ribbon ai-view__ribbon--${panelKey}`}>
        <span className="ai-chat__title">新しい相談</span>
        <div className="menu-ribbon__spacer" />
        {chat && (
          <button type="button" className="menu-ribbon__btn" onClick={() => void quit()} disabled={busy}
            data-tip="この相談をやめて、最初から相談する（会話は chat ファイルに残る）" data-tip-side="left">相談をやめる</button>
        )}
      </div>
      {state.running && (
        <div className="ai-view__status ai-view__status--running" role="status" aria-live="polite">
          <LoaderCircle size={14} className="ai-view__spin" />
          <span className="ai-view__status-text">AI が聞き取りの返事を考えています…</span>
          <span className="ai-view__elapsed">{elapsed}秒</span>
        </div>
      )}
      {!state.running && state.error && (
        <div className="ai-view__status ai-view__status--error" role="alert">
          <CircleAlert size={14} />
          <span className="ai-view__status-text">{state.error}</span>
        </div>
      )}
      <div className="ai-chat__messages" ref={listRef}>
        {messages.length === 0 && (
          <div className="ai-chat__empty">
            AI に任せたいことを、ふだんの言葉で書いてください。AI が必要なことを聞き、進め方の案（project）を作ります。
            案を確かめて「この内容で始める」を押すと、AI が作業を始めます。
          </div>
        )}
        {messages.map(m => <HarnessChatMessage key={m.id} role={m.role} content={m.content} open={open} />)}
        {choices.length > 0 && (
          <div className="ai-chat__choices" role="group" aria-label="答えの選択肢">
            {choices.map(c => <button key={c} type="button" className="ai-chat__choice" onClick={() => send(c)}>{c}</button>)}
          </div>
        )}
        {checked && !state.running && (
          <DraftCard draft={checked.draft} notices={checked.notices} busy={busy} onStart={() => void start()} open={open} />
        )}
      </div>
      <div className="ai-chat__composer">
        <ChatComposer value={text} disabled={busy} onChange={setText} onSubmit={() => send()} ariaLabel="AI への相談"
          footer={<p className="ai-chat__composer-status" role="status">
            {state.running ? <><span className="ai-chat__spinner" aria-hidden="true" />AI が考えています…</> : <HarnessAiLabel panelKey={panelKey} projectContent="" />}
          </p>} />
      </div>
    </div>
  );
}
