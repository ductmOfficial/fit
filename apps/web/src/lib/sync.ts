import { getSyncState, type Db } from "@fit/db";
import { useSyncExternalStore } from "react";

import { isDemo } from "./demo";
import { createSyncApi, type SyncApi } from "./sync-api";
import { syncNow } from "./sync-engine";

export type SyncPhase = "off" | "idle" | "syncing" | "error";

export interface SyncStatus {
  readonly phase: SyncPhase;
  readonly lastSyncedAt: string | null;
}

const PUSH_DELAY_MS = 3000;
const PULL_EVERY_MS = 5 * 60 * 1000;

let status: SyncStatus = { phase: "off", lastSyncedAt: null };
const listeners = new Set<() => void>();

function setStatus(next: SyncStatus) {
  status = next;
  for (const listener of listeners) listener();
}

export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    () => status,
  );
}

interface Scheduler {
  readonly getDb: () => Promise<Db>;
  readonly api: SyncApi;
  /** Refreshes queries after another device's changes were applied. */
  readonly onApplied: () => void;
}

let scheduler: Scheduler | null = null;
let running: Promise<void> | null = null;
let again = false;
let timer: ReturnType<typeof setTimeout> | undefined;

/** Reads whether sync is on and when it last ran, without syncing. */
export async function refreshSyncStatus(): Promise<void> {
  if (!scheduler) return;
  try {
    const db = await scheduler.getDb();
    const on = (await getSyncState(db, "authToken")) !== undefined;
    setStatus({
      phase: on ? (status.phase === "off" ? "idle" : status.phase) : "off",
      lastSyncedAt: on ? ((await getSyncState(db, "lastSyncedAt")) ?? null) : null,
    });
  } catch {
    // The database did not open; the pages say so, and sync stays as it was.
  }
}

/** Syncs now, or once more right after the sync in progress. */
export function runSync(): Promise<void> {
  if (!scheduler) return Promise.resolve();
  if (running) {
    again = true;
    return running;
  }
  const current = scheduler;
  running = (async () => {
    try {
      const db = await current.getDb();
      if ((await getSyncState(db, "authToken")) === undefined) {
        setStatus({ phase: "off", lastSyncedAt: null });
        return;
      }
      setStatus({ ...status, phase: "syncing" });
      const result = await syncNow(db, current.api);
      if (result && result.applied > 0) current.onApplied();
      setStatus({ phase: "idle", lastSyncedAt: (await getSyncState(db, "lastSyncedAt")) ?? null });
    } catch {
      // Offline or the server is down: try again on the next trigger.
      setStatus({ ...status, phase: "error" });
    } finally {
      running = null;
      if (again) {
        again = false;
        void runSync();
      }
    }
  })();
  return running;
}

/** Called after every local write: pushes a few seconds later, once for a burst of writes. */
export function syncSoon(): void {
  if (!scheduler || status.phase === "off") return;
  clearTimeout(timer);
  timer = setTimeout(() => void runSync(), PUSH_DELAY_MS);
}

/**
 * Starts syncing for the app: now, when the tab becomes visible again, and every five minutes.
 * Returns a function that stops it.
 */
export function startSync(getDb: () => Promise<Db>, onApplied: () => void, api = createSyncApi()) {
  // The demo's data is made up and lives in memory; it never syncs.
  if (isDemo()) return () => undefined;
  scheduler = { getDb, api, onApplied };
  void refreshSyncStatus().then(() => runSync());
  const onVisible = () => {
    if (document.visibilityState === "visible") void runSync();
  };
  document.addEventListener("visibilitychange", onVisible);
  const interval = setInterval(() => void runSync(), PULL_EVERY_MS);
  return () => {
    document.removeEventListener("visibilitychange", onVisible);
    clearInterval(interval);
    clearTimeout(timer);
    scheduler = null;
    setStatus({ phase: "off", lastSyncedAt: null });
  };
}
