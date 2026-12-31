// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';

vi.mock('../ThinktankPanel/ThinktankArea', () => ({ ThinktankArea: () => null }));
vi.mock('../SeedsPanel/SeedsArea', () => ({ SeedsArea: () => null }));
vi.mock('../HarvestPanel/HarvestArea', () => ({ HarvestArea: () => null }));

import { ThinktankPanel } from '../ThinktankPanel/ThinktankPanel';
import { SeedsPanel } from '../SeedsPanel/SeedsPanel';
import { HarvestPanel } from '../HarvestPanel/HarvestPanel';
import { TTApplication } from '../../views/TTApplication';
import { TTThink } from '../../models/TTThink';
import { extractVaultDirectoryName } from '../../utils/vaultDisplayName';

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

const PROJECT_A = '2026-10-31-000010';
const PROJECT_B = '2026-10-31-000011';

function addProject(id: string, title: string) {
  const t = new TTThink();
  t.ID = id;
  t.ContentType = 'project';
  t.Content = `${title}\n=`;
  t.markSaved();
  TTApplication.Instance.Models.Vault.AddItem(t);
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  addProject(PROJECT_A, 'プロジェクトA');
  addProject(PROJECT_B, 'プロジェクトB');
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  TTApplication.resetInstance();
  vi.unstubAllGlobals();
  delete (window as unknown as { electronAPI?: unknown }).electronAPI;
});

const labelOf = (panelId: string) =>
  host.querySelector(`.vertical-tab-bar--${panelId} .vertical-tab-bar__label`)?.textContent ?? null;

describe('extractVaultDirectoryName', () => {
  it('ローカルフォルダの末尾ディレクトリ名を取り出し、空ならフォールバックを返す', () => {
    expect(extractVaultDirectoryName('D:\\Dropbox\\MyVault', 'vault_ver2')).toBe('MyVault');
    expect(extractVaultDirectoryName('D:\\Dropbox\\MyVault\\', 'vault_ver2')).toBe('MyVault');
    expect(extractVaultDirectoryName('/home/user/notes/', 'vault_ver2')).toBe('notes');
    expect(extractVaultDirectoryName('', 'vault_ver2')).toBe('vault_ver2');
    expect(extractVaultDirectoryName(null, 'vault_ver2')).toBe('vault_ver2');
  });
});

describe('縦パネルバーのタイトル表示', () => {
  it('Thinktank: project無設定時はVault Directory名、設定時はprojectタイトルを表示する', async () => {
    const app = TTApplication.Instance;
    app.Models.Vault.VaultName = 'vault_ver2';

    await act(async () => root.render(
      <ThinktankPanel app={app} width={240} onResize={() => {}} layoutMode="sipoc" onLayoutModeChange={() => {}} />
    ));
    expect(labelOf('thinktank')).toBe('vault_ver2');

    await act(async () => app.ThinktankPanel.OpenProject(PROJECT_A));
    expect(labelOf('thinktank')).toBe('プロジェクトA');

    await act(async () => app.ThinktankPanel.ClearProject());
    expect(labelOf('thinktank')).toBe('vault_ver2');
  });

  it('Thinktank: ローカル運用モードでproject無設定時はlocalVaultDirのディレクトリ名を表示する', async () => {
    const app = TTApplication.Instance;
    (window as unknown as { electronAPI?: unknown }).electronAPI = {
      appMode: {
        storageMode: 'local',
        get: vi.fn().mockResolvedValue({
          running: { storageMode: 'local', localVaultDir: 'D:\\Dropbox\\WorkVault' },
          saved: { storageMode: 'local', localVaultDir: 'D:\\Dropbox\\WorkVault' },
          backupVaultRoot: '',
          startupProblem: '',
        }),
      },
    };

    await act(async () => root.render(
      <ThinktankPanel app={app} width={240} onResize={() => {}} layoutMode="sipoc" onLayoutModeChange={() => {}} />
    ));
    await vi.waitFor(() => expect(labelOf('thinktank')).toBe('WorkVault'));

    await act(async () => app.ThinktankPanel.OpenProject(PROJECT_A));
    expect(labelOf('thinktank')).toBe('プロジェクトA');
  });

  it('Seeds / Harvest: project無設定時は空欄、設定時はproject名を表示する', async () => {
    const app = TTApplication.Instance;

    await act(async () => root.render(
      <>
        <SeedsPanel app={app} width={240} onResize={() => {}} />
        <HarvestPanel app={app} width={240} onResize={() => {}} />
      </>
    ));
    expect(labelOf('seeds')).toBeNull();
    expect(labelOf('harvest')).toBeNull();

    await act(async () => app.SeedsPanel.OpenProject(PROJECT_B, 'datagrid'));
    expect(labelOf('seeds')).toBe('プロジェクトB');
    expect(labelOf('harvest')).toBe('プロジェクトB');

    await act(async () => app.SeedsPanel.ClearProject());
    expect(labelOf('seeds')).toBeNull();
    expect(labelOf('harvest')).toBeNull();
  });
});
