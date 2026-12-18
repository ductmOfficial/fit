import type { BloodPressure, FinishedWorkout, Scan, Template } from "@fit/db";
import { describe, expect, it } from "vitest";

import type { MessageKey } from "../i18n/messages";
import { translate, type Vars } from "../i18n/translate";
import { reviewStart, reviewText, type ReviewInput } from "./review";

const t = (key: MessageKey, vars?: Vars) => translate("en", key, vars);

const NOW = new Date("2026-12-18T20:00:00");

function workout(day: string, squat: [number, number][], template: string | null = "Legs") {
  const startedAt = new Date(`${day}T07:00:00`);
  return {
    id: day,
    startedAt,
    endedAt: new Date(startedAt.getTime() + 50 * 60_000),
    templateName: template,
    exercises: [
      {
        exerciseId: "squat",
        name: "Back squat",
        builtinKey: "back-squat",
        muscleGroup: "quads",
        sets: [
          { kind: "warmup", weightG: 60_000, reps: 5, rpeX10: null },
          ...squat.map(([kg, reps]) => ({
            kind: "working" as const,
            weightG: kg * 1000,
            reps,
            rpeX10: null,
          })),
        ],
      },
    ],
  } satisfies FinishedWorkout;
}

const scan = (day: string, weightG: number, extra: Partial<Scan> = {}) =>
  ({
    id: day,
    measuredAt: new Date(`${day}T08:20:00`),
    device: null,
    deviceVersion: "v1",
    location: "Station",
    fasted: true,
    minutesSinceCaffeine: null,
    note: null,
    weightG,
    heightMm: 1750,
    bodyScore: null,
    bodyType: null,
    smmG: 30_000,
    fatMassG: 17_000,
    pbfX10: 220,
    leanMassG: null,
    proteinG: null,
    proteinPctX10: null,
    mineralG: null,
    waterMl: null,
    waterPctX10: null,
    musclePctX10: null,
    smiX10: null,
    visceralLevel: 7,
    whrX100: null,
    bmiX10: null,
    obesityPct: null,
    bmrKcal: null,
    maintenanceKcal: null,
    targetWeightG: null,
    adjustWeightG: null,
    adjustMuscleG: null,
    adjustFatG: null,
    ranges: null,
    createdAt: NOW,
    updatedAt: NOW,
    deletedAt: null,
    segments: [],
    ...extra,
  }) satisfies Scan;

const reading = (at: string, systolic: number, location: BloodPressure["location"] = "home") =>
  ({
    id: at,
    measuredAt: new Date(at),
    systolic,
    diastolic: 80,
    pulse: 64,
    location,
    device: null,
    minutesSinceCaffeine: null,
    arm: null,
    scanId: null,
    note: null,
    createdAt: NOW,
    updatedAt: NOW,
    deletedAt: null,
  }) satisfies BloodPressure;

const BASE: ReviewInput = {
  now: NOW,
  weeks: 12,
  unit: "kg",
  locale: "en",
  context: "",
  workouts: [],
  templates: [],
  bodyWeights: [],
  scans: [],
  readings: [],
  tapeDays: [],
};

describe("reviewStart", () => {
  it("starts on the Monday of the first week covered", () => {
    expect(reviewStart(NOW, 4)).toEqual(new Date("2026-11-23T00:00:00"));
    expect(reviewStart(NOW, null)).toBeNull();
  });
});

