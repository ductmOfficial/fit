import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory } from "@tanstack/react-router";
import { render } from "@testing-library/react";
import { vi } from "vitest";

import { App } from "../app";
import { createAppRouter } from "../routes";

export const systemTheme = {
  dark: false,
  listeners: [] as ((event: { matches: boolean }) => void)[],
};

/** jsdom has no matchMedia; this one reports `systemTheme.dark` and records listeners. */
export function stubMatchMedia(): void {
  systemTheme.dark = false;
  systemTheme.listeners = [];
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches: systemTheme.dark,
      addEventListener: (_: string, listener: (event: { matches: boolean }) => void) => {
        systemTheme.listeners.push(listener);
      },
      removeEventListener: vi.fn(),
    })),
  );
}

/** Renders the whole app at `path` with its own query client. */
export async function renderAt(path: string) {
  const router = createAppRouter(createMemoryHistory({ initialEntries: [path] }));
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  render(<App router={router} queryClient={queryClient} />);
  await router.load();
  return router;
}
