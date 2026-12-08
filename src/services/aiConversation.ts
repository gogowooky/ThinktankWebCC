/**
 * aiConversation.ts
 * AI CLI への1回の依頼（PC版は IPC の ai.conversation、Web版は Firebase E2EE 中継）。
 * payload の harness: { writableIds, allowCreate } で、AI が書き換えてよい Think と新規作成の可否を MCP で絞り、
 * 実際に作成・更新した Think の ID を harnessRecord で受け取る（名前は歴史的なもので、ハーネス専用ではない）。
 */

import { FirestoreRelayClient } from '../platform/web/FirestoreRelayClient';
import { invokeIpc } from '../utils/ipcError';
import type { HostTiming } from '../../shared/harnessTiming';

export interface AiConversationRecord {
  createdThinkIds: string[];
  updatedThinkIds: string[];
  deniedThinkIds?: string[];
}

export interface AiConversationResponse {
  reply: string;
  modelLabel?: string;
  rawText?: string;
  harnessRecord?: AiConversationRecord;
  harnessTiming?: HostTiming;
  harnessTimingError?: string;
}

const AI_TIMEOUT_MS = 600_000;

export async function requestAiConversation(payload: Record<string, unknown>): Promise<AiConversationResponse> {
  const electronAi = typeof window !== 'undefined' ? window.electronAPI?.ai : undefined;
  if (electronAi?.conversation) return invokeIpc(() => electronAi.conversation(payload)) as Promise<AiConversationResponse>;
  if (FirestoreRelayClient.isConfigured()) {
    const res = await FirestoreRelayClient.request<typeof payload, AiConversationResponse>('ai.conversation', payload, AI_TIMEOUT_MS + 30_000);
    if (!res.ok || !res.result) throw new Error(res.error || 'Firebase E2EE 中継でのAI応答取得に失敗しました。');
    return res.result;
  }
  throw new Error('AIに接続できません。PC版を使うか、PC連携を設定してください。');
}
