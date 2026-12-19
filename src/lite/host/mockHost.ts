/**
 * mockHost.ts
 * ブラウザ（npm run lite:dev）と自動テストで画面を確かめるための、メモリ上のホスト。
 * 実際のホスト（LiteVaultFiles.cs）と同じ規則で振る舞う（ThinkID の検査、Markdownバックアップは保存しない、退避名）。
 */
import { isSafeThinkId, serializeMdRecord } from '../../../shared/vaultFormat';
import { searchBodiesIn } from './bodySearch';
import type { HostHello, ListProgress, LiteHost, ThinkFileHead, ThinkFileRaw, VaultInfo } from './hostTypes';
import { createMockCli } from './mockCli';

interface MockFile { md: string; support: string | null; mtimeMs: number }

export interface MockState {
  files: Map<string, MockFile>;
  trash: Map<string, string>;
  shards: Map<string, string>;
  opened: string[];
  /** 次の droppedFiles が返すパス（テストから Explorer のドロップを再現する） */
  nextDroppedPaths: string[];
  settingsText: string | null;
  kind: VaultInfo['kind'];
  /** cliRun で送られた依頼（テストから確かめる） */
  cliRuns: { id: string; prompt: string }[];
  /** listThinks の呼び出し履歴（再キャッシュ要求かどうかをテストから確かめる） */
  listCalls: { rebuild: boolean }[];
}

declare global {
  interface Window {
    __ttLiteMock?: MockState;
    /** テストが起動前に入れておく Think（id と 1行目がタイトルの本文） */
    /** true の間、再キャッシュは途中（reading 2/4）で止まる。false にすると完了する */
    __ttLiteMockListHold?: boolean;
    __ttLiteMockSeed?: { id: string; content: string; category?: string }[];
  }
}

function headOf(md: string): string {
  const lines = md.split('\n');
  if (lines[0]?.replace(/\r$/, '') !== '---') return `${lines[0] ?? ''}\n`;
  const close = lines.findIndex((line, i) => i > 0 && line.replace(/\r$/, '') === '---');
  if (close < 0) return md;
  return `${lines.slice(0, close + 2).join('\n')}\n`;
}

function sampleSeed(): { id: string; content: string; category?: string }[] {
  return [
    {
      id: '2026-12-01-090000',
      content: [
        'Thinktank Lite の使い方',
        '# 開く',
        '左の一覧のタイトルをクリックすると、右のエディタで開きます。',
        '# リンク',
        '* 別のメモ: [memo:2026-12-02-100000]',
        '* Web: https://example.com',
        '右クリックか Alt+Enter で、カーソルの位置のタグ・URL・パスを開きます。',
        '## 折り畳み',
        '見出しの左の ∨ で畳めます。畳んだ状態は本体と共有します。',
        '# D&D',
        '一覧の行をエディタへドロップすると開き、Alt を押しながらだと [memo:ID] を挿入します。',
      ].join('\n'),
    },
    { id: '2026-12-02-100000', content: '別のメモ\n本文です。**太字** と ~~取り消し~~。\n> コメント行' },
  ];
}

