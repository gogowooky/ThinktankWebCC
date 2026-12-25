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

export interface PsccCliStatusItem {
  readonly id: string;
  readonly installed: boolean;
  readonly runnable: boolean;
}

export interface PsccCliLoginResult {
  readonly id: string;
  readonly login: 'logged-in' | 'logged-out' | 'unknown';
}

export interface PsccCliRunResult {
  readonly jobId: number;
}

export type PsccCliEvent =
  | {
      readonly event: 'cliOutput';
      readonly jobId: number;
      readonly stream: 'stdout' | 'stderr';
      readonly text: string;
    }
  | {
      readonly event: 'cliDone';
      readonly jobId: number;
      readonly exitCode: number | null;
      readonly timedOut: boolean;
      readonly canceled: boolean;
      readonly error: string | null;
    };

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
  getCliStatus?(): Promise<PsccCliStatusItem[]>;
  cliLoginCheck?(cliId: string, force?: boolean): Promise<PsccCliLoginResult>;
  cliRun?(cliId: string, prompt: string): Promise<PsccCliRunResult>;
  cliCancel?(jobId: number): Promise<boolean>;
  onCliEvent?(handler: (event: PsccCliEvent) => void): () => void;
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

function isCliEvent(data: unknown): data is PsccCliEvent {
  if (typeof data !== 'object' || data === null) return false;
  const ev = (data as { event?: unknown; jobId?: unknown }).event;
  return (ev === 'cliOutput' || ev === 'cliDone') && typeof (data as { jobId?: unknown }).jobId === 'number';
}

