/**
 * ChatComposer.tsx
 * AIChat のメッセージ入力欄。Pane の AIChat（BundleConversation）と Panel の AIChat（AiChatPanel）で共通。
 * Enter で送信、Shift+Enter で改行。送信ボタンは置かない。
 * 高さは入力の行数に合わせて伸び縮みし（初期は1行）、欄の最下行に状態表示（footer）を置く。
 */

import { useEffect, useRef, type ReactNode, type Ref } from 'react';
import './ChatComposer.css';

export const CHAT_COMPOSER_PLACEHOLDER = 'メッセージを入力、Enterで送信 · Shift+Enterで改行';

/** 入力欄の高さを中身ちょうどに合わせる。いったん auto に戻さないと、行を減らしても
    scrollHeight が縮まず（今の高さが下限になる）、欄が伸びたきり戻らない。
    空のときは高さを書かない。Chromium の scrollHeight は placeholder の折り返し行数まで
    数えるので、それに合わせると未入力の欄が数行ぶんに膨らむ（rows=1 の丈に任せる）。 */
function fitToText(el: HTMLTextAreaElement) {
  el.style.height = 'auto';
  el.style.height = el.value ? `${el.scrollHeight}px` : '';
}

interface Props {
  value: string;
  onChange: (value: string) => void;
  /** Enter で呼ぶ。送ってよいかの判定は呼び出し側が持つ */
  onSubmit: () => void;
  disabled?: boolean;
  placeholder?: string;
  maxLength?: number;
  ariaLabel?: string;
  /** 欄の最下行に置くもの（中断の操作・待機や失敗の文言・AI の種別など） */
  footer?: ReactNode;
  textareaRef?: Ref<HTMLTextAreaElement>;
}

export function ChatComposer({
  value, onChange, onSubmit, disabled, placeholder = CHAT_COMPOSER_PLACEHOLDER, maxLength = 4000,
  ariaLabel = 'メッセージ', footer, textareaRef,
}: Props) {
  const inner = useRef<HTMLTextAreaElement | null>(null);
  const composing = useRef(false);
  const setRef = (el: HTMLTextAreaElement | null) => {
    inner.current = el;
    if (typeof textareaRef === 'function') textareaRef(el);
    else if (textareaRef) (textareaRef as { current: HTMLTextAreaElement | null }).current = el;
  };

  useEffect(() => {
    if (inner.current) fitToText(inner.current);
  }, [value]);
  useEffect(() => {
    const el = inner.current;
    // jsdom には ResizeObserver が無い。幅が変わらない環境では行数も変わらないので、
    // 追従しなくても入力欄の高さは正しいまま。
    if (!el || typeof ResizeObserver === 'undefined') return;
    // 幅が変われば折り返しの行数も変わる。自分で高さを書き換えたぶんの通知は幅で弾く（無限ループ防止）。
    let width = el.clientWidth;
    const observer = new ResizeObserver(() => {
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      fitToText(el);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // label ではなく div。中に中断などのボタンを置くので、label だと「ラベル対象の
  // コントロール」が曖昧になる（textarea の名前は aria-label が与えている）。
  return (
    <div className="chat-composer">
      <textarea ref={setRef} className="chat-composer__input" rows={1} aria-label={ariaLabel}
        placeholder={placeholder} maxLength={maxLength} value={value} disabled={disabled}
        onCompositionStart={() => { composing.current = true; }}
        onCompositionEnd={() => { composing.current = false; }}
        onKeyDown={e => {
          if (e.key !== 'Enter' || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey
            || composing.current || e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
          e.preventDefault(); e.stopPropagation(); onSubmit();
        }}
        onChange={e => onChange(e.target.value)} />
      {/* 待機表示もエラーも欄の最下行に置く。入力欄の上下に帯が増えるほど、目が遠くなる。 */}
      <div className="chat-composer__footer">{footer}</div>
    </div>
  );
}
