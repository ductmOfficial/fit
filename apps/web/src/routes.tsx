import {
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  type RouterHistory,
} from "@tanstack/react-router";

import { Layout } from "./components/layout";
import { NotFoundPage } from "./pages/not-found";
import { MetricsPage } from "./pages/metrics";

// Only the metrics page loads with the app; the other pages, and the dialog and list-box code
// they carry, load on demand.
const TodayPage = lazyRouteComponent(() => import("./pages/today"), "TodayPage");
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
const ScansPage = lazyRouteComponent(() => import("./pages/scans"), "ScansPage");
const NewScanPage = lazyRouteComponent(() => import("./pages/scan-form"), "NewScanPage");
const EditScanPage = lazyRouteComponent(() => import("./pages/scan-form"), "EditScanPage");
const ScanDetailPage = lazyRouteComponent(() => import("./pages/scan-detail"), "ScanDetailPage");
const BloodPressurePage = lazyRouteComponent(
  () => import("./pages/blood-pressure"),
  "BloodPressurePage",
);
const TapePage = lazyRouteComponent(() => import("./pages/tape"), "TapePage");
const RegionsPage = lazyRouteComponent(() => import("./pages/regions"), "RegionsPage");
const SettingsPage = lazyRouteComponent(() => import("./pages/settings"), "SettingsPage");
const ReviewPage = lazyRouteComponent(() => import("./pages/review"), "ReviewPage");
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
const metricsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: MetricsPage,
});
const todayRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/today",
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
const scansRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/body/scans",
  component: ScansPage,
});
const newScanRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/body/scans/new",
  component: NewScanPage,
});
const scanRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/body/scans/$scanId",
  component: ScanDetailPage,
});
const editScanRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/body/scans/$scanId/edit",
  component: EditScanPage,
});
const bloodPressureRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/body/bp",
  component: BloodPressurePage,
});
const tapeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/body/tape",
  component: TapePage,
});
const regionsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/body/regions",
  component: RegionsPage,
});
const reviewRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/review",
  component: ReviewPage,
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
  metricsRoute,
  todayRoute,
  libraryRoute,
  exerciseRoute,
  workoutRoute,
  historyRoute,
  workoutDetailRoute,
  bodyRoute,
  scansRoute,
  newScanRoute,
  scanRoute,
  editScanRoute,
  bloodPressureRoute,
  tapeRoute,
  regionsRoute,
  settingsRoute,
  reviewRoute,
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
