import type { ActionHandlerRegistry } from '../executor/dispatcher.ts';
import type { KeyBinding } from '../keybindings/types.ts';
import type { Registry } from '../registry/define.ts';
import { formatStyleSpec } from '../registry/style.ts';
import type { ActionDefinition, StatusDefinition, StatusValue, StyleSpec } from '../registry/types.ts';

export interface ActionCatalogEntry {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly argsSummary: string;
  readonly hasBinding: boolean;
  readonly boundKeys: readonly string[];
  readonly implemented?: boolean;
}

export interface StatusCatalogEntry {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly type: StatusDefinition['type'];
  readonly candidatesSummary: string;
  readonly defaultDisplay: string;
  readonly writable: boolean;
  readonly persist: boolean;
  readonly scope: StatusDefinition['scope'];
  readonly hasBinding: boolean;
  readonly boundKeys: readonly string[];
}

export interface CatalogData {
  readonly actions: readonly ActionCatalogEntry[];
  readonly statuses: readonly StatusCatalogEntry[];
}

function formatArgs(def: Readonly<ActionDefinition>): string {
  if (!def.args || Object.keys(def.args).length === 0) return '-';
  return Object.entries(def.args)
    .map(([name, spec]) => {
      const opt = spec.required === false || spec.default !== undefined ? '?' : '';
      const vals = spec.candidates ? spec.candidates.join('|') : spec.pattern ?? '*';
      const extra =
        spec.candidates && spec.pattern ? `${vals}|<number>` : vals;
      const dflt = spec.default !== undefined ? ` (default: ${spec.default})` : '';
      return `${name}${opt}=${extra}${dflt}`;
    })
    .join(', ');
}

function formatCandidates(def: Readonly<StatusDefinition>): string {
  if (def.type === 'boolean') return 'true | false';
  if (def.type === 'style') return 'StyleSpec(fg/bg/attrs)';
  if (def.candidates && def.candidates.length > 0) return def.candidates.join(' | ');
  if (def.type === 'number') {
    if (def.min !== undefined && def.max !== undefined) return `${def.min}..${def.max}`;
    if (def.min !== undefined) return `>= ${def.min}`;
    if (def.max !== undefined) return `<= ${def.max}`;
    return 'number';
  }
  if (def.pattern) return `/${def.pattern}/`;
  return '-';
}

function formatDefault(def: Readonly<StatusDefinition>, val: StatusValue): string {
  if (def.type === 'style') {
    return formatStyleSpec(val as StyleSpec);
  }
  if (val === '') return '""';
  return String(val);
}

function escapeMd(text: string): string {
  return text.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

export function buildCatalogData(
  registry: Registry,
  bindings: readonly KeyBinding[] = [],
  handlerRegistry?: ActionHandlerRegistry,
): CatalogData {
  const actionBindings = new Map<string, string[]>();
  const statusBindings = new Map<string, string[]>();

  for (const b of bindings) {
    const label = b.keySpec.raw;
    if (b.expression.kind === 'action') {
      const list = actionBindings.get(b.expression.actionId) ?? [];
      if (!list.includes(label)) list.push(label);
      actionBindings.set(b.expression.actionId, list);
    } else {
      const list = statusBindings.get(b.expression.statusId) ?? [];
      const tagged = `${label} (${b.expression.verb})`;
      if (!list.includes(tagged)) list.push(tagged);
      statusBindings.set(b.expression.statusId, list);
    }
  }

  const actions: ActionCatalogEntry[] = registry.listActions().map((def) => {
    const boundKeys = actionBindings.get(def.id) ?? [];
    return {
      id: def.id,
      title: def.title,
      description: def.description,
      argsSummary: formatArgs(def),
      hasBinding: boundKeys.length > 0,
      boundKeys,
      ...(handlerRegistry ? { implemented: handlerRegistry.isImplemented(def.id) } : {}),
    };
  });

  const statuses: StatusCatalogEntry[] = registry.listStatuses().map((def) => {
    const boundKeys = statusBindings.get(def.id) ?? [];
    return {
      id: def.id,
      title: def.title,
      description: def.description,
      type: def.type,
      candidatesSummary: formatCandidates(def),
      defaultDisplay: formatDefault(def, def.default),
      writable: def.writable,
      persist: def.persist,
      scope: def.scope,
      hasBinding: boundKeys.length > 0,
      boundKeys,
    };
  });

  return { actions, statuses };
}

/**
 * Generate a Markdown Action / Status catalog document directly from the code Registry.
 * This document is generated output only and is never parsed at runtime.
 */
export function generateCatalogMarkdown(
  registry: Registry,
  bindings: readonly KeyBinding[] = [],
  handlerRegistry?: ActionHandlerRegistry,
): string {
  const data = buildCatalogData(registry, bindings, handlerRegistry);
  const boundActions = data.actions.filter((a) => a.hasBinding).length;
  const boundStatuses = data.statuses.filter((s) => s.hasBinding).length;
  const writableStatuses = data.statuses.filter((s) => s.writable).length;
  const persistStatuses = data.statuses.filter((s) => s.persist).length;

  const lines: string[] = [
    '# ThinktankPSCC Action / Status カタログ（自動生成）',
    '',
    'この文書はコード側レジストリ（`src/definitions/`）から自動生成した一覧です。起動時にこの文書を解釈することはありません。',
    '',
    '## サマリー',
    '',
    `- **Action 定義数**: ${data.actions.length}件（キーバインディング有: ${boundActions}件 / 無: ${data.actions.length - boundActions}件）`,
    `- **Status 定義数**: ${data.statuses.length}件（writable: ${writableStatuses}件 / persist: ${persistStatuses}件 / キーバインディング有: ${boundStatuses}件）`,
    '',
    '## Action 一覧',
    '',
    '| ID | タイトル | 説明 | 引数・候補 | バインディング |',
    '|---|---|---|---|---|',
  ];

  for (const a of data.actions) {
    const bindCell = a.hasBinding ? `有 (${escapeMd(a.boundKeys.join(', '))})` : '無';
    lines.push(
      `| \`${a.id}\` | ${escapeMd(a.title)} | ${escapeMd(a.description)} | ${escapeMd(a.argsSummary)} | ${bindCell} |`,
    );
  }

  lines.push(
    '',
    '## Status 一覧',
    '',
    '| ID | タイトル | 説明 | 型 | 候補 / 範囲 | 既定値 | writable | persist | scope | バインディング |',
    '|---|---|---|---|---|---|---|---|---|---|',
  );

  for (const s of data.statuses) {
    const bindCell = s.hasBinding ? `有 (${escapeMd(s.boundKeys.join(', '))})` : '無';
    lines.push(
      `| \`${s.id}\` | ${escapeMd(s.title)} | ${escapeMd(s.description)} | ${s.type} | ${escapeMd(s.candidatesSummary)} | \`${escapeMd(s.defaultDisplay)}\` | ${s.writable} | ${s.persist} | ${s.scope} | ${bindCell} |`,
    );
  }

  lines.push('');
  return lines.join('\n');
}
