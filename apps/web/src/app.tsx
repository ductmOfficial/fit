import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { getDb } from "./db/client";
import { invalidateData } from "./db/queries";
import { translate } from "./i18n/translate";
import { startSync } from "./lib/sync";
import { applyTheme, usePreferences } from "./lib/preferences";
import type { createAppRouter } from "./routes";

export interface AppProps {
  readonly router: ReturnType<typeof createAppRouter>;
  readonly queryClient: QueryClient;
}

const DARK_QUERY = "(prefers-color-scheme: dark)";

export function App({ router, queryClient }: AppProps) {
  const { theme, locale } = usePreferences();
  const [systemDark, setSystemDark] = useState(() => window.matchMedia(DARK_QUERY).matches);

  useEffect(() => {
    const media = window.matchMedia(DARK_QUERY);
    const onChange = (event: MediaQueryListEvent) => {
      setSystemDark(event.matches);
    };
    media.addEventListener("change", onChange);
    return () => {
      media.removeEventListener("change", onChange);
    };
  }, []);

  useEffect(() => {
    applyTheme(theme, systemDark);
  }, [theme, systemDark]);

  // Sync with other devices while the app is open (it does nothing until sync is turned on).
  useEffect(() => startSync(getDb, () => void invalidateData(queryClient)), [queryClient]);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = `${translate(locale, "app.name")} · ${translate(locale, "app.tagline")}`;
  }, [locale]);

  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}
