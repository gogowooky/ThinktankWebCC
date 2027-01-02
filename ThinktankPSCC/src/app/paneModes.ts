import { parseCsvLine } from '../keybindings/parser.ts';
import type { PaneKind } from './paneLayout.ts';

/**
 * Canonical Working pane display modes supported in ThinktankPSCC
 * (Card / Graph excluded per Q2 decision; matches WorkingPanel.FocusedPane.Mode candidates).
 */
export type PaneDisplayMode = 'Texteditor' | 'Markdown' | 'Html' | 'Datagrid' | 'Chat';

export const ALL_PANE_DISPLAY_MODES: readonly PaneDisplayMode[] = [
  'Texteditor',
  'Markdown',
  'Html',
  'Datagrid',
  'Chat',
];

const EMPTY_PANE_MODES: readonly PaneDisplayMode[] = ['Texteditor', 'Markdown', 'Html'];

/**
 * Canonical ContentType -> allowed pane display modes mapping
 * ported from TTWebCC261207NoHarness (`WorkingMenuRibbon.tsx` & `views/settings/stateHelpers.ts`).
 * (Card and Graph are omitted per ThinktankPSCC Q2 decision.)
 */
const CATEGORY_ALLOWED_MODES: Readonly<Record<string, readonly PaneDisplayMode[]>> = {
  memo: ['Texteditor', 'Markdown'],
  aioutput: ['Texteditor', 'Markdown'],
  tool: ['Texteditor', 'Markdown'],
  page: ['Texteditor', 'Html'],
  links: ['Texteditor', 'Markdown', 'Html'],
  project: ['Texteditor'],
  table: ['Texteditor', 'Datagrid'],
  chat: ['Texteditor', 'Chat'],
};

export function getAllowedPaneModesForCategory(
  category: string | null | undefined,
  opts?: { hasDoc?: boolean },
): readonly PaneDisplayMode[] {
  if (opts?.hasDoc === false) {
    return EMPTY_PANE_MODES;
  }
  const key = (category ?? '').trim().toLowerCase();
  return CATEGORY_ALLOWED_MODES[key] ?? CATEGORY_ALLOWED_MODES.memo;
}

export function normalizePaneDisplayMode(mode: string): PaneDisplayMode | null {
  switch (mode.trim().toLowerCase()) {
    case 'texteditor':
    case 'working':
      return 'Texteditor';
    case 'markdown':
      return 'Markdown';
    case 'html':
      return 'Html';
    case 'datagrid':
      return 'Datagrid';
    case 'chat':
      return 'Chat';
    default:
      return null;
  }
}

export function paneKindFromDisplayMode(mode: PaneDisplayMode): PaneKind {
  if (mode === 'Texteditor') return 'editor';
  if (mode === 'Html') return 'html';
  return 'reference';
}

export function defaultDisplayModeForPaneKind(kind: PaneKind): PaneDisplayMode {
  if (kind === 'html') return 'Html';
  if (kind === 'reference') return 'Markdown';
  return 'Texteditor';
}

export function paneUiComponentFromDisplayMode(
  mode: PaneDisplayMode,
): 'TextEditor' | 'MarkdownViewer' | 'Html' | 'DataGrid' | 'AIChatTextBox' {
  switch (mode) {
    case 'Texteditor':
      return 'TextEditor';
    case 'Markdown':
      return 'MarkdownViewer';
    case 'Html':
      return 'Html';
    case 'Datagrid':
      return 'DataGrid';
    case 'Chat':
      return 'AIChatTextBox';
  }
}

export function getPaneModeButtonMeta(
  mode: PaneDisplayMode,
  category?: string | null,
): { readonly actionId: string; readonly title: string; readonly tip: string } {
  const cat = (category ?? '').trim().toLowerCase();
  switch (mode) {
    case 'Texteditor': {
      const title = cat === 'page' ? 'ページソース編集' : 'テキストエディタ';
      const tip = cat === 'aioutput' ? `${title}（読み取り専用）` : title;
      return { actionId: 'mode-texteditor', title, tip };
    }
    case 'Markdown':
      return { actionId: 'mode-markdown', title: 'Markdown', tip: 'Markdown' };
    case 'Html': {
      const title = cat === 'links' ? 'リンク先表示' : 'ページ表示';
      return { actionId: 'mode-html', title, tip: title };
    }
    case 'Datagrid':
      return { actionId: 'mode-datagrid', title: 'テーブル', tip: 'テーブル' };
    case 'Chat':
      return { actionId: 'mode-chat', title: 'チャット', tip: 'チャット' };
  }
}

export interface ParsedTableView {
  readonly columns: readonly string[];
  readonly rows: readonly (readonly string[])[];
}

/**
 * Parse a `table` Think body (CSV with `> col1, col2` header or optional metadata `colheader`)
 * matching canonical `src/utils/tableFormat.ts`.
 */
export function parseTableBody(body: string, colHeader?: string): ParsedTableView {
  const lines = body.split(/\r?\n/);
  let columns: string[] = [];
  const rows: string[][] = [];

  if (colHeader && colHeader.trim()) {
    columns = parseCsvLine(colHeader.trim()).map((c) => c.trim());
  }

  let skippedTitleLine = false;
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith('>')) {
      skippedTitleLine = true;
      if (columns.length === 0) {
        columns = parseCsvLine(trimmed.slice(1).trim()).map((c) => c.trim());
      }
      continue;
    }
    if (trimmed.startsWith('#') || trimmed.startsWith(';') || trimmed.startsWith('|')) {
      skippedTitleLine = true;
      continue;
    }
    // First non-empty line without CSV delimiter when a `>` header follows later is the title line
    if (!skippedTitleLine) {
      skippedTitleLine = true;
      const hasHeaderLater = lines.some((l) => l.trim().startsWith('>'));
      if (hasHeaderLater) {
        continue;
      }
    }
    rows.push(parseCsvLine(rawLine).map((c) => c.trim()));
  }

  if (columns.length === 0 && rows.length > 0) {
    const maxCols = rows.reduce((m, r) => Math.max(m, r.length), 0);
    columns = Array.from({ length: maxCols }, (_, i) => `Col ${i + 1}`);
  }

  return { columns, rows };
}

