import { describe, expect, it } from "vitest";

import {
  deriveKeys,
  exportDataKey,
  generateDataKey,
  generateRecoveryCode,
  hashToken,
  importDataKey,
  parseRecoveryCode,
  unwrapDataKey,
  wrapDataKey,
} from "./keys.js";

describe("recovery codes and keys", () => {
  it("makes 26-character codes in groups of four that parse back", () => {
    const code = generateRecoveryCode();
    expect(code).toMatch(/^([0-9A-HJKMNP-TV-Z]{4}-){6}[0-9A-HJKMNP-TV-Z]{2}$/);
    expect(parseRecoveryCode(code)).toHaveLength(16);
    expect(parseRecoveryCode(code.toLowerCase().replace(/-/g, " "))).toEqual(
      parseRecoveryCode(code),
    );
    expect(generateRecoveryCode()).not.toBe(code);
    expect(parseRecoveryCode("too-short")).toBeNull();
  });

  it("derives the same keys from the same code, and different tokens from different codes", async () => {
    const secret = parseRecoveryCode(generateRecoveryCode());
    const other = parseRecoveryCode(generateRecoveryCode());
    if (!secret || !other) throw new Error("bad code");
    const a = await deriveKeys(secret);
    const b = await deriveKeys(secret);
    expect(a.authToken).toMatch(/^[0-9a-f]{64}$/);
    expect(a.authToken).toBe(b.authToken);
    expect((await deriveKeys(other)).authToken).not.toBe(a.authToken);
    expect(await hashToken(a.authToken)).toMatch(/^[0-9a-f]{64}$/);
    expect(await hashToken(a.authToken)).not.toBe(a.authToken);
  });

  it("wraps the data key so only the right code unwraps it", async () => {
    const right = parseRecoveryCode(generateRecoveryCode());
    const wrong = parseRecoveryCode(generateRecoveryCode());
    if (!right || !wrong) throw new Error("bad code");
    const dataKey = await generateDataKey();
    const wrapped = await wrapDataKey(dataKey, (await deriveKeys(right)).wrapKey);
    const unwrapped = await unwrapDataKey(wrapped, (await deriveKeys(right)).wrapKey);
    expect(await exportDataKey(unwrapped)).toBe(await exportDataKey(dataKey));
    await expect(unwrapDataKey(wrapped, (await deriveKeys(wrong)).wrapKey)).rejects.toThrow();
  });

  it("stores the data key on the device and reads it back", async () => {
    const key = await generateDataKey();
    const raw = await exportDataKey(key);
    expect(await exportDataKey(await importDataKey(raw))).toBe(raw);
  });
});
