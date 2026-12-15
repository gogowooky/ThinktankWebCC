/**
 * LiteFolderView.tsx
 * 開く ThinkファイルFolder を選ぶ画面（本体の「設定 > モード切替」の ThinkファイルFolder に当たる）。
 */
import { useEffect, useState } from 'react';
import type { VaultInfo, VaultKind } from '../../host/hostTypes';

const KIND_NOTES: Record<VaultKind, string> = {
  local: '本体のローカル運用の ThinkファイルFolder です。閲覧・編集できます。',
  backup: '本体の Firestore 運用の Markdownバックアップです。Firestore から上書きされるため、簡易版では閲覧だけできます。',
  plain: '.md の入ったフォルダとして開いています。保存すると本体と同じ形式（frontmatter 付き）で書きます。',
};

interface Props {
  vault: VaultInfo | null;
  recentRoots: readonly string[];
  onPickFolder(): void;
  onOpenRoot(root: string, create: boolean): void;
}

export function LiteFolderView({ vault, recentRoots, onPickFolder, onOpenRoot }: Props) {
  const [path, setPath] = useState(vault?.root ?? '');
  useEffect(() => { setPath(vault?.root ?? ''); }, [vault?.root]);

  return (
    <div className="lite-folder">
      <section className="lite-folder__section">
        <div className="lite-folder__label">ThinkファイルFolder</div>
        <div className="lite-folder__row">
          <input
            className="lite-folder__input"
            value={path}
            placeholder="例: D:\Thinktank\thinkfiles"
            aria-label="ThinkファイルFolder のパス"
            onChange={(e) => setPath(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && path.trim()) onOpenRoot(path.trim(), false); }}
          />
        </div>
        <div className="lite-folder__row">
          <button className="lite-button" onClick={onPickFolder}>フォルダを選ぶ…</button>
          <button className="lite-button" onClick={() => onOpenRoot(path.trim(), false)} disabled={!path.trim()}>開く</button>
          <button className="lite-button" onClick={() => onOpenRoot(path.trim(), true)} disabled={!path.trim()}
            data-tip="空のフォルダに thinks/ trash/ system/ を作り、本体のローカル運用と同じ構成にします">新規作成</button>
        </div>
        {vault && (
          <p className="lite-folder__note" data-kind={vault.kind}>
            {KIND_NOTES[vault.kind]}<br />
            <span className="lite-folder__path">{vault.thinksDir}</span>
          </p>
        )}
      </section>
      {recentRoots.length > 0 && (
        <section className="lite-folder__section">
          <div className="lite-folder__label">最近開いたフォルダ</div>
          <ul className="lite-folder__recent">
            {recentRoots.map((root) => (
              <li key={root}>
                <button className="lite-folder__recent-btn" onClick={() => onOpenRoot(root, false)}>{root}</button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
