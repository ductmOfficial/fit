import { listExercises } from "@fit/db";
import { QueryClient, useQuery } from "@tanstack/react-query";

import { getDb } from "./client";

export const queryClient = new QueryClient({
  defaultOptions: {
    // Data lives on this device: it changes only when the app writes, and every write
    // invalidates. Reads and writes never wait for the network, since offline is normal here.
    queries: { staleTime: Infinity, retry: 2, refetchOnWindowFocus: false, networkMode: "always" },
    mutations: { networkMode: "always" },
  },
});

export function useExercises() {
  return useQuery({
    queryKey: ["exercises"],
    queryFn: async () => listExercises(await getDb()),
  });
}
