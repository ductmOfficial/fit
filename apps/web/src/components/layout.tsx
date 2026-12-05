import { Link, Outlet, useLocation } from "@tanstack/react-router";
import {
  ActivityIcon,
  DumbbellIcon,
  HistoryIcon,
  LibraryIcon,
  SettingsIcon,
  type LucideIcon,
} from "lucide-react";

import { useT } from "../i18n/translate";
import { isDemo, leaveDemo } from "../lib/demo";
import { useUpdateReady } from "../lib/update";
import type { MessageKey } from "../i18n/messages";

const NAV: readonly {
  to: "/" | "/today" | "/library" | "/history" | "/settings";
  label: MessageKey;
  icon: LucideIcon;
}[] = [
  { to: "/", label: "nav.metrics", icon: ActivityIcon },
  { to: "/today", label: "nav.today", icon: DumbbellIcon },
  { to: "/history", label: "nav.history", icon: HistoryIcon },
  { to: "/library", label: "nav.library", icon: LibraryIcon },
  { to: "/settings", label: "nav.settings", icon: SettingsIcon },
];

/** The metrics tab stays marked on the body pages it links to. */
function isMetricsPath(pathname: string): boolean {
  return pathname === "/" || pathname.startsWith("/body");
}

/**
 * App frame. On a phone the navigation sits at the bottom, within reach of the thumb; from the
 * medium breakpoint it moves into the header.
 */
export function Layout() {
  const t = useT();
  const reload = useUpdateReady();
  const { pathname } = useLocation();
  return (
    <div className="mx-auto flex min-h-dvh max-w-3xl flex-col">
      <a
        href="#main"
        className="sr-only rounded-sen-md bg-sen-accent px-4 py-2 text-sen-on-accent focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-20"
      >
        {t("skip.toContent")}
      </a>
      <header className="flex items-center justify-between gap-4 px-4 py-3">
        <Link to="/" className="flex items-baseline gap-2 no-underline">
          <span className="text-2xl font-bold tracking-tight">{t("app.name")}</span>
          <span className="text-sen-sm text-sen-fg-muted">{t("app.tagline")}</span>
        </Link>
      </header>
      {isDemo() && (
        <div
          role="region"
          aria-label={t("demo.label")}
          className="mx-4 mb-2 flex flex-wrap items-center justify-between gap-2 rounded-sen-md border-2 border-sen-accent px-3 py-2"
        >
          <span className="text-sen-sm">{t("demo.banner")}</span>
          <button
            type="button"
            onClick={() => {
              leaveDemo();
            }}
            className="min-h-11 rounded-sen-md px-3 font-semibold text-sen-accent-text hover:bg-sen-surface-hover focus-visible:outline-2 focus-visible:outline-sen-focus-ring"
          >
            {t("demo.leave")}
          </button>
        </div>
      )}
      {reload && (
        <div
          role="status"
          className="mx-4 mb-2 flex items-center justify-between gap-3 rounded-sen-md bg-sen-surface px-3 py-2"
        >
          <span>{t("update.ready")}</span>
          <button
            type="button"
            onClick={reload}
            className="min-h-11 rounded-sen-md px-3 font-semibold text-sen-accent-text hover:bg-sen-surface-hover focus-visible:outline-2 focus-visible:outline-sen-focus-ring"
          >
            {t("update.reload")}
          </button>
        </div>
      )}
      <main id="main" tabIndex={-1} className="flex-1 px-4 pb-28 focus:outline-none md:pb-8">
        <Outlet />
      </main>
      <nav
        aria-label={t("nav.label")}
        className="fixed inset-x-0 bottom-0 z-10 border-t border-sen-border-subtle bg-sen-bg pb-[env(safe-area-inset-bottom)] md:static md:order-first md:border-t-0 md:border-b"
      >
        <ul className="mx-auto grid max-w-3xl grid-cols-5">
          {NAV.map(({ to, label, icon: Icon }) => (
            <li key={to}>
              <Link
                to={to}
                activeOptions={{ exact: to === "/" }}
                aria-current={
                  (to === "/" ? isMetricsPath(pathname) : pathname.startsWith(to))
                    ? "page"
                    : undefined
                }
                className="flex min-h-14 flex-col items-center justify-center gap-1 text-sen-sm text-sen-fg-muted no-underline hover:bg-sen-surface-hover aria-[current=page]:font-semibold aria-[current=page]:text-sen-accent-text md:flex-row md:gap-2"
              >
                <Icon aria-hidden="true" className="size-5" />
                {t(label)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
