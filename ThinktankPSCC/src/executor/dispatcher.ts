import { parseOperationExpression, type OperationExpression } from '../parser/expression.ts';
import type { Registry } from '../registry/define.ts';
import type { StatusValue } from '../registry/types.ts';
import type { StatusStore } from '../store/statusStore.ts';

export class NotImplementedActionError extends Error {
  readonly actionId: string;
  readonly args: Readonly<Record<string, string>>;

  constructor(actionId: string, args: Readonly<Record<string, string>>) {
    const argStr = Object.entries(args)
      .map(([k, v]) => `${k}=${v}`)
      .join(' ');
    super(`Action "${actionId}"${argStr ? ` (${argStr})` : ''} is not yet implemented (stub handler)`);
    this.name = 'NotImplementedActionError';
    this.actionId = actionId;
    this.args = args;
  }
}

export interface ActionExecutionContext {
  readonly actionId: string;
  readonly args: Readonly<Record<string, string>>;
  readonly store: StatusStore;
}

export type ActionHandler = (ctx: ActionExecutionContext) => unknown;

interface RegisteredHandler {
  readonly implemented: boolean;
  readonly handler: ActionHandler;
}

/**
 * Separate Action handler registry bound by ActionID.
 * Keeps handler logic completely decoupled from pure-data ActionDefinitions.
 * Unimplemented Actions are explicitly bound to throwing stubs — never silently treated as success.
 */
export class ActionHandlerRegistry {
  private readonly registry: Registry;
  private readonly handlers = new Map<string, RegisteredHandler>();

  constructor(registry: Registry) {
    this.registry = registry;
  }

  bind(actionId: string, handler: ActionHandler): this {
    if (!this.registry.hasAction(actionId)) {
      throw new Error(`Cannot bind handler for unknown ActionID "${actionId}"`);
    }
    this.handlers.set(actionId, { implemented: true, handler });
    return this;
  }

  bindStub(actionId: string): this {
    if (!this.registry.hasAction(actionId)) {
      throw new Error(`Cannot bind stub for unknown ActionID "${actionId}"`);
    }
    this.handlers.set(actionId, {
      implemented: false,
      handler: ({ args }) => {
        throw new NotImplementedActionError(actionId, args);
      },
    });
    return this;
  }

  /** Bind explicit not-implemented stubs for every registered Action without an implementation. */
  bindStubsForUnimplemented(): this {
    for (const def of this.registry.listActions()) {
      if (!this.handlers.has(def.id)) {
        this.bindStub(def.id);
      }
    }
    return this;
  }

  isImplemented(actionId: string): boolean {
    return this.handlers.get(actionId)?.implemented ?? false;
  }

  hasBinding(actionId: string): boolean {
    return this.handlers.has(actionId);
  }

  getHandler(actionId: string): ActionHandler | undefined {
    return this.handlers.get(actionId)?.handler;
  }

  listUnimplementedActionIds(): string[] {
    return this.registry
      .listActions()
      .filter((a) => !this.isImplemented(a.id))
      .map((a) => a.id);
  }
}

export type ExecutionResult =
  | {
      readonly kind: 'status';
      readonly verb: 'set' | 'toggle' | 'cycle' | 'step';
      readonly statusId: string;
      readonly value: StatusValue;
    }
  | {
      readonly kind: 'action';
      readonly actionId: string;
      readonly args: Readonly<Record<string, string>>;
      readonly result: unknown;
    };

export class OperationDispatcher {
  private readonly registry: Registry;
  private readonly store: StatusStore;
  private readonly handlers: ActionHandlerRegistry;

  constructor(registry: Registry, store: StatusStore, handlers: ActionHandlerRegistry) {
    this.registry = registry;
    this.store = store;
    this.handlers = handlers;
  }

  execute(exprOrRaw: OperationExpression | string): ExecutionResult {
    const expr =
      typeof exprOrRaw === 'string'
        ? parseOperationExpression(exprOrRaw, this.registry)
        : exprOrRaw;

    if (expr.kind === 'status') {
      switch (expr.verb) {
        case 'set': {
          const value = this.store.set(expr.statusId, expr.value);
          return { kind: 'status', verb: 'set', statusId: expr.statusId, value };
        }
        case 'toggle': {
          const value = this.store.toggle(expr.statusId);
          return { kind: 'status', verb: 'toggle', statusId: expr.statusId, value };
        }
        case 'cycle': {
          const value = this.store.cycle(expr.statusId, expr.direction);
          return { kind: 'status', verb: 'cycle', statusId: expr.statusId, value };
        }
        case 'step': {
          const value = this.store.step(expr.statusId, expr.delta);
          return { kind: 'status', verb: 'step', statusId: expr.statusId, value };
        }
      }
    }

    const handler = this.handlers.getHandler(expr.actionId);
    if (!handler) {
      throw new NotImplementedActionError(expr.actionId, expr.args);
    }
    const result = handler({
      actionId: expr.actionId,
      args: expr.args,
      store: this.store,
    });
    return {
      kind: 'action',
      actionId: expr.actionId,
      args: expr.args,
      result,
    };
  }
}
