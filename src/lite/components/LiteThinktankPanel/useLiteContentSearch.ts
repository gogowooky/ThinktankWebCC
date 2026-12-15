/**
 * useLiteContentSearch.ts
 * Think一覧の「コンテンツで絞り込み」欄の状態。本体の hooks/useContentSearch と同じく、
 * Enter で確定するまでは元の一覧を出し、入力を変えた時点で前の検索（と遅れて届く応答）を無効にする。
 */
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { LiteHost } from '../../host/hostTypes';
import type { LiteThinkMeta } from '../../models/LiteVault';
import { searchLiteThinks } from '../../models/liteSearch';

export interface LiteContentSearch {
  query: string;
  setQuery(query: string): void;
  /** 欄の語で検索する。query を渡すと、欄をその語にしてから検索する（[memo:>語] タグを開いたときなど） */
  search(query?: string): Promise<void>;
  loading: boolean;
  /** 確定した検索の結果。検索していない（または入力を変えた）ときは null */
  results: LiteThinkMeta[] | null;
}

export interface LiteContentSearchOptions {
  host: LiteHost;
  /** 開いているフォルダ（変わったら前の結果を消す） */
  vaultKey: unknown;
  metas: readonly LiteThinkMeta[];
  onError(text: string): void;
  /** 検索の前に、エディタの書きかけを保存する（ホストはファイルの本文を探すので） */
  beforeSearch(): Promise<boolean>;
  /** 検索を始めたとき（本体と同じく、語を Highlighter に足すのに使う） */
  onSearch?(query: string): void;
}

export function useLiteContentSearch({ host, vaultKey, metas, onError, beforeSearch, onSearch }: LiteContentSearchOptions): LiteContentSearch {
  const [query, setQueryValue] = useState('');
  const [resultIds, setResultIds] = useState<string[] | null>(null);
  const [loading, setLoading] = useState(false);
  const generation = useRef(0);

  // 別のフォルダを開いたら、前のフォルダの結果を出さない
  useLayoutEffect(() => {
    generation.current += 1;
    setResultIds(null);
    setLoading(false);
  }, [vaultKey]);

  const setQuery = useCallback((value: string) => {
    generation.current += 1;
    setQueryValue(value);
    setLoading(false);
    setResultIds(null);
  }, []);

  const search = useCallback(async (override?: string) => {
    if (override !== undefined) {
      setQueryValue(override);
      setResultIds(null);
    }
    const q = (override ?? query).trim();
    if (!q) return;
    const g = ++generation.current;
    onSearch?.(q);
    setLoading(true);
    try {
      if (!await beforeSearch() || g !== generation.current) return;
      const found = await searchLiteThinks(host, metas, q);
      if (g === generation.current) setResultIds(found.map((m) => m.id));
    } catch (e) {
      if (g !== generation.current) return;
      setResultIds([]);
      onError(`検索できませんでした: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      if (g === generation.current) setLoading(false);
    }
  }, [host, metas, query, onError, beforeSearch, onSearch]);

  // 結果は ID で持ち、保存や改名で変わったタイトル・日時は今の一覧から引く（消えた Think は出さない）
  const results = useMemo(() => {
    if (!resultIds) return null;
    const byId = new Map(metas.map((m) => [m.id, m]));
    return resultIds.flatMap((id) => {
      const m = byId.get(id);
      return m ? [m] : [];
    });
  }, [resultIds, metas]);

  return { query, setQuery, search, loading, results };
}
