import { regionWeights, type RegionWeights } from "@fit/core";

import type { Equipment, ExerciseKind, MuscleGroup } from "./schema";

export interface BuiltinExercise {
  readonly key: string;
  readonly name: { readonly en: string; readonly vi: string };
  readonly kind: ExerciseKind;
  readonly equipment: Equipment;
  readonly muscleGroup: MuscleGroup;
}

/** Fixed id of a built-in exercise: the same row on every device (ADR 0003). */
export function builtinExerciseId(key: string): string {
  return `builtin:${key}`;
}

const strength = (
  key: string,
  en: string,
  vi: string,
  equipment: Equipment,
  muscleGroup: MuscleGroup,
): BuiltinExercise => ({ key, name: { en, vi }, kind: "strength", equipment, muscleGroup });

/**
 * The library every install starts with. Keys never change once released: they are part of the
 * row ids. Add new entries at the end.
 */
export const BUILTIN_EXERCISES: readonly BuiltinExercise[] = [
  strength("back-squat", "Back squat", "Squat thanh đòn sau lưng", "barbell", "quads"),
  strength("front-squat", "Front squat", "Squat thanh đòn trước ngực", "barbell", "quads"),
  strength("deadlift", "Deadlift", "Deadlift", "barbell", "back"),
  strength(
    "romanian-deadlift",
    "Romanian deadlift",
    "Deadlift kiểu Romania",
    "barbell",
    "hamstrings",
  ),
  strength("bench-press", "Bench press", "Đẩy ngực nằm", "barbell", "chest"),
  strength("incline-bench-press", "Incline bench press", "Đẩy ngực ghế dốc", "barbell", "chest"),
  strength("overhead-press", "Overhead press", "Đẩy vai đứng", "barbell", "shoulders"),
  strength("barbell-row", "Barbell row", "Kéo thanh đòn gập người", "barbell", "back"),
  strength("hip-thrust", "Hip thrust", "Đẩy hông", "barbell", "glutes"),
  strength("barbell-curl", "Barbell curl", "Cuốn tay thanh đòn", "barbell", "biceps"),
  strength("skull-crusher", "Lying triceps extension", "Duỗi tay sau nằm", "barbell", "triceps"),
  strength("dumbbell-bench-press", "Dumbbell bench press", "Đẩy ngực tạ đơn", "dumbbell", "chest"),
  strength(
    "dumbbell-incline-press",
    "Incline dumbbell press",
    "Đẩy ngực dốc tạ đơn",
    "dumbbell",
    "chest",
  ),
  strength(
    "dumbbell-shoulder-press",
    "Dumbbell shoulder press",
    "Đẩy vai tạ đơn",
    "dumbbell",
    "shoulders",
  ),
  strength("dumbbell-row", "One-arm dumbbell row", "Kéo tạ đơn một tay", "dumbbell", "back"),
  strength("lateral-raise", "Lateral raise", "Nâng tạ ngang vai", "dumbbell", "shoulders"),
  strength("dumbbell-curl", "Dumbbell curl", "Cuốn tay tạ đơn", "dumbbell", "biceps"),
  strength("hammer-curl", "Hammer curl", "Cuốn tay kiểu búa", "dumbbell", "biceps"),
  strength("goblet-squat", "Goblet squat", "Squat ôm tạ trước ngực", "dumbbell", "quads"),
  strength(
    "bulgarian-split-squat",
    "Bulgarian split squat",
    "Squat tách chân",
    "dumbbell",
    "quads",
  ),
  strength("walking-lunge", "Walking lunge", "Bước chùng chân", "dumbbell", "quads"),
  strength("leg-press", "Leg press", "Đạp đùi trên máy", "machine", "quads"),
  strength("leg-extension", "Leg extension", "Duỗi đùi trên máy", "machine", "quads"),
  strength("leg-curl", "Lying leg curl", "Cuốn đùi sau trên máy", "machine", "hamstrings"),
  strength("calf-raise", "Standing calf raise", "Nhón bắp chân", "machine", "calves"),
  strength("chest-press-machine", "Machine chest press", "Đẩy ngực trên máy", "machine", "chest"),
  strength("lat-pulldown", "Lat pulldown", "Kéo xô trên máy", "cable", "back"),
  strength("seated-cable-row", "Seated cable row", "Kéo cáp ngồi", "cable", "back"),
  strength("cable-fly", "Cable fly", "Ép ngực với cáp", "cable", "chest"),
  strength("face-pull", "Face pull", "Kéo cáp về mặt", "cable", "shoulders"),
  strength("triceps-pushdown", "Triceps pushdown", "Đẩy cáp tay sau", "cable", "triceps"),
  strength("cable-crunch", "Cable crunch", "Gập bụng với cáp", "cable", "core"),
  strength("pull-up", "Pull-up", "Kéo xà sấp tay", "bodyweight", "back"),
  strength("chin-up", "Chin-up", "Kéo xà ngửa tay", "bodyweight", "back"),
  strength("dip", "Dip", "Nhún xà kép", "bodyweight", "triceps"),
  strength("push-up", "Push-up", "Hít đất", "bodyweight", "chest"),
  strength("hanging-leg-raise", "Hanging leg raise", "Treo xà nâng chân", "bodyweight", "core"),
  strength("back-extension", "Back extension", "Ưỡn lưng", "bodyweight", "back"),
  strength("ab-wheel", "Ab wheel rollout", "Lăn bánh xe tập bụng", "other", "core"),
  strength("kettlebell-swing", "Kettlebell swing", "Vung tạ ấm", "kettlebell", "glutes"),
  {
    key: "treadmill",
    name: { en: "Treadmill", vi: "Chạy máy" },
    kind: "cardio",
    equipment: "machine",
    muscleGroup: "cardio",
  },
  {
    key: "rowing-machine",
    name: { en: "Rowing machine", vi: "Chèo thuyền trên máy" },
    kind: "cardio",
    equipment: "machine",
    muscleGroup: "cardio",
  },
  {
    key: "stationary-bike",
    name: { en: "Stationary bike", vi: "Đạp xe tại chỗ" },
    kind: "cardio",
    equipment: "machine",
    muscleGroup: "cardio",
  },
];

