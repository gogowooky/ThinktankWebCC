/**
 * e2e/helpers/app.ts
 * テスト用の ThinkファイルFolder（ローカル運用モード）に Think を用意し、Electron 版を起動する。
 * 設定とデータは一時フォルダに置き（TT_USER_DATA_DIR）、利用者の %APPDATA%\thinktank などには触れない。
 * ローカル運用モードは Firebase に接続しないので、ネットワークやログインなしで動かせる。
 */
import { _electron as electron, type ElectronApplication, type Page } from '@playwright/test';
import { createRequire } from 'node:module';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const appMode = require(join(repoRoot, 'electron', 'appMode.cjs')) as {
  prepareLocalVaultDir: (dir: string) => void;
  saveAppMode: (dir: string, mode: { storageMode: string; localVaultDir: string }) => void;
};
const { VaultEngine } = require(join(repoRoot, 'electron', 'vaultEngine.cjs')) as {
  VaultEngine: new (opts: Record<string, unknown>) => {
    saveRecord: (payload: Record<string, unknown>) => unknown;
  };
};

export interface SeedThink {
  thinkid: string;
  /** 1行目がタイトルになる */
  content: string;
}

export interface LaunchedApp {
  app: ElectronApplication;
  win: Page;
  /** Think の .md が置かれるフォルダ */
  thinksDir: string;
  close: () => Promise<void>;
}

export async function launchApp(thinks: SeedThink[]): Promise<LaunchedApp> {
  if (!existsSync(join(repoRoot, 'dist', 'index.html'))) {
    throw new Error('画面（dist/）がありません。先に npm run build を実行してください。');
  }
  const root = mkdtempSync(join(tmpdir(), 'tt-e2e-'));
  const userDataDir = join(root, 'userData');
  const localVaultDir = join(root, 'thinkfiles');
  appMode.prepareLocalVaultDir(localVaultDir);
  appMode.saveAppMode(userDataDir, { storageMode: 'local', localVaultDir });
  const engine = new VaultEngine({
    userDataDir, appRootDir: repoRoot, defaultVaultDir: join(root, 'backup'),
    deviceIdPrefix: 'e2e', autoIndexRefresh: false, localVaultRoot: localVaultDir,
  });
  for (const think of thinks) {
    engine.saveRecord({ thinkid: think.thinkid, category: 'memo', fullContent: think.content, keywords: '', relatedIds: '' });
  }

  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) if (v !== undefined) env[k] = v;
  // 開発用の起動（Vite の画面を読む）にならないようにする
  delete env.NODE_ENV;
  delete env.ELECTRON_DEV;
  delete env.TT_SELFTEST;
  Object.assign(env, { TT_USER_DATA_DIR: userDataDir, THINKTANK_VAULT_DIR: join(root, 'backup') });

  const app = await electron.launch({
    args: ['--no-sandbox', join(repoRoot, 'electron', 'main.cjs')],
    cwd: repoRoot,
    env,
  });
  const win = await app.firstWindow();
  // 画面の配置が環境で変わらないよう、窓の大きさをそろえる
  await app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows()[0];
    w.setSize(1400, 900);
    w.center();
  });
  return {
    app,
    win,
    thinksDir: join(localVaultDir, 'thinks'),
    close: async () => {
      await app.close().catch(() => {});
      rmSync(root, { recursive: true, force: true });
    },
  };
}

/** Thinktank パネルの一覧にメモを出す（既定の種別フィルターは project だけ） */
export async function showMemosInThinktankList(win: Page): Promise<void> {
  const memoButton = win.locator('.thinktank-panel .tt-search-bar__type-btn[aria-label="メモ"]');
  await memoButton.click();
}
