import { validateActionId, validateStatusId } from './naming.ts';
import { validateStyleSpec } from './style.ts';
import type { ActionDefinition, StatusDefinition, StatusScope, StatusType, StatusValue } from './types.ts';

const VALID_STATUS_TYPES = new Set<StatusType>(['boolean', 'number', 'string', 'enum', 'style']);
const VALID_SCOPES = new Set<StatusScope>(['app', 'pc', 'vault']);

export type RegistryErrorCode =
  | 'DUPLICATE_ID'
  | 'MISSING_FIELD'
  | 'NAMING_VIOLATION'
  | 'LOGIC_IN_DEFINITION'
  | 'INVALID_TYPE'
  | 'INVALID_SCOPE'
  | 'INVALID_CANDIDATES'
  | 'INVALID_DEFAULT'
  | 'INVALID_ARG_DEF';

export class RegistryValidationError extends Error {
  readonly code: RegistryErrorCode;
  readonly targetId: string;

  constructor(code: RegistryErrorCode, targetId: string, reason: string) {
    super(`[Registry:${code}] ${targetId || '<unknown>'}: ${reason}`);
    this.name = 'RegistryValidationError';
    this.code = code;
    this.targetId = targetId;
  }
}

/** Ensure definition objects are strictly pure data (no functions/callbacks anywhere). */
function assertPureData(value: unknown, targetId: string, path: string): void {
  if (typeof value === 'function') {
    throw new RegistryValidationError(
      'LOGIC_IN_DEFINITION',
      targetId,
      `definition must be pure data; found function at "${path}"`,
    );
  }
  if (value && typeof value === 'object') {
    if (Array.isArray(value)) {
      value.forEach((item, idx) => assertPureData(item, targetId, `${path}[${idx}]`));
    } else {
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        assertPureData(v, targetId, `${path}.${k}`);
      }
    }
  }
}

function deepFreeze<T>(obj: T): Readonly<T> {
  if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
    Object.freeze(obj);
    for (const value of Object.values(obj as Record<string, unknown>)) {
      deepFreeze(value);
    }
  }
  return obj;
}

/** Pure-data declaration helper for an Action. */
export function defineAction(def: ActionDefinition): Readonly<ActionDefinition> {
  return deepFreeze({ ...def });
}

/** Pure-data declaration helper for a Status. */
export function defineStatus(def: StatusDefinition): Readonly<StatusDefinition> {
  return deepFreeze({ ...def });
}

function assertNonEmptyString(value: unknown, field: string, targetId: string): void {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new RegistryValidationError('MISSING_FIELD', targetId, `required field "${field}" is missing or empty`);
  }
}

export function validateStatusValueAgainstDefinition(def: StatusDefinition, value: unknown): StatusValue {
  switch (def.type) {
    case 'boolean': {
      if (typeof value !== 'boolean') {
        throw new RegistryValidationError(
          'INVALID_DEFAULT',
          def.id,
          `expected boolean value, got ${typeof value} (${String(value)})`,
        );
      }
      return value;
    }
    case 'number': {
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        throw new RegistryValidationError(
          'INVALID_DEFAULT',
          def.id,
          `expected finite number value, got ${String(value)}`,
        );
      }
      if (def.min !== undefined && value < def.min) {
        throw new RegistryValidationError('INVALID_DEFAULT', def.id, `value ${value} is below min ${def.min}`);
      }
      if (def.max !== undefined && value > def.max) {
        throw new RegistryValidationError('INVALID_DEFAULT', def.id, `value ${value} exceeds max ${def.max}`);
      }
      return value;
    }
    case 'enum': {
      if (typeof value !== 'string') {
        throw new RegistryValidationError(
          'INVALID_DEFAULT',
          def.id,
          `expected string candidate for enum, got ${typeof value}`,
        );
      }
      if (!def.candidates || !def.candidates.includes(value)) {
        throw new RegistryValidationError(
          'INVALID_DEFAULT',
          def.id,
          `value "${value}" is not in candidates [${(def.candidates ?? []).join(', ')}]`,
        );
      }
      return value;
    }
    case 'string': {
      if (typeof value !== 'string') {
        throw new RegistryValidationError(
          'INVALID_DEFAULT',
          def.id,
          `expected string value, got ${typeof value}`,
        );
      }
      if (def.candidates && def.candidates.length > 0 && !def.candidates.includes(value)) {
        throw new RegistryValidationError(
          'INVALID_DEFAULT',
          def.id,
          `value "${value}" is not in candidates [${def.candidates.join(', ')}]`,
        );
      }
      if (def.pattern !== undefined) {
        const re = new RegExp(def.pattern);
        if (!re.test(value)) {
          throw new RegistryValidationError(
            'INVALID_DEFAULT',
            def.id,
            `value "${value}" does not match pattern /${def.pattern}/`,
          );
        }
      }
      return value;
    }
    case 'style': {
      try {
        return validateStyleSpec(value);
      } catch (err) {
        throw new RegistryValidationError(
          'INVALID_DEFAULT',
          def.id,
          err instanceof Error ? err.message : String(err),
        );
      }
    }
  }
}

export class Registry {
  private readonly actions = new Map<string, Readonly<ActionDefinition>>();
  private readonly statuses = new Map<string, Readonly<StatusDefinition>>();