describe("reviewText", () => {
  it("asks for a review and says what is missing when nothing is logged", () => {
    const text = reviewText(BASE, t);
    expect(text).toMatch(/^# Training and body summary\n/);
    expect(text).toContain("last 12 weeks (2026-09-28 – 2026-12-18)");
    expect(text).toContain("## What I am asking");
    expect(text).toContain("The next 4 to 8 weeks");
    expect(text).toContain("(Not given.");
    expect(text.match(/No data in this period\./g)).toHaveLength(5);
    // Tape measurements are left out entirely when there are none.
    expect(text).not.toContain("Tape measurements");
  });

  it("summarises training week by week and exercise by exercise", () => {
    const text = reviewText(
      {
        ...BASE,
        weeks: 4,
        context: "  Strength first, 3 days a week.  ",
        workouts: [
          workout("2026-10-01", [[90, 5]]),
          workout("2026-12-01", [
            [100, 5],
            [100, 4],
          ]),
          workout("2026-12-15", [[105, 5]], null),
        ],
      },
      t,
    );
    expect(text).toContain("## About me\n\nStrength first, 3 days a week.\n");
    // Four weeks, counted from the first week covered.
    expect(text).toContain("- Workouts: 2 (0.5 per week)");
    expect(text).toContain("- Weeks without a workout: 2 of 4");
    expect(text).toContain("| 2026-11-30 | 1 | 2 | 900 kg |");
    expect(text).toContain("- Quads: 0.8");
    // The best set ever reaches back before the period.
    expect(text).toContain(
      "| Back squat | 2 | 100 kg × 5 | 105 kg × 5 | 116.7 kg → 122.5 kg | 105 kg × 5 |",
    );
    expect(text).toContain(
      "- 2026-12-15 · 50 min\n  - Back squat: 60 kg × 5 (warm-up), 105 kg × 5",
    );
  });

  it("leaves out weeks before the first workout ever logged", () => {
    const text = reviewText({ ...BASE, workouts: [workout("2026-12-15", [[100, 5]])] }, t);
    expect(text).toContain("- Weeks without a workout: 0 of 1");
  });

  it("lists templates with their targets", () => {
    const template = {
      id: "t",
      name: "Legs",
      notes: "Squat first",
      position: 0,
      updatedAt: NOW,
      items: [
        {
          id: "i1",
          position: 0,
          exerciseId: "squat",
          targetSets: 3,
          repsMin: 5,
          repsMax: 8,
          restS: 180,
          exercise: { builtinKey: null, name: "Squat" },
        },
        {
          id: "i2",
          position: 1,
          exerciseId: "plank",
          targetSets: 2,
          repsMin: null,
          repsMax: null,
          restS: 60,
          exercise: { builtinKey: null, name: "Plank" },
        },
      ],
    } as unknown as Template;
    const text = reviewText({ ...BASE, templates: [template] }, t);
    expect(text).toContain(
      "- Legs\n  - Squat: 3 × 5–8, rest 180 s\n  - Plank: 2, rest 60 s\n  - Notes: Squat first",
    );
  });

  it("shows the weight trend, every report and the latest ranges and regions", () => {
    const text = reviewText(
      {
        ...BASE,
        bodyWeights: [
          { measuredOn: "2026-12-04", weightG: 70_000 },
          { measuredOn: "2026-12-18", weightG: 69_000 },
          { measuredOn: "2026-12-16", weightG: 69_400 },
          { measuredOn: "2025-01-01", weightG: 80_000 },
        ],
        scans: [
          scan("2026-12-05", 66_900, {
            fasted: null,
            ranges: { fatMassG: { low: 8000, high: 16_000 }, visceralLevel: { high: 9 } },
            bodyType: "Type C",
            segments: [
              {
                id: "a",
                scanId: "2026-12-05",
                region: "left_arm",
                leanG: 3410,
                fatG: null,
                leanImbalanceX10: 15,
                fatVerified: true,
              },
            ],
          }),
          scan("2026-11-09", 71_300, {
            minutesSinceCaffeine: 30,
            segments: [
              {
                id: "b",
                scanId: "2026-11-09",
                region: "left_arm",
                leanG: 3530,
                fatG: 800,
                leanImbalanceX10: null,
                fatVerified: true,
              },
            ],
          }),
        ],
      },
      t,
    );
    expect(text).toContain("- 3 weigh-ins: 70 kg on 2026-12-04, 69 kg on 2026-12-18");
    expect(text).toContain("- Change: −1 kg (−0.5 kg per week)");
    expect(text).toContain("- Lowest 69 kg, highest 70 kg");
    expect(text).toContain("| 2026-12-14 | 69.2 kg | 2 |");
    // Reports oldest first, with their conditions.
    expect(text).toContain("| 2026-11-09 | 71.3 kg | 30 kg | 17 kg | 22% | — | 7 |");
    expect(text).toContain("before eating, 30 min after coffee, Station, v1 |");
    expect(text.indexOf("2026-11-09 | 71.3")).toBeLessThan(text.indexOf("2026-12-05 | 66.9"));
    expect(text).toContain("### Latest report (2026-12-05)");
    expect(text).toContain("- Fat mass: 17 kg (normal 8 kg–16 kg: High)");
    expect(text).toContain("- Visceral fat level: 7 (normal ≤ 9: Normal)");
    expect(text).toContain("- Device's body type label: Type C");
    expect(text).toContain("| Left arm | 3.41 kg | — | +1.5% | −0.12 kg |");
    expect(text).toContain("Lean change since 2026-11-09");
  });

  it("averages home blood pressure and lists the latest readings", () => {
    const text = reviewText(
      {
        ...BASE,
        readings: [
          reading("2026-12-10T07:00:00", 120),
          reading("2026-12-11T08:20:00", 126, "station"),
          reading("2026-12-14T07:00:00", 130),
          reading("2025-06-01T07:00:00", 160),
        ],
      },
      t,
    );
    expect(text).toContain("- At home: 2 readings, average 125/80 mmHg, pulse 64");
    expect(text).toContain("- 2026-12-14 07:00: 130/80 mmHg, pulse 64 (Home)");
    expect(text).toContain("(Health station)");
    expect(text).not.toContain("160/80");
  });

  it("says when no reading was taken at home", () => {
    const text = reviewText(
      { ...BASE, readings: [reading("2026-12-11T08:20:00", 126, "station")] },
      t,
    );
    expect(text).toContain("No readings at home in this period.");
  });

  it("covers everything recorded and lists tape measurements", () => {
    const text = reviewText(
      {
        ...BASE,
        weeks: null,
        workouts: [workout("2026-06-03", [[80, 5]])],
        tapeDays: [{ measuredOn: "2026-12-01", values: { waist: 845 }, note: null }],
      },
      t,
    );
    expect(text).toContain("everything recorded (2026-06-01 – 2026-12-18)");
    expect(text).toContain(
      "## Tape measurements\n\n| Date | Waist (cm) |\n| --- | --- |\n| 2026-12-01 | 84.5 |",
    );
  });

  it("writes in the reader's language and unit", () => {
    const text = reviewText(
      {
        ...BASE,
        unit: "lb",
        locale: "vi",
        workouts: [workout("2026-12-15", [[100, 5]])],
      },
      (key, vars) => translate("vi", key, vars),
    );
    expect(text).toMatch(/^# Tóm tắt tập luyện và chỉ số cơ thể\n/);
    expect(text).toContain("khối lượng tính bằng lb");
    expect(text).toContain("220,5 lb × 5");
  });
});
