/**
 * fsLiteHost.ts（テスト専用）
 * lite/host/LiteVaultFiles.cs と同じ置き方・退避名で、Node の fs を使うホスト。
 * 簡易版が書いたファイルを本体の VaultEngine で読めるか（互換性）を単体テストで確かめるために使う。
 */
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { searchBodiesIn } from '../host/bodySearch';
import type { LiteHost, ThinkFileHead, VaultInfo } from '../host/hostTypes';

const require = createRequire(import.meta.url);
const fs = require('node:fs') as typeof import('node:fs');

const SAFE_ID_RE = /^[A-Za-z0-9_-]{1,200}$/;

function headOf(md: string): string {
  const lines = md.split('\n');
  if (lines[0]?.replace(/\r$/, '') !== '---') return `${lines[0] ?? ''}\n`;
  const close = lines.findIndex((line, i) => i > 0 && line.replace(/\r$/, '') === '---');
  return close < 0 ? md : `${lines.slice(0, close + 2).join('\n')}\n`;
}

export function createFsLiteHost(root: string, machineName = 'TESTPC'): LiteHost {
  const thinksDir = join(root, 'thinks');
  const trashDir = join(root, 'trash');
  const indexDir = join(root, 'system', 'index');
  const check = (id: string) => {
    if (!SAFE_ID_RE.test(id)) throw new Error(`不正な thinkid です: ${id}`);
  };
  const md = (id: string) => { check(id); return join(thinksDir, `${id}.md`); };
  const sup = (id: string) => { check(id); return join(thinksDir, `${id}.support.json`); };
  const stamp = () => new Date().toISOString().replace(/[:.]/g, '-');
  const trashPath = (id: string, reason: string, ext: string) => {
    const base = join(trashDir, `${id}.${reason}-${stamp()}`);
    let candidate = `${base}${ext}`;
    for (let n = 1; fs.existsSync(candidate); n++) candidate = `${base}-${n}${ext}`;
    return candidate;
  };
  const atomicWrite = (path: string, text: string) => {
    const tmp = `${path}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, text, 'utf8');
    fs.renameSync(tmp, path);
  };

  return {
    kind: 'mock',
    hello: async () => ({ version: 'test', machineName, settingsText: null, isMainAppRunning: false }),
    ready: async () => {},
    setTitle: async () => {},
    saveSettings: async () => {},
    pickFolder: async () => null,
    openVault: async (): Promise<VaultInfo> => {
      for (const d of [thinksDir, trashDir, indexDir]) fs.mkdirSync(d, { recursive: true });
      return { root, kind: 'local', thinksDir, hasIndex: true };
    },
    listThinks: async (): Promise<ThinkFileHead[]> => fs.readdirSync(thinksDir)
      .filter((f) => f.endsWith('.md') && SAFE_ID_RE.test(f.slice(0, -3)))
      .map((f) => {
        const id = f.slice(0, -3);
        const st = fs.statSync(join(thinksDir, f));
        return { id, head: headOf(fs.readFileSync(join(thinksDir, f), 'utf8')), mtimeMs: Math.floor(st.mtimeMs), size: st.size, hasSupport: fs.existsSync(sup(id)) };
      }),
    readThink: async (id) => {
      if (!fs.existsSync(md(id))) return null;
      return {
        md: fs.readFileSync(md(id), 'utf8'),
        support: fs.existsSync(sup(id)) ? fs.readFileSync(sup(id), 'utf8') : null,
        mtimeMs: Math.floor(fs.statSync(md(id)).mtimeMs),
      };
    },
    searchBodies: async (terms) => searchBodiesIn(fs.readdirSync(thinksDir)
      .filter((f) => f.endsWith('.md') && SAFE_ID_RE.test(f.slice(0, -3)))
      .map((f): [string, string] => [f.slice(0, -3), fs.readFileSync(join(thinksDir, f), 'utf8')]), terms),
    cliStatus: async () => [],
    cliLoginCheck: async (id) => ({ id, login: 'unknown' }),
    cliRun: async () => { throw new Error('テスト用ホストは AI CLI を実行しません'); },
    cliCancel: async () => false,
    onCliEvent: () => () => {},
    onListProgress: () => () => {},
    writeThink: async (id, text, support) => {
      if (text !== null) atomicWrite(md(id), text);
      if (support !== null) atomicWrite(sup(id), support);
      return { mtimeMs: Math.floor(fs.statSync(md(id)).mtimeMs) };
    },
    trashThink: async (id) => {
      if (fs.existsSync(md(id))) fs.renameSync(md(id), trashPath(id, 'deleted', '.md'));
      if (fs.existsSync(sup(id))) fs.renameSync(sup(id), trashPath(id, 'deleted', '.support.json'));
    },
    stashThink: async (id, reason) => {
      if (!fs.existsSync(md(id))) return false;
      fs.copyFileSync(md(id), trashPath(id, reason, '.md'));
      return true;
    },
    readIndexShard: async (deviceId) => {
      const p = join(indexDir, `shard-${deviceId}.json`);
      return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null;
    },
    writeIndexShard: async (deviceId, text) => { atomicWrite(join(indexDir, `shard-${deviceId}.json`), text); },
    openExternal: async () => {},
    droppedFiles: async () => [],
    closeWindow: async () => {},
    onBeforeClose: () => () => {},
  };
}
