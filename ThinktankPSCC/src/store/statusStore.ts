import { Registry, validateStatusValueAgainstDefinition } from '../registry/define.ts';
import { validateStyleSpec } from '../registry/style.ts';
import {
  KEY_FOCUSED_CYCLE_EXCEPTION_IDS,
  type StatusDefinition,
  type StatusScope,
  type StatusValue,
} from '../registry/types.ts';

export type StatusStoreErrorCode =
  | 'UNKNOWN_STATUS'
  | 'READ_ONLY_STATUS'
  | 'INVALID_VALUE'
  | 'UNSUPPORTED_OPERATION'
  | 'MISSING_APPLY_HOOK';

export class StatusStoreError extends Error {
  readonly code: StatusStoreErrorCode;
  readonly statusId: string;

  constructor(code: StatusStoreErrorCode, statusId: string, reason: string) {
    super(`[StatusStore:${code}] ${statusId}: ${reason}`);
    this.name = 'StatusStoreError';
    this.code = code;
    this.statusId = statusId;
  }
}

export type CycleDirection = 'next' | 'prev';

export interface StatusChangeEvent {
  readonly statusId: string;
  readonly previousValue: StatusValue;
  readonly nextValue: StatusValue;
  readonly source: 'set' | 'toggle' | 'cycle' | 'step' | 'internal' | 'restore';
}

/**
 * Side-effect hook invoked when a Status changes.
 * May optionally return an adjusted value (e.g. dynamic upper-bound clamp)
 * or return void to keep `nextValue`.
 */
export type StatusApplyHook = (ctx: {
  readonly statusId: string;
  readonly previousValue: StatusValue;
  readonly nextValue: StatusValue;
  readonly source: StatusChangeEvent['source'];
  readonly store: StatusStore;
}) => StatusValue | void;

/**
 * Hook invoked for `cycle` operations (required for `KeyFocused` read-only cycle exceptions,
 * optional for writable statuses with dynamic candidates such as `WorkingPanel.FocusedPane.Mode`).
 */
export type StatusCycleHook = (ctx: {
  readonly statusId: string;
  readonly currentValue: StatusValue;
  readonly direction: CycleDirection;
  readonly store: StatusStore;
}) => StatusValue;

export type StatusChangeListener = (event: StatusChangeEvent) => void;

export interface PersistenceAdapter {
  save(scope: StatusScope, data: Record<string, StatusValue>): void;
  load(scope: StatusScope): Record<string, StatusValue> | undefined;
}

export class MemoryPersistenceAdapter implements PersistenceAdapter {
  private readonly buckets = new Map<StatusScope, string>();

  save(scope: StatusScope, data: Record<string, StatusValue>): void {
    this.buckets.set(scope, JSON.stringify(data));
  }

  load(scope: StatusScope): Record<string, StatusValue> | undefined {
    const raw = this.buckets.get(scope);
    if (!raw) return undefined;
    return JSON.parse(raw) as Record<string, StatusValue>;
  }
}

export class StatusStore {
  readonly registry: Registry;
  private readonly values = new Map<string, StatusValue>();
  private readonly applyHooks = new Map<string, StatusApplyHook>();
  private readonly cycleHooks = new Map<string, StatusCycleHook>();
  private readonly listeners = new Set<StatusChangeListener>();

  constructor(registry: Registry) {
    this.registry = registry;
    for (const def of registry.listStatuses()) {
      this.values.set(def.id, def.default);
    }
  }

  private requireDefinition(id: string): Readonly<StatusDefinition> {
    const def = this.registry.getStatus(id);
    if (!def) {
      throw new StatusStoreError('UNKNOWN_STATUS', id, `status "${id}" is not registered`);
    }
    return def;
  }

