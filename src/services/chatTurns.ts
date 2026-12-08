/**
 * chatTurns.ts
 * chat ファイルの末尾に1往復（「## 発言」と AI の返答）を加える。Working の Chat でもそのまま読める形。
 * ハーネスの会話（harness/harnessChat.ts）と Skill の実行の記録（skill/skillRun.ts）が共通で使う。
 */

import type { TTVault } from '../models/TTVault';
import type { TTThink } from '../models/TTThink';
import { aiReplyHeader } from '../../shared/contracts/conversationRecord';

async function saveOrRevert(think: TTThink, previous: string): Promise<void> {
  try { await think.SaveContent(); }
  catch (error) { think.Content = previous; throw error; }
}

export interface ChatTurn {
  /** 利用者の発言。自動で続けた回は「（自動）…」 */
  question: string;
  model: string;
  createdAt: string;
  reply: string;
}

/** 返答の中の「## 」は発言の区切りと読まれるため1段下げる */
function guardReply(reply: string): string {
  return reply.split(/\r?\n/).map(line => (/^##\s/.test(line) ? `#${line}` : line)).join('\n').trim();
}

export function formatChatTurn(turn: ChatTurn): string {
  const question = turn.question.replace(/[\r\n]+/g, ' ').trim() || '（発言なし）';
  return [`## ${question}`, aiReplyHeader(turn.model, turn.createdAt), guardReply(turn.reply) || '（応答なし）'].join('\n');
}

/** chat の末尾に1往復を加えて保存する */
export async function appendChatTurn(vault: TTVault, chat: TTThink, turn: ChatTurn): Promise<void> {
  if (chat.IsMetaOnly) await chat.LoadContent();
  const previous = chat.Content;
  chat.Content = `${previous.replace(/\s+$/, '')}\n${formatChatTurn(turn)}\n`;
  await saveOrRevert(chat, previous);
  vault.NotifyUpdated(false);
}
