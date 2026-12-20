/**
 * LiteSettingsView.tsx
 * Thinktank>設定。本体の ThinktankSettingsView と同じ見た目（開閉できる節＋設定フィールド）で、
 * フォルダと一覧、エディタの設定。
 */
import { useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, FolderOpen } from 'lucide-react';
import { EditorOptions, ListOptions, type Preferences } from '../LiteWorkingPanel/LitePreferences';
import type { VaultInfo, VaultKind } from '../../host/hostTypes';
import '../../../components/ThinktankPanel/ThinktankSettingsView.css';
import '../../liteLinks.css';
import './LiteSettingsCommon.css';

const KIND_NOTES: Record<VaultKind, string> = {
  local: '本体のローカル運用の ThinkファイルFolder です。閲覧・編集できます。',
  backup: '本体の Firestore 運用の Markdownバックアップです。Firestore から上書きされるため、簡易版では閲覧だけできます。',
  plain: '.md の入ったフォルダとして開いています。保存すると本体と同じ形式（frontmatter 付き）で書きます。',
};

interface Props {
  preferences: Preferences;
  vault: VaultInfo | null;
  recentRoots: readonly string[];
  onPickFolder(): void;
  onOpenRoot(root: string, create: boolean): void;
}

export function LiteSettingsView({ vault, recentRoots, onPickFolder, onOpenRoot, preferences }: Props) {
  const [path, setPath] = useState(vault?.root ?? '');
  const [isFolderOpen, setIsFolderOpen] = useState(true);
  useEffect(() => { setPath(vault?.root ?? ''); }, [vault?.root]);

  return (
    <div className="tt-settings-view">
      {/* ── ThinkファイルFolder ── */}
      <section className="tt-settings-section">
        <div className="tt-settings-section__header" onClick={() => setIsFolderOpen(v => !v)}>
          {isFolderOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
          <h2 className="tt-settings-section__title">ThinkファイルFolder</h2>
        </div>
        {isFolderOpen && (
          <div className="lite-settings-body">
            <p className="tt-settings-section__desc">
              開く ThinkファイルFolder を選びます。本体のローカル運用の thinks/ を持つフォルダか、.md の入ったフォルダを指定します。
            </p>

            <div className="tt-settings-field">
              <input
                className="tt-settings-input"
                type="text"
                value={path}
                placeholder="例: D:\Thinktank\thinkfiles"
                aria-label="ThinkファイルFolder のパス"
                spellCheck={false}
                autoComplete="off"
                onChange={(e) => setPath(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && path.trim()) onOpenRoot(path.trim(), false); }}
              />
              <button className="tt-settings-icon-btn" onClick={onPickFolder} data-tip="フォルダを選ぶ" aria-label="フォルダを選ぶ">
                <FolderOpen size={16} />
              </button>
            </div>

            <div className="lite-links-row">
              <button className="lite-link" onClick={() => onOpenRoot(path.trim(), false)} disabled={!path.trim()}>開く</button>
              <button className="lite-link" onClick={() => onOpenRoot(path.trim(), true)} disabled={!path.trim()}
                data-tip="空のフォルダに thinks/ trash/ system/ を作り、本体のローカル運用と同じ構成にします">新規作成</button>
            </div>

            {vault && (
              <p className="tt-settings-section__desc lite-folder__note" data-kind={vault.kind}>
                {KIND_NOTES[vault.kind]}<br />
                <span className="lite-folder__path">{vault.thinksDir}</span>
              </p>
            )}

            {recentRoots.length > 0 && (
              <>
                <p className="tt-settings-section__desc">最近開いたフォルダ</p>
                <ul className="lite-folder__recent">
                  {recentRoots.map((root) => (
                    <li key={root}>
                      <button className="lite-link lite-link--url lite-folder__recent-btn" onClick={() => onOpenRoot(root, false)}>{root}</button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}
      </section>
      <details className="tt-settings-section lite-pref">
        <summary className="tt-settings-section__header"><ChevronRight size={12} />一覧・文書タブ</summary>
        <ListOptions {...preferences} />
      </details>
      <details className="tt-settings-section lite-pref">
        <summary className="tt-settings-section__header"><ChevronRight size={12} />TextEditor設定</summary>
        <EditorOptions {...preferences} />
      </details>
    </div>
  );
}
