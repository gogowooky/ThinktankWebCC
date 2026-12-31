import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  buildAiChatPrompt,
  cliIdToProvider,
  extractAgyResponse,
  formatCliOutput,
  providerToCliId,
  serializeAiChatMessagesToThinkBody,
} from '../src/app/aiCli.ts';
import { createMemoryPsccHost } from '../src/app/hostAdapter.ts';
import { parseChatBody } from '../src/app/paneModes.ts';
import { PsccController } from '../src/app/psccController.ts';
import { serializeMdRecord } from '../src/vault/mdFormat.ts';
import { App } from '../src/web/App.tsx';

const __dirname = dirname(fileURLToPath(import.meta.url));
const psccRoot = resolve(__dirname, '..');
const defaultBindingsText = readFileSync(resolve(psccRoot, 'docs/DefaultKeyBindings.md'), 'utf8');

async function waitFor(predicate: () => boolean, timeoutMs = 2000): Promise<void> {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > timeoutMs) {
      throw new Error(`waitFor timed out after ${timeoutMs}ms`);
    }
    await new Promise((r) => setTimeout(r, 15));
  }
}

function makeProjectMd(id: string, title: string, targetIds: string[], refIds: string[] = []): string {
  const now = '2026-12-25T10:00:00.000Z';
  const lines = [title, '', '# 対象'];
  for (const tid of targetIds) lines.push(`- [[${tid}]]`);
  if (refIds.length > 0) {
    lines.push('', '# 参照');
    for (const rid of refIds) lines.push(`- [[${rid}]]`);
  }
  return serializeMdRecord({
    thinkid: id,
    category: 'project',
    title,
    keywords: 'bundle',
    createdAt: now,
    updatedAt: now,
    body: lines.join('\n') + '\n',
  });
}

function makeMemoMd(id: string, title: string, body: string): string {
  const now = '2026-12-25T10:00:00.000Z';
  return serializeMdRecord({
    thinkid: id,
    category: 'memo',
    title,
    keywords: 'memo',
    createdAt: now,
    updatedAt: now,
    body,
  });
}

describe('Stage D-1: AI CLI helpers (aiCli.ts)', () => {
  it('maps UI provider names to CLI IDs and back', () => {
    expect(providerToCliId('Claude')).toBe('claude');
    expect(providerToCliId('OpenAI')).toBe('codex');
    expect(providerToCliId('Gemini')).toBe('antigravity');
    expect(providerToCliId('GNB')).toBe('geminiNotebook');

    expect(cliIdToProvider('claude')).toBe('Claude');
    expect(cliIdToProvider('codex')).toBe('OpenAI');
    expect(cliIdToProvider('antigravity')).toBe('Gemini');
    expect(cliIdToProvider('geminiNotebook')).toBe('GNB');
  });

  it('extracts final response from Antigravity NDJSON output and handles errors/denied actions', () => {
    const okNdjson = [
      'diagnostic line before json',
      JSON.stringify({ event: 'status', message: 'thinking' }),
      JSON.stringify({ event: 'result', result: { status: 'SUCCESS', response: 'OK です。' } }),
    ].join('\n');
    expect(extractAgyResponse(okNdjson)).toEqual({ text: 'OK です。' });
    expect(formatCliOutput('antigravity', okNdjson, false)).toEqual({ text: '' });
    expect(formatCliOutput('antigravity', okNdjson, true)).toEqual({ text: 'OK です。' });
    expect(formatCliOutput('claude', '途中出力', false)).toEqual({ text: '途中出力' });

    const errNdjson = JSON.stringify({
      event: 'result',
      result: { status: 'ERROR', error: 'quota exceeded' },
    });
    expect(extractAgyResponse(errNdjson).error).toContain('quota exceeded');

    const deniedNdjson = JSON.stringify({
      event: 'result',
      result: {
        status: 'SUCCESS',
        response: '',
        denied_actions: [{ display_name: 'ファイル読み取り' }],
      },
    });
    expect(extractAgyResponse(deniedNdjson).error).toContain('ファイル読み取り');

    expect(extractAgyResponse('not json at all').error).toContain('最終結果を取得できませんでした');
  });

  it('builds prompts with and without Bundle context', () => {
    expect(buildAiChatPrompt('  テスト質問  ', null)).toBe('テスト質問');

    const withBundle = buildAiChatPrompt('優先事項は？', {
      projectTitle: '設計プロジェクト',
      projectId: '2026-12-25-100000',
      projectBody: '設計プロジェクト\n\n# 対象\n- [[2026-12-25-100100]]',
      targetTitles: ['要件定義メモ'],
      referenceTitles: ['参考資料'],
    });
    expect(withBundle).toContain('## Project: 設計プロジェクト (2026-12-25-100000)');
    expect(withBundle).toContain('- 要件定義メモ');
    expect(withBundle).toContain('- 参考資料');
    expect(withBundle).toContain('## 相談・依頼\n優先事項は？');
  });

  it('serializes AIChat turns into chat Think body compatible with parseChatBody()', () => {
    const body = serializeAiChatMessagesToThinkBody('AI相談テスト', [
      { role: 'user', text: '最初の質問' },
      { role: 'assistant', provider: 'Claude', text: '回答1です。' },
      { role: 'user', text: '追加質問' },
      { role: 'assistant', provider: 'Gemini', text: '回答2です。' },
    ]);
    const parsed = parseChatBody(body);
    expect(parsed).toHaveLength(4);
    expect(parsed[0]).toMatchObject({ role: 'user', content: '最初の質問' });
    expect(parsed[1]).toMatchObject({ role: 'assistant', content: '回答1です。' });
    expect(parsed[2]).toMatchObject({ role: 'user', content: '追加質問' });
    expect(parsed[3]).toMatchObject({ role: 'assistant', content: '回答2です。' });
  });
});

