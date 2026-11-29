import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { mergeChanges, openBatch, sealBatch, type Batch, type Change } from "./batch.js";
import { fromBase64, toBase64 } from "./encoding.js";
import { generateDataKey } from "./keys.js";

const batch: Batch = {
  v: 1,
  deviceId: "phone",
  changes: [
    {
      type: "workout",
      id: "w1",
      hlc: "000000000000001-000000-phone",
      payload: { sets: [100_000] },
    },
    { type: "exercise", id: "e1", hlc: "000000000000002-000000-phone", payload: null },
  ],
};

describe("sealed batches", () => {
  it("round-trip with the right key and hide the content", async () => {
    const key = await generateDataKey();
    const sealed = await sealBatch(batch, key);
    expect(atob(sealed.ciphertext)).not.toContain("workout");
    expect(fromBase64(sealed.iv)).toHaveLength(12);
    expect(await openBatch(sealed, key)).toEqual(batch);
    expect((await sealBatch(batch, key)).iv).not.toBe(sealed.iv);
  });

  it("fail with another key, altered bytes or an unknown version", async () => {
    const key = await generateDataKey();
    const sealed = await sealBatch(batch, key);
    await expect(openBatch(sealed, await generateDataKey())).rejects.toThrow();
    const bytes = fromBase64(sealed.ciphertext);
    bytes[0] = (bytes[0] ?? 0) ^ 1;
    await expect(openBatch({ ...sealed, ciphertext: toBase64(bytes) }, key)).rejects.toThrow();
    await expect(openBatch(await sealBatch({ ...batch, v: 2 }, key), key)).rejects.toThrow(
      /version/,
    );
  });
});

describe("mergeChanges", () => {
  it("keeps the later version of each aggregate", () => {
    const state = mergeChanges(new Map(), batch.changes);
    const later: Change = {
      type: "workout",
      id: "w1",
      hlc: "000000000000003-000000-laptop",
      payload: null,
    };
    const earlier: Change = {
      type: "workout",
      id: "w1",
      hlc: "000000000000000-000009-laptop",
      payload: 1,
    };
    const next = mergeChanges(state, [later, earlier]);
    expect(next.get("workout:w1")).toEqual(later);
    expect(next.size).toBe(2);
    expect(state.get("workout:w1")?.payload).toEqual({ sets: [100_000] });
  });

  it("ends in the same state whatever order changes arrive in", () => {
    const change = fc.record({
      type: fc.constantFrom("workout", "exercise"),
      id: fc.constantFrom("a", "b", "c"),
      hlc: fc
        .tuple(
          fc.integer({ min: 0, max: 50 }),
          fc.integer({ min: 0, max: 3 }),
          fc.constantFrom("p", "l"),
        )
        .map(([w, c, d]) => `${String(w).padStart(15, "0")}-${String(c).padStart(6, "0")}-${d}`),
      payload: fc.integer(),
    });
    const unique = fc.uniqueArray(change, {
      selector: (c) => `${c.type}:${c.id}:${c.hlc}`,
      maxLength: 20,
    });
    const withShuffle = unique.chain((changes) =>
      fc.tuple(
        fc.constant(changes),
        fc.shuffledSubarray(changes, { minLength: changes.length, maxLength: changes.length }),
      ),
    );
    const sorted = (state: Map<string, Change>) =>
      [...state.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    fc.assert(
      fc.property(withShuffle, ([changes, shuffled]) => {
        const oneByOne = shuffled.reduce((s, c) => mergeChanges(s, [c]), new Map<string, Change>());
        expect(sorted(oneByOne)).toEqual(sorted(mergeChanges(new Map(), changes)));
      }),
    );
  });
});
