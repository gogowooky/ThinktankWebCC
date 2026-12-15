/**
 * LiteHighlighterBar.tsx
 * 下の帯の Highlighter 欄（本体の ToolBar の Highlighter モードと同じ見た目・同じ語の書き方）。
 * 語はカンマで区切るとグループごとに色が変わる。aA（大文字小文字）・.*（正規表現）・全半（全角半角）は本体と同じ切り替え。
 * 欄では Enter・Esc・Alt+X でエディタへ戻り、Alt+C で欄を空にする（本体の ToolBar の割り当てと同じ）。
 */
import type { RefObject } from 'react';
import { X } from 'lucide-react';
import type { LiteHighlighter } from '../../services/liteSettings';
import '../../../components/Layout/ApplicationStatusBarArea.css';

interface Props {
  inputRef: RefObject<HTMLInputElement>;
  value: LiteHighlighter;
  onChange(update: (h: LiteHighlighter) => LiteHighlighter): void;
  /** エディタへ戻る */
  onLeave(): void;
}

const OPTIONS = [
  { key: 'matchCase', label: 'aA', tip: '大文字・小文字を区別（ToolBar.HighlighterMode.MatchCase）' },
  { key: 'isRegex', label: '.*', tip: '正規表現（ToolBar.HighlighterMode.IsRegex）' },
  { key: 'matchWidth', label: '全半', tip: '全角・半角を区別（ToolBar.HighlighterMode.MatchWidth）' },
] as const;

export function LiteHighlighterBar({ inputRef, value, onChange, onLeave }: Props) {
  return (
    <div className="lite-highlighter ApplicationStatusBarArea__input-wrap" data-key-panel="ToolBar" data-key-subpanel="Highlighter">
      <span className="lite-highlighter__label">Highlighter</span>
      <div className="ApplicationStatusBarArea__highlighter-modes" role="group" aria-label="ハイライト検索オプション">
        {OPTIONS.map((o) => (
          <button
            key={o.key}
            type="button"
            className={`ApplicationStatusBarArea__hl-opt-btn ${value[o.key] ? 'ApplicationStatusBarArea__hl-opt-btn--active' : ''}`}
            onClick={() => onChange((h) => ({ ...h, [o.key]: !h[o.key] }))}
            data-tip={o.tip}
            aria-label={o.tip}
            aria-pressed={value[o.key]}
          >
            {o.label}
          </button>
        ))}
      </div>
      <input
        ref={inputRef}
        className="ApplicationStatusBarArea__input"
        type="text"
        value={value.text}
        aria-label="Highlighter"
        placeholder="強調する語（カンマ区切り）"
        spellCheck={false}
        autoComplete="off"
        onChange={(e) => { const text = e.target.value; onChange((h) => ({ ...h, text })); }}
        onKeyDown={(e) => {
          const key = e.key.toLowerCase();
          if (key === 'enter' || key === 'escape' || (e.altKey && key === 'x')) {
            e.preventDefault();
            onLeave();
          } else if (e.altKey && key === 'c') {
            e.preventDefault();
            onChange((h) => ({ ...h, text: '' }));
          }
        }}
      />
      {value.text && (
        <button className="ApplicationStatusBarArea__clear-btn" onClick={() => onChange((h) => ({ ...h, text: '' }))}
          data-tip="クリア" aria-label="Highlighterをクリア">
          <X size={12} />
        </button>
      )}
    </div>
  );
}
