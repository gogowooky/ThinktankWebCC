import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { detectRichCaretElement } from '../src/app/editorTextOps.ts';
import { createMemoryPsccHost } from '../src/app/hostAdapter.ts';
import {
  captionOfLinkFile,
  createLinkFile,
  formatLinkTagWithCaption,
  linkKindOf,
  linkTagOfFile,
  linkTargetKey,
  parseLinkFile,
  parseLinkTag,
  serializeLinkFile,
} from '../src/app/linkFormat.ts';
import { PsccController } from '../src/app/psccController.ts';
import { parseMdRecord, serializeMdRecord } from '../src/vault/mdFormat.ts';

const __dirname = dirname(fileURLToPath(import.meta.url));
const psccRoot = resolve(__dirname, '..');
const defaultBindingsText = readFileSync(resolve(psccRoot, 'docs/DefaultKeyBindings.md'), 'utf8');

async function flushAsync(ms = 35): Promise<void> {
  await new Promise((r) => setTimeout(r, ms));
}

function makeMemo(id: string, title: string, body: string): string {
  const now = '2026-12-28T00:00:00.000Z';
  return serializeMdRecord({
    thinkid: id,
    category: 'memo',
    title,
    keywords: '',
    createdAt: now,
    updatedAt: now,
    body,
  });
}

describe('Canonical linkFormat utilities (7 Link tags & links Think format)', () => {
  it('classifies URLs and paths into gmail, gdrive, gphoto, gnb, file, dir, link', () => {
    expect(linkKindOf('https://mail.google.com/mail/u/0/#inbox/123')).toBe('gmail');
    expect(linkKindOf('https://drive.google.com/file/d/abc/view')).toBe('gdrive');
    expect(linkKindOf('https://docs.google.com/document/d/abc/edit')).toBe('gdrive');
    expect(linkKindOf('https://photos.google.com/photo/abc')).toBe('gphoto');
    expect(linkKindOf('https://photos.app.goo.gl/abc')).toBe('gphoto');
    expect(linkKindOf('https://notebook.google.com/notebook/abc')).toBe('gnb');
    expect(linkKindOf('https://notebooklm.google.com/notebook/abc')).toBe('gnb');
    expect(linkKindOf('https://example.com/page')).toBe('link');
    expect(linkKindOf('http://mail.google.com/insecure')).toBe('link'); // https only
    expect(linkKindOf('C:\\Users\\me\\plan.md')).toBe('path');

    // Only ThinkID values match parseLinkTag; search/AI tags remain distinct
    expect(parseLinkTag('[gdrive:2026-12-28-010203]')).toEqual({ tag: 'gdrive', thinkId: '2026-12-28-010203' });
    expect(parseLinkTag('[GMail:2026-12-28-010203]')).toEqual({ tag: 'gmail', thinkId: '2026-12-28-010203' });
    expect(parseLinkTag('[gnb:2026-12-28-010203]')).toEqual({ tag: 'gnb', thinkId: '2026-12-28-010203' });
    expect(parseLinkTag('[dir:2026-12-28-010203]')).toEqual({ tag: 'dir', thinkId: '2026-12-28-010203' });
    expect(parseLinkTag('[GMail:検索語]')).toBeNull();
    expect(parseLinkTag('[gnb:MyNotebook]')).toBeNull();
  });

  it('serializes and parses canonical links Think body with quoted local paths and captions', () => {
    const file = createLinkFile(
      { target: 'C:\\Users\\me\\Docs\\plan.md', title: 'plan.md', isDirectory: false },
      'WINPC',
    );
    expect(file.caption).toBe('File:plan.md');
    expect(file.affiliation).toBe('(WINPC)C:\\Users\\me\\Docs');
    const serialized = serializeLinkFile(file);
    expect(serialized).toContain('# Link\n"C:\\Users\\me\\Docs\\plan.md"');
    expect(serialized).toContain('# Affiliation\n"(WINPC)C:\\Users\\me\\Docs"');

    const parsed = parseLinkFile(serialized);
    expect(parsed).toEqual(file);
    expect(linkTagOfFile(parsed!)).toBe('file');
    expect(formatLinkTagWithCaption('file', '2026-12-28-010203', captionOfLinkFile(parsed!))).toBe(
      '[file:2026-12-28-010203] plan.md',
    );

    // gphoto & gnb omit trailing caption; gmail/gdrive/link/file/dir include caption
    expect(formatLinkTagWithCaption('gphoto', '2026-12-28-010203', '2026年12月28日撮影')).toBe(
      '[gphoto:2026-12-28-010203]',
    );
    expect(formatLinkTagWithCaption('gnb', '2026-12-28-010203', 'notebook.google.com')).toBe(
      '[gnb:2026-12-28-010203]',
    );
    expect(linkTargetKey('c:/Users/ME/Docs/plan.md')).toBe(linkTargetKey('C:\\Users\\me\\Docs\\plan.md'));
  });
});

