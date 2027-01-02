import { useMemo, useState } from 'react';
import type { KeyBindingStatusEntry, PsccController, PsccSnapshot } from '../../app/psccController.ts';
import { colorToHexInput, formatStatusDisplayValue } from '../../app/styleCss.ts';
import { matchesKeyBindingSearch } from '../../app/thinkListUtils.ts';
import {
  KEY_FOCUSED_CYCLE_EXCEPTION_IDS,
  type ActionDefinition,
  type StatusDefinition,
  type StyleSpec,
} from '../../registry/types.ts';

function buildDefaultActionExpression(action: ActionDefinition): string {
  if (!action.args) return action.id;
  const parts: string[] = [action.id];
  for (const [k, spec] of Object.entries(action.args)) {
    const val = spec.default ?? spec.candidates?.[0];
    if (val !== undefined) {
      parts.push(`${k}=${val}`);
    } else if (spec.required !== false) {
      parts.push(`${k}=1`);
    }
  }
  return parts.join(' ');
}

function formatActionArgsHint(action: ActionDefinition): string {
  if (!action.args) return '';
  return Object.entries(action.args)
    .map(([k, spec]) => (spec.candidates ? `${k}=${spec.candidates.join('|')}` : `${k}=<値>`))
    .join(' ');
}

function formatFocusCondition(binding: KeyBindingStatusEntry['binding']): string {
  const fc = binding.focus;
  const parts: string[] = [];
  if (fc.panel && fc.panel !== '*') parts.push(fc.panel);
  if (fc.subPanel && fc.subPanel !== '*') parts.push(fc.subPanel);
  if (fc.uiComponent && fc.uiComponent !== '*') parts.push(fc.uiComponent);
  return parts.join('.');
}

interface KeyGroupRow {
  readonly keyRaw: string;
  readonly entries: readonly KeyBindingStatusEntry[];
}

