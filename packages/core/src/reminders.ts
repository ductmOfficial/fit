/** Things to measure on a schedule. */
export const MEASUREMENTS = ["scan", "tape", "bp"] as const;
export type Measurement = (typeof MEASUREMENTS)[number];

/** How often, in days. Twice a week reads as every 3.5 days, rounded to 3. */
export const DEFAULT_INTERVALS: Readonly<Record<Measurement, number>> = {
  scan: 14,
  tape: 14,
  bp: 3,
};

export interface DueStatus {
  readonly measurement: Measurement;
  readonly last: Date | null;
  /** Whole days until due; negative when overdue, 0 when due today. `null` without a last time. */
  readonly daysLeft: number | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/** When each measurement is due, counted in calendar days of the device's time zone. */
export function dueStatus(
  last: Readonly<Partial<Record<Measurement, Date | null>>>,
  intervals: Readonly<Record<Measurement, number>>,
  now: Date,
): DueStatus[] {
  return MEASUREMENTS.map((measurement) => {
    const at = last[measurement] ?? null;
    if (!at) return { measurement, last: null, daysLeft: null };
    const due = startOfDay(at) + intervals[measurement] * DAY_MS;
    return { measurement, last: at, daysLeft: Math.round((due - startOfDay(now)) / DAY_MS) };
  });
}

export interface CalendarEvent {
  readonly uid: string;
  readonly title: string;
  readonly start: Date;
  readonly minutes: number;
  readonly everyDays: number;
}

function stamp(date: Date): string {
  return date
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
}

/** Text values in iCalendar escape backslashes, semicolons, commas and newlines. */
function escapeText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\n/g, "\\n");
}

/**
 * An iCalendar file of repeating events (RFC 5545), with CRLF line ends. Titles must stay
 * neutral: calendars sync to other services, so no measurements or personal data go in them.
 */
export function icsCalendar(events: readonly CalendarEvent[], now: Date): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//fit//reminders//EN",
    "CALSCALE:GREGORIAN",
  ];
  for (const event of events) {
    const end = new Date(event.start.getTime() + event.minutes * 60_000);
    lines.push(
      "BEGIN:VEVENT",
      `UID:${event.uid}`,
      `DTSTAMP:${stamp(now)}`,
      `DTSTART:${stamp(event.start)}`,
      `DTEND:${stamp(end)}`,
      `RRULE:FREQ=DAILY;INTERVAL=${String(event.everyDays)}`,
      `SUMMARY:${escapeText(event.title)}`,
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return `${lines.join("\r\n")}\r\n`;
}
