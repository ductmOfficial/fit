import { createReading } from "./blood-pressure";
import { saveBodyWeight } from "./body";
import { builtinExerciseId } from "./builtin-exercises";
import type { Db } from "./client";
import { createScan, emptyScanInput, type SegmentInput } from "./scans";
import type { BodyRegion } from "./schema";
import { saveTapeDay } from "./tape";
import { createTemplate, type TemplateItemInput } from "./templates";
import { finishWorkout, getWorkout, startWorkout, updateSet } from "./workouts";

/** Weeks of sample history the demo starts with. */
export const DEMO_WEEKS = 8;

interface DemoLift {
  readonly key: string;
  /** Working load in kg in the first week, and the weekly step. */
  readonly startKg: number;
  readonly stepKg: number;
  readonly reps: number;
}

const DEMO_TEMPLATES: readonly { name: string; lifts: readonly DemoLift[] }[] = [
  {
    name: "Push",
    lifts: [
      { key: "bench-press", startKg: 70, stepKg: 2.5, reps: 5 },
      { key: "overhead-press", startKg: 40, stepKg: 1.25, reps: 6 },
      { key: "dip", startKg: 0, stepKg: 0, reps: 10 },
    ],
  },
  {
    name: "Pull",
    lifts: [
      { key: "deadlift", startKg: 110, stepKg: 5, reps: 5 },
      { key: "barbell-row", startKg: 60, stepKg: 2.5, reps: 8 },
      { key: "dumbbell-curl", startKg: 12, stepKg: 0.5, reps: 10 },
    ],
  },
  {
    name: "Legs",
    lifts: [
      { key: "back-squat", startKg: 90, stepKg: 2.5, reps: 5 },
      { key: "romanian-deadlift", startKg: 70, stepKg: 2.5, reps: 8 },
      { key: "leg-press", startKg: 140, stepKg: 5, reps: 10 },
    ],
  },
];

/** Four sample reports, two weeks apart: fat goes down while muscle creeps up. */
const DEMO_SCANS = [
  { day: 2, weightG: 77_900, fatG: 17_600, smmG: 33_400, mineralG: 3_900, whr: 92, visceral: 8 },
  { day: 18, weightG: 77_300, fatG: 16_800, smmG: 33_500, mineralG: 3_900, whr: 91, visceral: 8 },
  { day: 34, weightG: 76_800, fatG: 16_000, smmG: 33_700, mineralG: 4_000, whr: 90, visceral: 7 },
  { day: 50, weightG: 76_200, fatG: 15_400, smmG: 33_900, mineralG: 4_000, whr: 89, visceral: 7 },
] as const;

const DEMO_HEIGHT_MM = 1780;

/** Lean mass by region in the first report, and how much each gains per report. */
const DEMO_REGIONS: readonly { region: BodyRegion; leanG: number; stepG: number }[] = [
  { region: "left_arm", leanG: 3_250, stepG: 30 },
  { region: "right_arm", leanG: 3_400, stepG: 30 },
  { region: "trunk", leanG: 26_800, stepG: 100 },
  { region: "left_leg", leanG: 9_400, stepG: 40 },
  { region: "right_leg", leanG: 9_450, stepG: 60 },
];

/** The device's normal ranges, keyed like the report's fields. */
const DEMO_RANGES = {
  weightG: { low: 61_000, high: 82_000 },
  smmG: { low: 32_000, high: 39_000 },
  fatMassG: { low: 7_800, high: 15_600 },
  pbfX10: { low: 100, high: 200 },
  bmiX10: { low: 185, high: 250 },
  whrX100: { low: 80, high: 90 },
  visceralLevel: { low: 1, high: 9 },
  mineralG: { low: 3_600, high: 4_400 },
};

/** Tape days: waist comes in, chest grows a little. */
const DEMO_TAPE = [
  { day: 2, chest: 1010, waist: 860, hip: 960 },
  { day: 30, chest: 1015, waist: 845, hip: 955 },
  { day: 50, chest: 1020, waist: 830, hip: 950 },
] as const;

/** A small deterministic generator, so the demo looks the same on every visit. */
function random(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 2_147_483_648;
  };
}

