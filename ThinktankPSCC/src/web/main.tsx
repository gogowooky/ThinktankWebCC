import React from 'react';
import { createRoot } from 'react-dom/client';
import defaultKeyBindingsRaw from '../../docs/DefaultKeyBindings.md?raw';
import { createMemoryPsccHost, createWebView2PsccHost, getWebViewBridge } from '../app/hostAdapter.ts';
import { PsccController } from '../app/psccController.ts';
import { App } from './App.tsx';
import './styles.css';

const bridge = getWebViewBridge();
const host = bridge
  ? createWebView2PsccHost(bridge)
  : createMemoryPsccHost({ useLocalStorage: true });

const controller = new PsccController(host, defaultKeyBindingsRaw);

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <React.StrictMode>
      <App controller={controller} />
    </React.StrictMode>,
  );
}