export function KeyBindingsDrawer({
  snap,
  controller,
  filter,
  onFilterChange,
  onClose,
}: {
  snap: PsccSnapshot;
  controller: PsccController;
  filter: string;
  onFilterChange: (value: string) => void;
  onClose: () => void;
}) {
  const allEntries = useMemo(
    () => (snap.bindingsCount > 0 ? controller.listKeyBindingsWithStatus() : []),
    [controller, snap.bindingsCount],
  );

  const unregisteredActions = useMemo(() => {
    const boundActionIds = new Set<string>();
    for (const { binding } of allEntries) {
      if (binding.expression.kind === 'action') {
        boundActionIds.add(binding.expression.actionId);
      }
    }
    return controller.registry.listActions().filter((action) => !boundActionIds.has(action.id));
  }, [controller, allEntries]);

  const groupedKeyRows = useMemo<readonly KeyGroupRow[]>(() => {
    const map = new Map<string, KeyBindingStatusEntry[]>();
    for (const entry of allEntries) {
      const keyRaw = entry.binding.keySpec.raw;
      const list = map.get(keyRaw);
      if (list) list.push(entry);
      else map.set(keyRaw, [entry]);
    }
    const q = filter.trim();
    const groups: KeyGroupRow[] = [];
    for (const [keyRaw, entries] of map.entries()) {
      const matched = !q
        ? entries
        : entries.filter(({ binding, status }) => {
            const statusJa = status === 'implemented' ? '実装済' : '未実装';
            const focusStr = formatFocusCondition(binding);
            return matchesKeyBindingSearch(
              `${keyRaw}\n${binding.expression.raw}\n${binding.description}\n${focusStr}\n${status}\n${statusJa}`,
              q,
            );
          });
      if (matched.length > 0) {
        groups.push({ keyRaw, entries: matched });
      }
    }
    return groups;
  }, [allEntries, filter]);

  const filteredUnregistered = useMemo(() => {
    const q = filter.trim();
    if (!q) return unregisteredActions;
    return unregisteredActions.filter((action) =>
      matchesKeyBindingSearch(
        `未登録\nunregistered\n${action.id}\n${action.title}\n${action.description}\n${formatActionArgsHint(action)}`,
        q,
      ),
    );
  }, [unregisteredActions, filter]);

  return (
    <aside className="pscc-drawer" data-drawer="keybindings" aria-label="キーバインディング一覧">
      <div className="pscc-panel-header">
        <span>
          キーバインディング ({groupedKeyRows.length} キー / {snap.implementedBindingsCount} 実装済 /{' '}
          {snap.bindingsCount - snap.implementedBindingsCount} 未実装 / {unregisteredActions.length} 未登録)
        </span>
        <button type="button" className="pscc-btn mini" onClick={onClose}>
          閉じる
        </button>
      </div>
      <input
        className="pscc-search"
        placeholder="カンマ区切りAND / -除外 で検索（キー・式・説明・状態）..."
        value={filter}
        onChange={(e) => onFilterChange(e.target.value)}
      />
      <div className="pscc-drawer-table-wrap">
        <table className="pscc-drawer-table">
          <thead>
            <tr>
              <th>状態</th>
              <th>キー</th>
              <th>操作式</th>
              <th>試す</th>
            </tr>
          </thead>
          <tbody>
            {groupedKeyRows.map((group) =>
              group.entries.map(({ binding, status }, entryIdx) => {
                const focusStr = formatFocusCondition(binding);
                return (
                  <tr
                    key={`key-${group.keyRaw}-${binding.lineNumber}-${entryIdx}`}
                    data-kb-key-group={group.keyRaw}
                  >
                    <td>
                      <span className={`pscc-badge ${status === 'implemented' ? 'impl' : 'stub'}`}>
                        {status === 'implemented' ? '実装済' : '未実装'}
                      </span>
                    </td>
                    {entryIdx === 0 && (
                      <td rowSpan={group.entries.length} className="pscc-kb-key-cell">
                        <code>{group.keyRaw}</code>
                        {group.entries.length > 1 && (
                          <div className="pscc-kb-key-count">{group.entries.length}件</div>
                        )}
                      </td>
                    )}
                    <td>
                      <code>{binding.expression.raw}</code>
                      {focusStr && <span className="pscc-kb-focus-tag">{focusStr}</span>}
                      {binding.description && (
                        <div className="pscc-drawer-subdesc">{binding.description}</div>
                      )}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="pscc-btn mini"
                        onClick={() =>
                          controller.executeExpression(binding.expression.raw, { key: binding.keySpec.raw })
                        }
                      >
                        実行
                      </button>
                    </td>
                  </tr>
                );
              }),
            )}
            {filteredUnregistered.map((action) => {
              const argsHint = formatActionArgsHint(action);
              const defaultExpr = buildDefaultActionExpression(action);
              return (
                <tr key={`unreg-${action.id}`} data-kb-unregistered={action.id}>
                  <td>
                    <span className="pscc-badge unregistered">未登録</span>
                  </td>
                  <td className="pscc-kb-key-cell">
                    <span className="pscc-drawer-muted">—</span>
                  </td>
                  <td>
                    <code>{action.id}</code>
                    {argsHint && <div className="pscc-drawer-args-hint">{argsHint}</div>}
                    <div className="pscc-drawer-subdesc">
                      {action.title}
                      {action.description && action.description !== action.title
                        ? ` — ${action.description}`
                        : ''}
                    </div>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="pscc-btn mini"
                      data-tip={defaultExpr}
                      onClick={() => controller.executeExpression(defaultExpr)}
                    >
                      実行
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </aside>
  );
}

function formatStatusChoices(def: StatusDefinition): string {
  let base: string;
  if (def.type === 'enum' && def.candidates && def.candidates.length > 0) {
    base = def.candidates.join(' | ');
  } else if (def.type === 'boolean') {
    base = 'true | false';
  } else if (def.type === 'number') {
    if (def.min !== undefined || def.max !== undefined) {
      base = `${def.min ?? ''}..${def.max ?? ''}`;
    } else {
      base = '数値';
    }
  } else if (def.type === 'style') {
    base = 'Style (色/属性)';
  } else {
    base = def.pattern ? `正規表現: ${def.pattern}` : '文字列';
  }
  return def.writable ? base : `${base} (読取専用)`;
}

export function StatusesDrawer({
  snap,
  controller,
  filter,
  onFilterChange,
  monitoredStatusIds,
  onToggleMonitorStatus,
  onClearMonitoredStatuses,
  onClose,
}: {
  snap: PsccSnapshot;
  controller: PsccController;
  filter: string;
  onFilterChange: (value: string) => void;
  monitoredStatusIds: readonly string[];
  onToggleMonitorStatus: (statusId: string) => void;
  onClearMonitoredStatuses: () => void;
  onClose: () => void;
}) {
  const [stringDrafts, setStringDrafts] = useState<Record<string, string>>({});
  const monitoredSet = useMemo(() => new Set(monitoredStatusIds), [monitoredStatusIds]);

  const monitoredEntries = useMemo(
    () =>
      monitoredStatusIds.map((id) => ({
        id,
        valueText: controller.isStatusImplemented(id)
          ? formatStatusDisplayValue(controller.store.get(id))
          : '—',
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [controller, monitoredStatusIds, snap.statusSnapshot, snap.styleVersion, snap.focus, snap.panes.length],
  );

  const rows = useMemo(() => {
    const all = controller.registry.listStatuses().map((def) => {
      const implemented = controller.isStatusImplemented(def.id);
      const value = implemented ? controller.store.get(def.id) : def.default;
      const valueText = formatStatusDisplayValue(value);
      const choicesText = formatStatusChoices(def);
      return { def, implemented, value, valueText, choicesText };
    });
    const q = filter.trim();
    if (!q) return all;
    return all.filter(({ def, implemented, valueText, choicesText }) => {
      const statusJa = implemented ? '実装' : '未実装';
      return matchesKeyBindingSearch(
        `${statusJa}\n${def.id}\n${def.title}\n${def.description}\n${valueText}\n${choicesText}`,
        q,
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controller, filter, snap.statusSnapshot, snap.styleVersion, snap.focus, snap.panes.length]);

  const implementedCount = useMemo(
    () => controller.registry.listStatuses().filter((d) => controller.isStatusImplemented(d.id)).length,
    [controller],
  );
  const totalCount = controller.registry.listStatuses().length;

  const renderTryControl = (def: StatusDefinition, value: unknown, implemented: boolean) => {
    if (!implemented) {
      return <span className="pscc-drawer-muted">—</span>;
    }
    if (!def.writable) {
      if (KEY_FOCUSED_CYCLE_EXCEPTION_IDS.has(def.id)) {
        return (
          <button
            type="button"
            className="pscc-btn mini"
            onClick={() => controller.executeExpression(`cycle ${def.id} next`)}
          >
            次へ
          </button>
        );
      }
      return <span className="pscc-drawer-muted">—</span>;
    }

    if (def.type === 'boolean') {
      return (
        <button
          type="button"
          className="pscc-btn mini"
          onClick={() => controller.executeExpression(`toggle ${def.id}`)}
        >
          切替
        </button>
      );
    }

    if (def.type === 'enum' && def.candidates && def.candidates.length > 0) {
      return (
        <select
          className="pscc-select pscc-status-try-select"
          aria-label={`${def.id} を変更`}
          value={String(value)}
          onChange={(e) => controller.executeExpression(`set ${def.id} ${e.target.value}`)}
        >
          {def.candidates.map((cand) => (
            <option key={cand} value={cand}>
              {cand}
            </option>
          ))}
        </select>
      );
    }

    if (def.type === 'number') {
      const stepDelta = def.id.includes('Zoom') ? 10 : 1;
      return (
        <div className="pscc-status-try-inline">
          <button
            type="button"
            className="pscc-btn mini"
            aria-label={`${def.id} を減らす`}
            onClick={() => controller.executeExpression(`step ${def.id} -${stepDelta}`)}
          >
            -
          </button>
          <button
            type="button"
            className="pscc-btn mini"
            aria-label={`${def.id} を増やす`}
            onClick={() => controller.executeExpression(`step ${def.id} +${stepDelta}`)}
          >
            +
          </button>
        </div>
      );
    }

    if (def.type === 'style') {
      const spec = value as StyleSpec | undefined;
      return (
        <input
          type="color"
          className="pscc-color-picker"
          aria-label={`${def.id} の前景色`}
          value={colorToHexInput(spec?.foreground, '#1d618f')}
          onChange={(e) => controller.updateStyleStatus(def.id, { foreground: e.target.value })}
        />
      );
    }

    const draft = stringDrafts[def.id] ?? String(value ?? '');
    return (
      <div className="pscc-status-try-inline">
        <input
          type="text"
          className="pscc-input pscc-status-try-input"
          aria-label={`${def.id} の値`}
          value={draft}
          onChange={(e) => setStringDrafts((prev) => ({ ...prev, [def.id]: e.target.value }))}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              controller.executeExpression(`set ${def.id} ${JSON.stringify(draft)}`);
            }
          }}
        />
        <button
          type="button"
          className="pscc-btn mini"
          onClick={() => controller.executeExpression(`set ${def.id} ${JSON.stringify(draft)}`)}
        >
          適用
        </button>
      </div>
    );
  };

  return (
    <aside className="pscc-drawer pscc-drawer--status" data-drawer="statuses" aria-label="ステータス一覧">
      <div className="pscc-panel-header">
        <span>
          ステータス ({implementedCount} 実装 / {totalCount - implementedCount} 未実装)
        </span>
        <button type="button" className="pscc-btn mini" onClick={onClose}>
          閉じる
        </button>
      </div>
      <input
        className="pscc-search"
        placeholder="カンマ区切りAND / -除外 で検索（ID・値・選択値・状態）..."
        value={filter}
        onChange={(e) => onFilterChange(e.target.value)}
      />
      {monitoredEntries.length > 0 && (
        <div className="pscc-status-monitor-panel" data-status-monitor-panel="true">
          <div className="pscc-status-monitor-head">
            <span>モニター中 ({monitoredEntries.length})</span>
            <button type="button" className="pscc-btn mini" onClick={onClearMonitoredStatuses}>
              すべて解除
            </button>
          </div>
          <div className="pscc-status-monitor-list">
            {monitoredEntries.map(({ id, valueText }) => (
              <span key={id} className="pscc-status-monitor-chip" data-monitored-status={id}>
                <code>{id}</code>
                <span className="pscc-status-monitor-eq">=</span>
                <code className="pscc-status-monitor-val">{valueText}</code>
                <button
                  type="button"
                  className="pscc-status-monitor-remove"
                  aria-label={`${id} のモニターを解除`}
                  onClick={() => onToggleMonitorStatus(id)}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        </div>
      )}
      <div className="pscc-drawer-table-wrap">
        <table className="pscc-drawer-table">
          <thead>
            <tr>
              <th>モニター</th>
              <th>状態</th>
              <th>ID</th>
              <th>値</th>
              <th>選択値</th>
              <th>試す</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ def, implemented, value, valueText, choicesText }) => {
              const isMonitored = monitoredSet.has(def.id);
              return (
                <tr
                  key={def.id}
                  data-status-row={def.id}
                  className={isMonitored ? 'pscc-status-row-monitored' : undefined}
                >
                  <td className="pscc-status-monitor-cell">
                    <input
                      type="checkbox"
                      aria-label={`${def.id} をモニター`}
                      checked={isMonitored}
                      onChange={() => onToggleMonitorStatus(def.id)}
                    />
                  </td>
                  <td>
                    <span className={`pscc-badge ${implemented ? 'impl' : 'stub'}`}>
                      {implemented ? '実装' : '未実装'}
                    </span>
                  </td>
                  <td>
                    <code>{def.id}</code>
                    <div className="pscc-drawer-subdesc">{def.title}</div>
                  </td>
                  <td>
                    <code className="pscc-status-val-code">{valueText}</code>
                  </td>
                  <td>
                    <span className="pscc-status-choices">{choicesText}</span>
                  </td>
                  <td>{renderTryControl(def, value, implemented)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </aside>
  );
}

export function StatusMonitorBar({
  snap,
  controller,
  monitoredStatusIds,
  onToggleMonitorStatus,
  onClearMonitoredStatuses,
  onOpenStatusesDrawer,
}: {
  snap: PsccSnapshot;
  controller: PsccController;
  monitoredStatusIds: readonly string[];
  onToggleMonitorStatus: (statusId: string) => void;
  onClearMonitoredStatuses: () => void;
  onOpenStatusesDrawer: () => void;
}) {
  const entries = useMemo(
    () =>
      monitoredStatusIds.map((id) => ({
        id,
        valueText: controller.isStatusImplemented(id)
          ? formatStatusDisplayValue(controller.store.get(id))
          : '—',
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [controller, monitoredStatusIds, snap.statusSnapshot, snap.styleVersion, snap.focus, snap.panes.length],
  );

  if (entries.length === 0) return null;

  return (
    <aside className="pscc-status-monitor-floating" data-status-monitor-floating="true" aria-label="ステータスモニター">
      <div className="pscc-status-monitor-head">
        <span>ステータスモニター ({entries.length})</span>
        <div className="pscc-status-try-inline">
          <button type="button" className="pscc-btn mini" onClick={onOpenStatusesDrawer}>
            一覧
          </button>
          <button type="button" className="pscc-btn mini" onClick={onClearMonitoredStatuses}>
            全解除
          </button>
        </div>
      </div>
      <div className="pscc-status-monitor-list">
        {entries.map(({ id, valueText }) => (
          <span key={id} className="pscc-status-monitor-chip" data-monitored-status={id}>
            <code>{id}</code>
            <span className="pscc-status-monitor-eq">=</span>
            <code className="pscc-status-monitor-val">{valueText}</code>
            <button
              type="button"
              className="pscc-status-monitor-remove"
              aria-label={`${id} のモニターを解除`}
              onClick={() => onToggleMonitorStatus(id)}
            >
              ×
            </button>
          </span>
        ))}
      </div>
    </aside>
  );
}
