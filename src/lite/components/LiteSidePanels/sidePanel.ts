import { useEffect, useState } from 'react';
import type { LiteThinkDoc, LiteThinkMeta, LiteVault } from '../../models/LiteVault';
import type { LiteEditorSettings } from '../LiteWorkingPanel/liteEditorStyles';

export interface SideProps {
  vault: LiteVault | null;
  items: readonly LiteThinkMeta[];
  doc: LiteThinkDoc | null;
  projectId: string;
  editor: LiteEditorSettings;
  create(title: string, category: string, body: string): Promise<string | undefined>;
  openThink(id: string): Promise<boolean>;
  openText(text: string): void;
  message(text: string): void;
  expanded: boolean;
  setExpanded(value: boolean): void;
  width: number;
  resize(width: number): void;
}

// 表示対象の1件だけを読む。選択移動やフォルダ切替より遅れて返った応答を捨てる。
export function useReference(vault: LiteVault | null, item: LiteThinkMeta | undefined, current: LiteThinkDoc | null, revision = 0) {
  const [loaded, setLoaded] = useState<{ item: LiteThinkMeta; doc?: LiteThinkDoc; error?: string }>();
  const active = current && current.id === item?.id ? current : null;
  useEffect(() => {
    if (!vault || !item || active) { setLoaded(undefined); return; }
    let obsolete = false;
    void vault.load(item.id).then(doc => {
      if (!obsolete) setLoaded(doc ? { item, doc } : { item, error: '文書が見つかりません' });
    }, (e: unknown) => {
      if (!obsolete) setLoaded({ item, error: e instanceof Error ? e.message : String(e) });
    });
    return () => { obsolete = true; };
  }, [vault, item, active, revision]);
  return active ? { doc: active, error: undefined } : loaded && loaded.item === item ? loaded : { doc: undefined, error: undefined };
}
