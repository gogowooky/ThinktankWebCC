/**
 * types/index.ts
 * v5 共通型定義
 */

// ════════════════════════════════════════════════════════════════════════
// #region アプリモード
// ════════════════════════════════════════════════════════════════════════

export type AppMode = 'pwa' | 'local';

// #endregion

// ════════════════════════════════════════════════════════════════════════
// #region コンテンツ種別（v5）
// ════════════════════════════════════════════════════════════════════════

/**
 * TTThink のコンテンツ種別（v5）
 * v4: memo/chat/pickup/link/table
 * v5: memo/project/table/links/chat/html
 * v6: memo/aiview/project/table/links/chat/html
 * v7: v6 + skill
 */
export const CONTENT_TYPES = [
  'memo',     // テキストメモ（Markdown含む）
  'aiview',   // AI生成ビュー（memo互換Markdown、UIでは読み取り専用）
  'project',  // プロジェクト（対象・状態・プロンプト・評価等を本文に持つ）
  'table',    // テーブルデータ（独自形式md）
  'links',    // URL/ローカルURI等へのリンク集
  'chat',     // AIとの対話記録
  'html',     // HTML資料（1行目タイトル、以降HTML本文）
  'skill',    // AIに渡す手順書（1行目タイトル、以降SKILL.md。docs/261207/skillファイル仕様.md）
] as const;

export type ContentType = (typeof CONTENT_TYPES)[number];

/** UI上で本文を書き換えないコンテンツ種別。 */
export function isReadOnlyContentType(contentType: string | null | undefined): boolean {
  return contentType === 'aiview';
}

// #endregion

// ════════════════════════════════════════════════════════════════════════
// #region メディア種別（WorkingArea表示形式）
// ════════════════════════════════════════════════════════════════════════

export type MediaType =
  | 'panes'       // Pane設定（ペイン操作。描画はTextEditor扱い）
  | 'texteditor'  // Monaco Editor
  | 'markdown'    // Markdownレンダリング
  | 'datagrid'    // テーブル形式一覧
  | 'card'        // カード形式
  | 'graph'       // ノードグラフ
  | 'html'       // 隔離したHTMLプレビュー
  | 'chat';       // AIチャット

// #endregion

// ════════════════════════════════════════════════════════════════════════
// #region ストレージ / データモデル
// ════════════════════════════════════════════════════════════════════════

export interface ItemMeta {
  thinkid: string;
  title: string;
  updated_at: string;
  created_at: string;
  file_type: string;
  category: string;
  vault_id: string;
  is_meta_only: boolean;
  is_deleted: boolean;
  metadata?: Record<string, any>;
}

export interface FileRecord extends ItemMeta {
  content: string;
  keywords: string;
  related_ids: string;
  size_bytes: number;
  metadata?: Record<string, unknown>;
}

// #endregion

// ════════════════════════════════════════════════════════════════════════
// #region 同期ステータス
// ════════════════════════════════════════════════════════════════════════

export type SyncState = 'synced' | 'syncing' | 'pending' | 'offline' | 'error';

export interface SyncStatus {
  state: SyncState;
  pendingCount: number;
  isSyncing: boolean;
  isOnline: boolean;
  lastSyncAt: string | null;
  errorMessage?: string;
}

// #endregion

// ════════════════════════════════════════════════════════════════════════
// #region チャット
// ════════════════════════════════════════════════════════════════════════

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

// #endregion
