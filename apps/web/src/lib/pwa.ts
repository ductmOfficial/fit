import { registerSW } from "virtual:pwa-register";

import { setUpdateReady } from "./update";

/**
 * Registers the service worker of the production build. It keeps the app and the database runtime
 * in the cache, so the app opens and works without a network. A new version waits until the user
 * chooses to reload: reloading closes the database cleanly instead of swapping code mid-workout.
 */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  const update = registerSW({
    onNeedRefresh() {
      setUpdateReady(() => void update(true));
    },
  });
}
