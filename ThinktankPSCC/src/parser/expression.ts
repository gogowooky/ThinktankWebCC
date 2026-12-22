import { Registry, validateStatusValueAgainstDefinition } from '../registry/define.ts';
import { parseStyleSpecString } from '../registry/style.ts';
import {
  KEY_FOCUSED_CYCLE_EXCEPTION_IDS,
  type ActionArgDefinition,
  type StatusDefinition,
  type StatusValue,
} from '../registry/types.ts';

export const STATUS_MUTATION_VERBS = ['set', 'toggle', 'cycle', 'step'] as const;
export type StatusMutationVerb = (typeof STATUS_MUTATION_VERBS)[number];
const STATUS_VERB_SET = new Set<string>(STATUS_MUTATION_VERBS);

export type StatusExpression =
  | {
      readonly kind: 'status';
      readonly verb: 'set';
      readonly statusId: string;
      readonly value: StatusValue;
      readonly raw: string;
    }
  | {
      readonly kind: 'status';
      readonly verb: 'toggle';
      readonly statusId: string;
      readonly raw: string;
    }
  | {
      readonly kind: 'status';
      readonly verb: 'cycle';
      readonly statusId: string;
      readonly direction: 'next' | 'prev';
      readonly raw: string;
    }
  | {
      readonly kind: 'status';
      readonly verb: 'step';
      readonly statusId: string;
      readonly delta: number;
      readonly raw: string;
    };

export interface ActionExpression {
  readonly kind: 'action';
  readonly actionId: string;
  readonly args: Readonly<Record<string, string>>;
  readonly raw: string;
}

export type OperationExpression = StatusExpression | ActionExpression;

export type ExpressionErrorCode =
  | 'EMPTY_EXPRESSION'
  | 'SYNTAX_ERROR'
  | 'LEGACY_COLON_FORBIDDEN'
  | 'UNKNOWN_VERB'
  | 'UNKNOWN_STATUS_ID'
  | 'UNKNOWN_ACTION_ID'
  | 'READ_ONLY_STATUS'
  | 'UNSUPPORTED_VERB_FOR_TYPE'
  | 'MISSING_ARGUMENT'
  | 'EXTRA_ARGUMENT'
  | 'DUPLICATE_ARGUMENT'
  | 'INVALID_ARGUMENT_SYNTAX'
  | 'VALUE_OUT_OF_CANDIDATES'
  | 'INVALID_VALUE';

export class ExpressionParseError extends Error {
  readonly expression: string;
  readonly code: ExpressionErrorCode;
  readonly reason: string;

  constructor(expression: string, code: ExpressionErrorCode, reason: string) {
    super(`Invalid expression "${expression}" [${code}]: ${reason}`);
    this.name = 'ExpressionParseError';
    this.expression = expression;
    this.code = code;
    this.reason = reason;
  }
}

/**
 * Tokenize an operation expression by whitespace, supporting double/single-quoted segments.
 */
function tokenize(raw: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  let hasToken = false;

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (quote) {
      if (ch === '\\' && i + 1 < raw.length && (raw[i + 1] === quote || raw[i + 1] === '\\')) {
        current += raw[i + 1];
        i++;
      } else if (ch === quote) {
        quote = null;
      } else {
        current += ch;
      }
      continue;
    }

    if (ch === '"' || ch === "'") {
      quote = ch;
      hasToken = true;
      continue;
    }
    if (/\s/.test(ch)) {
      if (hasToken) {
        tokens.push(current);
        current = '';
        hasToken = false;
      }
      continue;
    }
    current += ch;
    hasToken = true;
  }

  if (quote !== null) {
    throw new ExpressionParseError(raw, 'SYNTAX_ERROR', `unterminated ${quote} quote`);
  }
  if (hasToken) {
    tokens.push(current);
  }
  return tokens;
}

