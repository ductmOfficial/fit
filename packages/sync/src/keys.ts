import { fromBase32, fromBase64, toBase32, toBase64, toHex } from "./encoding.js";

/** 128 random bits: enough entropy that no slow key derivation is needed. */
const RECOVERY_BYTES = 16;
const HKDF_SALT = new TextEncoder().encode("fit/sync/v1");

/** A new recovery code, shown once: 26 characters in groups of four. */
export function generateRecoveryCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(RECOVERY_BYTES));
  return toBase32(bytes).replace(/(.{4})(?=.)/g, "$1-");
}

/** The code's bytes, or `null` when it was mistyped (spaces and dashes are ignored). */
export function parseRecoveryCode(code: string): Uint8Array<ArrayBuffer> | null {
  return fromBase32(code, RECOVERY_BYTES);
}

export interface DerivedKeys {
  /** Wraps and unwraps the data key (AES-KW). */
  readonly wrapKey: CryptoKey;
  /** Sent as the bearer token; the server stores only its hash. */
  readonly authToken: string;
}

async function hkdf(
  secret: Uint8Array<ArrayBuffer>,
  info: string,
  bits: number,
): Promise<ArrayBuffer> {
  const base = await crypto.subtle.importKey("raw", secret, "HKDF", false, ["deriveBits"]);
  return crypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt: HKDF_SALT, info: new TextEncoder().encode(info) },
    base,
    bits,
  );
}

/** Derives the wrapping key and the auth token from a recovery code's bytes. */
export async function deriveKeys(secret: Uint8Array<ArrayBuffer>): Promise<DerivedKeys> {
  const wrapBits = await hkdf(secret, "wrap", 256);
  const authBits = await hkdf(secret, "auth", 256);
  const wrapKey = await crypto.subtle.importKey("raw", wrapBits, "AES-KW", false, [
    "wrapKey",
    "unwrapKey",
  ]);
  return { wrapKey, authToken: toHex(new Uint8Array(authBits)) };
}

/** What the server keeps instead of the token: SHA-256 in hex. */
export async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return toHex(new Uint8Array(digest));
}

/** A new random 256-bit key that encrypts every batch. */
export async function generateDataKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
}

export async function wrapDataKey(dataKey: CryptoKey, wrapKey: CryptoKey): Promise<string> {
  return toBase64(new Uint8Array(await crypto.subtle.wrapKey("raw", dataKey, wrapKey, "AES-KW")));
}

/** Throws when the wrapping key does not match, which means a wrong recovery code. */
export async function unwrapDataKey(wrapped: string, wrapKey: CryptoKey): Promise<CryptoKey> {
  return crypto.subtle.unwrapKey(
    "raw",
    fromBase64(wrapped),
    wrapKey,
    "AES-KW",
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt", "decrypt"],
  );
}

/** The data key as base64, to keep on this device next to the data it protects. */
export async function exportDataKey(key: CryptoKey): Promise<string> {
  return toBase64(new Uint8Array(await crypto.subtle.exportKey("raw", key)));
}

export async function importDataKey(raw: string): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", fromBase64(raw), { name: "AES-GCM", length: 256 }, true, [
    "encrypt",
    "decrypt",
  ]);
}
