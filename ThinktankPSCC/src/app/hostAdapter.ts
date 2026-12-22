import type { StatusScope } from '../registry/types.ts';
import { parseMdRecord, serializeMdRecord } from '../vault/mdFormat.ts';

export interface PsccHostHello {
  readonly version: string;
  readonly machineName: string;
  readonly productName: string;
  readonly dataDir: string;
}

export type PsccVaultKind = 'local' | 'backup' | 'plain';

export interface PsccVaultInfo {
  readonly root: string;
  readonly kind: PsccVaultKind;
  readonly thinksDir: string;
  readonly isReadOnly: boolean;
}

export interface PsccThinkHead {
  readonly id: string;
  readonly head: string;
  readonly mtimeMs: number;
  readonly size: number;
}

export interface PsccThinkRaw {
  readonly md: string;
  readonly mtimeMs: number;
}

export interface PsccWriteResult {
  readonly mtimeMs: number;
  readonly backupFile?: string | null;
}

export interface PsccHost {
  readonly kind: 'webview2' | 'memory';
  hello(): Promise<PsccHostHello>;
  ready(): Promise<void>;
  setTitle(title: string): Promise<void>;
  pickFolder(initial: string): Promise<string | null>;
  openVault(root: string, create?: boolean): Promise<PsccVaultInfo>;
  listThinks(): Promise<PsccThinkHead[]>;
  readThink(id: string): Promise<PsccThinkRaw | null>;
  writeThink(id: string, md: string, backupBeforeOverwrite?: boolean): Promise<PsccWriteResult>;
  stashThink(id: string, reason: string): Promise<string | null>;
  searchBodies(terms: readonly string[]): Promise<Record<string, number[]>>;
  loadPersistedStatus(scope: StatusScope): Promise<string | null>;
  savePersistedStatus(scope: StatusScope, text: string): Promise<void>;
  closeWindow(): Promise<void>;
  onBeforeClose(handler: () => void): () => void;
}

// ── WebView2 Bridge (window.chrome.webview -> ThinktankPSCC/host/Window.ps1) ──

export interface WebViewBridge {
  postMessage(message: unknown): void;
  addEventListener(type: 'message', listener: (event: { data: unknown }) => void): void;
}

interface HostReply {
  id: number;
  ok: boolean;
  result?: unknown;
  error?: string;
}

interface HostEvent {
  event: string;
}

declare global {
  interface Window {
    chrome?: { webview?: WebViewBridge };
  }
}

export function getWebViewBridge(): WebViewBridge | null {
  if (typeof window === 'undefined') return null;
  return window.chrome?.webview ?? null;
}

export function createWebView2PsccHost(bridge: WebViewBridge): PsccHost {
  let nextId = 1;
  const pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
  const beforeCloseHandlers: (() => void)[] = [];

  bridge.addEventListener('message', (event) => {
    const data = event.data;
    if (typeof data !== 'object' || data === null) return;
    if (typeof (data as HostReply).id === 'number') {
      const reply = data as HostReply;
      const waiter = pending.get(reply.id);
      if (!waiter) return;
      pending.delete(reply.id);
      if (reply.ok) waiter.resolve(reply.result ?? null);
      else waiter.reject(new Error(reply.error ?? 'Host error'));
    } else if ((data as HostEvent).event === 'beforeClose') {
      for (const h of [...beforeCloseHandlers]) h();
    }
  });

  function call<T>(op: string, args: Record<string, unknown> = {}): Promise<T> {
    const id = nextId++;
    return new Promise<T>((resolve, reject) => {
      pending.set(id, { resolve: (v) => resolve(v as T), reject });
      bridge.postMessage({ id, op, args });
    });
  }

  return {
    kind: 'webview2',
    hello: () => call<PsccHostHello>('hello'),
    ready: () => call<void>('ready'),
    setTitle: (title) => call<void>('setTitle', { title }),
    pickFolder: (initial) => call<string | null>('pickFolder', { initial }),
    openVault: (root, create = false) => call<PsccVaultInfo>('openVault', { root, create }),
    listThinks: () => call<PsccThinkHead[]>('listThinks'),
    readThink: (id) => call<PsccThinkRaw | null>('readThink', { id }),
    writeThink: (id, md, backupBeforeOverwrite = true) =>
      call<PsccWriteResult>('writeThink', { id, md, backupBeforeOverwrite }),
    stashThink: (id, reason) => call<string | null>('stashThink', { id, reason }),
    searchBodies: (terms) => call<Record<string, number[]>>('searchBodies', { terms }),
    loadPersistedStatus: (scope) => call<string | null>('loadPersistedStatus', { scope }),
    savePersistedStatus: (scope, text) => call<void>('savePersistedStatus', { scope, text }),
    closeWindow: () => call<void>('closeWindow'),
    onBeforeClose: (handler) => {
      beforeCloseHandlers.push(handler);
      return () => {
        const i = beforeCloseHandlers.indexOf(handler);
        if (i >= 0) beforeCloseHandlers.splice(i, 1);
      };
    },
  };
}

