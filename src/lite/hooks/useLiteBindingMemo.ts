/**
 * useLiteBindingMemo.ts
 * 設定を上書きする Vault のメモ（ThinktankKeyBinding・ThinktankColorBinding など）の本文を読む。
 * 本体と同じくタイトルで探し（大文字小文字は区別しない）、メモを保存し直すと読み直す。
 * メモが無い・読めないときは null。
 */
import { useEffect, useState } from 'react';
import type { LiteThinkMeta, LiteVault } from '../models/LiteVault';

export function useLiteBindingMemo(vault: LiteVault | null, metas: readonly LiteThinkMeta[], title: string): string | null {
  const [content, setContent] = useState<string | null>(null);
  const memo = metas.find((m) => m.title.trim().toLowerCase() === title.toLowerCase());
  const memoId = memo?.id;
  const memoVersion = memo?.updatedAt;

  useEffect(() => {
    if (!vault || !memoId) {
      setContent(null);
      return;
    }
    let cancelled = false;
    void vault.load(memoId).then(
      (doc) => { if (!cancelled) setContent(doc?.content ?? null); },
      () => { if (!cancelled) setContent(null); },
    );
    return () => { cancelled = true; };
  }, [vault, memoId, memoVersion]);

  return content;
}
