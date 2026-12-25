/**
 * Core pure-data types for ThinktankPSCC Action / Status Registry.
 * Definitions contain data declarations only — no callbacks or conditional logic.
 */

export type StatusScope = 'app' | 'pc' | 'vault';

export type StatusType = 'boolean' | 'number' | 'string' | 'enum' | 'style';

export const STYLE_ATTRIBUTES = ['bold', 'italic', 'underline', 'strikethrough'] as const;
export type StyleAttribute = (typeof STYLE_ATTRIBUTES)[number];

/**
 * Normalized color value.
 * - `{ kind: 'color', hex }`: normalized hex (`#rrggbb` or `#rrggbbaa`) from hex, named color, rgb/rgba, or hsl/hsla.
 * - `{ kind: 'transparent' }`: explicitly transparent (distinct from `undefined`, which means unset/inherit).
 * - `{ kind: 'var', token }`: CSS theme variable reference `var(--tt-...)` kept unresolved.
 */
export type ColorValue =
  | { readonly kind: 'color'; readonly hex: string }
  | { readonly kind: 'transparent' }
  | { readonly kind: 'var'; readonly token: string };

/**
 * Unified text/surface style specification.
 * Borders and scrollbars are NEVER nested here; they are independent Statuses
 * named `<Target>.Border.Style` / `<Target>.Scrollbar.Style`.
 */
export interface StyleSpec {
  /** Text/foreground color. `undefined` means unset (inherit). */
  readonly foreground?: ColorValue;
  /** Background color. `undefined` means unset (inherit). */
  readonly background?: ColorValue;
  /** Text attributes from the 4-word vocabulary. */
  readonly attributes: readonly StyleAttribute[];
}

export type StatusValue = boolean | number | string | StyleSpec;

export interface StatusDefinition {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly type: StatusType;
  readonly candidates?: readonly string[];
  /** Optional regex source string for validating `string` values (pure data). */
  readonly pattern?: string;
  /** Optional numeric bounds for `number` statuses. */
  readonly min?: number;
  readonly max?: number;
  readonly default: StatusValue;
  readonly writable: boolean;
  readonly persist: boolean;
  readonly scope: StatusScope;
}

export interface ActionArgDefinition {
  /** Allowed candidate values (finite list). */
  readonly candidates?: readonly string[];
  /** Optional regex source string (e.g. for `first|last|<positive integer>`). */
  readonly pattern?: string;
  /** Defaults to `true` when `default` is omitted; set `false` for optional arguments. */
  readonly required?: boolean;
  readonly default?: string;
  readonly description?: string;
}

export interface ActionDefinition {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly args?: Readonly<Record<string, ActionArgDefinition>>;
}

/**
 * Status IDs that are `writable: false` but explicitly allowed to be targeted
 * by `cycle <StatusID> next|prev` via an apply hook that moves focus.
 */
export const KEY_FOCUSED_CYCLE_EXCEPTION_IDS: ReadonlySet<string> = new Set([
  'Thinktank.KeyFocused.Panel',
  'Thinktank.KeyFocused.SubPanel',
]);
