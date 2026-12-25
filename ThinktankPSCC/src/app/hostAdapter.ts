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

export interface PsccHtmlFileItem {
  readonly path: string;
  readonly name: string;
  readonly size: number;
  readonly mtimeMs: number;
}

export interface PsccHtmlRaw {
  readonly path: string;
  readonly html: string;
  readonly mtimeMs: number;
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
  readThinks?(ids: readonly string[]): Promise<Record<string, PsccThinkRaw>>;
  writeThink(id: string, md: string, backupBeforeOverwrite?: boolean): Promise<PsccWriteResult>;
  stashThink(id: string, reason: string): Promise<string | null>;
  searchBodies(terms: readonly string[]): Promise<Record<string, number[]>>;
  listHtmlFiles(): Promise<PsccHtmlFileItem[]>;
  readHtmlFile(relPath: string): Promise<PsccHtmlRaw | null>;
  loadPersistedStatus(scope: StatusScope): Promise<string | null>;
  savePersistedStatus(scope: StatusScope, text: string): Promise<void>;
  openExternal(target: string): Promise<void>;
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
    listThinks: async () => {
      const res = await call<PsccThinkHead[] | PsccThinkHead | null>('listThinks');
      if (Array.isArray(res)) return res;
      return res ? [res] : [];
    },
    readThink: (id) => call<PsccThinkRaw | null>('readThink', { id }),
    readThinks: async (ids) => {
      if (ids.length === 0) return {};
      const res = await call<Record<string, PsccThinkRaw> | null>('readThinks', { ids: [...ids] });
      return res && typeof res === 'object' ? res : {};
    },
    writeThink: (id, md, backupBeforeOverwrite = true) =>
      call<PsccWriteResult>('writeThink', { id, md, backupBeforeOverwrite }),
    stashThink: (id, reason) => call<string | null>('stashThink', { id, reason }),
    searchBodies: (terms) => call<Record<string, number[]>>('searchBodies', { terms }),
    listHtmlFiles: async () => {
      const res = await call<PsccHtmlFileItem[] | PsccHtmlFileItem | null>('listHtmlFiles');
      if (Array.isArray(res)) return res;
      return res ? [res] : [];
    },
    readHtmlFile: (relPath) => call<PsccHtmlRaw | null>('readHtmlFile', { path: relPath }),
    loadPersistedStatus: (scope) => call<string | null>('loadPersistedStatus', { scope }),
    savePersistedStatus: (scope, text) => call<void>('savePersistedStatus', { scope, text }),
    openExternal: (target) => call<void>('openExternal', { target }),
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
  readonly initialHtmlFiles?: Readonly<Record<string, string>>;
  readonly useLocalStorage?: boolean;
  readonly storagePrefix?: string;
}

export interface MemoryPsccHost extends PsccHost {
  readonly files: Map<string, { md: string; mtimeMs: number }>;
  readonly htmlFiles: Map<string, { html: string; mtimeMs: number }>;
  readonly trash: Map<string, string>;
  readonly persistedBuckets: Map<string, string>;
  readonly openedExternals: string[];
  triggerBeforeClose(): void;
}

