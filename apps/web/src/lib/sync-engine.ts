import {
  acknowledgeChanges,
  applyChanges,
  clearSyncState,
  collectChanges,
  deviceId,
  getSyncState,
  replaceWithSnapshot,
  setSyncState,
  snapshotChanges,
  type Db,
} from "@fit/db";
import {
  BATCH_VERSION,
  deriveKeys,
  exportDataKey,
  generateDataKey,
  generateRecoveryCode,
  importDataKey,
  openBatch,
  parseRecoveryCode,
  sealBatch,
  unwrapDataKey,
  wrapDataKey,
  type Change,
} from "@fit/sync";

import { SyncHttpError, type SyncApi } from "./sync-api";

export class InvalidRecoveryCodeError extends Error {
  constructor() {
    super("the recovery code is mistyped or belongs to no space");
    this.name = "InvalidRecoveryCodeError";
  }
}

async function seal(db: Db, changes: readonly Change[], key: CryptoKey) {
  return sealBatch({ v: BATCH_VERSION, deviceId: await deviceId(db), changes }, key);
}

/**
 * Turns sync on for the first device: creates a space with a new recovery code and uploads a
 * snapshot of everything. Returns the code to show once. Nothing is stored until the server has
 * the snapshot.
 */
export async function turnOnSync(db: Db, api: SyncApi, signupCode: string): Promise<string> {
  const code = generateRecoveryCode();
  const secret = parseRecoveryCode(code);
  if (!secret) throw new Error("generated an unreadable code");
  const { wrapKey, authToken } = await deriveKeys(secret);
  const dataKey = await generateDataKey();
  await api.createSpace(authToken, signupCode, await wrapDataKey(dataKey, wrapKey));
  const seq = await api.putSnapshot(authToken, await seal(db, await snapshotChanges(db), dataKey));
  await setSyncState(db, "authToken", authToken);
  await setSyncState(db, "dataKey", await exportDataKey(dataKey));
  await setSyncState(db, "recoveryCode", code);
  await setSyncState(db, "lastSeq", seq);
  await setSyncState(db, "lastSyncedAt", new Date().toISOString());
  return code;
}

async function pullAll(api: SyncApi, token: string, after: number, key: CryptoKey, me: string) {
  const changes: Change[] = [];
  let seq = after;
  for (;;) {
    const page = await api.pull(token, seq);
    for (const batch of page.changes) {
      seq = batch.seq;
      if (batch.deviceId !== me) changes.push(...(await openBatch(batch, key)).changes);
    }
    if (!page.more) return { changes, seq };
  }
}

/**
 * Joins a space with its recovery code, replacing this device's data with the space's snapshot
 * and every change after it. The caller confirms first when the device has data of its own.
 */
export async function joinSync(db: Db, api: SyncApi, code: string): Promise<void> {
  const secret = parseRecoveryCode(code);
  if (!secret) throw new InvalidRecoveryCodeError();
  const { wrapKey, authToken } = await deriveKeys(secret);
  let dataKey: CryptoKey;
  try {
    dataKey = await unwrapDataKey(await api.getWrappedKey(authToken), wrapKey);
  } catch (error) {
    if (error instanceof SyncHttpError && error.status !== 401) throw error;
    throw new InvalidRecoveryCodeError();
  }
  const snapshot = await api.getSnapshot(authToken);
  const base = snapshot ? (await openBatch(snapshot, dataKey)).changes : [];
  const later = await pullAll(api, authToken, snapshot?.seq ?? 0, dataKey, await deviceId(db));
  await replaceWithSnapshot(db, [...base, ...later.changes]);
  await setSyncState(db, "authToken", authToken);
  await setSyncState(db, "dataKey", await exportDataKey(dataKey));
  await setSyncState(db, "recoveryCode", code.toUpperCase().replace(/\s/g, ""));
  await setSyncState(db, "lastSeq", later.seq);
  await setSyncState(db, "lastSyncedAt", new Date().toISOString());
}

export interface SyncResult {
  /** Aggregates changed on this device by the pull. */
  readonly applied: number;
  readonly pushed: number;
}

/** Pulls changes from other devices, then pushes this device's. Does nothing when sync is off. */
export async function syncNow(db: Db, api: SyncApi): Promise<SyncResult | null> {
  const token = await getSyncState(db, "authToken");
  const rawKey = await getSyncState(db, "dataKey");
  if (!token || !rawKey) return null;
  const key = await importDataKey(rawKey);
  const me = await deviceId(db);

  const pulled = await pullAll(api, token, (await getSyncState(db, "lastSeq")) ?? 0, key, me);
  const applied = pulled.changes.length > 0 ? await applyChanges(db, pulled.changes) : 0;
  await setSyncState(db, "lastSeq", pulled.seq);

  const outgoing = await collectChanges(db);
  if (outgoing.changes.length > 0) {
    // Batches stay under the server's 1 MB limit by splitting large pushes.
    for (let i = 0; i < outgoing.changes.length; i += 200) {
      await api.push(token, me, await seal(db, outgoing.changes.slice(i, i + 200), key));
    }
    await acknowledgeChanges(db, outgoing.receipt);
  }
  await setSyncState(db, "lastSyncedAt", new Date().toISOString());
  return { applied, pushed: outgoing.changes.length };
}

/** Stops syncing on this device; its data and the space stay. */
export async function turnOffSync(db: Db): Promise<void> {
  await clearSyncState(db);
}
