import { useSyncExternalStore } from "react";

let apply: (() => void) | null = null;
const listeners = new Set<() => void>();

/** Called when a new version is installed and waiting; `reload` switches to it. */
export function setUpdateReady(reload: () => void): void {
  apply = reload;
  for (const listener of listeners) listener();
}

/** The function that reloads into the new version, or `null` when none is waiting. */
export function useUpdateReady(): (() => void) | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => apply,
  );
}
