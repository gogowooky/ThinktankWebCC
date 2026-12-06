/**
 * ProjectEditProposals.tsx
 * AIChat に出す「project の変更の提案」。承認すると、アプリが projectファイルへ書く（見出しの書き分けは利用者が知らなくてよい）。
 * 見た目は訂正の提案と同じ並び。docs/261206/相談からproject作成_計画.md Phase 2
 */

import { useState } from 'react';
import type { TTThink } from '../../models/TTThink';
import { TTApplication } from '../../views/TTApplication';
import { PROJECT_EDIT_LABELS, describeProjectEdit, pendingProjectEdits } from '../../services/harness/harnessProjectEdits';
import { decideProjectEdit } from '../../services/harness/harnessProjectEditApply';
import { getErrorMessage } from '../../utils/errorMessage';

export function ProjectEditProposals({ project, chat, disabled }: { project: TTThink; chat: TTThink | null; disabled: boolean }) {
  const vault = TTApplication.Instance.Models.Vault;
  const [deciding, setDeciding] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pending = pendingProjectEdits(chat);
  if (!chat || pending.length === 0) return null;

  const decide = async (id: string, decision: 'approve' | 'reject') => {
    if (deciding) return;
    setDeciding(id);
    setError(null);
    try {
      await decideProjectEdit(vault, project, chat, id, decision);
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setDeciding(null);
    }
  };

  return (
    <div className="ai-chat__corrections ai-chat__project-edits" aria-label="project の変更の提案">
      <div className="ai-chat__corrections-title">project の変更の提案（承認すると project に反映されます）</div>
      {pending.map(e => (
        <div key={e.id} className="ai-chat__correction">
          <div className="ai-chat__correction-text">
            <span className="ai-chat__correction-kind">{PROJECT_EDIT_LABELS[e.kind]}</span>
            {describeProjectEdit(vault, e)}
            <div className="ai-chat__correction-quote">本人の発言:「{e.userQuote}」{e.reason ? ` ／ ${e.reason}` : ''}</div>
          </div>
          <div className="ai-chat__correction-actions">
            <button onClick={() => void decide(e.id, 'approve')} disabled={!!deciding || disabled}>承認</button>
            <button onClick={() => void decide(e.id, 'reject')} disabled={!!deciding || disabled}>見送る</button>
          </div>
        </div>
      ))}
      {error && <div className="ai-chat__correction-error" role="alert">{error}</div>}
    </div>
  );
}
