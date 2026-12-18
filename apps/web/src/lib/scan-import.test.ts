import { describe, expect, it } from "vitest";

import { SCAN_FIELDS } from "./scan-fields";
import {
  TEMPLATE_ID,
  TEMPLATE_KEYS,
  emptyTemplate,
  parseScanImport,
  templateText,
  type ScanImport,
} from "./scan-import";

function read(value: unknown, unit: "kg" | "lb" = "kg"): ScanImport {
  const result = parseScanImport(JSON.stringify(value), unit);
  if (!result.ok) throw new Error(`expected a template, got ${result.error}`);
  return result.data;
}

describe("the template", () => {
  it("has one distinct key per report number, a range per ranged number and every region", () => {
    const keys = Object.values(TEMPLATE_KEYS);
    expect(new Set(keys).size).toBe(SCAN_FIELDS.length);
    const template = emptyTemplate();
    expect(template.template).toBe(TEMPLATE_ID);
    for (const key of keys) expect(template[key]).toBeNull();
    expect(Object.keys(template.ranges as object)).toHaveLength(
      SCAN_FIELDS.filter((f) => f.ranged).length,
    );
    expect(Object.keys(template.regions as object)).toEqual([
      "left_arm",
      "right_arm",
      "trunk",
      "left_leg",
      "right_leg",
    ]);
  });

  it("comes with a brief in the reader's language and both names of every key", () => {
    const vi = templateText("vi");
    expect(vi).toMatch(/^Hãy điền mẫu này/);
    expect(vi).toContain("- skeletal_muscle_kg: Skeletal muscle (SMM) / ");
    expect(templateText("en")).toMatch(/^Fill in this template/);
    // An empty template reads back as nothing to fill.
    expect(parseScanImport(vi, "kg")).toEqual({ ok: false, error: "empty" });
  });
});

describe("reading a filled template", () => {
  it("turns station units into form text in the reader's unit", () => {
    const data = read({
      template: TEMPLATE_ID,
      weight_kg: 76.2,
      height_cm: "178,5",
      body_fat_pct: "20.2 %",
      waist_hip_ratio: 0.89,
      body_water_l: 44.1,
      bmr_kcal: 1650,
      fat_change_kg: -3.5,
    });
    expect(data.values).toEqual({
      weightG: "76.2",
      heightMm: "178.5",
      pbfX10: "20.2",
      whrX100: "0.89",
      waterMl: "44.1",
      bmrKcal: "1650",
      adjustFatG: "-3.5",
    });
    expect(data.filled).toBe(7);
    expect(read({ weight_kg: 100 }, "lb").values.weightG).toBe("220.5");
  });

  it("reads conditions, ranges, regions and the station's blood pressure", () => {
    const data = read({
      measured_at: "03/11/2026 07:05",
      device: "InBody 270",
      device_version: " v2 ",
      location: "Station",
      fasted: true,
      minutes_since_caffeine: 120,
      body_type: "Standard",
      ranges: { skeletal_muscle_kg: [32, 39.1], body_fat_pct: { low: 10, high: null } },
      regions: {
        left_arm: { lean_kg: 3.25, fat_kg: 1.1, lean_imbalance_pct: -2.5 },
        trunk: { lean_kg: 26.8, fat_kg: null, lean_imbalance_pct: null },
      },
      station_blood_pressure: { systolic: 121, diastolic: 79, pulse: null },
    });
    expect(data).toMatchObject({
      when: "2026-11-03T07:05",
      device: "InBody 270",
      version: "v2",
      location: "Station",
      fasted: "yes",
      caffeine: "120",
      bodyType: "Standard",
      ranges: { smmG: { low: "32", high: "39.1" }, pbfX10: { low: "10" } },
      segments: {
        left_arm: { lean: "3.25", fat: "1.1", imbalance: "-2.5" },
        trunk: { lean: "26.8" },
      },
      bp: { systolic: "121", diastolic: "79" },
      skipped: [],
    });
    expect(read({ measured_at: "2026-12-01T18:30:00", fasted: "no" })).toMatchObject({
      when: "2026-12-01T18:30",
      fasted: "no",
    });
    // Stations print the time first.
    expect(read({ measured_at: "06:45 3/11/2026" }).when).toBe("2026-11-03T06:45");
  });

  it("skips and lists what it cannot take, without guessing", () => {
    const data = read({
      weight_kg: 76,
      smm: 33,
      body_fat_pct: "about twenty",
      bmi: -24,
      measured_at: "yesterday",
      ranges: { weight_kg: [60, 80], height_cm: [1, 2] },
      regions: { head: { lean_kg: 1 } },
      station_blood_pressure: { systolic: "high" },
    });
    expect(data.values).toEqual({ weightG: "76" });
    expect(data.ranges).toEqual({});
    expect(data.skipped).toEqual([
      { path: "smm", reason: "unknown" },
      { path: "body_fat_pct", reason: "number" },
      { path: "bmi", reason: "negative" },
      { path: "measured_at", reason: "date" },
      { path: "ranges.weight_kg", reason: "unknown" },
      { path: "ranges.height_cm", reason: "unknown" },
      { path: "regions.head", reason: "unknown" },
      { path: "station_blood_pressure.systolic", reason: "number" },
    ]);
    expect(read({ weight_kg: 76, measured_at: "2026-02-30 07:00" }).skipped).toEqual([
      { path: "measured_at", reason: "date" },
    ]);
  });

  it("finds the template inside an answer with words and code fences around it", () => {
    const answer = 'Here it is:\n```json\n{ "weight_kg": 76.2, "fasted": null }\n```\nDone.';
    expect(parseScanImport(answer, "kg")).toMatchObject({
      ok: true,
      data: { values: { weightG: "76.2" }, filled: 1 },
    });
  });

  it("says when there is no template to read", () => {
    expect(parseScanImport("no numbers here", "kg")).toEqual({ ok: false, error: "json" });
    expect(parseScanImport("{ weight_kg: 76 }", "kg")).toEqual({ ok: false, error: "json" });
    expect(parseScanImport("[1, 2]", "kg")).toEqual({ ok: false, error: "json" });
    expect(parseScanImport('{"weight_kg": null}', "kg")).toEqual({ ok: false, error: "empty" });
  });
});
