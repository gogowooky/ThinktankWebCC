/**
 * LiteListProgress.tsx
 * 一覧のキャッシュを作っている間の進み具合（初回・再キャッシュ）。
 * 裏で作るので画面は固まらず、何件目まで読んだかを棒と数で示す。
 */
import type { ListProgress } from '../../host/hostTypes';
import './LiteListProgress.css';

function describe(p: ListProgress): { text: string; ratio: number | null } {
  if (p.phase === 'scanning') return { text: '準備中…（ファイルを数えています）', ratio: null };
  if (p.phase === 'saving') return { text: 'キャッシュを保存中…', ratio: 1 };
  const ratio = p.total > 0 ? Math.min(1, p.done / p.total) : null;
  const text = `キャッシュを作成中… ${p.done.toLocaleString('ja-JP')} / ${p.total.toLocaleString('ja-JP')} 件（${Math.floor((ratio ?? 0) * 100)}%）`;
  return { text, ratio };
}

export function LiteListProgress({ progress }: { progress: ListProgress }) {
  const { text, ratio } = describe(progress);
  return (
    <div className="lite-list-progress" role="status" aria-label="キャッシュ作成の進行度">
      <div className="lite-list-progress__text">{text}</div>
      <div
        className="lite-list-progress__bar"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={ratio === null ? undefined : Math.round(ratio * 100)}
      >
        <div
          className={ratio === null ? 'lite-list-progress__fill lite-list-progress__fill--busy' : 'lite-list-progress__fill'}
          style={ratio === null ? undefined : { width: `${ratio * 100}%` }}
        />
      </div>
    </div>
  );
}
