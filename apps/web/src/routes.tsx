import {
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  type RouterHistory,
} from "@tanstack/react-router";

import { Layout } from "./components/layout";
import { LibraryPage } from "./pages/library";
import { NotFoundPage } from "./pages/not-found";
import { TodayPage } from "./pages/today";

// Settings is opened rarely and carries the list-box code; it loads on demand.
const SettingsPage = lazyRouteComponent(() => import("./pages/settings"), "SettingsPage");

const rootRoute = createRootRoute({ component: Layout, notFoundComponent: NotFoundPage });

const routeTree = rootRoute.addChildren([
  createRoute({ getParentRoute: () => rootRoute, path: "/", component: TodayPage }),
  createRoute({ getParentRoute: () => rootRoute, path: "/library", component: LibraryPage }),
  createRoute({ getParentRoute: () => rootRoute, path: "/settings", component: SettingsPage }),
]);

/** The app router; tests pass a memory history. */
export function createAppRouter(history?: RouterHistory) {
  return createRouter({ routeTree, history, defaultPreload: "intent" });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
