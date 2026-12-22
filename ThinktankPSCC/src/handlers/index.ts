import { ActionHandlerRegistry } from '../executor/dispatcher.ts';
import type { Registry } from '../registry/define.ts';
import { FocusMemoryManager, type FocusEnvironment } from '../store/focusMemory.ts';
import type { StatusStore } from '../store/statusStore.ts';

/**
 * Create the ActionHandlerRegistry decoupled from ActionDefinitions.
 * All unimplemented Actions are explicitly bound to throwing stub handlers
 * (never silently treated as success).
 */
export function createDefaultHandlerRegistry(registry: Registry): ActionHandlerRegistry {
  return new ActionHandlerRegistry(registry).bindStubsForUnimplemented();
}

/**
 * Install foundational Status apply hooks on a StatusStore:
 * - `Thinktank.KeyFocused.Panel` / `.SubPanel` cycle hooks via FocusMemoryManager
 * - `WorkingPanel.FocusedPane.FileHistoryPos` upper-bound clamp hook against `FileHistoryMax`
 *   (no wrap-around, clamped to `0..FileHistoryMax`)
 */
export function installDefaultStatusHooks(
  store: StatusStore,
  focusEnv: FocusEnvironment = {},
): { focusMemory: FocusMemoryManager; dispose: () => void } {
  const focusMemory = new FocusMemoryManager(store, focusEnv);
  const disposeFocus = focusMemory.installCycleHooks();

  const disposeFileHistory = store.registerApplyHook(
    'WorkingPanel.FocusedPane.FileHistoryPos',
    ({ nextValue, store: s }) => {
      const max = s.getNumber('WorkingPanel.FocusedPane.FileHistoryMax');
      const pos = nextValue as number;
      if (max <= 0) return 0;
      if (pos < 1) return 1;
      if (pos > max) return max;
      return pos;
    },
  );

  return {
    focusMemory,
    dispose: () => {
      disposeFocus();
      disposeFileHistory();
    },
  };
}
