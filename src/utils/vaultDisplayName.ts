/**
 * vaultDisplayName.ts
 * Thinktank パネルの縦パネルバーに表示する Vault Directory 名を解決する。
 * ローカル運用モードでは ThinkファイルFolder の末尾ディレクトリ名、
 * Firestore モード（および取得前フォールバック）では vault.VaultName を返す。
 */

import { useEffect, useState } from 'react';
import { isLocalStorageMode } from '../services/storage/storageMode';

export function extractVaultDirectoryName(
  localVaultDir: string | null | undefined,
  fallbackVaultName: string,
): string {
  const trimmed = localVaultDir?.trim().replace(/[\\/]+$/, '') ?? '';
  if (!trimmed) return fallbackVaultName;
  const segments = trimmed.split(/[\\/]/).filter(Boolean);
  return segments[segments.length - 1] || fallbackVaultName;
}

export function useVaultDirectoryName(fallbackVaultName: string): string {
  const [localDir, setLocalDir] = useState<string | null>(null);

  useEffect(() => {
    if (!isLocalStorageMode()) {
      setLocalDir(null);
      return;
    }
    const api = typeof window !== 'undefined' ? window.electronAPI?.appMode : undefined;
    if (!api) return;
    let cancelled = false;
    void api.get()
      .then(info => {
        if (!cancelled) setLocalDir(info.running.localVaultDir || null);
      })
      .catch(() => {
        if (!cancelled) setLocalDir(null);
      });
    return () => { cancelled = true; };
  }, []);

  return extractVaultDirectoryName(localDir, fallbackVaultName);
}
