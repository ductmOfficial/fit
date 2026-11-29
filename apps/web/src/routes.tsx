import {
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  type RouterHistory,
} from "@tanstack/react-router";

import { Layout } from "./components/layout";
import { NotFoundPage } from "./pages/not-found";
import { TodayPage } from "./pages/today";

// Only Today loads with the app; the other pages, and the dialog and list-box code they carry,
// load on demand.
const LibraryPage = lazyRouteComponent(() => import("./pages/library"), "LibraryPage");
const WorkoutPage = lazyRouteComponent(() => import("./pages/workout"), "WorkoutPage");
const HistoryPage = lazyRouteComponent(() => import("./pages/history"), "HistoryPage");
const WorkoutDetailPage = lazyRouteComponent(
  () => import("./pages/workout-detail"),
  "WorkoutDetailPage",
);
const ExerciseProgressPage = lazyRouteComponent(
  () => import("./pages/exercise-progress"),
  "ExerciseProgressPage",
);
const BodyPage = lazyRouteComponent(() => import("./pages/body"), "BodyPage");
const SettingsPage = lazyRouteComponent(() => import("./pages/settings"), "SettingsPage");
// The template editor is used away from the gym; loading it on demand also keeps its param types
// from depending on the route tree that includes it.
const NewTemplatePage = lazyRouteComponent(
  () => import("./pages/template-editor"),
  "NewTemplatePage",
);
const EditTemplatePage = lazyRouteComponent(
  () => import("./pages/template-editor"),
  "EditTemplatePage",
);

const rootRoute = createRootRoute({ component: Layout, notFoundComponent: NotFoundPage });

// Each route is its own constant: a route written inline in `addChildren([...])` loses its types,
// and every route id then reads as `any`.
const todayRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: TodayPage,
});
const libraryRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/library",
  component: LibraryPage,
});
const exerciseRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/library/$exerciseId",
  component: ExerciseProgressPage,
});
const workoutRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/workout",
  component: WorkoutPage,
});
const historyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/history",
  component: HistoryPage,
});
const workoutDetailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/history/$workoutId",
  component: WorkoutDetailPage,
});
const bodyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/body",
  component: BodyPage,
});
const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/settings",
  component: SettingsPage,
});
const newTemplateRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/templates/new",
  component: NewTemplatePage,
});
const templateRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/templates/$templateId",
  component: EditTemplatePage,
});

const routeTree = rootRoute.addChildren([
  todayRoute,
  libraryRoute,
  exerciseRoute,
  workoutRoute,
  historyRoute,
  workoutDetailRoute,
  bodyRoute,
  settingsRoute,
  newTemplateRoute,
  templateRoute,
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
