import {
  exerciseSessions,
  getActiveWorkout,
  getExercise,
  getScan,
  getSettings,
  lastMeasured,
  getTemplate,
  getWorkout,
  listBodyWeights,
  listExercises,
  listFinishedWorkouts,
  listReadings,
  listScans,
  listTapeDays,
  listWorkoutSummaries,
  regionSets,
  listTemplates,
  type Db,
} from "@fit/db";
import { QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { syncSoon } from "../lib/sync";
import { getDb } from "./client";

export const queryClient = new QueryClient({
  defaultOptions: {
    // Data lives on this device: it changes only when the app writes, and every write
    // invalidates. Reads and writes never wait for the network, since offline is normal here.
    queries: { staleTime: Infinity, retry: 2, refetchOnWindowFocus: false, networkMode: "always" },
    mutations: { networkMode: "always" },
  },
});

/** Every query reads local data under this key, so one invalidation refreshes them all. */
export const DATA_KEY = "data";

const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("fit");

channel?.addEventListener("message", (event: MessageEvent<unknown>) => {
  if (event.data === "invalidate") void queryClient.invalidateQueries({ queryKey: [DATA_KEY] });
});

/** Refreshes every query here and in other open tabs after a write. */
export async function invalidateData(client: QueryClient = queryClient): Promise<void> {
  channel?.postMessage("invalidate");
  await client.invalidateQueries({ queryKey: [DATA_KEY] });
}

/** After a local write: refresh, and push the change to other devices soon. */
async function afterWrite(client: QueryClient): Promise<void> {
  syncSoon();
  await invalidateData(client);
}

export function useExercises(includeArchived = false) {
  return useQuery({
    queryKey: [DATA_KEY, "exercises", { includeArchived }],
    queryFn: async () => listExercises(await getDb(), { includeArchived }),
  });
}

export function useTemplates() {
  return useQuery({
    queryKey: [DATA_KEY, "templates"],
    queryFn: async () => listTemplates(await getDb()),
  });
}

export function useTemplate(id: string) {
  return useQuery({
    queryKey: [DATA_KEY, "template", id],
    // `null` rather than `undefined`: React Query does not accept undefined results.
    queryFn: async () => (await getTemplate(await getDb(), id)) ?? null,
  });
}

export function useExerciseProgress(exerciseId: string) {
  return useQuery({
    queryKey: [DATA_KEY, "exercise-progress", exerciseId],
    queryFn: async () => {
      const db = await getDb();
      const exercise = await getExercise(db, exerciseId);
      if (!exercise) return null;
      return { exercise, sessions: await exerciseSessions(db, exerciseId) };
    },
  });
}

export function useWorkoutSummaries() {
  return useQuery({
    queryKey: [DATA_KEY, "workouts"],
    queryFn: async () => listWorkoutSummaries(await getDb()),
  });
}

/** Finished workouts with every done set, oldest first, for the review summary. */
export function useFinishedWorkouts() {
  return useQuery({
    queryKey: [DATA_KEY, "finished-workouts"],
    queryFn: async () => listFinishedWorkouts(await getDb()),
  });
}

export function useWorkout(id: string) {
  return useQuery({
    queryKey: [DATA_KEY, "workout", id],
    queryFn: async () => (await getWorkout(await getDb(), id)) ?? null,
  });
}

export function useBodyWeights() {
  return useQuery({
    queryKey: [DATA_KEY, "body-weights"],
    queryFn: async () => listBodyWeights(await getDb()),
  });
}

export function useScans() {
  return useQuery({
    queryKey: [DATA_KEY, "scans"],
    queryFn: async () => listScans(await getDb()),
  });
}

export function useScan(id: string) {
  return useQuery({
    queryKey: [DATA_KEY, "scan", id],
    queryFn: async () => (await getScan(await getDb(), id)) ?? null,
  });
}

export function useReadings() {
  return useQuery({
    queryKey: [DATA_KEY, "blood-pressure"],
    queryFn: async () => listReadings(await getDb()),
  });
}

export function useTapeDays() {
  return useQuery({
    queryKey: [DATA_KEY, "tape"],
    queryFn: async () => listTapeDays(await getDb()),
  });
}

export function useRegionSets() {
  return useQuery({
    queryKey: [DATA_KEY, "region-sets"],
    queryFn: async () => regionSets(await getDb()),
  });
}

export function useLastMeasured() {
  return useQuery({
    queryKey: [DATA_KEY, "last-measured"],
    queryFn: async () => lastMeasured(await getDb()),
  });
}

export function useSettings() {
  return useQuery({
    queryKey: [DATA_KEY, "settings"],
    queryFn: async () => getSettings(await getDb()),
  });
}

/** The workout in progress with its exercises and sets, or `null`. */
export function useActiveWorkout() {
  return useQuery({
    queryKey: [DATA_KEY, "active-workout"],
    queryFn: async () => {
      const db = await getDb();
      const active = await getActiveWorkout(db);
      return active ? ((await getWorkout(db, active.id)) ?? null) : null;
    },
  });
}

/**
 * A mutation that runs against the database and refreshes all data when it succeeds. Mutations
 * that share a `scope` run one after another, so quick taps that read and then write a set never
 * overwrite each other.
 */
export function useDbMutation<TInput, TResult = void>(
  run: (db: Db, input: TInput) => Promise<TResult>,
  scope?: string,
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: TInput) => run(await getDb(), input),
    onSuccess: () => afterWrite(client),
    ...(scope && { scope: { id: scope } }),
  });
}
