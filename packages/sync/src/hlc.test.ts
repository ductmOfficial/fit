import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { decodeHlc, encodeHlc, receive, remoteWins, tick, type Hlc } from "./hlc.js";

const clock = fc.record({
  wallMs: fc.integer({ min: 0, max: 4_102_444_800_000 }),
  counter: fc.integer({ min: 0, max: 1000 }),
  deviceId: fc.constantFrom("a", "b", "phone", "laptop"),
});

const compare = (a: Hlc, b: Hlc) =>
  a.wallMs - b.wallMs ||
  a.counter - b.counter ||
  (a.deviceId < b.deviceId ? -1 : a.deviceId > b.deviceId ? 1 : 0);

describe("hybrid logical clock", () => {
  it("round-trips through its text form", () => {
    fc.assert(
      fc.property(clock, (c) => {
        expect(decodeHlc(encodeHlc(c))).toEqual(c);
      }),
    );
    expect(() => decodeHlc("yesterday")).toThrow(/not a clock/);
  });

  it("orders text the same way as the clocks", () => {
    fc.assert(
      fc.property(clock, clock, (a, b) => {
        expect(Math.sign(encodeHlc(a).localeCompare(encodeHlc(b), "en", { numeric: false }))).toBe(
          Math.sign(compare(a, b)),
        );
        expect(encodeHlc(a) < encodeHlc(b)).toBe(compare(a, b) < 0);
      }),
    );
  });

  it("always moves forward on local changes, even if the wall clock goes back", () => {
    fc.assert(
      fc.property(clock, fc.integer({ min: 0, max: 4_102_444_800_000 }), (last, now) => {
        expect(compare(tick(last, now), last)).toBeGreaterThan(0);
      }),
    );
  });

  it("moves past both clocks when receiving", () => {
    fc.assert(
      fc.property(
        clock,
        clock,
        fc.integer({ min: 0, max: 4_102_444_800_000 }),
        (last, remote, now) => {
          const next = receive(last, remote, now);
          expect(next.deviceId).toBe(last.deviceId);
          expect(next.wallMs).toBeGreaterThanOrEqual(Math.max(last.wallMs, remote.wallMs));
          expect(compare(next, last)).toBeGreaterThan(0);
          expect(next.wallMs > remote.wallMs || next.counter > remote.counter).toBe(true);
        },
      ),
    );
  });

  it("counts on from whichever clock is ahead", () => {
    const me = { wallMs: 100, counter: 4, deviceId: "a" };
    expect(receive(me, { wallMs: 100, counter: 7, deviceId: "b" }, 50)).toEqual({
      wallMs: 100,
      counter: 8,
      deviceId: "a",
    });
    expect(receive(me, { wallMs: 90, counter: 9, deviceId: "b" }, 50)).toEqual({
      wallMs: 100,
      counter: 5,
      deviceId: "a",
    });
    expect(receive(me, { wallMs: 120, counter: 2, deviceId: "b" }, 50)).toEqual({
      wallMs: 120,
      counter: 3,
      deviceId: "a",
    });
    expect(receive(me, { wallMs: 120, counter: 2, deviceId: "b" }, 200)).toEqual({
      wallMs: 200,
      counter: 0,
      deviceId: "a",
    });
  });

  it("refuses a counter that no longer fits", () => {
    expect(() => tick({ wallMs: 10, counter: 999_999, deviceId: "a" }, 5)).toThrow(/overflow/);
  });

  it("lets the later version win", () => {
    const early = encodeHlc({ wallMs: 1, counter: 0, deviceId: "a" });
    const late = encodeHlc({ wallMs: 2, counter: 0, deviceId: "a" });
    expect(remoteWins(null, early)).toBe(true);
    expect(remoteWins(early, late)).toBe(true);
    expect(remoteWins(late, early)).toBe(false);
    expect(remoteWins(late, late)).toBe(false);
  });
});