// ── In-Memory / Browser LocalStorage Host (for browser dev & automated tests) ──

export interface MemoryHostOptions {
  readonly vaultRoot?: string;
  readonly isReadOnly?: boolean;
  readonly initialFiles?: Readonly<Record<string, string>>;
  readonly useLocalStorage?: boolean;
  readonly storagePrefix?: string;
}

export interface MemoryPsccHost extends PsccHost {
  readonly files: Map<string, { md: string; mtimeMs: number }>;
  readonly trash: Map<string, string>;
  readonly persistedBuckets: Map<string, string>;
  triggerBeforeClose(): void;
}

function defaultSampleFiles(): Record<string, string> {
  const now = '2026-12-22T09:00:00.000Z';
  return {
    '2026-12-22-090000': serializeMdRecord({
      thinkid: '2026-12-22-090000',
      category: 'memo',
      title: 'ThinktankPSCC 段階1 試作ノート',
      keywords: 'pscc,stage1,prototype',
      createdAt: now,
      updatedAt: now,
      body:
        '# ThinktankPSCC 段階1 試作ノート\n\n' +
        '- ローカル `.md` 正本を一覧・閲覧・新規作成・編集保存できます。\n' +
        '- 操作はすべて Action / Status レジストリ経由で実行されます。\n' +
        '- `Alt+O` で ExOpt モードに入り、`L` で行番号、`W` で折り返しを切り替えます。\n',
    }),
    '2026-12-22-090500': serializeMdRecord({
      thinkid: '2026-12-22-090500',
      category: 'memo',
      title: 'MCP連携テスト用メモ',
      keywords: 'mcp,vault',
      createdAt: now,
      updatedAt: now,
      body:
        '# MCP連携テスト用メモ\n\n' +
        'AI CLI から MCP サーバー経由で Vault を検索・閲覧・作成・更新できます。\n' +
        '既存Thinkを書き換える際は、直前の版が `trash/` に自動保存されます。\n',
    }),
  };
}

