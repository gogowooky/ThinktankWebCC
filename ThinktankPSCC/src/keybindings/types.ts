import type { OperationExpression } from '../parser/expression.ts';

export interface FocusCondition {
  readonly panel: string;
  readonly subPanel: string;
  readonly uiComponent: string;
}

export interface KeySpec {
  /** Mode condition prefix (e.g. 'ExApp', 'ExOpt', 'ExDate'), or '' for normal mode. */
  readonly mode: string;
  /** Normalized lowercase key/mouse/drag string (e.g. 'ctrl+shift+f', 'alt+shift+"', 'thinkfiledrag'). */
  readonly key: string;
  /** Original raw key specification text (including optional `[Mode]` prefix). */
  readonly raw: string;
}

export interface KeyBinding {
  readonly lineNumber?: number;
  readonly focus: FocusCondition;
  readonly keySpec: KeySpec;
  readonly expression: OperationExpression;
  readonly description: string;
}

export interface KeyBindingError {
  readonly lineNumber: number;
  readonly rawLine: string;
  readonly reason: string;
}
