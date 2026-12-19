/**
 * webview2Host.ts
 * WebView2 のメッセージ（window.chrome.webview）でホスト（lite/host/LiteHost.cs）に依頼する。
 * 依頼ごとに id を付け、同じ id の応答で Promise を解決する。
 */
import type {
  BodySearchHits, CliJobEvent, CliLogin, CliStatus, HostHello, ListProgress, LiteHost, ThinkFileHead, ThinkFileRaw, VaultInfo,
} from './hostTypes';

interface WebViewMessageEvent { data: unknown }

interface WebViewBridge {
  postMessage(message: unknown): void;
  /** 追加オブジェクト（File）を添えて送る。ホストはそこからフルパスを読む */
  postMessageWithAdditionalObjects(message: unknown, additionalObjects: ArrayLike<unknown>): void;
  addEventListener(type: 'message', listener: (event: WebViewMessageEvent) => void): void;
}

interface HostReply { id: number; ok: boolean; result?: unknown; error?: string }
interface HostEvent { event: string }

declare global {
  interface Window {
    chrome?: { webview?: WebViewBridge };
  }
}

export function getWebViewBridge(): WebViewBridge | null {
  return window.chrome?.webview ?? null;
}

function isReply(data: unknown): data is HostReply {
  return typeof data === 'object' && data !== null && typeof (data as HostReply).id === 'number';
}

function isEvent(data: unknown): data is HostEvent {
  return typeof data === 'object' && data !== null && typeof (data as HostEvent).event === 'string';
}

function isCliJobEvent(data: HostEvent): data is CliJobEvent {
  return (data.event === 'cliOutput' || data.event === 'cliDone') && typeof (data as { jobId?: unknown }).jobId === 'number';
}

function isListProgress(data: HostEvent): data is HostEvent & ListProgress {
  const d = data as { phase?: unknown; done?: unknown; total?: unknown };
  return data.event === 'listProgress' && typeof d.phase === 'string' && typeof d.done === 'number' && typeof d.total === 'number';
}

export function createWebView2Host(bridge: WebViewBridge): LiteHost {
  let nextId = 1;
  const pending = new Map<number, { resolve: (value: unknown) => void; reject: (err: Error) => void }>();
  const beforeCloseHandlers: (() => void)[] = [];
  const cliHandlers: ((event: CliJobEvent) => void)[] = [];
  const listHandlers: ((progress: ListProgress) => void)[] = [];

  bridge.addEventListener('message', (event) => {
    const data = event.data;
    if (isReply(data)) {
      const waiter = pending.get(data.id);
      if (!waiter) return;
      pending.delete(data.id);
      if (data.ok) waiter.resolve(data.result ?? null);
      else waiter.reject(new Error(data.error ?? 'ホストでエラーが起きました'));
    } else if (isEvent(data) && data.event === 'beforeClose') {
      for (const handler of beforeCloseHandlers) handler();
    } else if (isEvent(data) && isCliJobEvent(data)) {
      for (const handler of [...cliHandlers]) handler(data);
    } else if (isEvent(data) && isListProgress(data)) {
      const progress: ListProgress = { phase: data.phase, done: data.done, total: data.total };
      for (const handler of [...listHandlers]) handler(progress);
    }
  });

  function call<T>(op: string, args: Record<string, unknown> = {}, files?: readonly File[]): Promise<T> {
    const id = nextId++;
    return new Promise<T>((resolve, reject) => {
      pending.set(id, { resolve: (v) => resolve(v as T), reject });
      const message = { id, op, args };
      if (files && files.length > 0) bridge.postMessageWithAdditionalObjects(message, files);
      else bridge.postMessage(message);
    });
  }

  return {
    kind: 'webview2',
    hello: () => call<HostHello>('hello'),
    ready: () => call<void>('ready'),
    setTitle: (title) => call<void>('setTitle', { title }),
    saveSettings: (text) => call<void>('saveSettings', { text }),
    pickFolder: (initial) => call<string | null>('pickFolder', { initial }),
    openVault: (root, create = false) => call<VaultInfo>('openVault', { root, create }),
    listThinks: (rebuild = false) => call<ThinkFileHead[]>('listThinks', { rebuild }),
    onListProgress: (handler) => {
      listHandlers.push(handler);
      return () => {
        const i = listHandlers.indexOf(handler);
        if (i >= 0) listHandlers.splice(i, 1);
      };
    },
    readThink: (id) => call<ThinkFileRaw | null>('readThink', { id }),
    searchBodies: (terms) => call<BodySearchHits>('searchBodies', { terms }),
    cliStatus: () => call<CliStatus[]>('cliStatus'),
    cliLoginCheck: (id, force = false) => call<CliLogin>('cliLoginCheck', { id, force }),
    cliRun: (id, prompt) => call<{ jobId: number }>('cliRun', { id, prompt }),
    cliCancel: (jobId) => call<boolean>('cliCancel', { jobId }),
    onCliEvent: (handler) => {
      cliHandlers.push(handler);
      return () => {
        const i = cliHandlers.indexOf(handler);
        if (i >= 0) cliHandlers.splice(i, 1);
      };
    },
    writeThink: (id, md, support) => call<{ mtimeMs: number }>('writeThink', { id, md, support }),
    trashThink: (id) => call<void>('trashThink', { id }),
    stashThink: (id, reason) => call<boolean>('stashThink', { id, reason }),
    readIndexShard: (deviceId) => call<string | null>('readIndexShard', { deviceId }),
    writeIndexShard: (deviceId, text) => call<void>('writeIndexShard', { deviceId, text }),
    openExternal: (target) => call<void>('openExternal', { target }),
    droppedFiles: (files) => (files.length > 0 ? call<string[]>('droppedFiles', {}, files) : Promise.resolve([])),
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