export function createWebView2PsccHost(bridge: WebViewBridge): PsccHost {
  let nextId = 1;
  const pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
  const beforeCloseHandlers: (() => void)[] = [];
  const cliEventHandlers: ((event: PsccCliEvent) => void)[] = [];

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
    } else if (isCliEvent(data)) {
      for (const h of [...cliEventHandlers]) h(data);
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
    getCliStatus: async () => {
      const res = await call<PsccCliStatusItem[] | PsccCliStatusItem | null>('cliStatus');
      if (Array.isArray(res)) return res;
      return res ? [res] : [];
    },
    cliLoginCheck: (cliId, force = false) =>
      call<PsccCliLoginResult>('cliLoginCheck', { id: cliId, force }),
    cliRun: (cliId, prompt) => call<PsccCliRunResult>('cliRun', { id: cliId, prompt }),
    cliCancel: (jobId) => call<boolean>('cliCancel', { jobId }),
    onCliEvent: (handler) => {
      cliEventHandlers.push(handler);
      return () => {
        const i = cliEventHandlers.indexOf(handler);
        if (i >= 0) cliEventHandlers.splice(i, 1);
      };
    },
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

export interface MemoryCliMockOptions {
  readonly statuses?: readonly PsccCliStatusItem[];
  readonly logins?: Readonly<Record<string, 'logged-in' | 'logged-out' | 'unknown'>>;
  readonly runHandler?: (
    cliId: string,
    prompt: string,
    emit: (ev: PsccCliEvent) => void,
    jobId: number,
  ) => (() => void) | void;
}

export interface MemoryHostOptions {
  readonly vaultRoot?: string;
  readonly isReadOnly?: boolean;
  readonly initialFiles?: Readonly<Record<string, string>>;
  readonly initialHtmlFiles?: Readonly<Record<string, string>>;
  readonly useLocalStorage?: boolean;
  readonly storagePrefix?: string;
  readonly cliMock?: MemoryCliMockOptions;
}

export interface MemoryPsccHost extends PsccHost {
  readonly files: Map<string, { md: string; mtimeMs: number }>;
  readonly htmlFiles: Map<string, { html: string; mtimeMs: number }>;
  readonly trash: Map<string, string>;
  readonly persistedBuckets: Map<string, string>;
  readonly openedExternals: string[];
  readonly cliRuns: { cliId: string; prompt: string; jobId: number }[];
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

  const cliEventHandlers: ((event: PsccCliEvent) => void)[] = [];
  const cliRuns: { cliId: string; prompt: string; jobId: number }[] = [];
  const activeCliCancelers = new Map<number, () => void>();
  let nextCliJobId = 1;

  const emitCliEvent = (ev: PsccCliEvent) => {
    if (ev.event === 'cliDone') {
      activeCliCancelers.delete(ev.jobId);
    }
    for (const h of [...cliEventHandlers]) h(ev);
  };

  const defaultCliStatuses: readonly PsccCliStatusItem[] = options.cliMock?.statuses ?? [
    { id: 'claude', installed: true, runnable: true },
    { id: 'codex', installed: true, runnable: true },
    { id: 'antigravity', installed: true, runnable: true },
    { id: 'geminiNotebook', installed: false, runnable: false },
  ];

  const defaultCliLogins: Readonly<Record<string, 'logged-in' | 'logged-out' | 'unknown'>> =
    options.cliMock?.logins ?? {
      claude: 'logged-in',
      codex: 'logged-in',
      antigravity: 'logged-in',
      geminiNotebook: 'unknown',
    };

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
    cliRuns,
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
    async getCliStatus() {
      return defaultCliStatuses.map((s) => ({ ...s }));
    },
    async cliLoginCheck(cliId: string) {
      return { id: cliId, login: defaultCliLogins[cliId] ?? 'unknown' };
    },
    async cliRun(cliId: string, prompt: string) {
      const st = defaultCliStatuses.find((s) => s.id === cliId);
      if (!st || !st.runnable) {
        throw new Error(`この AI CLI は単発実行に対応していません: ${cliId}`);
      }
      if (!prompt.trim()) {
        throw new Error('送信する内容が空です。');
      }
      const jobId = nextCliJobId++;
      cliRuns.push({ cliId, prompt, jobId });

      if (options.cliMock?.runHandler) {
        let customFinished = false;
        const wrappedEmit = (ev: PsccCliEvent) => {
          if (customFinished) return;
          if (ev.event === 'cliDone') customFinished = true;
          emitCliEvent(ev);
        };
        const cleanup = options.cliMock.runHandler(cliId, prompt, wrappedEmit, jobId);
        activeCliCancelers.set(jobId, () => {
          if (customFinished) return;
          customFinished = true;
          if (cleanup) cleanup();
          emitCliEvent({
            event: 'cliDone',
            jobId,
            exitCode: null,
            timedOut: false,
            canceled: true,
            error: null,
          });
        });
        return { jobId };
      }

      const timers: ReturnType<typeof setTimeout>[] = [];
      let finished = false;
      const canceler = () => {
        if (finished) return;
        finished = true;
        for (const t of timers) clearTimeout(t);
        emitCliEvent({
          event: 'cliDone',
          jobId,
          exitCode: null,
          timedOut: false,
          canceled: true,
          error: null,
        });
      };
      activeCliCancelers.set(jobId, canceler);

      const previewLine = prompt.split(/\r?\n/).filter((l) => l.trim()).slice(-1)[0] ?? prompt.trim();
      const simulatedReply = `[${cliId} シミュレーション応答]\n「${previewLine.slice(0, 80)}」を受け取りました。\nWindows 実機（WebView2）ではローカルの ${cliId} CLI へ標準入力経由で送信されます。`;
      if (cliId === 'antigravity') {
        timers.push(
          setTimeout(() => {
            if (finished) return;
            const ndjson = JSON.stringify({
              event: 'result',
              result: { status: 'SUCCESS', response: simulatedReply },
            });
            emitCliEvent({ event: 'cliOutput', jobId, stream: 'stdout', text: `${ndjson}\n` });
            finished = true;
            emitCliEvent({
              event: 'cliDone',
              jobId,
              exitCode: 0,
              timedOut: false,
              canceled: false,
              error: null,
            });
          }, 30),
        );
      } else {
        const chunks = simulatedReply.split('\n');
        chunks.forEach((line, idx) => {
          timers.push(
            setTimeout(() => {
              if (finished) return;
              emitCliEvent({ event: 'cliOutput', jobId, stream: 'stdout', text: `${line}\n` });
            }, 20 * (idx + 1)),
          );
        });
        timers.push(
          setTimeout(() => {
            if (finished) return;
            finished = true;
            emitCliEvent({
              event: 'cliDone',
              jobId,
              exitCode: 0,
              timedOut: false,
              canceled: false,
              error: null,
            });
          }, 20 * (chunks.length + 1)),
        );
      }
      return { jobId };
    },
    async cliCancel(jobId: number) {
      const canceler = activeCliCancelers.get(jobId);
      if (!canceler) return false;
      canceler();
      return true;
    },
    onCliEvent(handler: (event: PsccCliEvent) => void) {
      cliEventHandlers.push(handler);
      return () => {
        const i = cliEventHandlers.indexOf(handler);
        if (i >= 0) cliEventHandlers.splice(i, 1);
      };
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