describe('Stage D-1: PsccController AI CLI status, single-turn AIChat, cancel, and save', () => {
  it('checks CLI status and login state, streams Claude/Gemini replies, and saves chat Think', async () => {
    const host = createMemoryPsccHost({
      vaultRoot: '/vault-stageD',
      initialFiles: {
        '2026-12-25-100000': makeProjectMd(
          '2026-12-25-100000',
          'StageD Bundle',
          ['2026-12-25-100100'],
          ['2026-12-25-100200'],
        ),
        '2026-12-25-100100': makeMemoMd('2026-12-25-100100', '対象タスク', '# 対象タスク\n本文'),
        '2026-12-25-100200': makeMemoMd('2026-12-25-100200', '参照メモ', '# 参照メモ\n補足'),
      },
      cliMock: {
        statuses: [
          { id: 'claude', installed: true, runnable: true },
          { id: 'codex', installed: true, runnable: true },
          { id: 'antigravity', installed: true, runnable: true },
          { id: 'geminiNotebook', installed: true, runnable: false },
        ],
        logins: {
          claude: 'logged-in',
          codex: 'logged-out',
          antigravity: 'logged-in',
          geminiNotebook: 'logged-in',
        },
        runHandler: (cliId, prompt, emit, jobId) => {
          const chunks =
            cliId === 'antigravity'
              ? [
                  JSON.stringify({ event: 'status', text: 'working' }) + '\n',
                  JSON.stringify({
                    event: 'result',
                    result: { status: 'SUCCESS', response: `Gemini回答: ${prompt.slice(-12)}` },
                  }) + '\n',
                ]
              : ['Claude ', `回答 (Bundle=${prompt.includes('StageD Bundle') ? 'あり' : 'なし'})`];
          const t1 = setTimeout(() => {
            for (const text of chunks) {
              emit({ event: 'cliOutput', jobId, stream: 'stdout', text });
            }
            emit({
              event: 'cliDone',
              jobId,
              exitCode: 0,
              timedOut: false,
              canceled: false,
              error: null,
            });
          }, 5);
          return () => clearTimeout(t1);
        },
      },
    });

    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();
    await ctrl.refreshCliStatus({ checkLogin: true, forceLogin: true });

    const snap0 = ctrl.getSnapshot();
    expect(snap0.cliStatuses.claude).toMatchObject({
      installed: true,
      runnable: true,
      login: 'logged-in',
      checkedOnce: true,
    });
    expect(snap0.cliStatuses.codex.login).toBe('logged-out');
    expect(snap0.cliStatuses.geminiNotebook.runnable).toBe(false);

    // Load Seeds bundle so Harvest AIChat links to it
    await ctrl.loadProject('Seeds', '2026-12-25-100000');
    ctrl.executeExpression('set HarvestPanel.AIChat.ModelName Claude');

    // Send Claude consultation with Bundle included
    const res1 = await ctrl.sendAiChatMessage('Harvest', '要点を教えて', { includeBundle: true });
    expect(res1.ok).toBe(true);
    await waitFor(() => !ctrl.getSnapshot().aiChats.Harvest.running);

    const chat1 = ctrl.getSnapshot().aiChats.Harvest;
    expect(chat1.messages).toHaveLength(2);
    expect(chat1.messages[0].text).toBe('要点を教えて');
    expect(chat1.messages[1].text).toBe('Claude 回答 (Bundle=あり)');
    expect(chat1.messages[1].provider).toBe('Claude');
    expect(host.cliRuns[0].prompt).toContain('StageD Bundle');
    expect(host.cliRuns[0].prompt).toContain('対象タスク');

    // Switch to Gemini (antigravity NDJSON) without Bundle
    ctrl.executeExpression('set HarvestPanel.AIChat.ModelName Gemini');
    const res2 = await ctrl.sendAiChatMessage('Harvest', '単独質問テスト', { includeBundle: false });
    expect(res2.ok).toBe(true);
    await waitFor(() => !ctrl.getSnapshot().aiChats.Harvest.running);

    const chat2 = ctrl.getSnapshot().aiChats.Harvest;
    expect(chat2.messages).toHaveLength(4);
    expect(chat2.messages[3].text).toContain('Gemini回答:');
    expect(chat2.messages[3].provider).toBe('Gemini');
    expect(host.cliRuns[1].prompt).toBe('単独質問テスト');

    // Save conversation as a chat Think in Vault
    const savedId = await ctrl.saveAiChatAsThink('Harvest', { openInPane: true });
    expect(savedId).toBeTruthy();
    const rawSaved = host.files.get(savedId!)?.md ?? '';
    expect(rawSaved).toContain('category: chat');
    expect(rawSaved).toContain('## 要点を教えて');
    expect(rawSaved).toContain('Claude 回答 (Bundle=あり)');
    expect(rawSaved).toContain('## 単独質問テスト');
    expect(rawSaved).toContain('Gemini回答:');
    expect(ctrl.getSnapshot().focusedPane?.doc?.thinkid).toBe(savedId);

    // Saving again updates the same Think and stashes previous version in trash
    const savedId2 = await ctrl.saveAiChatAsThink('Harvest', { openInPane: false });
    expect(savedId2).toBe(savedId);
    expect(host.trash.size).toBeGreaterThanOrEqual(1);

    // Reset clears history and savedThinkId
    ctrl.resetAiChat('Harvest');
    expect(ctrl.getSnapshot().aiChats.Harvest.messages).toHaveLength(0);
    expect(ctrl.getSnapshot().aiChats.Harvest.savedThinkId).toBeNull();

    ctrl.dispose();
  });

  it('guards GNB as status-check-only, supports canceling an in-flight job, and reports CLI errors', async () => {
    const host = createMemoryPsccHost({
      vaultRoot: '/vault-stageD-err',
      cliMock: {
        runHandler: (cliId, _prompt, emit, jobId) => {
          if (cliId === 'codex') {
            const t = setTimeout(() => {
              emit({ event: 'cliOutput', jobId, stream: 'stderr', text: 'auth expired' });
              emit({
                event: 'cliDone',
                jobId,
                exitCode: 1,
                timedOut: false,
                canceled: false,
                error: null,
              });
            }, 10);
            return () => clearTimeout(t);
          }
          const t = setTimeout(() => {
            emit({ event: 'cliOutput', jobId, stream: 'stdout', text: 'slow reply' });
            emit({
              event: 'cliDone',
              jobId,
              exitCode: 0,
              timedOut: false,
              canceled: false,
              error: null,
            });
          }, 200);
          return () => clearTimeout(t);
        },
      },
    });
    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();

    // GNB cannot run single-turn chat
    ctrl.executeExpression('set ThinktankPanel.AIChat.ModelName GNB');
    const gnbRes = await ctrl.sendAiChatMessage('Thinktank', '質問');
    expect(gnbRes.ok).toBe(false);
    expect(ctrl.getSnapshot().aiChats.Thinktank.lastError).toContain('状態確認専用');
    expect(host.cliRuns).toHaveLength(0);

    // Cancel slow Claude job
    ctrl.executeExpression('set ThinktankPanel.AIChat.ModelName Claude');
    const slowRes = await ctrl.sendAiChatMessage('Thinktank', 'キャンセルテスト');
    expect(slowRes.ok).toBe(true);
    expect(ctrl.getSnapshot().aiChats.Thinktank.running).toBe(true);
    const canceled = await ctrl.cancelAiChat('Thinktank');
    expect(canceled).toBe(true);
    await waitFor(() => !ctrl.getSnapshot().aiChats.Thinktank.running);
    expect(ctrl.getSnapshot().aiChats.Thinktank.lastError).toContain('中断');

    // Non-zero exitCode surfaces stderr error
    ctrl.executeExpression('set ThinktankPanel.AIChat.ModelName OpenAI');
    await ctrl.sendAiChatMessage('Thinktank', 'エラーテスト');
    await waitFor(() => !ctrl.getSnapshot().aiChats.Thinktank.running);
    expect(ctrl.getSnapshot().aiChats.Thinktank.lastError).toContain('auth expired');

    ctrl.dispose();
  });

  it('renders Stage D-1 AIChat UI and local AI CLI status sections in Settings panels', async () => {
    const host = createMemoryPsccHost({
      vaultRoot: '/vault-stageD-ui',
      cliMock: {
        statuses: [
          { id: 'claude', installed: true, runnable: true },
          { id: 'codex', installed: true, runnable: true },
          { id: 'antigravity', installed: false, runnable: false },
          { id: 'geminiNotebook', installed: false, runnable: false },
        ],
        logins: {
          claude: 'logged-in',
          codex: 'logged-out',
          antigravity: 'unknown',
          geminiNotebook: 'unknown',
        },
      },
    });

    const ctrl = new PsccController(host, defaultBindingsText);
    await ctrl.initialize();
    await ctrl.refreshCliStatus({ checkLogin: true, forceLogin: true });

    ctrl.executeExpression('set Application.PanelDisplay.Mode Think');
    ctrl.executeExpression('set HarvestPanel.Mode.Name Aichat');
    ctrl.executeExpression('set HarvestPanel.AIChat.ModelName Claude');
    ctrl.executeExpression('set ThinktankPanel.Mode.Name Settings');

    await ctrl.sendAiChatMessage('Harvest', 'UIテスト質問');
    await waitFor(() => !ctrl.getSnapshot().aiChats.Harvest.running);

    const html = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    expect(html).toContain('data-aichat-panel="Harvest"');
    expect(html).toContain('data-ai-stage="stageD-cli"');
    expect(html).toContain('ログイン済');
    expect(html).toContain('Chat保存');
    expect(html).toContain('UIテスト質問');
    expect(html).toContain('data-cli-status-section="true"');
    expect(html).toContain('data-cli-row="claude"');
    expect(html).toContain('data-cli-row="codex"');
    expect(html).toContain('data-cli-row="antigravity"');
    expect(html).toContain('data-cli-row="geminiNotebook"');
    expect(html).toContain('未ログイン');
    expect(html).toContain('未導入');

    // Switch Harvest to OpenAI (logged-out) to verify login hint banner
    ctrl.executeExpression('set HarvestPanel.AIChat.ModelName OpenAI');
    const loggedOutHtml = renderToStaticMarkup(React.createElement(App, { controller: ctrl }));
    expect(loggedOutHtml).toContain('data-ai-hint="logged-out"');
    expect(loggedOutHtml).toContain('codex login');

    ctrl.dispose();
  });
});

