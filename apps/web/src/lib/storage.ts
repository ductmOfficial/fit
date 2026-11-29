import { useEffect, useState } from "react";

export type Persistence = "persistent" | "best-effort" | "unknown";

/**
 * Asks the browser to keep this site's storage when space runs low. Browsers decide on their own
 * (an installed app or frequent use helps); the answer tells the user whether a backup matters.
 */
export async function requestPersistence(): Promise<Persistence> {
  if (!("storage" in navigator) || typeof navigator.storage.persist !== "function")
    return "unknown";
  try {
    if (await navigator.storage.persisted()) return "persistent";
    return (await navigator.storage.persist()) ? "persistent" : "best-effort";
  } catch {
    return "unknown";
  }
}

export function usePersistence(): Persistence | null {
  const [state, setState] = useState<Persistence | null>(null);
  useEffect(() => {
    let live = true;
    void requestPersistence().then((result) => {
      if (live) setState(result);
    });
    return () => {
      live = false;
    };
  }, []);
  return state;
}