function parseTypedStatusValue(
  rawExpression: string,
  def: Readonly<StatusDefinition>,
  rawValue: string,
): StatusValue {
  switch (def.type) {
    case 'boolean': {
      if (rawValue === 'true') return true;
      if (rawValue === 'false') return false;
      throw new ExpressionParseError(
        rawExpression,
        'VALUE_OUT_OF_CANDIDATES',
        `status "${def.id}" expects boolean ("true" or "false"), got "${rawValue}"`,
      );
    }
    case 'number': {
      if (!/^[+-]?(\d+(\.\d+)?|\.\d+)$/.test(rawValue)) {
        throw new ExpressionParseError(
          rawExpression,
          'INVALID_VALUE',
          `status "${def.id}" expects a number, got "${rawValue}"`,
        );
      }
      const num = Number(rawValue);
      if (def.min !== undefined && num < def.min) {
        throw new ExpressionParseError(
          rawExpression,
          'VALUE_OUT_OF_CANDIDATES',
          `value ${num} for "${def.id}" is below minimum ${def.min}`,
        );
      }
      if (def.max !== undefined && num > def.max) {
        throw new ExpressionParseError(
          rawExpression,
          'VALUE_OUT_OF_CANDIDATES',
          `value ${num} for "${def.id}" exceeds maximum ${def.max}`,
        );
      }
      return num;
    }
    case 'enum': {
      if (!def.candidates || !def.candidates.includes(rawValue)) {
        throw new ExpressionParseError(
          rawExpression,
          'VALUE_OUT_OF_CANDIDATES',
          `value "${rawValue}" is not in candidates [${(def.candidates ?? []).join(', ')}] for "${def.id}"`,
        );
      }
      return rawValue;
    }
    case 'string': {
      if (def.candidates && def.candidates.length > 0 && !def.candidates.includes(rawValue)) {
        throw new ExpressionParseError(
          rawExpression,
          'VALUE_OUT_OF_CANDIDATES',
          `value "${rawValue}" is not in candidates [${def.candidates.join(', ')}] for "${def.id}"`,
        );
      }
      if (def.pattern !== undefined && !new RegExp(def.pattern).test(rawValue)) {
        throw new ExpressionParseError(
          rawExpression,
          'VALUE_OUT_OF_CANDIDATES',
          `value "${rawValue}" does not match pattern /${def.pattern}/ for "${def.id}"`,
        );
      }
      return rawValue;
    }
    case 'style': {
      try {
        const style = parseStyleSpecString(rawValue);
        return validateStatusValueAgainstDefinition(def, style);
      } catch (err) {
        throw new ExpressionParseError(
          rawExpression,
          'INVALID_VALUE',
          err instanceof Error ? err.message : String(err),
        );
      }
    }
  }
}