describe('Stage D-1: PowerShell host CLI integration files', () => {
  it('wires HostCli.ps1, HostCliWorker.ps1, HostCliJobs.ps1, and Window.ps1 CLI actions', () => {
    const entry = readFileSync(resolve(psccRoot, 'host/ThinktankPSCC.ps1'), 'utf8');
    const win = readFileSync(resolve(psccRoot, 'host/Window.ps1'), 'utf8');
    const cli = readFileSync(resolve(psccRoot, 'host/HostCli.ps1'), 'utf8');
    const worker = readFileSync(resolve(psccRoot, 'host/HostCliWorker.ps1'), 'utf8');
    const jobs = readFileSync(resolve(psccRoot, 'host/HostCliJobs.ps1'), 'utf8');

    expect(entry).toContain("Join-Path $here 'HostCli.ps1'");
    expect(entry).toContain("Join-Path $here 'HostCliJobs.ps1'");
    for (const action of ['cliStatus', 'cliLoginCheck', 'cliRun', 'cliCancel']) {
      expect(win).toContain(`'${action}'`);
    }
    expect(cli).toContain('Get-PsccCliStatus');
    expect(cli).toContain('New-PsccProcessSpec');
    expect(worker).toContain('Invoke-PsccProcessJob');
    expect(jobs).toContain('Start-PsccCliRun');
    expect(jobs).toContain('Stop-PsccCliJob');
  });
});
