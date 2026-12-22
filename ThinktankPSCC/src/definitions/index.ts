import { Registry } from '../registry/define.ts';
import { ACTION_DEFINITIONS } from './actions.ts';
import { STATUS_DEFINITIONS } from './statuses.ts';

/**
 * Create and validate the default ThinktankPSCC Registry with all 62 Actions and all Statuses.
 * Any ID duplication, naming rule violation, missing required field, or invalid default
 * throws a startup `RegistryValidationError`.
 */
export function createDefaultRegistry(): Registry {
  return new Registry()
    .registerActions(ACTION_DEFINITIONS)
    .registerStatuses(STATUS_DEFINITIONS);
}

export { ACTION_DEFINITIONS } from './actions.ts';
export {
  BORDER_SCROLLBAR_STATUS_DEFINITIONS,
  COLOR_STYLE_STATUS_DEFINITIONS,
  CORE_STATUS_DEFINITIONS,
  STATUS_DEFINITIONS,
} from './statuses.ts';