export interface ParsedChatMessage {
  readonly id: string;
  readonly role: 'user' | 'assistant';
  readonly model?: string;
  readonly content: string;
}

const ASSISTANT_MODEL_PREFIX_RE = /^(?:\[([A-Za-z0-9._\-\s/]{1,40})\]\s*|([A-Za-z][A-Za-z0-9._\-/ ]{0,32}):\s+)/;

/**
 * Parse a `chat` Think body (`## <user prompt>` followed by assistant reply lines,
 * optionally prefixed with AI model name) matching canonical `src/utils/thinkFormat.ts`.
 */
export function parseChatBody(body: string): ParsedChatMessage[] {
  const messages: ParsedChatMessage[] = [];
  const lines = body.split(/\r?\n/);
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.startsWith('## ')) {
      const userText = line.slice(3).trim();
      if (userText) {
        messages.push({ id: `u-${i}`, role: 'user', content: userText });
      }
      i++;
      const aiLines: string[] = [];
      while (i < lines.length && !lines[i].startsWith('## ')) {
        aiLines.push(lines[i]);
        i++;
      }
      const aiText = aiLines.join('\n').trim();
      if (aiText) {
        const modelMatch = ASSISTANT_MODEL_PREFIX_RE.exec(aiText);
        if (modelMatch) {
          const model = (modelMatch[1] ?? modelMatch[2] ?? '').trim();
          const rest = aiText.slice(modelMatch[0].length).trim();
          messages.push({
            id: `a-${i}`,
            role: 'assistant',
            model: model || undefined,
            content: rest || aiText,
          });
        } else {
          messages.push({ id: `a-${i}`, role: 'assistant', content: aiText });
        }
      }
    } else {
      i++;
    }
  }
  return messages;
}

/**
 * Extract the first `maxLen` characters directly under `# メモ` (or `# Memo`) section of a `links` Think.
 */
export function extractLinkMemoSnippet(body: string, maxLen = 50): string | null {
  const lines = body.split(/\r?\n/);
  let inMemoSection = false;
  const collected: string[] = [];
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (/^#\s+(?:メモ|Memo)(?:\s|$)/i.test(trimmed)) {
      inMemoSection = true;
      continue;
    }
    if (inMemoSection) {
      if (trimmed.startsWith('#')) break;
      if (trimmed) collected.push(trimmed);
    }
  }
  const joined = collected.join(' ').trim();
  if (!joined) return null;
  return joined.slice(0, maxLen);
}

/**
 * Build AI-ready YAML frontmatter Markdown from a `tool` Think body:
 * - `name:` from `# Name` section
 * - `description:` from first line (title)
 * - body from `# 手順` section
 */
export function buildToolSkillMarkdown(body: string, fallbackTitle = ''): string {
  const lines = body.split(/\r?\n/);
  const firstNonEmpty = lines.find((l) => l.trim().length > 0)?.trim().replace(/^#+\s*/, '') ?? '';
  const description = firstNonEmpty || fallbackTitle.trim();

  let name = '';
  let inName = false;
  let inSteps = false;
  const stepLines: string[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (/^#\s+Name(?:\s|$)/i.test(trimmed)) {
      inName = true;
      inSteps = false;
      continue;
    }
    if (/^#\s+手順(?:\s|$)/.test(trimmed)) {
      inName = false;
      inSteps = true;
      continue;
    }
    if (/^#\s+/.test(trimmed)) {
      inName = false;
      inSteps = false;
      continue;
    }
    if (inName && !name && trimmed) {
      name = trimmed;
    } else if (inSteps) {
      stepLines.push(rawLine);
    }
  }

  const stepsBody = stepLines.join('\n').trim();
  const safeYaml = (v: string) => (v && !/[:#\r\n]/.test(v) ? v : JSON.stringify(v));
  return ['---', `name: ${safeYaml(name)}`, `description: ${safeYaml(description)}`, '---', stepsBody].join('\n');
}

/**
 * Extract the primary link target URL or local path from a `links` Think body.
 * Supports canonical `# Link` section as well as legacy markdown links or bare URLs.
 */
export function extractLinkTargetFromBody(body: string): string | null {
  const lines = body.split(/\r?\n/);
  let inLinkSection = false;
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (/^#\s+Link\b/i.test(trimmed)) {
      inLinkSection = true;
      continue;
    }
    if (inLinkSection) {
      if (trimmed.startsWith('#')) {
        inLinkSection = false;
        continue;
      }
      if (!trimmed) continue;
      const unquoted = trimmed.replace(/^["']|["']$/g, '').trim();
      if (unquoted) return unquoted;
    }
  }

  // Fallback: first markdown link [label](url) or bare http(s) URL
  const mdLink = /\[[^\]]*\]\((https?:\/\/[^)\s]+)\)/.exec(body);
  if (mdLink) return mdLink[1];
  const bareUrl = /(https?:\/\/[^\s"'<>)\]]+)/.exec(body);
  if (bareUrl) return bareUrl[1];
  return null;
}