  registerAction(def: ActionDefinition): this {
    const id = typeof def?.id === 'string' ? def.id : '';
    assertPureData(def, id, 'action');
    assertNonEmptyString(def.id, 'id', id);
    assertNonEmptyString(def.title, 'title', id);
    assertNonEmptyString(def.description, 'description', id);

    if (this.actions.has(id) || this.statuses.has(id)) {
      throw new RegistryValidationError('DUPLICATE_ID', id, `ID "${id}" is already registered`);
    }

    const naming = validateActionId(id);
    if (!naming.ok) {
      throw new RegistryValidationError('NAMING_VIOLATION', id, naming.reason ?? 'invalid Action ID');
    }

    if (def.args !== undefined) {
      for (const [argName, argDef] of Object.entries(def.args)) {
        if (!/^[a-z][A-Za-z0-9]*$/.test(argName)) {
          throw new RegistryValidationError(
            'INVALID_ARG_DEF',
            id,
            `argument name "${argName}" must be camelCase alphanumeric`,
          );
        }
        if (argDef.candidates !== undefined) {
          if (!Array.isArray(argDef.candidates) || argDef.candidates.length === 0) {
            throw new RegistryValidationError(
              'INVALID_ARG_DEF',
              id,
              `argument "${argName}" candidates must be a non-empty array`,
            );
          }
          if (new Set(argDef.candidates).size !== argDef.candidates.length) {
            throw new RegistryValidationError(
              'INVALID_ARG_DEF',
              id,
              `argument "${argName}" contains duplicate candidates`,
            );
          }
        }
        if (argDef.pattern !== undefined) {
          try {
            new RegExp(argDef.pattern);
          } catch {
            throw new RegistryValidationError(
              'INVALID_ARG_DEF',
              id,
              `argument "${argName}" has invalid regex pattern "${argDef.pattern}"`,
            );
          }
        }
        if (argDef.default !== undefined && argDef.candidates && !argDef.candidates.includes(argDef.default)) {
          throw new RegistryValidationError(
            'INVALID_ARG_DEF',
            id,
            `argument "${argName}" default "${argDef.default}" is not in candidates`,
          );
        }
      }
    }

    this.actions.set(id, defineAction(def));
    return this;
  }

  registerActions(defs: readonly ActionDefinition[]): this {
    for (const def of defs) this.registerAction(def);
    return this;
  }

  registerStatus(def: StatusDefinition): this {
    const id = typeof def?.id === 'string' ? def.id : '';
    assertPureData(def, id, 'status');
    assertNonEmptyString(def.id, 'id', id);
    assertNonEmptyString(def.title, 'title', id);
    assertNonEmptyString(def.description, 'description', id);

    if (!VALID_STATUS_TYPES.has(def.type)) {
      throw new RegistryValidationError('INVALID_TYPE', id, `invalid status type "${String(def.type)}"`);
    }
    if (typeof def.writable !== 'boolean') {
      throw new RegistryValidationError('MISSING_FIELD', id, 'required boolean field "writable" is missing');
    }
    if (typeof def.persist !== 'boolean') {
      throw new RegistryValidationError('MISSING_FIELD', id, 'required boolean field "persist" is missing');
    }
    if (!VALID_SCOPES.has(def.scope)) {
      throw new RegistryValidationError('INVALID_SCOPE', id, `invalid scope "${String(def.scope)}" (must be app, pc, or vault)`);
    }
    if (def.default === undefined) {
      throw new RegistryValidationError('MISSING_FIELD', id, 'required field "default" is missing');
    }

    if (this.statuses.has(id) || this.actions.has(id)) {
      throw new RegistryValidationError('DUPLICATE_ID', id, `ID "${id}" is already registered`);
    }

    const naming = validateStatusId(id, def.type);
    if (!naming.ok) {
      throw new RegistryValidationError('NAMING_VIOLATION', id, naming.reason ?? 'invalid Status ID');
    }

    if (def.type === 'enum') {
      if (!Array.isArray(def.candidates) || def.candidates.length === 0) {
        throw new RegistryValidationError('INVALID_CANDIDATES', id, 'enum status requires a non-empty candidates list');
      }
      if (new Set(def.candidates).size !== def.candidates.length) {
        throw new RegistryValidationError('INVALID_CANDIDATES', id, 'enum candidates contain duplicates');
      }
    } else if (def.candidates !== undefined) {
      if (!Array.isArray(def.candidates) || def.candidates.length === 0) {
        throw new RegistryValidationError('INVALID_CANDIDATES', id, 'candidates must be a non-empty array when provided');
      }
    }

    if (def.pattern !== undefined) {
      try {
        new RegExp(def.pattern);
      } catch {
        throw new RegistryValidationError('INVALID_CANDIDATES', id, `invalid regex pattern "${def.pattern}"`);
      }
    }

    if (def.min !== undefined && def.max !== undefined && def.min > def.max) {
      throw new RegistryValidationError('INVALID_CANDIDATES', id, `min (${def.min}) cannot exceed max (${def.max})`);
    }

    const validatedDefault = validateStatusValueAgainstDefinition(def, def.default);
    const normalizedDef: StatusDefinition = { ...def, default: validatedDefault };
    this.statuses.set(id, defineStatus(normalizedDef));
    return this;
  }

  registerStatuses(defs: readonly StatusDefinition[]): this {
    for (const def of defs) this.registerStatus(def);
    return this;
  }

  getAction(id: string): Readonly<ActionDefinition> | undefined {
    return this.actions.get(id);
  }

  getStatus(id: string): Readonly<StatusDefinition> | undefined {
    return this.statuses.get(id);
  }

  hasAction(id: string): boolean {
    return this.actions.has(id);
  }

  hasStatus(id: string): boolean {
    return this.statuses.has(id);
  }

  listActions(): readonly Readonly<ActionDefinition>[] {
    return [...this.actions.values()];
  }

  listStatuses(): readonly Readonly<StatusDefinition>[] {
    return [...this.statuses.values()];
  }
}