export function createMemoryPsccHost(options: MemoryHostOptions = {}): MemoryPsccHost {
  const storagePrefix = options.storagePrefix ?? 'thinktank-pscc-stage1:';
  const useStorage = Boolean(options.useLocalStorage && typeof localStorage !== 'undefined');
  const persistedBuckets = new Map<string, string>();
  const files = new Map<string, { md: string; mtimeMs: number }>();
  const trash = new Map<string, string>();
  const beforeCloseHandlers: (() => void)[] = [];

  const seed = options.initialFiles ?? defaultSampleFiles();
  let seedMtime = Date.now() - 1000;
  for (const [id, md] of Object.entries(seed)) {
    files.set(id, { md, mtimeMs: seedMtime++ });
  }

  let currentVault: PsccVaultInfo | null = null;
  const defaultRoot = options.vaultRoot ?? '/memory-vault';

  function storageKey(scope: StatusScope): string {
    if (scope === 'vault') return `${storagePrefix}vault:${currentVault?.root ?? ''}`;
    return `${storagePrefix}${scope}`;
  }

  return {
    kind: 'memory',
    files,
    trash,
    persistedBuckets,
    triggerBeforeClose() {
      for (const h of [...beforeCloseHandlers]) h();
    },
    async hello() {
      return {
        version: '0.1.0-stage1',
        machineName: 'local-memory',
        productName: 'ThinktankPSCC',
        dataDir: '(memory)',
      };
    },
    async ready() {},
    async setTitle(title: string) {
      if (typeof document !== 'undefined') document.title = title;
    },
    async pickFolder(initial: string) {
      return initial || defaultRoot;
    },
    async openVault(root: string) {
      const normalized = root.trim() || defaultRoot;
      currentVault = {
        root: normalized,
        kind: options.isReadOnly ? 'backup' : 'local',
        thinksDir: `${normalized}/thinks`,
        isReadOnly: Boolean(options.isReadOnly),
      };
      return currentVault;
    },
    async listThinks() {
      if (!currentVault) throw new Error('Vault is not open');
      const heads: PsccThinkHead[] = [];
      for (const [id, entry] of files.entries()) {
        heads.push({
          id,
          head: entry.md.slice(0, 4096),
          mtimeMs: entry.mtimeMs,
          size: new TextEncoder().encode(entry.md).byteLength,
        });
      }
      return heads;
    },
    async readThink(id: string) {
      const entry = files.get(id);
      return entry ? { md: entry.md, mtimeMs: entry.mtimeMs } : null;
    },
    async writeThink(id: string, md: string, backupBeforeOverwrite = true) {
      if (!currentVault) throw new Error('Vault is not open');
      if (currentVault.isReadOnly) throw new Error('Vault is read-only');
      let backupFile: string | null = null;
      const existing = files.get(id);
      if (existing && backupBeforeOverwrite) {
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        backupFile = `${id}.ui-before-save-${stamp}.md`;
        trash.set(backupFile, existing.md);
      }
      const mtimeMs = Date.now();
      files.set(id, { md, mtimeMs });
      return { mtimeMs, backupFile };
    },
    async stashThink(id: string, reason: string) {
      const existing = files.get(id);
      if (!existing) return null;
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const name = `${id}.${reason}-${stamp}.md`;
      trash.set(name, existing.md);
      return name;
    },
    async searchBodies(terms: readonly string[]) {
      const lowered = terms.map((t) => t.toLowerCase()).filter(Boolean);
      const result: Record<string, number[]> = {};
      if (lowered.length === 0) return result;
      for (const [id, entry] of files.entries()) {
        const parsed = parseMdRecord(entry.md, id);
        const body = parsed.body.toLowerCase();
        const hits: number[] = [];
        for (let i = 0; i < lowered.length; i++) {
          if (body.includes(lowered[i])) hits.push(i);
        }
        if (hits.length > 0) result[id] = hits;
      }
      return result;
    },
    async loadPersistedStatus(scope: StatusScope) {
      if (scope === 'vault' && !currentVault) return null;
      const key = storageKey(scope);
      if (useStorage) {
        try {
          return localStorage.getItem(key);
        } catch {
          return persistedBuckets.get(key) ?? null;
        }
      }
      return persistedBuckets.get(key) ?? null;
    },
    async savePersistedStatus(scope: StatusScope, text: string) {
      if (scope === 'vault' && !currentVault) return;
      const key = storageKey(scope);
      persistedBuckets.set(key, text);
      if (useStorage) {
        try {
          localStorage.setItem(key, text);
        } catch {
          // ignore storage quota errors
        }
      }
    },
    async closeWindow() {},
    onBeforeClose(handler: () => void) {
      beforeCloseHandlers.push(handler);
      return () => {
        const i = beforeCloseHandlers.indexOf(handler);
        if (i >= 0) beforeCloseHandlers.splice(i, 1);
      };
    },
  };
}
