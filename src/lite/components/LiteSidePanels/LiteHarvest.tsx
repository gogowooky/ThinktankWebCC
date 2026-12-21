import { lazy, Suspense, useMemo, useState } from 'react';
import { BotMessageSquare, NotebookPen, RefreshCw } from 'lucide-react';
import { CpuAi } from '../../../components/AiPanels/CpuAi';
import { PanelArea } from '../../../components/Layout/PanelArea';
import { Splitter } from '../../../components/Layout/Splitter';
import type { LiteHost } from '../../host/hostTypes';
import { LiteTabBar, LiteTabButton } from '../LiteLayout/LiteTabBar';
import { LiteMarkdownView } from '../LiteWorkingPanel/LiteMarkdownView';
import { useReference, type SideProps } from './sidePanel';
import '../../../components/HarvestPanel/HarvestPanel.css';
import '../../../components/HarvestPanel/HarvestArea.css';
import '../../../components/HarvestPanel/HarvestMenuRibbon.css';
import './side.css';

const Chat = lazy(() => import('./LiteChat'));

export interface HarvestProps extends SideProps {
  host: LiteHost;
  visible: boolean;
  currentText(): string;
}

function Reports(props: HarvestProps) {
  const [id, setId] = useState('');
  const [query, setQuery] = useState('');
  const [revision, setRevision] = useState(0);
  const [kind, setKind] = useState('aiview');
  const files = useMemo(() => props.items.filter(m => m.category === kind &&
    m.title.toLowerCase().includes(query.toLowerCase())), [kind, props.items, query]);
  const selected = files.find(m => m.id === id) ?? files[0];
  const { doc, error } = useReference(props.vault, selected, props.doc, revision);
  return <>
    <div className="menu-ribbon harvest-menu-ribbon">
      <button className="menu-ribbon__btn" aria-label="表示を更新" data-tip="表示を更新" onClick={() => setRevision(r => r + 1)}><RefreshCw size={14} /></button>
      <button className="menu-ribbon__btn" aria-label="Workingで開く" data-tip="Workingで開く"
        disabled={!selected} onClick={() => void props.openThink(selected.id)}><NotebookPen size={14} /></button>
      <span className="menu-ribbon__spacer" />
      <span>{files.length} 件</span>
    </div>
    <div className="side-form">
      <select aria-label="記録の種類" value={kind} onChange={e => { setKind(e.target.value); setId(''); }}>
        <option value="aiview">AIView</option><option value="chat">保存した会話</option>
      </select>
      <input className="side-filter" aria-label="記録を絞り込み" value={query} placeholder="タイトルで絞り込み…" onChange={e => setQuery(e.target.value)} />
      {selected && <select aria-label="Harvestの記録" value={selected.id} onChange={e => setId(e.target.value)}>
        {files.map(m => <option key={m.id} value={m.id}>{m.title || m.id}</option>)}
      </select>}
    </div>
    {!selected ? <p className="side-note">該当する記録がありません。AIChatの回答をここに保存できます。</p> :
      doc ? <div className="side-reading">
        <LiteMarkdownView key={doc.id} content={doc.content} closedHeadings={doc.editorState.closedHeadings}
          settings={props.editor} onOpenText={props.openText} />
      </div> : <p className="side-note">{error ?? '読み込み中…'}</p>}
  </>;
}

export default function LiteHarvest(props: HarvestProps) {
  const { expanded, setExpanded, width, resize } = props;
  const [mode, setMode] = useState<'AIView' | 'AIChat'>('AIView');
  const [started, setStarted] = useState(false);
  const select = (next: typeof mode) => {
    if (next === 'AIChat') setStarted(true);
    setExpanded(!expanded || next !== mode);
    setMode(next);
  };
  return <div className="harvest-panel lite-side" data-key-panel="Harvest" style={props.visible ? undefined : { display: 'none' }}>
    {expanded && <Splitter onResize={dx => resize(Math.max(240, Math.min(600, width - dx)))} />}
    <PanelArea panelId="harvest" isOpen={expanded} width={width}>
      <div className="harvest-area">
        <div className="panel-title-row harvest-area__title-row">Harvest&gt;{mode}</div>
        {expanded && mode === 'AIView' && <Reports {...props} />}
        {started && <div className="harvest-area__chat" style={expanded && mode === 'AIChat' ? undefined : { display: 'none' }}>
          <Suspense fallback={null}><Chat {...props} /></Suspense>
        </div>}
      </div>
    </PanelArea>
    <LiteTabBar panelId="harvest" isOpen={expanded} onToggle={step =>
      step && expanded && width > 240 ? resize(Math.max(240, width - 80)) : setExpanded(!expanded)}>
      <LiteTabButton active={mode === 'AIView'} tip="AIView" label="HarvestAIView" onClick={() => select('AIView')}><CpuAi size={16} /></LiteTabButton>
      <LiteTabButton active={mode === 'AIChat'} tip="AIChat" label="HarvestAIChat" onClick={() => select('AIChat')}><BotMessageSquare size={16} /></LiteTabButton>
    </LiteTabBar>
  </div>;
}
