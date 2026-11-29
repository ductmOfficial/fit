/**
 * Hybrid logical clocks (wall time in ms, a counter, the device id), encoded as fixed-width
 * strings so that comparing two strings compares the clocks. Every device that applies the same
 * changes ends with the same winner per aggregate, whatever order the changes arrive in.
 */
export interface Hlc {
  readonly wallMs: number;
  readonly counter: number;
  readonly deviceId: string;
}

const WALL_DIGITS = 15;
const COUNTER_DIGITS = 6;
const MAX_COUNTER = 10 ** COUNTER_DIGITS - 1;

export function encodeHlc(clock: Hlc): string {
  return `${String(clock.wallMs).padStart(WALL_DIGITS, "0")}-${String(clock.counter).padStart(
    COUNTER_DIGITS,
    "0",
  )}-${clock.deviceId}`;
}

export function decodeHlc(text: string): Hlc {
  const match = /^(\d{15})-(\d{6})-(.+)$/.exec(text);
  if (!match?.[1] || !match[2] || !match[3]) throw new Error(`not a clock: ${text}`);
  return { wallMs: Number(match[1]), counter: Number(match[2]), deviceId: match[3] };
}

function bump(wallMs: number, counter: number, deviceId: string): Hlc {
  if (counter > MAX_COUNTER) throw new Error("clock counter overflow");
  return { wallMs, counter, deviceId };
}

/** The clock for a change made on this device now. */
export function tick(last: Hlc, nowMs: number): Hlc {
  return nowMs > last.wallMs
    ? bump(nowMs, 0, last.deviceId)
    : bump(last.wallMs, last.counter + 1, last.deviceId);
}

/** Advances this device's clock past a clock received from another device. */
export function receive(last: Hlc, remote: Hlc, nowMs: number): Hlc {
  const wallMs = Math.max(last.wallMs, remote.wallMs, nowMs);
  let counter = 0;
  if (wallMs === last.wallMs && wallMs === remote.wallMs) {
    counter = Math.max(last.counter, remote.counter) + 1;
  } else if (wallMs === last.wallMs) counter = last.counter + 1;
  else if (wallMs === remote.wallMs) counter = remote.counter + 1;
  return bump(wallMs, counter, last.deviceId);
}

/** The merge rule: a remote version wins when its clock is later than the local one. */
export function remoteWins(local: string | null, remote: string): boolean {
  return local === null || remote > local;
}
