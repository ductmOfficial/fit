import "@testing-library/jest-dom/vitest";

import { cleanup, configure } from "@testing-library/react";
import { afterEach, vi } from "vitest";

// Component tests boot a PGlite database; on a busy machine the first render can take longer than
// Testing Library's default of one second.
configure({ asyncUtilTimeout: 5000 });

// jsdom does not implement scrolling; the router restores scroll positions on navigation.
vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);

afterEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
});
