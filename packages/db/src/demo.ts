import { saveBodyWeight } from "./body";
import { builtinExerciseId } from "./builtin-exercises";
import type { Db } from "./client";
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
 * three workouts a week with steady progress and the odd missed rep, and body weight drifting
 * down. For the demo only; real databases never get this.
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
}