function parseStatusExpression(
  raw: string,
  verb: StatusMutationVerb,
  rest: readonly string[],
  registry: Registry,
): StatusExpression {
  if (rest.length === 0) {
    throw new ExpressionParseError(raw, 'MISSING_ARGUMENT', `verb "${verb}" requires a StatusID`);
  }

  const statusId = rest[0];
  if (statusId.includes(':')) {
    throw new ExpressionParseError(
      raw,
      'LEGACY_COLON_FORBIDDEN',
      `StatusID "${statusId}" uses forbidden legacy colon syntax`,
    );
  }

  const def = registry.getStatus(statusId);
  if (!def) {
    throw new ExpressionParseError(raw, 'UNKNOWN_STATUS_ID', `unknown StatusID "${statusId}"`);
  }

  const isKeyFocusedCycleException =
    verb === 'cycle' && KEY_FOCUSED_CYCLE_EXCEPTION_IDS.has(statusId);

  if (!def.writable && !isKeyFocusedCycleException) {
    throw new ExpressionParseError(
      raw,
      'READ_ONLY_STATUS',
      `status "${statusId}" is read-only (writable: false) and cannot be modified with "${verb}"`,
    );
  }

  const args = rest.slice(1);

  switch (verb) {
    case 'set': {
      if (args.length === 0) {
        throw new ExpressionParseError(raw, 'MISSING_ARGUMENT', `"set ${statusId}" requires a value argument`);
      }
      if (args.length > 1) {
        throw new ExpressionParseError(
          raw,
          'EXTRA_ARGUMENT',
          `"set ${statusId}" accepts 1 value argument, got ${args.length} (${args.join(' ')})`,
        );
      }
      const value = parseTypedStatusValue(raw, def, args[0]);
      return Object.freeze({ kind: 'status', verb: 'set', statusId, value, raw });
    }
    case 'toggle': {
      if (args.length > 0) {
        throw new ExpressionParseError(
          raw,
          'EXTRA_ARGUMENT',
          `"toggle ${statusId}" does not accept extra arguments (got "${args.join(' ')}")`,
        );
      }
      const canToggle =
        def.type === 'boolean' ||
        (def.type === 'enum' && def.candidates !== undefined && def.candidates.length >= 2);
      if (!canToggle) {
        throw new ExpressionParseError(
          raw,
          'UNSUPPORTED_VERB_FOR_TYPE',
          `"toggle" requires a boolean or multi-candidate enum status ("${statusId}" has type "${def.type}")`,
        );
      }
      return Object.freeze({ kind: 'status', verb: 'toggle', statusId, raw });
    }
    case 'cycle': {
      if (args.length === 0) {
        throw new ExpressionParseError(
          raw,
          'MISSING_ARGUMENT',
          `"cycle ${statusId}" requires direction ("next" or "prev")`,
        );
      }
      if (args.length > 1) {
        throw new ExpressionParseError(
          raw,
          'EXTRA_ARGUMENT',
          `"cycle ${statusId}" accepts 1 direction argument, got ${args.length}`,
        );
      }
      const dir = args[0];
      if (dir !== 'next' && dir !== 'prev') {
        throw new ExpressionParseError(
          raw,
          'VALUE_OUT_OF_CANDIDATES',
          `"cycle ${statusId}" direction must be "next" or "prev", got "${dir}"`,
        );
      }
      if (!isKeyFocusedCycleException && (!def.candidates || def.candidates.length < 2)) {
        throw new ExpressionParseError(
          raw,
          'UNSUPPORTED_VERB_FOR_TYPE',
          `"cycle" requires a status with at least 2 candidates ("${statusId}" has none)`,
        );
      }
      return Object.freeze({ kind: 'status', verb: 'cycle', statusId, direction: dir, raw });
    }
    case 'step': {
      if (args.length === 0) {
        throw new ExpressionParseError(
          raw,
          'MISSING_ARGUMENT',
          `"step ${statusId}" requires a numeric delta argument`,
        );
      }
      if (args.length > 1) {
        throw new ExpressionParseError(
          raw,
          'EXTRA_ARGUMENT',
          `"step ${statusId}" accepts 1 delta argument, got ${args.length}`,
        );
      }
      if (def.type !== 'number') {
        throw new ExpressionParseError(
          raw,
          'UNSUPPORTED_VERB_FOR_TYPE',
          `"step" requires a number status ("${statusId}" has type "${def.type}")`,
        );
      }
      const deltaStr = args[0];
      if (!/^[+-]?(\d+(\.\d+)?|\.\d+)$/.test(deltaStr)) {
        throw new ExpressionParseError(
          raw,
          'INVALID_VALUE',
          `"step ${statusId}" delta must be a number (e.g. +10, -1), got "${deltaStr}"`,
        );
      }
      const delta = Number(deltaStr);
      return Object.freeze({ kind: 'status', verb: 'step', statusId, delta, raw });
    }
  }
}

function validateActionArgValue(
  raw: string,
  actionId: string,
  argName: string,
  argDef: ActionArgDefinition,
  value: string,
): void {
  const hasCandidates = argDef.candidates !== undefined && argDef.candidates.length > 0;
  const hasPattern = argDef.pattern !== undefined;

  if (hasCandidates && hasPattern) {
    const ok = argDef.candidates!.includes(value) || new RegExp(argDef.pattern!).test(value);
    if (!ok) {
      throw new ExpressionParseError(
        raw,
        'VALUE_OUT_OF_CANDIDATES',
        `argument "${argName}" of "${actionId}" received "${value}", expected [${argDef.candidates!.join(', ')}] or /${argDef.pattern}/`,
      );
    }
    return;
  }

  if (hasCandidates && !argDef.candidates!.includes(value)) {
    throw new ExpressionParseError(
      raw,
      'VALUE_OUT_OF_CANDIDATES',
      `argument "${argName}" of "${actionId}" received "${value}", expected one of [${argDef.candidates!.join(', ')}]`,
    );
  }

  if (hasPattern && !new RegExp(argDef.pattern!).test(value)) {
    throw new ExpressionParseError(
      raw,
      'VALUE_OUT_OF_CANDIDATES',
      `argument "${argName}" of "${actionId}" received "${value}", does not match /${argDef.pattern}/`,
    );
  }
}