function day(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${String(date.getFullYear())}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * Fills an empty database with eight weeks of sample training before `now`: three templates,
 * three workouts a week with steady progress and the odd missed rep, body weight drifting
 * down, and body metrics: four reports with regions and ranges, home blood pressure and tape
 * days. Every value is made up. For the demo only; real databases never get this.
 */
export async function seedDemo(db: Db, now: Date = new Date()): Promise<void> {
  const next = random(29);
  const templates: { id: string; lifts: readonly DemoLift[] }[] = [];
  for (const template of DEMO_TEMPLATES) {
    const items: TemplateItemInput[] = template.lifts.map((lift) => ({
      exerciseId: builtinExerciseId(lift.key),
      targetSets: 3,
      repsMin: lift.reps,
      repsMax: lift.reps + 2,
      restS: lift.stepKg >= 2.5 ? 180 : 90,
    }));
    templates.push({
      id: await createTemplate(db, { name: template.name, items }),
      lifts: template.lifts,
    });
  }

  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - DEMO_WEEKS * 7);
  for (let week = 0; week < DEMO_WEEKS; week++) {
    for (const [slot, offset] of [0, 2, 4].entries()) {
      const startedAt = new Date(start);
      startedAt.setDate(start.getDate() + week * 7 + offset);
      startedAt.setHours(18, Math.floor(next() * 30), 0, 0);
      const template = templates[slot];
      if (!template || startedAt >= now) continue;
      const id = await startWorkout(db, { templateId: template.id, now: startedAt });
      const detail = await getWorkout(db, id);
      for (const [index, item] of (detail?.exercises ?? []).entries()) {
        const lift = template.lifts[index];
        if (!lift) continue;
        for (const [setIndex, set] of item.sets.entries()) {
          // The last set of a heavy lift sometimes falls a rep short.
          const missed = setIndex === item.sets.length - 1 && next() < 0.25 ? 1 : 0;
          await updateSet(db, set.id, {
            weightG: Math.round((lift.startKg + lift.stepKg * week) * 1000),
            reps: lift.reps - missed,
            done: true,
          });
        }
      }
      await finishWorkout(db, id, new Date(startedAt.getTime() + (45 + next() * 30) * 60_000));
    }
    for (const offset of [0, 3, 5]) {
      const date = new Date(start);
      date.setDate(start.getDate() + week * 7 + offset);
      if (date >= now) continue;
      const kg = 78 - (week * 7 + offset) * 0.03 + (next() - 0.5) * 0.6;
      await saveBodyWeight(db, day(date), Math.round(kg * 10) * 100);
    }
  }
  await seedDemoBody(db, start, now);
}

function at(start: Date, offset: number, hour: number): Date {
  const date = new Date(start);
  date.setDate(start.getDate() + offset);
  date.setHours(hour, 0, 0, 0);
  return date;
}

/** Sample body metrics over the same weeks: reports, home blood pressure and tape days. */
async function seedDemoBody(db: Db, start: Date, now: Date): Promise<void> {
  for (const [index, scan] of DEMO_SCANS.entries()) {
    const measuredAt = at(start, scan.day, 8);
    if (measuredAt >= now) continue;
    const segments: SegmentInput[] = DEMO_REGIONS.map((r) => ({
      region: r.region,
      leanG: r.leanG + r.stepG * index,
      fatG: null,
      leanImbalanceX10: null,
      fatVerified: false,
    }));
    const heightM = DEMO_HEIGHT_MM / 1000;
    await createScan(
      db,
      {
        ...emptyScanInput(measuredAt, scan.weightG),
        heightMm: DEMO_HEIGHT_MM,
        fasted: true,
        smmG: scan.smmG,
        fatMassG: scan.fatG,
        pbfX10: Math.round((scan.fatG / scan.weightG) * 1000),
        leanMassG: scan.weightG - scan.fatG,
        mineralG: scan.mineralG,
        bmiX10: Math.round((scan.weightG / 1000 / (heightM * heightM)) * 10),
        whrX100: scan.whr,
        visceralLevel: scan.visceral,
        targetWeightG: 72_000,
        ranges: DEMO_RANGES,
      },
      segments,
      { stationReading: { systolic: 131 - index * 2, diastolic: 84 - index, pulse: 72 - index } },
    );
  }
  // Home readings every third morning, settling a few points lower.
  const next = random(31);
  for (let offset = 1; offset < DEMO_WEEKS * 7; offset += 3) {
    const measuredAt = at(start, offset, 7);
    if (measuredAt >= now) continue;
    const trend = (offset / (DEMO_WEEKS * 7)) * 4;
    await createReading(db, {
      measuredAt,
      systolic: Math.round(121 - trend + (next() - 0.5) * 8),
      diastolic: Math.round(78 - trend / 2 + (next() - 0.5) * 6),
      pulse: Math.round(66 + (next() - 0.5) * 8),
      location: "home",
      device: null,
      minutesSinceCaffeine: null,
      arm: "left",
      scanId: null,
      note: null,
    });
  }
  for (const tape of DEMO_TAPE) {
    const date = at(start, tape.day, 8);
    if (date >= now) continue;
    await saveTapeDay(db, day(date), { chest: tape.chest, waist: tape.waist, hip: tape.hip }, null);
  }
}
