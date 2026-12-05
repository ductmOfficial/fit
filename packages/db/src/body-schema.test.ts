import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import { exportBackup, parseBackup, restoreBackup } from "./backup";
import { newId, openDb, type Db } from "./client";
import { bloodPressure, bodyMetric, bodyScan, bodyScanSegment, syncOutbox } from "./schema";
import {
  acknowledgeChanges,
  applyChanges,
  collectChanges,
  hasOwnData,
  replaceWithSnapshot,
  snapshotChanges,
} from "./sync";

let phone: Db;
let laptop: Db;

beforeEach(async () => {
  phone = await openDb(new PGlite());
  laptop = await openDb(new PGlite());
});

/** A made-up scan with two regions, and a station reading tied to it. */
async function addScan(db: Db) {
  const scanId = newId();
  await db.insert(bodyScan).values({
    id: scanId,
    measuredAt: new Date("2026-11-20T02:00:00Z"),
    device: "Station",
    deviceVersion: "v1",
    fasted: true,
    minutesSinceCaffeine: 60,
    weightG: 80_000,
    fatMassG: 20_000,
    leanMassG: 60_000,
    pbfX10: 250,
    whrX100: 90,
    ranges: { fatMassG: { low: 8_000, high: 16_000 } },
  });
  await db.insert(bodyScanSegment).values([
    { id: newId(), scanId, region: "trunk", leanG: 26_000, fatG: 10_000 },
    { id: newId(), scanId, region: "left_leg", leanG: 9_000, fatG: 3_000, fatVerified: false },
  ]);
  const bpId = newId();
  await db.insert(bloodPressure).values({
    id: bpId,
    measuredAt: new Date("2026-11-20T02:00:00Z"),
    systolic: 130,
    diastolic: 90,
    pulse: 75,
    location: "station",
    scanId,
  });
  return { scanId, bpId };
}

async function outbox(db: Db) {
  return (await db.select().from(syncOutbox))
    .map((r) => `${r.aggregateType}:${r.aggregateId}`)
    .sort();
}

describe("body metric tables", () => {
  it("records scans with their regions and readings as aggregates", async () => {
    const { scanId, bpId } = await addScan(phone);
    expect(await outbox(phone)).toEqual([`bp:${bpId}`, `scan:${scanId}`].sort());
    await phone.delete(syncOutbox);
    await phone
      .update(bodyScanSegment)
      .set({ leanG: 26_100 })
      .where(eq(bodyScanSegment.region, "trunk"));
    expect(await outbox(phone)).toEqual([`scan:${scanId}`]);
    expect(await hasOwnData(phone)).toBe(true);
  });

  it("syncs a scan, its regions and a reading between devices", async () => {
    await addScan(phone);
    const out = await collectChanges(phone, 1_000);
    await acknowledgeChanges(phone, out.receipt);
    expect(await applyChanges(laptop, out.changes, 2_000)).toBe(2);
    const { data: a } = await exportBackup(phone, new Date(0));
    const { data: b } = await exportBackup(laptop, new Date(0));
    expect(b.bodyScan).toEqual(a.bodyScan);
    expect(b.bodyScanSegment).toEqual(a.bodyScanSegment);
    expect(b.bloodPressure).toEqual(a.bloodPressure);
  });

  it("keeps a reading whose scan was deleted on the receiving device", async () => {
    const { scanId } = await addScan(phone);
    const snapshot = await snapshotChanges(phone, 1_000);
    const withoutScan = snapshot.filter((c) => c.type !== "scan");
    await replaceWithSnapshot(laptop, withoutScan, 2_000);
    const [reading] = await laptop.select().from(bloodPressure);
    expect(reading?.scanId).toBeNull();
    expect(scanId).toBeTypeOf("string");
  });

  it("deletes a scan with its regions when told to, and replaces regions on update", async () => {
    const { scanId } = await addScan(phone);
    await replaceWithSnapshot(laptop, await snapshotChanges(phone, 1_000), 2_000);
    const late = "999999999999999-000000-zzz";
    await applyChanges(laptop, [
      { type: "scan", id: scanId, hlc: late, payload: null },
      { type: "bp", id: "gone", hlc: late, payload: null },
    ]);
    expect(await laptop.select().from(bodyScan)).toEqual([]);
    expect(await laptop.select().from(bodyScanSegment)).toEqual([]);
  });

  it("backs up and restores the new tables", async () => {
    await addScan(phone);
    const backup = await exportBackup(phone, new Date("2026-11-29T00:00:00Z"));
    await restoreBackup(laptop, parseBackup(JSON.parse(JSON.stringify(backup))));
    expect(await exportBackup(laptop, new Date("2026-11-29T00:00:00Z"))).toEqual(backup);
  });

  it("checks readings and measurements", async () => {
    const reading = { id: newId(), measuredAt: new Date(), location: "home" as const };
    await expect(
      phone.insert(bloodPressure).values({ ...reading, systolic: 120, diastolic: 130 }),
    ).rejects.toThrow();
    await expect(
      phone.insert(bloodPressure).values({ ...reading, systolic: 300, diastolic: 80 }),
    ).rejects.toThrow();
    await expect(
      phone.insert(bloodPressure).values({ ...reading, systolic: 120, diastolic: 80, pulse: 10 }),
    ).rejects.toThrow();
    await expect(
      phone.insert(bodyScan).values({ id: newId(), measuredAt: new Date(), weightG: 0 }),
    ).rejects.toThrow();
    await phone.insert(bodyMetric).values({
      id: "waist:2026-11-18",
      measuredOn: "2026-11-18",
      kind: "waist",
      value: 870,
      note: "evening",
    });
    expect((await phone.select().from(bodyMetric)).map((r) => [r.kind, r.value, r.note])).toEqual([
      ["waist", 870, "evening"],
    ]);
  });
});