function parseActionExpression(
  raw: string,
  actionId: string,
  argTokens: readonly string[],
  registry: Registry,
): ActionExpression {
  if (actionId.includes(':')) {
    throw new ExpressionParseError(
      raw,
      'LEGACY_COLON_FORBIDDEN',
      `ActionID "${actionId}" uses forbidden legacy colon syntax`,
    );
  }

  const def = registry.getAction(actionId);
  if (!def) {
    throw new ExpressionParseError(raw, 'UNKNOWN_ACTION_ID', `unknown ActionID "${actionId}"`);
  }

  const declaredArgs = def.args ?? {};
  const parsedArgs: Record<string, string> = {};

  for (const token of argTokens) {
    const eqIdx = token.indexOf('=');
    if (eqIdx <= 0) {
      throw new ExpressionParseError(
        raw,
        'INVALID_ARGUMENT_SYNTAX',
        `action argument "${token}" must use named key=value syntax`,
      );
    }
    const key = token.slice(0, eqIdx);
    const val = token.slice(eqIdx + 1);
    if (val.length === 0) {
      throw new ExpressionParseError(
        raw,
        'INVALID_ARGUMENT_SYNTAX',
        `action argument "${key}" has an empty value`,
      );
    }
    if (Object.prototype.hasOwnProperty.call(parsedArgs, key)) {
      throw new ExpressionParseError(
        raw,
        'DUPLICATE_ARGUMENT',
        `duplicate argument "${key}" for action "${actionId}"`,
      );
    }
    const argDef = declaredArgs[key];
    if (!argDef) {
      const allowed = Object.keys(declaredArgs);
      throw new ExpressionParseError(
        raw,
        'EXTRA_ARGUMENT',
        `unknown argument "${key}" for action "${actionId}"` +
          (allowed.length > 0 ? ` (allowed: ${allowed.join(', ')})` : ' (action takes no arguments)'),
      );
    }
    validateActionArgValue(raw, actionId, key, argDef, val);
    parsedArgs[key] = val;
  }

  // Fill defaults and verify required arguments
  for (const [key, argDef] of Object.entries(declaredArgs)) {
    if (!Object.prototype.hasOwnProperty.call(parsedArgs, key)) {
      if (argDef.default !== undefined) {
        parsedArgs[key] = argDef.default;
      } else if (argDef.required !== false) {
        throw new ExpressionParseError(
          raw,
          'MISSING_ARGUMENT',
          `missing required argument "${key}" for action "${actionId}"`,
        );
      }
    }
  }

  return Object.freeze({
    kind: 'action',
    actionId,
    args: Object.freeze(parsedArgs),
    raw,
  });
}

/**
 * Parse and load-time validate an operation expression (either a Status mutation expression
 * or an Action expression with named arguments) against the given Registry.
 * Returns a structured AST object — never keeps expressions unparsed.
 */
export function parseOperationExpression(input: string, registry: Registry): OperationExpression {
  const raw = typeof input === 'string' ? input.trim() : '';
  if (!raw) {
    throw new ExpressionParseError(String(input), 'EMPTY_EXPRESSION', 'expression is empty');
  }

  const tokens = tokenize(raw);
  if (tokens.length === 0) {
    throw new ExpressionParseError(raw, 'EMPTY_EXPRESSION', 'expression is empty');
  }

  const head = tokens[0];
  const rest = tokens.slice(1);

  if (STATUS_VERB_SET.has(head)) {
    return parseStatusExpression(raw, head as StatusMutationVerb, rest, registry);
  }

  // Lowercase head token (without dot) is an unknown Status mutation verb
  if (/^[a-z]/.test(head) && !head.includes('.')) {
    throw new ExpressionParseError(
      raw,
      'UNKNOWN_VERB',
      `unknown status verb "${head}" (expected one of: ${STATUS_MUTATION_VERBS.join(', ')})`,
    );
  }

  return parseActionExpression(raw, head, rest, registry);
}