const byKey = new Map(BUILTIN_EXERCISES.map((e) => [e.key, e]));

/** The built-in entry for a key, or undefined for custom exercises and unknown keys. */
export function findBuiltinExercise(key: string | null): BuiltinExercise | undefined {
  return key === null ? undefined : byKey.get(key);
}

/**
 * Secondary regions of built-in exercises, counted at half a set (SPEC §13.4). The primary region
 * comes from the muscle group.
 */
const SECONDARY_REGIONS: Readonly<Record<string, RegionWeights>> = {
  "bench-press": { arms: 0.5 },
  "incline-bench-press": { arms: 0.5 },
  "dumbbell-bench-press": { arms: 0.5 },
  "dumbbell-incline-press": { arms: 0.5 },
  "chest-press-machine": { arms: 0.5 },
  "push-up": { arms: 0.5 },
  "overhead-press": { arms: 0.5 },
  "dumbbell-shoulder-press": { arms: 0.5 },
  dip: { trunk: 0.5 },
  "barbell-row": { arms: 0.5 },
  "dumbbell-row": { arms: 0.5 },
  "lat-pulldown": { arms: 0.5 },
  "seated-cable-row": { arms: 0.5 },
  "pull-up": { arms: 0.5 },
  "chin-up": { arms: 0.5 },
  deadlift: { legs: 0.5 },
  "romanian-deadlift": { trunk: 0.5 },
  "kettlebell-swing": { trunk: 0.5 },
};

/** Region weights of an exercise: built-ins add their secondary regions. */
export function exerciseRegionWeights(exercise: {
  readonly builtinKey: string | null;
  readonly muscleGroup: string;
}): RegionWeights {
  const secondary = exercise.builtinKey ? SECONDARY_REGIONS[exercise.builtinKey] : undefined;
  return regionWeights(exercise.muscleGroup, secondary);
}