describe('PsccController canonical Link-file tagging, reuse, open, expand, and D&D', () => {
  it('creates links Think files for gmail, gdrive, gphoto, gnb, file, and dir; reuses existing ones; opens target/file; and expands back', async () => {
    const body = [
      'メール: https://mail.google.com/mail/u/0/#inbox/msg1',
      'ドライブ: https://drive.google.com/file/d/doc1/view',
      'フォト: https://photos.google.com/photo/ph1',
      'ノートブック: https://notebook.google.com/notebook/nb1',
      'ファイル: C:\\Users\\me\\plan.md',
      'フォルダ: C:\\Users\\me\\Pictures\\',
      '重複ドライブ: https://drive.google.com/file/d/doc1/view',
    ].join('\n');

    const host = createMemoryPsccHost({
      vaultRoot: '/vault-links-canonical',
      initialFiles: {
        '2026-12-28-090000': makeMemo('2026-12-28-090000', 'リンク変換テスト', body),
      },
    });
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();
    await ctrl.openThinkInPane('Pane1', '2026-12-28-090000');
    ctrl.focusPaneById('Pane1');

    const toTagAt = async (needle: string, kind: 'url' | 'file') => {
      const curBody = ctrl.getSnapshot().focusedPane!.doc!.body;
      const idx = curBody.indexOf(needle);
      expect(idx).toBeGreaterThanOrEqual(0);
      ctrl.setPaneSelection('Pane1', idx + 3, idx + 3);
      ctrl.executeExpression(`TextEditor.Cursor.Act kind=${kind} verb=toTag`);
      await flushAsync();
    };

    await toTagAt('https://mail.google.com/mail/u/0/#inbox/msg1', 'url');
    await toTagAt('https://drive.google.com/file/d/doc1/view', 'url');
    await toTagAt('https://photos.google.com/photo/ph1', 'url');
    await toTagAt('https://notebook.google.com/notebook/nb1', 'url');
    await toTagAt('C:\\Users\\me\\plan.md', 'file');
    await toTagAt('C:\\Users\\me\\Pictures\\', 'file');
    // Tag duplicate Drive URL -> must reuse existing gdrive link file (no 7th link file created!)
    await toTagAt('https://drive.google.com/file/d/doc1/view', 'url');

    const nextBody = ctrl.getSnapshot().focusedPane!.doc!.body;
    const lines = nextBody.split('\n');

    const gmailMatch = /\[gmail:([^\]]+)\] mail\.google\.com/.exec(lines[0]);
    const gdriveMatch = /\[gdrive:([^\]]+)\] drive\.google\.com/.exec(lines[1]);
    const gphotoMatch = /\[gphoto:([^\]]+)\]$/.exec(lines[2]);
    const gnbMatch = /\[gnb:([^\]]+)\]$/.exec(lines[3]);
    const fileMatch = /\[file:([^\]]+)\] plan\.md/.exec(lines[4]);
    const dirMatch = /\[dir:([^\]]+)\] Pictures/.exec(lines[5]);
    const dupGdriveMatch = /\[gdrive:([^\]]+)\] drive\.google\.com/.exec(lines[6]);

    expect(gmailMatch).not.toBeNull();
    expect(gdriveMatch).not.toBeNull();
    expect(gphotoMatch).not.toBeNull();
    expect(gnbMatch).not.toBeNull();
    expect(fileMatch).not.toBeNull();
    expect(dirMatch).not.toBeNull();
    expect(dupGdriveMatch?.[1]).toBe(gdriveMatch?.[1]);

    // Exactly 6 `links` Think files created (duplicate Drive URL was reused)
    const linkThinks = ctrl.getSnapshot().thinks.filter((t) => t.category === 'links');
    expect(linkThinks).toHaveLength(6);

    // Inspect created file link Think content on disk
    const fileLinkId = fileMatch![1];
    const fileLinkRecord = parseMdRecord(host.files.get(fileLinkId)!.md, fileLinkId);
    expect(fileLinkRecord.category).toBe('links');
    expect(fileLinkRecord.body).toContain('# Caption\nFile:plan.md');
    expect(fileLinkRecord.body).toContain('# Link\n"C:\\Users\\me\\plan.md"');
    expect(fileLinkRecord.body).toContain('# Affiliation\n"(local-memory)C:\\Users\\me"');

    // Alt+Enter (ActOnCaret) on [gdrive:ID] opens the real Drive URL externally!
    const gdriveOffset = nextBody.indexOf(`[gdrive:${gdriveMatch![1]}]`) + 4;
    expect(detectRichCaretElement(nextBody, gdriveOffset).kind).toBe('link');
    ctrl.setPaneSelection('Pane1', gdriveOffset, gdriveOffset);
    ctrl.handleKeyInput({ key: 'Enter', altKey: true });
    await flushAsync();
    expect(host.openedExternals).toContain('https://drive.google.com/file/d/doc1/view');

    // Alt+Enter on [file:ID] opens the local path externally!
    const fileOffset = nextBody.indexOf(`[file:${fileLinkId}]`) + 3;
    ctrl.setPaneSelection('Pane1', fileOffset, fileOffset);
    ctrl.handleKeyInput({ key: 'Enter', altKey: true });
    await flushAsync();
    expect(host.openedExternals).toContain('C:\\Users\\me\\plan.md');

    // Link:FromTag on `[file:ID] plan.md` replaces tag + trailing caption with quoted path `"C:\Users\me\plan.md"`
    ctrl.setPaneSelection('Pane1', fileOffset, fileOffset);
    ctrl.executeExpression('TextEditor.Cursor.Act kind=link verb=fromTag');
    await flushAsync();
    const afterExpand = ctrl.getSnapshot().focusedPane!.doc!.body;
    expect(afterExpand.split('\n')[4]).toBe('ファイル: "C:\\Users\\me\\plan.md"');

    // LinkFile:Open on [gmail:ID] opens the links Think itself in the pane
    const gmailId = gmailMatch![1];
    const gmailOffset = afterExpand.indexOf(`[gmail:${gmailId}]`) + 3;
    ctrl.setPaneSelection('Pane1', gmailOffset, gmailOffset);
    ctrl.executeExpression('TextEditor.Cursor.Act kind=linkfile verb=open');
    await flushAsync();
    expect(ctrl.getSnapshot().focusedPane?.doc?.thinkid).toBe(gmailId);
    expect(ctrl.getSnapshot().focusedPane?.doc?.category).toBe('links');

    ctrl.dispose();
  });

  it('creates/reuses a links Think on Alt+Drop (DropInsert mode=tag) and inserts canonical tag on Alt+Drop of a links Think', async () => {
    const host = createMemoryPsccHost({
      vaultRoot: '/vault-links-drop',
      initialFiles: {
        '2026-12-28-090000': makeMemo('2026-12-28-090000', 'ドロップ先', '挿入位置: '),
      },
    });
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();
    await ctrl.openThinkInPane('Pane1', '2026-12-28-090000');
    ctrl.focusPaneById('Pane1');

    const endOff = ctrl.getSnapshot().focusedPane!.doc!.body.length;
    ctrl.setPaneSelection('Pane1', endOff, endOff);
    ctrl.dropExternalLinkInPane('Pane1', 'https://docs.google.com/document/d/sheet99/edit', {
      mode: 'tag',
      title: '会議アジェンダ - Google ドキュメント',
    });
    await flushAsync();

    const bodyAfterDrop = ctrl.getSnapshot().focusedPane!.doc!.body;
    const m = /\[gdrive:([^\]]+)\] 会議アジェンダ/.exec(bodyAfterDrop);
    expect(m).not.toBeNull();
    const linkId = m![1];

    // Alt+dragging the created links Think back into the editor inserts `[gdrive:<id>] 会議アジェンダ`
    ctrl.dropThinkOnPane(linkId, 'Pane1', { mode: 'insert', insertOffset: bodyAfterDrop.length });
    await flushAsync();
    const bodyAfterThinkDrop = ctrl.getSnapshot().focusedPane!.doc!.body;
    expect(bodyAfterThinkDrop.match(new RegExp(`\\[gdrive:${linkId}\\] 会議アジェンダ`, 'g'))).toHaveLength(2);

    ctrl.dispose();
  });
});
