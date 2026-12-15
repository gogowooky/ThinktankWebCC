/**
 * main.tsx
 * 簡易版（Thinktank Lite）の入口。WebView2 の中ならホスト（lite/host/*.cs）につなぎ、
 * ブラウザで開いたとき（npm run lite:dev・自動テスト）はメモリ上の見本につなぐ。
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../index.css';
import { createMockHost } from './host/mockHost';
import { createWebView2Host, getWebViewBridge } from './host/webview2Host';
import { LiteApp } from './LiteApp';

// Monaco はエディタを閉じるとき、計算途中の処理を "Canceled" で打ち切る。Think を移るたびに出る無害なものなので
// 知らせとして扱わない（他の拒否はそのまま開発者ツールに出す）
window.addEventListener('unhandledrejection', (e) => {
  const reason: unknown = e.reason;
  if (reason instanceof Error && reason.name === 'Canceled' && reason.message === 'Canceled') e.preventDefault();
});

const bridge = getWebViewBridge();
const host = bridge ? createWebView2Host(bridge) : createMockHost();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LiteApp host={host} />
  </StrictMode>,
);
