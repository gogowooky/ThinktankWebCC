import { useMemo, useState } from 'react';
import { Files, FolderPlus, NotebookPen, Target } from 'lucide-react';
import { PanelArea } from '../../../components/Layout/PanelArea';
import { Splitter } from '../../../components/Layout/Splitter';
import { isRootProjectTitle, parseProject, readProjectStatus, serializeProject, targetsAllThinks } from '../../../utils/thinkFormat';
import { setProjectReferences } from '../../../utils/projectReferences';
import { THINK_DRAG_TYPE, isThinkDrag } from '../../../utils/thinkDrag';
import { LiteTabBar, LiteTabButton } from '../LiteLayout/LiteTabBar';
import { LiteThoughtsList } from '../LiteThinktankPanel/LiteThoughtsList';
import { filterThinks } from '../LiteThinktankPanel/LiteThinktankPanel';
import { LiteMarkdownView } from '../LiteWorkingPanel/LiteMarkdownView';
import { useReference, type SideProps } from './sidePanel';
import '../../../components/SeedsPanel/SeedsPanel.css';
import '../../../components/SeedsPanel/SeedsArea.css';
import '../../../components/SeedsPanel/SeedsMenuRibbon.css';
import './side.css';

interface Props extends SideProps {
  checked: Set<string> | null;
  selectProject(id: string): void;
}

const fields = ['Name', 'ID', 'UpdatedAt'];
const projectKind = (kind?: string) => kind === 'project' || kind === 'bundle';

export default function LiteSeeds(props: Props) {
  const { items, vault, doc, expanded, setExpanded, width, resize, projectId, selectProject } = props;
  const [view, setView] = useState<'list' | 'project'>('list');
  const [query, setQuery] = useState('');
  const [name, setName] = useState('');
  const [creating, setCreating] = useState(false);
  const [marked, setMarked] = useState(new Set<string>());
  const projects = useMemo(() => expanded ? items.filter(m => projectKind(m.category) && !isRootProjectTitle(m.title)) : [], [items, expanded]);
  const project = projects.find(m => m.id === projectId);
  const { doc: source, error } = useReference(vault, project, doc);
  const parsed = useMemo(() => {
    if (!source) return;
    const data = parseProject(source.content);
    return { ids: new Set([...data.ids, ...data.referenceIds]), all: targetsAllThinks(source.content), ...readProjectStatus(source.content) };
  }, [source]);
  const members = useMemo(() => {
    if (!parsed) return [];
    return items.filter(m => m.id !== projectId && (parsed.all || parsed.ids.has(m.id)));
  }, [items, parsed, projectId]);
  const rows = useMemo(() => filterThinks(members, query), [members, query]);
  const choose = (id: string) => {
    selectProject(id);
    setMarked(new Set());
    setQuery('');
    setCreating(false);
    setView('list');
  };
  const tab = (next: typeof view) => {
    setExpanded(!expanded || next !== view);
    setView(next);
  };
  const add = async () => {
    const title = name.trim();
    if (!title || isRootProjectTitle(title)) { props.message('別のプロジェクト名を入力してください'); return; }
    // 所属情報は変更せず、既存の文書は # 参照 に列挙する。
    const refs = items.filter(m => props.checked?.has(m.id) || marked.has(m.id))
      .map(m => ({ id: m.id, contentType: m.category, title: m.title }));
    const content = setProjectReferences(serializeProject({ title }), refs);
    const id = await props.create(title, 'project', content.slice(content.indexOf('\n') + 1));
    if (id) { setName(''); choose(id); }
  };
  return <div className="seeds-panel lite-side" data-key-panel="Seeds"
    onDragOver={e => { if (isThinkDrag(e.dataTransfer)) e.preventDefault(); }}
    onDrop={e => {
      const id = e.dataTransfer.getData(THINK_DRAG_TYPE);
      if (!id) return;
      e.preventDefault();
      const meta = items.find(m => m.id === id);
      if (meta && projectKind(meta.category) && !isRootProjectTitle(meta.title)) { choose(id); setExpanded(true); }
      else props.message('Seeds にプロジェクトをドロップすると資料を表示できます');
    }}>
    <LiteTabBar panelId="seeds" isOpen={expanded} bottomLabel={project?.title}
      onToggle={step => step && expanded && width > 200 ? resize(Math.max(200, width - 80)) : setExpanded(!expanded)}>
      <LiteTabButton active={view === 'list'} tip="Think一覧" label="SeedsThinkList" onClick={() => tab('list')}><Files size={16} /></LiteTabButton>
      <LiteTabButton active={view === 'project'} tip="プロジェクト" label="SeedsProject" onClick={() => tab('project')}><Target size={16} /></LiteTabButton>
    </LiteTabBar>
    {expanded && <>
      <PanelArea panelId="seeds" isOpen width={width}>
        <div className="seeds-area">
          <div className="panel-title-row seeds-area__title-row">Seeds&gt;{view === 'list' ? 'Think一覧' : 'プロジェクト'}</div>
          <div className="menu-ribbon seeds-menu-ribbon">
            <button className="menu-ribbon__btn" disabled={!vault || vault.readOnly} onClick={() => setCreating(!creating)}
              aria-label="プロジェクトを作成" data-tip="チェックした資料を参照するプロジェクトを作成"><FolderPlus size={14} /></button>
            <button className="menu-ribbon__btn" disabled={!project} onClick={() => void props.openThink(projectId)}
              aria-label="プロジェクトを開く" data-tip="Workingで開く"><NotebookPen size={14} /></button>
            <span className="menu-ribbon__spacer" />
            {parsed && <span>{parsed.state}　{rows.length}/{members.length}</span>}
          </div>
          {creating && <form className="side-form" onSubmit={e => { e.preventDefault(); void add(); }}>
            <input autoFocus aria-label="プロジェクト名" placeholder="プロジェクト名" value={name} onChange={e => setName(e.target.value)} />
            <small>両一覧でチェックした資料を「参照」に追加します。</small>
            <button disabled={!name.trim()}>作成</button>
          </form>}
          <div className="seeds-area__thought-strip">
            <Target size={14} />
            <select aria-label="Seedsのプロジェクト" value={project?.id ?? ''} onChange={e => choose(e.target.value)}>
              <option value="">プロジェクトを選択</option>
              {projects.map(p => <option key={p.id} value={p.id}>{p.title || p.id}</option>)}
            </select>
          </div>
          {error ? <p className="side-note">{error}</p> : !project ?
            <p className="side-note">プロジェクトを選択するか、左の一覧からドロップしてください。</p> :
            !source ? <p className="side-note">読み込み中…</p> :
            view === 'project' ? <div className="side-reading">
              <LiteMarkdownView key={projectId} content={source.content} settings={props.editor} closedHeadings={undefined} onOpenText={props.openText} />
            </div> : <>
              <input className="side-filter" aria-label="Seedsの絞り込み" placeholder="タイトル・キーワードで絞り込み…" value={query} onChange={e => setQuery(e.target.value)} />
              <LiteThoughtsList items={rows} fields={fields} checked={marked} singleClick openId={doc?.id ?? null}
                onCheck={(values, value) => {
                  const next = new Set(marked);
                  for (const m of values) { if (value) next.add(m.id); else next.delete(m.id); }
                  setMarked(next);
                }} onOpen={props.openThink} onMessage={props.message} />
            </>}
        </div>
      </PanelArea>
      <Splitter onResize={dx => resize(Math.max(200, Math.min(600, width + dx)))} />
    </>}
  </div>;
}
