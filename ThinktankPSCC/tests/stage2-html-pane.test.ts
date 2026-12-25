import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  createMemoryPsccHost,
  extractHtmlFromThinkBody,
  initLocalVault,
  prepareSafeHtmlDocument,
  PsccController,
  resolveVaultHtmlPath,
  STRICT_OFFLINE_HTML_CSP,
} from '../src/index.ts';

const defaultBindingsText = fs.readFileSync(
  path.resolve(process.cwd(), 'docs', 'DefaultKeyBindings.md'),
  'utf8',
);

describe('Stage 2 HTML Pane (offline sanitization, script disable, Vault boundary, Think HTML)', () => {
  it('strips scripts, event handlers, embedded frames, and blocks ALL external URLs while injecting strict offline CSP', () => {
    const malicious = `
      <!doctype html>
      <html>
      <head>
        <meta http-equiv="refresh" content="0;url=https://evil.example/redirect">
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter">
        <style>
          @import url("https://cdn.example/style.css");
          body { background: url(https://tracker.example/bg.png); color: #111; }
        </style>
        <script src="https://cdn.example/app.js"></script>
        <script>alert('xss')</script>
      </head>
      <body onload="fetch('https://evil.example/ping')">
        <h1 onclick="alert(1)">Hello</h1>
        <img src="https://tracker.example/pixel.gif" srcset="https://tracker.example/2x.png 2x">
        <iframe src="https://evil.example/frame"></iframe>
        <a href="https://external.example/page">External Link</a>
        <a href="javascript:alert(2)">JS Link</a>
      </body>
      </html>
    `;

    const res = prepareSafeHtmlDocument(malicious, { title: 'Test' });
    expect(res.scriptsDisabled).toBe(true);
    expect(res.strippedScriptCount).toBeGreaterThanOrEqual(4); // 2 scripts + onload + onclick + javascript:
    expect(res.safeHtml).toContain(STRICT_OFFLINE_HTML_CSP);
    expect(res.safeHtml).not.toMatch(/<script\b/i);
    expect(res.safeHtml).not.toMatch(/\bonload\s*=/i);
    expect(res.safeHtml).not.toMatch(/\bonclick\s*=/i);
    expect(res.safeHtml).not.toMatch(/javascript:/i);
    expect(res.safeHtml).not.toMatch(/<iframe\b/i);
    expect(res.safeHtml).not.toMatch(/http-equiv="refresh"/i);
    expect(res.safeHtml).not.toMatch(/(?:^|\s)src\s*=\s*["']https?:/i);
    expect(res.safeHtml).not.toMatch(/(?:^|\s)href\s*=\s*["']https?:/i);
    expect(res.safeHtml).not.toMatch(/@import/i);
    expect(res.safeHtml).not.toMatch(/url\(\s*['"]?https?:/i);

    // All external resource URLs were detected and reported
    expect(res.blockedExternalRefs).toContain('https://fonts.googleapis.com/css2?family=Inter');
    expect(res.blockedExternalRefs).toContain('https://cdn.example/style.css');
    expect(res.blockedExternalRefs).toContain('https://tracker.example/bg.png');
    expect(res.blockedExternalRefs).toContain('https://cdn.example/app.js');
    expect(res.blockedExternalRefs).toContain('https://tracker.example/pixel.gif');
    expect(res.blockedExternalRefs).toContain('https://evil.example/frame');
    expect(res.blockedExternalRefs).toContain('https://external.example/page');
  });

  it('extracts ```html blocks from Think Markdown body and displays both Vault .html and Think HTML in HTML pane', async () => {
    const extracted = extractHtmlFromThinkBody(
      '# Title\n\n```html\n<div class="box">OK</div>\n```\n',
    );
    expect(extracted.foundHtml).toBe(true);
    expect(extracted.html).toContain('<div class="box">OK</div>');

    const host = createMemoryPsccHost({
      initialHtmlFiles: {
        'html/local-chart.html':
          '<!doctype html><html><body><h2>チャート</h2><img src="https://cdn.example/x.png"></body></html>',
      },
    });
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();

    // Add HTML pane -> loads Vault .html file automatically
    ctrl.executeExpression('WorkingPanel.Pane.Add kind=html dir=right');
    await new Promise((r) => setTimeout(r, 10));

    const htmlPane = ctrl.getSnapshot().focusedPane!;
    expect(htmlPane.kind).toBe('html');
    expect(htmlPane.htmlSource).toBe('file');
    expect(htmlPane.htmlPath).toBe('html/local-chart.html');
    expect(htmlPane.htmlPrepared?.safeHtml).toContain('チャート');
    expect(htmlPane.htmlPrepared?.blockedExternalRefs).toContain('https://cdn.example/x.png');

    // Switch same HTML pane to display Think embedded HTML
    await ctrl.loadThinkHtmlIntoPane(htmlPane.id, '2026-12-22-090000');
    const updated = ctrl.getSnapshot().focusedPane!;
    expect(updated.htmlSource).toBe('think');
    expect(updated.htmlPrepared?.safeHtml).toContain('Think本文内HTMLプレビュー');

    // Attempting to load an external URL or path traversal into HTML pane is rejected
    const badExternal = await ctrl.loadHtmlFileIntoPane(htmlPane.id, 'https://example.com/page.html');
    expect(badExternal).toBeNull();
    expect(ctrl.getSnapshot().lastNotice?.kind).toBe('error');

    const badTraversal = await ctrl.loadHtmlFileIntoPane(htmlPane.id, '../secret.html');
    expect(badTraversal).toBeNull();
    expect(ctrl.getSnapshot().lastNotice?.kind).toBe('error');

    ctrl.dispose();
  });

  it('enforces Vault boundary and symlink escape protection on resolveVaultHtmlPath', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pscc-html-boundary-'));
    try {
      const vaultDir = path.join(tmp, 'vault');
      const outsideDir = path.join(tmp, 'outside');
      fs.mkdirSync(outsideDir, { recursive: true });
      const outsideHtml = path.join(outsideDir, 'leak.html');
      fs.writeFileSync(outsideHtml, '<h1>secret</h1>', 'utf8');

      const layout = initLocalVault(vaultDir);
      fs.mkdirSync(path.join(vaultDir, 'html'), { recursive: true });
      const insideHtml = path.join(vaultDir, 'html', 'ok.html');
      fs.writeFileSync(insideHtml, '<h1>ok</h1>', 'utf8');

      // Valid Vault-internal HTML passes
      const resolved = resolveVaultHtmlPath(layout, 'html/ok.html');
      expect(resolved.relativePath).toBe('html/ok.html');
      expect(resolved.filePath).toBe(fs.realpathSync(insideHtml));

      // Traversal, absolute, URL, non-HTML rejected
      expect(() => resolveVaultHtmlPath(layout, '../outside/leak.html')).toThrow(/PATH_OUTSIDE_VAULT/);
      expect(() => resolveVaultHtmlPath(layout, outsideHtml)).toThrow(/PATH_OUTSIDE_VAULT/);
      expect(() => resolveVaultHtmlPath(layout, 'https://example.com/a.html')).toThrow(/PATH_OUTSIDE_VAULT/);
      expect(() => resolveVaultHtmlPath(layout, 'thinks/note.md')).toThrow(/PATH_OUTSIDE_VAULT/);

      // Symlink escape rejected
      const symlinkPath = path.join(vaultDir, 'html', 'escape.html');
      fs.symlinkSync(outsideHtml, symlinkPath);
      expect(() => resolveVaultHtmlPath(layout, 'html/escape.html')).toThrow(/SYMLINK_ESCAPE/);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
