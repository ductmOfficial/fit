import { Link } from "@tanstack/react-router";

import type { MessageKey } from "../i18n/messages";
import { useT } from "../i18n/translate";

const SECTIONS: readonly {
  to: "/body" | "/body/scans" | "/body/bp" | "/body/tape" | "/body/regions";
  label: MessageKey;
}[] = [
  { to: "/body", label: "bodyNav.weight" },
  { to: "/body/scans", label: "bodyNav.scans" },
  { to: "/body/bp", label: "bodyNav.bp" },
  { to: "/body/tape", label: "bodyNav.tape" },
  { to: "/body/regions", label: "bodyNav.regions" },
];

/** Links between the sections of the Body page. */
export function BodyNav() {
  const t = useT();
  return (
    <nav aria-label={t("bodyNav.label")} className="-mx-1 overflow-x-auto">
      <ul className="flex gap-1">
        {SECTIONS.map(({ to, label }) => (
          <li key={to}>
            <Link
              to={to}
              activeOptions={{ exact: to === "/body" }}
              className="inline-flex min-h-11 items-center rounded-sen-full px-4 text-sen-sm whitespace-nowrap text-sen-fg-muted no-underline hover:bg-sen-surface-hover hover:text-sen-fg data-[status=active]:bg-[var(--fit-nav-active-bg)] data-[status=active]:font-semibold data-[status=active]:text-[var(--fit-nav-active-fg)]"
            >
              {t(label)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
