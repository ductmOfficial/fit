import { fromBase64, toBase64 } from "./encoding.js";

export const BATCH_VERSION = 1;

/** One aggregate's latest version: its payload, or `null` when it no longer exists. */
export interface Change {
  readonly type: string;
  readonly id: string;
  readonly hlc: string;
  readonly payload: unknown;
}

export interface Batch {
  readonly v: number;
  readonly deviceId: string;
  readonly changes: readonly Change[];
}

export interface Sealed {
  readonly iv: string;
  readonly ciphertext: string;
}

async function pipe(
  bytes: Uint8Array<ArrayBuffer>,
  stream: CompressionStream | DecompressionStream,
) {
  // A stream built by hand rather than Blob.stream(), which some environments lack.
  const source = new ReadableStream<Uint8Array<ArrayBuffer>>({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  });
  return new Uint8Array(await new Response(source.pipeThrough(stream)).arrayBuffer());
}

/** JSON, gzipped, then AES-256-GCM under a fresh 96-bit IV. */
export async function sealBatch(batch: Batch, dataKey: CryptoKey): Promise<Sealed> {
  const json = new TextEncoder().encode(JSON.stringify(batch));
  const compressed = await pipe(json, new CompressionStream("gzip"));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, dataKey, compressed);
  return { iv: toBase64(iv), ciphertext: toBase64(new Uint8Array(ciphertext)) };
}

/** Throws when the key is wrong or the ciphertext was altered. */
export async function openBatch(sealed: Sealed, dataKey: CryptoKey): Promise<Batch> {
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromBase64(sealed.iv) },
    dataKey,
    fromBase64(sealed.ciphertext),
  );
  const json = await pipe(new Uint8Array(plain), new DecompressionStream("gzip"));
  const batch = JSON.parse(new TextDecoder().decode(json)) as Batch;
  if (batch.v !== BATCH_VERSION) throw new Error(`unsupported batch version ${String(batch.v)}`);
  return batch;
}

/**
 * Applies changes to a map of aggregates by the merge rule. Pure, for tests and for reasoning:
 * the database applies the same rule row by row.
 */
export function mergeChanges(
  state: ReadonlyMap<string, Change>,
  changes: readonly Change[],
): Map<string, Change> {
  const next = new Map(state);
  for (const change of changes) {
    const key = `${change.type}:${change.id}`;
    const current = next.get(key);
    if (!current || change.hlc > current.hlc) next.set(key, change);
  }
  return next;
}
