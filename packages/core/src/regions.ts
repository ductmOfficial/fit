/** Body regions as a bioimpedance scale splits them, both sides together. */
export const REGIONS = ["trunk", "arms", "legs"] as const;
export type Region = (typeof REGIONS)[number];
export type RegionWeights = Partial<Record<Region, number>>;

/** Where each muscle group sits; shoulders count as trunk, as on the scale (SPEC §13.4). */
const GROUP_REGION: Readonly<Record<string, RegionWeights>> = {
  chest: { trunk: 1 },
  back: { trunk: 1 },
  shoulders: { trunk: 1 },
  core: { trunk: 1 },
  biceps: { arms: 1 },
  triceps: { arms: 1 },
  quads: { legs: 1 },
  hamstrings: { legs: 1 },
  glutes: { legs: 1 },
  calves: { legs: 1 },
  full_body: { trunk: 0.5, legs: 0.5 },
};

/** Region weights for an exercise: its muscle group's region, plus any secondary regions. */
export function regionWeights(muscleGroup: string, secondary: RegionWeights = {}): RegionWeights {
  const weights: RegionWeights = { ...(GROUP_REGION[muscleGroup] ?? {}) };
  for (const region of REGIONS) {
    const extra = secondary[region];
    if (extra !== undefined) weights[region] = Math.max(weights[region] ?? 0, extra);
  }
  return weights;
}

export interface WeightedSet {
  readonly at: Date;
  readonly weights: RegionWeights;
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Average hard sets a week per region for sets in `[from, to)`, to one decimal. Each set counts
 * by its region weights. `null` when no set falls in the window.
 */
export function weeklyRegionSets(
  sets: readonly WeightedSet[],
  from: Date,
  to: Date,
): Record<Region, number> | null {
  const inWindow = sets.filter((s) => s.at >= from && s.at < to);
  if (inWindow.length === 0) return null;
  const weeks = Math.max(1, (to.getTime() - from.getTime()) / WEEK_MS);
  const total: Record<Region, number> = { trunk: 0, arms: 0, legs: 0 };
  for (const set of inWindow) {
    for (const region of REGIONS) total[region] += set.weights[region] ?? 0;
  }
  return {
    trunk: Math.round((total.trunk / weeks) * 10) / 10,
    arms: Math.round((total.arms / weeks) * 10) / 10,
    legs: Math.round((total.legs / weeks) * 10) / 10,
  };
}

/** Share of a region's lean mass below which a change reads as no change (a working rule). */
export const LEAN_NOISE_SHARE = 0.02;

export interface LeanChange {
  readonly region: Region;
  readonly fromG: number;
  readonly toG: number;
  readonly changeG: number;
  /** Within about 2 % of the region's lean mass: reads as no change. */
  readonly noise: boolean;
}

/**
 * Regional lean change between two reports, from per-side values (`left_arm`, `trunk`…). Regions
 * missing on either report are left out.
 */
export function leanChanges(
  from: Readonly<Record<string, number | null | undefined>>,
  to: Readonly<Record<string, number | null | undefined>>,
): LeanChange[] {
  const parts: Record<Region, readonly string[]> = {
    trunk: ["trunk"],
    arms: ["left_arm", "right_arm"],
    legs: ["left_leg", "right_leg"],
  };
  const sum = (
    values: Readonly<Record<string, number | null | undefined>>,
    keys: readonly string[],
  ) => {
    let total = 0;
    for (const key of keys) {
      const value = values[key];
      if (typeof value !== "number") return null;
      total += value;
    }
    return total;
  };
  return REGIONS.flatMap((region) => {
    const a = sum(from, parts[region]);
    const b = sum(to, parts[region]);
    if (a === null || b === null) return [];
    const changeG = b - a;
    return [{ region, fromG: a, toG: b, changeG, noise: Math.abs(changeG) < a * LEAN_NOISE_SHARE }];
  });
}
