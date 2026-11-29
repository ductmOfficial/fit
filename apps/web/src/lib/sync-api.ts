import type { Sealed } from "@fit/sync";

/** An HTTP error from the sync API, with its status and error code. */
export class SyncHttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(`sync API answered ${String(status)} ${code}`);
    this.name = "SyncHttpError";
  }
}

export interface PulledBatch extends Sealed {
  readonly seq: number;
  readonly deviceId: string;
}

/** The sync API as functions; tests and the app share one implementation over `fetch`. */
export interface SyncApi {
  createSpace(token: string, signupCode: string, wrappedKey: string): Promise<void>;
  getWrappedKey(token: string): Promise<string>;
  push(token: string, deviceId: string, sealed: Sealed): Promise<number>;
  pull(token: string, after: number): Promise<{ changes: PulledBatch[]; more: boolean }>;
  putSnapshot(token: string, sealed: Sealed): Promise<number>;
  getSnapshot(token: string): Promise<(Sealed & { seq: number }) | null>;
}

export function createSyncApi(base = "/api", fetcher: typeof fetch = fetch): SyncApi {
  async function call<T>(method: string, path: string, token: string, body?: unknown): Promise<T> {
    const response = await fetcher(`${base}${path}`, {
      method,
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok) {
      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      throw new SyncHttpError(response.status, payload.error ?? "unknown");
    }
    return (await response.json()) as T;
  }
  return {
    async createSpace(token, signupCode, wrappedKey) {
      await call("POST", "/space", token, { signupCode, wrappedKey });
    },
    async getWrappedKey(token) {
      return (await call<{ wrappedKey: string }>("GET", "/space/key", token)).wrappedKey;
    },
    async push(token, deviceId, sealed) {
      return (await call<{ seq: number }>("POST", "/sync/push", token, { deviceId, ...sealed }))
        .seq;
    },
    pull(token, after) {
      return call("GET", `/sync/pull?after=${String(after)}`, token);
    },
    async putSnapshot(token, sealed) {
      return (await call<{ seq: number }>("PUT", "/sync/snapshot", token, sealed)).seq;
    },
    async getSnapshot(token) {
      try {
        return await call("GET", "/sync/snapshot", token);
      } catch (error) {
        if (error instanceof SyncHttpError && error.status === 404) return null;
        throw error;
      }
    },
  };
}
