import {
  dueStatus,
  icsCalendar,
  type CalendarEvent,
  type DueStatus,
  type Measurement,
} from "@fit/core";
import { DEFAULT_SETTINGS } from "@fit/db";
import { Button } from "@ductmofficial/sen-ui";
import { Link } from "@tanstack/react-router";
import { CalendarClockIcon } from "lucide-react";

import { useLastMeasured, useSettings } from "../db/queries";
import { IconTile } from "./fitness";
import { CARD } from "./metrics";
import type { MessageKey } from "../i18n/messages";
import { useT } from "../i18n/translate";
import { fromLocalDay } from "../lib/day";
import { downloadFile } from "../lib/download";
import { formatDate } from "../lib/format";
import { usePreferences } from "../lib/preferences";
import { useNow } from "../lib/use-now";

const PAGES = { scan: "/body/scans", tape: "/body/tape", bp: "/body/bp" } as const;
const EVENT_TITLES: Readonly<Record<Measurement, MessageKey>> = {
  scan: "reminders.eventScan",
  tape: "reminders.eventTape",
  bp: "reminders.eventBp",
};
/** Reminders land at this local time, out of the way of a working day. */
const REMINDER_HOUR = 7;

function statusKey({ daysLeft }: DueStatus): [MessageKey, number] {
  if (daysLeft === null) return ["reminders.never", 0];
  if (daysLeft < -1) return ["reminders.overdue", -daysLeft];
  if (daysLeft === -1) return ["reminders.overdueOne", 1];
  if (daysLeft === 0) return ["reminders.dueToday", 0];
  if (daysLeft === 1) return ["reminders.dueTomorrow", 1];
  return ["reminders.dueIn", daysLeft];
}

/** The first reminder: on the due day, or tomorrow when it is already due or never taken. */
function firstReminder(status: DueStatus, now: Date): Date {
  const offset = status.daysLeft !== null && status.daysLeft > 0 ? status.daysLeft : 1;
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, REMINDER_HOUR);
}

/** When each scheduled measurement is due, with a calendar file to keep the rhythm. */
export function RemindersCard() {
  const t = useT();
  const { locale } = usePreferences();
  const now = useNow(60_000);
  const last = useLastMeasured();
  const intervals = (useSettings().data ?? DEFAULT_SETTINGS).reminderDays;
  if (!last.data) return null;

  const statuses = dueStatus(
    {
      scan: last.data.scan,
      tape: last.data.tape === null ? null : fromLocalDay(last.data.tape),
      bp: last.data.bp,
    },
    intervals,
    now,
  );

  const download = () => {
    const events: CalendarEvent[] = statuses.map((status) => ({
      uid: `fit-${status.measurement}-reminder`,
      title: t(EVENT_TITLES[status.measurement]),
      start: firstReminder(status, now),
      minutes: 15,
      everyDays: intervals[status.measurement],
    }));
    downloadFile("fit-reminders.ics", icsCalendar(events, now), "text/calendar");
  };

  return (
    <section aria-labelledby="reminders-title" className={`flex flex-col gap-3 p-4 md:p-5 ${CARD}`}>
      <div className="flex min-h-11 items-center gap-2.5">
        <IconTile icon={CalendarClockIcon} tone="lime" />
        <h2 id="reminders-title" className="text-base font-semibold">
          {t("reminders.title")}
        </h2>
      </div>
      <ul className="flex flex-col gap-2">
        {statuses.map((status) => {
          const [key, days] = statusKey(status);
          const late = status.daysLeft === null || status.daysLeft <= 0;
          return (
            <li key={status.measurement} className="flex flex-wrap items-baseline gap-x-3">
              <Link
                to={PAGES[status.measurement]}
                className="flex-1 text-sen-accent-text underline-offset-4 hover:underline"
              >
                {t(`reminders.${status.measurement}`)}
              </Link>
              <span className={late ? "font-semibold" : "text-sen-fg-muted"}>
                {t(key, { days })}
              </span>
              {status.last && (
                <span className="w-full text-sen-sm text-sen-fg-muted">
                  {t("reminders.last", { date: formatDate(status.last, locale) })}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <div className="flex flex-col gap-1">
        <Button variant="secondary" className="self-start" onClick={download}>
          {t("reminders.calendar")}
        </Button>
        <p className="text-sen-sm text-sen-fg-muted">{t("reminders.calendarHint")}</p>
      </div>
    </section>
  );
}
