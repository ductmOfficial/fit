import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { fromBase32, fromBase64, toBase32, toBase64, toHex } from "./encoding.js";

describe("encodings", () => {
  it("round-trip any bytes", () => {
    fc.assert(
      fc.property(fc.uint8Array({ minLength: 1, maxLength: 64 }), (bytes) => {
        expect(fromBase64(toBase64(bytes))).toEqual(bytes);
        expect(fromBase32(toBase32(bytes), bytes.length)).toEqual(bytes);
      }),
    );
  });

  it("reads base32 typed by hand", () => {
    const bytes = new Uint8Array([0, 255, 16, 32, 64]);
    const text = toBase32(bytes);
    expect(fromBase32(text.toLowerCase().replace(/0/g, "o"), 5)).toEqual(bytes);
    expect(fromBase32(`${text.slice(0, 4)}-${text.slice(4)} `, 5)).toEqual(bytes);
    expect(fromBase32("U!", 1)).toBeNull();
    expect(fromBase32(text, 4)).toBeNull();
    expect(fromBase32(text.slice(0, 2), 5)).toBeNull();
  });

  it("writes hex", () => {
    expect(toHex(new Uint8Array([0, 15, 255]))).toBe("000fff");
  });
});