function normalizeSafeHtmlRelPath(rawPath: string): string {
  const normalized = rawPath.trim().replace(/\\/g, '/').replace(/^\.\//, '');
  if (
    !normalized ||
    normalized.includes('\0') ||
    normalized.startsWith('/') ||
    /^[A-Za-z]:/.test(normalized) ||
    /^[A-Za-z][A-Za-z0-9+.-]*:\/\//.test(normalized)
  ) {
    throw new Error(`Vault外のHTMLパスは拒否されました: ${rawPath}`);
  }
  const parts = normalized.split('/').filter(Boolean);
  if (parts.length === 0 || parts.some((p) => p === '..' || p === '.')) {
    throw new Error(`Vault外のHTMLパスは拒否されました: ${rawPath}`);
  }
  const clean = parts.join('/');
  if (!/\.html?$/i.test(clean)) {
    throw new Error(`HTMLファイル(.html/.htm)のみ読み込めます: ${rawPath}`);
  }
  return clean;
}

function defaultSampleFiles(): Record<string, string> {
  const now = '2026-12-22T09:00:00.000Z';
  return {
    '2026-12-22-090000': serializeMdRecord({
      thinkid: '2026-12-22-090000',
      category: 'memo',
      title: 'ThinktankPSCC 段階2 マルチペイン試作ノート',
      keywords: 'pscc,stage2,pane',
      createdAt: now,
      updatedAt: now,
      body:
        '# ThinktankPSCC 段階2 マルチペイン試作ノート\n\n' +
        '- 3つ以上のペイン（編集 / 参照 / HTML）を同時に並べて操作できます。\n' +
        '- `Alt+A` で ExApp に入り、`D`/`A`（パネル移動）、`N`/`P`（ペイン移動）、`Shift+P`/`Shift+N`（先頭/末尾ペイン）、`M`（ペインモード切替）、`Esc` で解除します。\n' +
        '- `Alt+O` で ExOpt に入り、`L` で行番号、`W` で折り返しを切り替えます。\n\n' +
        '```html\n' +
        '<div style="font-family:sans-serif;padding:12px;">\n' +
        '  <h2 style="color:#1d618f;margin-top:0;">Think本文内HTMLプレビュー</h2>\n' +
        '  <p>このブロックは Think の Markdown 本文から抽出された HTML です（スクリプト無効・外部接続なし）。</p>\n' +
        '</div>\n' +
        '```\n',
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

function defaultSampleHtmlFiles(): Record<string, string> {
  return {
    'html/stage2-sample.html':
      '<!doctype html>\n' +
      '<html lang="ja">\n' +
      '<head><meta charset="UTF-8"><title>Vault内サンプルHTML</title>\n' +
      '<style>body{font-family:sans-serif;margin:16px;background:#f8fafc;color:#1e293b;}' +
      '.card{background:#fff;border:1px solid #cbd5e1;border-radius:8px;padding:14px;}' +
      'h1{font-size:18px;margin:0 0 8px;color:#0f4c81;}</style></head>\n' +
      '<body><div class="card"><h1>Vault内 HTML 表示サンプル</h1>' +
      '<p>ローカル Vault 内の <code>html/stage2-sample.html</code> をサンドボックス表示しています。</p>' +
      '<p>スクリプト実行は既定で無効化され、外部URLへの接続はすべて遮断されます。</p>' +
      '</div></body></html>\n',
  };
}

export function createMemoryPsccHost(options: MemoryHostOptions = {}): MemoryPsccHost {
  const storagePrefix = options.storagePrefix ?? 'thinktank-pscc-stage1:';
  const useStorage = Boolean(options.useLocalStorage && typeof localStorage !== 'undefined');
  const persistedBuckets = new Map<string, string>();
  const files = new Map<string, { md: string; mtimeMs: number }>();
  const htmlFiles = new Map<string, { html: string; mtimeMs: number }>();
  const trash = new Map<string, string>();
  const openedExternals: string[] = [];
  const beforeCloseHandlers: (() => void)[] = [];

  const seed = options.initialFiles ?? defaultSampleFiles();
  let seedMtime = Date.now() - 1000;
  for (const [id, md] of Object.entries(seed)) {
    files.set(id, { md, mtimeMs: seedMtime++ });
  }

  const htmlSeed = options.initialHtmlFiles ?? defaultSampleHtmlFiles();
  for (const [relPath, html] of Object.entries(htmlSeed)) {
    const clean = normalizeSafeHtmlRelPath(relPath);
    htmlFiles.set(clean, { html, mtimeMs: seedMtime++ });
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
    htmlFiles,
    trash,
    persistedBuckets,
    openedExternals,
    triggerBeforeClose() {
      for (const h of [...beforeCloseHandlers]) h();
    },
    async hello() {
      return {
        version: '0.2.0-stage2',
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
    async readThinks(ids: readonly string[]) {
      const out: Record<string, PsccThinkRaw> = {};
      for (const id of ids) {
        const entry = files.get(id);
        if (entry) out[id] = { md: entry.md, mtimeMs: entry.mtimeMs };
      }
      return out;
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
    async listHtmlFiles() {
      if (!currentVault) throw new Error('Vault is not open');
      const items: PsccHtmlFileItem[] = [];
      for (const [relPath, entry] of htmlFiles.entries()) {
        const parts = relPath.split('/');
        items.push({
          path: relPath,
          name: parts[parts.length - 1] ?? relPath,
          size: new TextEncoder().encode(entry.html).byteLength,
          mtimeMs: entry.mtimeMs,
        });
      }
      items.sort((a, b) => a.path.localeCompare(b.path));
      return items;
    },
    async readHtmlFile(relPath: string) {
      if (!currentVault) throw new Error('Vault is not open');
      const clean = normalizeSafeHtmlRelPath(relPath);
      const entry = htmlFiles.get(clean);
      return entry ? { path: clean, html: entry.html, mtimeMs: entry.mtimeMs } : null;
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
    async openExternal(target: string) {
      const cleaned = target.trim();
      if (!cleaned) return;
      openedExternals.push(cleaned);
      if (typeof window !== 'undefined' && /^https?:\/\//i.test(cleaned)) {
        window.open(cleaned, '_blank', 'noopener,noreferrer');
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
