import { useEffect, useRef, useState } from 'react';
import { FilePlus, Paperclip, RefreshCw, Send, Square } from 'lucide-react';
import { formatLocalDate, prependAiViewEntry } from '../../../utils/aiViewFormat';
import { serializeChat } from '../../../utils/thinkFormat';
import { AI_CLI_DEFS, type AiCliDef } from '../LiteThinktankPanel/aiCliDefs';
import { formatCliOutput } from '../LiteThinktankPanel/cliOutput';
import { useAiCliRun } from '../LiteThinktankPanel/useAiCliRun';
import type { HarvestProps } from './LiteHarvest';

interface Turn { question: string; answer: string; model: string }

export default function LiteChat({ host, doc, vault, create, currentText, message }: HarvestProps) {
  const [providers, setProviders] = useState<AiCliDef[]>([]);
  const [cli, setCli] = useState('');
  const [revision, setRevision] = useState(0);
  const [problem, setProblem] = useState('');
  const [input, setInput] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [request, setRequest] = useState('');
  const log = useRef<HTMLDivElement>(null);
  const { runs, start, cancel, clear } = useAiCliRun(host);
  const run = runs[cli];
  const provider = providers.find(p => p.id === cli);
  const last = turns[turns.length - 1];

  useEffect(() => {
    let obsolete = false;
    void host.cliStatus().then(list => {
      if (obsolete) return;
      const available = AI_CLI_DEFS.filter(d => list.some(c => c.id === d.id && c.installed && c.runnable));
      setProviders(available);
      setCli(previous => available.some(p => p.id === previous) ? previous : available[0]?.id ?? '');
      setProblem(available.length ? '' : '利用できるCLIがありません。ThinktankのAI CLIで設定を確認してください。');
    }, (e: unknown) => { if (!obsolete) setProblem(String(e)); });
    return () => { obsolete = true; };
  }, [host, revision]);

  useEffect(() => {
    if (!request || !run || run.phase === 'starting' || run.phase === 'running') return;
    const result = formatCliOutput(cli, run.stdout, true);
    const error = run.canceled ? '中止しました' : run.timedOut ? '時間切れです' :
      run.error || (run.exitCode !== 0 ? run.stderr || 'CLIの実行に失敗しました' : result.error);
    if (error || !result.text.trim()) {
      setProblem(error || '応答が空でした');
      setInput(request);
    } else {
      setTurns(old => [...old, { question: request, answer: result.text.trim(), model: provider?.name ?? cli }]);
    }
    setRequest('');
    clear(cli);
  }, [run, request, provider, cli, clear]);

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [turns, run?.stdout, request]);

  const send = () => {
    if (!input.trim() || !provider || request) return;
    const question = input.trim();
    const prompt = [...turns.map(t => '質問\n' + t.question + '\n回答\n' + t.answer), question].join('\n\n');
    if (prompt.length > 200000) { setProblem('20万文字を超えています。新しい会話にするか、本文を短くしてください。'); return; }
    setProblem('');
    setRequest(question);
    setInput('');
    void start(cli, prompt);
  };
  const save = async (category: 'aiview' | 'chat') => {
    const label = last.question.split('\n', 1)[0].slice(0, 48);
    const title = category === 'chat' ? 'ASK:Harvest｜' + label : 'AIView｜' + label;
    const body = category === 'chat' ? serializeChat(turns.flatMap((turn, i) => [
      { role: 'user', content: turn.question, id: 'u' + i, timestamp: '' },
      { role: 'assistant', content: turn.answer, id: 'a' + i, timestamp: '' },
    ])) : prependAiViewEntry('', title, { date: formatLocalDate(new Date()), label, model: last.model, body: last.answer }).slice(title.length + 1);
    await create(title, category, body);
  };
  return <>
    <div className="menu-ribbon harvest-menu-ribbon">
      <button className="menu-ribbon__btn" disabled={!!request} aria-label="新しい会話" data-tip="新しい会話" onClick={() => {
        if ((turns.length || input) && !window.confirm('画面の会話と入力をクリアしますか？')) return;
        setTurns([]); setInput(''); setProblem('');
      }}><FilePlus size={14} /></button>
      <button className="menu-ribbon__btn" aria-label="CLIを再確認" disabled={!!request} onClick={() => setRevision(n => n + 1)}><RefreshCw size={14} /></button>
      <span className="menu-ribbon__spacer" />
      <select aria-label="AI CLIを選択" value={cli} disabled={!!request} onChange={e => setCli(e.target.value)}>
        {providers.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
    </div>
    <div className="side-chat-log" ref={log} role="log">
      {turns.map((t, i) => <div key={i}><p>{t.question}</p><strong>{t.model}</strong><pre>{t.answer}</pre></div>)}
      {request && <><p>{request}</p><pre>{cli !== 'antigravity' && run?.stdout || '応答待ち…'}</pre></>}
      {problem && <div role="alert">{problem}</div>}
    </div>
    {last && !request && <div className="side-actions">
      <button disabled={!vault || vault.readOnly} onClick={() => void save('aiview')}>回答をAIViewに保存</button>
      <button disabled={!vault || vault.readOnly} onClick={() => void save('chat')}>会話を保存</button>
    </div>}
    <div className="side-form">
      <small>送信時にこの会話の履歴と入力欄の内容を選択したCLIに渡します。</small>
      <textarea aria-label="AIへの質問" placeholder="質問を入力（Ctrl+Enterで送信）" value={input}
        disabled={!!request} onChange={e => setInput(e.target.value)}
        onKeyDown={e => { if (e.ctrlKey && e.key === 'Enter' && !e.nativeEvent.isComposing) send(); }} />
      <div className="side-actions">
        <button disabled={!doc || !!request} onClick={() => {
          const text = currentText();
          if (input.length + text.length > 199990) { message('文書が長すぎます。必要な範囲を貼り付けてください'); return; }
          setInput(old => old + '\n\n' + text);
        }}><Paperclip size={13} />本文を挿入</button>
        {request ? <button disabled={!run?.jobId} onClick={() => cancel(cli)}><Square size={12} />中止</button> :
          <button disabled={!provider || !input.trim()} onClick={send}><Send size={13} />送信</button>}
      </div>
    </div>
  </>;
}
