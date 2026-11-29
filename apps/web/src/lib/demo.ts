/**
 * Demo mode: an in-memory database with sample data, for this tab only. Entered with `?demo` in
 * the address, it lasts across reloads of the tab and never touches the stored data.
 */
const DEMO_KEY = "fit:demo";

function read(): boolean {
  try {
    return sessionStorage.getItem(DEMO_KEY) === "1";
  } catch {
    return false;
  }
}

/** Turns demo mode on when the address asks for it; call once before the database opens. */
export function detectDemo(search = window.location.search): boolean {
  if (new URLSearchParams(search).has("demo")) {
    try {
      sessionStorage.setItem(DEMO_KEY, "1");
    } catch {
      // Without session storage the demo lasts until the next reload.
      demoWithoutStorage = true;
    }
  }
  return isDemo();
}

let demoWithoutStorage = false;

export function isDemo(): boolean {
  return demoWithoutStorage || read();
}

/** Leaves the demo and reloads into the real data. */
export function leaveDemo(
  navigate: (url: string) => void = (url) => {
    window.location.assign(url);
  },
): void {
  demoWithoutStorage = false;
  try {
    sessionStorage.removeItem(DEMO_KEY);
  } catch {
    // Nothing stored.
  }
  navigate("/");
}