  private validateValue(def: Readonly<StatusDefinition>, value: unknown): StatusValue {
    try {
      return validateStatusValueAgainstDefinition(def, value);
    } catch (err) {
      throw new StatusStoreError(
        'INVALID_VALUE',
        def.id,
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  private commit(
    def: Readonly<StatusDefinition>,
    proposed: StatusValue,
    source: StatusChangeEvent['source'],
    runHook: boolean,
  ): StatusValue {
    const previousValue = this.values.get(def.id) as StatusValue;
    let nextValue = this.validateValue(def, proposed);

    if (runHook) {
      const hook = this.applyHooks.get(def.id);
      if (hook) {
        const adjusted = hook({ statusId: def.id, previousValue, nextValue, source, store: this });
        if (adjusted !== undefined) {
          nextValue = this.validateValue(def, adjusted);
        }
      }
    }

    this.values.set(def.id, nextValue);
    if (previousValue !== nextValue) {
      const event: StatusChangeEvent = {
        statusId: def.id,
        previousValue,
        nextValue,
        source,
      };
      for (const listener of this.listeners) {
        listener(event);
      }
    }
    return nextValue;
  }

  get(id: string): StatusValue {
    this.requireDefinition(id);
    return this.values.get(id) as StatusValue;
  }

  getBoolean(id: string): boolean {
    const val = this.get(id);
    if (typeof val !== 'boolean') {
      throw new StatusStoreError('INVALID_VALUE', id, `status "${id}" is not boolean`);
    }
    return val;
  }

  getNumber(id: string): number {
    const val = this.get(id);
    if (typeof val !== 'number') {
      throw new StatusStoreError('INVALID_VALUE', id, `status "${id}" is not number`);
    }
    return val;
  }

  getString(id: string): string {
    const val = this.get(id);
    if (typeof val !== 'string') {
      throw new StatusStoreError('INVALID_VALUE', id, `status "${id}" is not string`);
    }
    return val;
  }

  /** System-internal update (permitted on `writable: false` derived/current state statuses). */
  setInternal(id: string, value: StatusValue): StatusValue {
    const def = this.requireDefinition(id);
    return this.commit(def, value, 'internal', false);
  }

  /** `set <StatusID> <value>` — rejects `writable: false`. */
  set(id: string, value: StatusValue): StatusValue {
    const def = this.requireDefinition(id);
    if (!def.writable) {
      throw new StatusStoreError('READ_ONLY_STATUS', id, `status "${id}" is read-only (writable: false)`);
    }
    return this.commit(def, value, 'set', true);
  }

  /** `toggle <StatusID>` — flips boolean or advances finite-candidate enum; rejects `writable: false`. */
  toggle(id: string): StatusValue {
    const def = this.requireDefinition(id);
    if (!def.writable) {
      throw new StatusStoreError('READ_ONLY_STATUS', id, `status "${id}" is read-only (writable: false)`);
    }
    const current = this.values.get(id) as StatusValue;
    if (def.type === 'boolean') {
      return this.commit(def, !(current as boolean), 'toggle', true);
    }
    if (def.type === 'enum' && def.candidates && def.candidates.length >= 2) {
      const idx = def.candidates.indexOf(current as string);
      const next = def.candidates[(idx + 1) % def.candidates.length];
      return this.commit(def, next, 'toggle', true);
    }
    throw new StatusStoreError(
      'UNSUPPORTED_OPERATION',
      id,
      `toggle is only supported for boolean or multi-candidate enum statuses (got type "${def.type}")`,
    );
  }

  /**
   * `cycle <StatusID> next|prev`.
   * Rejects `writable: false` EXCEPT `Thinktank.KeyFocused.Panel` / `Thinktank.KeyFocused.SubPanel`,
   * which move focus via a registered cycle hook.
   */
  cycle(id: string, direction: CycleDirection): StatusValue {
    const def = this.requireDefinition(id);
    const current = this.values.get(id) as StatusValue;

    if (!def.writable) {
      if (!KEY_FOCUSED_CYCLE_EXCEPTION_IDS.has(id)) {
        throw new StatusStoreError('READ_ONLY_STATUS', id, `status "${id}" is read-only (writable: false)`);
      }
      const cycleHook = this.cycleHooks.get(id);
      if (!cycleHook) {
        throw new StatusStoreError(
          'MISSING_APPLY_HOOK',
          id,
          `cycle on read-only KeyFocused status "${id}" requires a registered focus-move cycle hook`,
        );
      }
      const next = cycleHook({ statusId: id, currentValue: current, direction, store: this });
      return this.commit(def, next, 'cycle', true);
    }

    const cycleHook = this.cycleHooks.get(id);
    if (cycleHook) {
      const next = cycleHook({ statusId: id, currentValue: current, direction, store: this });
      return this.commit(def, next, 'cycle', true);
    }

    const candidates = def.candidates;
    if (!candidates || candidates.length === 0) {
      throw new StatusStoreError(
        'UNSUPPORTED_OPERATION',
        id,
        `cycle requires candidates or a cycle hook on "${id}"`,
      );
    }
    const idx = candidates.indexOf(current as string);
    const baseIdx = idx >= 0 ? idx : 0;
    const offset = direction === 'next' ? 1 : -1;
    const nextIdx = (baseIdx + offset + candidates.length) % candidates.length;
    return this.commit(def, candidates[nextIdx], 'cycle', true);
  }

  /** `step <StatusID> <delta>` — adjusts numeric status (clamped to min/max; hooks may refine bounds). */
  step(id: string, delta: number): StatusValue {
    const def = this.requireDefinition(id);
    if (!def.writable) {
      throw new StatusStoreError('READ_ONLY_STATUS', id, `status "${id}" is read-only (writable: false)`);
    }
    if (def.type !== 'number') {
      throw new StatusStoreError(
        'UNSUPPORTED_OPERATION',
        id,
        `step is only supported for number statuses (got type "${def.type}")`,
      );
    }
    if (typeof delta !== 'number' || !Number.isFinite(delta)) {
      throw new StatusStoreError('INVALID_VALUE', id, `step delta must be a finite number, got ${String(delta)}`);
    }
    const current = this.values.get(id) as number;
    let proposed = current + delta;
    if (def.min !== undefined && proposed < def.min) proposed = def.min;
    if (def.max !== undefined && proposed > def.max) proposed = def.max;
    return this.commit(def, proposed, 'step', true);
  }

  registerApplyHook(id: string, hook: StatusApplyHook): () => void {
    this.requireDefinition(id);
    this.applyHooks.set(id, hook);
    return () => {
      if (this.applyHooks.get(id) === hook) this.applyHooks.delete(id);
    };
  }

  registerCycleHook(id: string, hook: StatusCycleHook): () => void {
    this.requireDefinition(id);
    this.cycleHooks.set(id, hook);
    return () => {
      if (this.cycleHooks.get(id) === hook) this.cycleHooks.delete(id);
    };
  }

  subscribe(listener: StatusChangeListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Export all `persist: true` status values (optionally filtered by scope). */
  exportPersisted(scope?: StatusScope): Record<string, StatusValue> {
    const result: Record<string, StatusValue> = {};
    for (const def of this.registry.listStatuses()) {
      if (!def.persist) continue;
      if (scope !== undefined && def.scope !== scope) continue;
      result[def.id] = this.values.get(def.id) as StatusValue;
    }
    return result;
  }

  /** Restore persisted values for `persist: true` statuses (optionally constrained to a scope). */
  importPersisted(
    data: Readonly<Record<string, unknown>>,
    scope?: StatusScope,
  ): { restored: string[]; skipped: { id: string; reason: string }[] } {
    const restored: string[] = [];
    const skipped: { id: string; reason: string }[] = [];

    for (const [id, rawVal] of Object.entries(data)) {
      const def = this.registry.getStatus(id);
      if (!def) {
        skipped.push({ id, reason: 'unknown status ID' });
        continue;
      }
      if (!def.persist) {
        skipped.push({ id, reason: 'status is not persistent (persist: false)' });
        continue;
      }
      if (scope !== undefined && def.scope !== scope) {
        skipped.push({ id, reason: `scope mismatch (expected ${scope}, status scope is ${def.scope})` });
        continue;
      }
      try {
        const value = def.type === 'style' ? validateStyleSpec(rawVal) : rawVal;
        this.commit(def, value as StatusValue, 'restore', true);
        restored.push(id);
      } catch (err) {
        skipped.push({ id, reason: err instanceof Error ? err.message : String(err) });
      }
    }

    return { restored, skipped };
  }

  saveTo(adapter: PersistenceAdapter, scopes: readonly StatusScope[] = ['app', 'pc', 'vault']): void {
    for (const scope of scopes) {
      adapter.save(scope, this.exportPersisted(scope));
    }
  }

  loadFrom(
    adapter: PersistenceAdapter,
    scopes: readonly StatusScope[] = ['app', 'pc', 'vault'],
  ): Record<StatusScope, { restored: string[]; skipped: { id: string; reason: string }[] }> {
    const summary: Record<StatusScope, { restored: string[]; skipped: { id: string; reason: string }[] }> = {
      app: { restored: [], skipped: [] },
      pc: { restored: [], skipped: [] },
      vault: { restored: [], skipped: [] },
    };
    for (const scope of scopes) {
      const loaded = adapter.load(scope);
      if (loaded) {
        summary[scope] = this.importPersisted(loaded, scope);
      }
    }
    return summary;
  }

  resetAll(): void {
    for (const def of this.registry.listStatuses()) {
      this.values.set(def.id, def.default);
    }
  }
}