export function createMockHost(): LiteHost {
  const state: MockState = {
    files: new Map(),
    trash: new Map(),
    shards: new Map(),
    opened: [],
    nextDroppedPaths: [],
    settingsText: null,
    kind: 'local',
    cliRuns: [],
    listCalls: [],
  };
  const now = new Date().toISOString();
  for (const seed of window.__ttLiteMockSeed ?? sampleSeed()) {
    const nl = seed.content.indexOf('\n');
    const md = serializeMdRecord({
      thinkid: seed.id,
      category: seed.category ?? 'memo',
      title: nl < 0 ? seed.content : seed.content.slice(0, nl),
      createdAt: now,
      updatedAt: now,
      body: nl < 0 ? '' : seed.content.slice(nl + 1),
    });
    state.files.set(seed.id, { md, support: null, mtimeMs: Date.now() });
  }
  window.__ttLiteMock = state;

  const checkId = (id: string) => {
    if (!isSafeThinkId(id)) throw new Error(`不正な thinkid です: ${id}`);
  };
  const stamp = () => new Date().toISOString().replace(/[:.]/g, '-');
  const beforeClose: (() => void)[] = [];
  const listHandlers: ((progress: ListProgress) => void)[] = [];
  const emitList = (progress: ListProgress) => { for (const h of [...listHandlers]) h(progress); };
  const sleep = (ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms); });

  return {
    kind: 'mock',
    hello: async (): Promise<HostHello> => ({
      version: 'mock', machineName: 'BROWSER', settingsText: state.settingsText, isMainAppRunning: false,
    }),
    ready: async () => {},
    setTitle: async (title) => { document.title = title; },
    saveSettings: async (text) => { state.settingsText = text; },
    pickFolder: async () => 'C:\\Thinktank\\mock',
    openVault: async (root): Promise<VaultInfo> => ({ root, kind: state.kind, thinksDir: `${root}\\thinks`, hasIndex: state.kind !== 'plain' }),
    listThinks: async (rebuild = false): Promise<ThinkFileHead[]> => {
      state.listCalls.push({ rebuild });
      if (rebuild) {
        // 実ホストと同じ順（scanning → reading → saving）で進み具合を流す
        const total = 4;
        emitList({ phase: 'scanning', done: 0, total: 0 });
        for (let done = 1; done <= total; done++) {
          emitList({ phase: 'reading', done, total });
          while (done === 2 && window.__ttLiteMockListHold === true) await sleep(20);
          await sleep(5);
        }
        emitList({ phase: 'saving', done: total, total });
      }
      return [...state.files.entries()].map(([id, f]) => ({
        id, head: headOf(f.md), mtimeMs: f.mtimeMs, size: new TextEncoder().encode(f.md).byteLength, hasSupport: f.support !== null,
      }));
    },
    onListProgress: (handler) => {
      listHandlers.push(handler);
      return () => {
        const i = listHandlers.indexOf(handler);
        if (i >= 0) listHandlers.splice(i, 1);
      };
    },
    readThink: async (id): Promise<ThinkFileRaw | null> => {
      checkId(id);
      const f = state.files.get(id);
      return f ? { md: f.md, support: f.support, mtimeMs: f.mtimeMs } : null;
    },
    searchBodies: async (terms) => searchBodiesIn([...state.files.entries()].map(([id, f]) => [id, f.md]), terms),
    ...createMockCli((run) => { state.cliRuns.push(run); }),
    writeThink: async (id, md, support) => {
      checkId(id);
      if (state.kind === 'backup') throw new Error('Markdownバックアップは簡易版では保存しません。');
      const prev = state.files.get(id);
      if (md === null && !prev) throw new Error(`Think がありません: ${id}`);
      const mtimeMs = md === null && prev ? prev.mtimeMs : Math.max(Date.now(), (prev?.mtimeMs ?? 0) + 1);
      state.files.set(id, { md: md ?? prev?.md ?? '', support: support ?? prev?.support ?? null, mtimeMs });
      return { mtimeMs };
    },
    trashThink: async (id) => {
      checkId(id);
      const f = state.files.get(id);
      if (!f) return;
      state.trash.set(`${id}.deleted-${stamp()}.md`, f.md);
      state.files.delete(id);
    },
    stashThink: async (id, reason) => {
      checkId(id);
      const f = state.files.get(id);
      if (!f) return false;
      state.trash.set(`${id}.${reason}-${stamp()}.md`, f.md);
      return true;
    },
    readIndexShard: async (deviceId) => state.shards.get(deviceId) ?? null,
    writeIndexShard: async (deviceId, text) => { state.shards.set(deviceId, text); },
    openExternal: async (target) => { state.opened.push(target); },
    droppedFiles: async (files) => {
      const paths = state.nextDroppedPaths.length > 0 ? state.nextDroppedPaths : files.map((f) => `C:\\dropped\\${f.name}`);
      state.nextDroppedPaths = [];
      return paths;
    },
    closeWindow: async () => {},
    onBeforeClose: (handler) => {
      beforeClose.push(handler);
      return () => {
        const i = beforeClose.indexOf(handler);
        if (i >= 0) beforeClose.splice(i, 1);
      };
    },
  };
}
