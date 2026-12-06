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

/** Pages laid out as a dashboard use the full width; forms and the rest keep a readable column. */
/** Overview pages use the width; forms and the training pages keep a readable column. */
function isWidePath(pathname: string): boolean {
  if (pathname === "/" || /^\/body(?:\/(?:bp|tape|regions))?$/.test(pathname)) return true;
  const report = /^\/body\/scans(?:\/([^/]+))?$/.exec(pathname);
  return report !== null && report[1] !== "new";
}

function Logo({ className = "" }: { readonly className?: string }) {
  const t = useT();
  return (
    <Link to="/" className={`flex items-center gap-2.5 text-sen-fg no-underline ${className}`}>
      <span
        aria-hidden="true"
        className="inline-flex size-9 items-center justify-center rounded-[10px] bg-[var(--fit-hero)] text-[var(--fit-lime)]"
      >
        <DumbbellIcon className="size-5" />
      </span>
      <span className="flex flex-col">
        <span className="font-display text-[1.625rem] leading-none font-bold">{t("app.name")}</span>
        <span className="text-xs text-sen-fg-muted">{t("app.tagline")}</span>
      </span>
    </Link>
  );
}

/**
 * App frame. On a phone the navigation sits at the bottom, within reach of the thumb; from the
 * medium breakpoint it moves into the header, and from the extra-large one into a sidebar.
 */
export function Layout() {
  const t = useT();
  const reload = useUpdateReady();
  const { pathname } = useLocation();
  return (
    <div className="flex min-h-dvh flex-col xl:flex-row">
      <a
        href="#main"
        className="sr-only rounded-sen-md bg-sen-accent px-4 py-2 text-sen-on-accent focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-20"
      >
        {t("skip.toContent")}
      </a>
      <div className="mx-auto flex w-full max-w-3xl min-w-0 flex-1 flex-col md:max-w-5xl xl:max-w-[96rem] xl:px-4 xl:pt-6">
        {/* From xl the logo sits at the top of the sidebar instead. */}
        <header className="flex items-center justify-between gap-4 px-4 py-3 xl:hidden">
          <Logo />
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
          <div className={isWidePath(pathname) ? undefined : "mx-auto max-w-4xl"}>
            <Outlet />
          </div>
        </main>
      </div>
      <nav
        aria-label={t("nav.label")}
        className="fixed inset-x-0 bottom-0 z-10 border-t border-sen-border-subtle bg-sen-bg pb-[env(safe-area-inset-bottom)] md:static md:order-first md:border-t-0 md:border-b xl:sticky xl:top-0 xl:flex xl:h-dvh xl:w-60 xl:shrink-0 xl:flex-col xl:gap-6 xl:border-r xl:border-b-0 xl:border-[var(--fit-line)] xl:bg-[var(--fit-card)] xl:px-3 xl:py-5"
      >
        <Logo className="hidden px-3 xl:flex" />
        <ul className="mx-auto grid max-w-5xl grid-cols-5 xl:mx-0 xl:flex xl:max-w-none xl:flex-1 xl:flex-col xl:gap-1">
          {NAV.map(({ to, label, icon: Icon }) => (
            <li key={to} className={to === "/settings" ? "xl:mt-auto" : undefined}>
              <Link
                to={to}
                activeOptions={{ exact: to === "/" }}
                aria-current={
                  (to === "/" ? isMetricsPath(pathname) : pathname.startsWith(to))
                    ? "page"
                    : undefined
                }
                className="group flex min-h-14 flex-col items-center justify-center gap-1 text-sen-sm text-sen-fg-muted no-underline hover:bg-sen-surface-hover hover:text-sen-fg aria-[current=page]:font-semibold aria-[current=page]:text-[var(--fit-nav-active-fg)] md:flex-row md:gap-2 xl:min-h-11 xl:justify-start xl:gap-3 xl:rounded-sen-md xl:px-3 xl:text-[0.9375rem] xl:aria-[current=page]:bg-[var(--fit-nav-active-bg)]"
              >
                {/* On a phone the current tab's icon sits in a pill, as in most fitness apps. */}
                <span className="inline-flex rounded-sen-full px-3.5 py-0.5 group-aria-[current=page]:bg-[var(--fit-nav-active-bg)] md:p-0 md:group-aria-[current=page]:bg-transparent">
                  <Icon aria-hidden="true" className="size-5" />
                </span>
                {t(label)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
