import { describe, expect, it } from "vitest";

import { DEFAULT_INTERVALS, dueStatus, icsCalendar } from "./reminders.js";

describe("dueStatus", () => {
  const now = new Date(2026, 11, 5, 20, 0);

  it("counts calendar days until due, negative when overdue", () => {
    const status = dueStatus(
      {
        scan: new Date(2026, 10, 2, 8, 50),
        tape: new Date(2026, 10, 21, 7),
        bp: new Date(2026, 11, 2, 7),
      },
      DEFAULT_INTERVALS,
      now,
    );
    expect(status.map((s) => [s.measurement, s.daysLeft])).toEqual([
      ["scan", -19],
      ["tape", 0],
      ["bp", 0],
    ]);
  });

  it("has nothing due without a first measurement", () => {
    expect(
      dueStatus({}, DEFAULT_INTERVALS, now).every((s) => s.daysLeft === null && s.last === null),
    ).toBe(true);
    expect(dueStatus({ tape: new Date(2026, 11, 4) }, DEFAULT_INTERVALS, now)[1]?.daysLeft).toBe(
      13,
    );
  });
});

describe("icsCalendar", () => {
  it("writes repeating events with CRLF and escaped titles", () => {
    const ics = icsCalendar(
      [
        {
          uid: "tape@fit",
          title: "fit: tape, measure",
          start: new Date(Date.UTC(2026, 11, 6, 0, 30)),
          minutes: 10,
          everyDays: 14,
        },
      ],
      new Date(Date.UTC(2026, 11, 5, 12)),
    );
    expect(ics.split("\r\n")).toEqual([
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//fit//reminders//EN",
      "CALSCALE:GREGORIAN",
      "BEGIN:VEVENT",
      "UID:tape@fit",
      "DTSTAMP:20261205T120000Z",
      "DTSTART:20261206T003000Z",
      "DTEND:20261206T004000Z",
      "RRULE:FREQ=DAILY;INTERVAL=14",
      "SUMMARY:fit: tape\\, measure",
      "END:VEVENT",
      "END:VCALENDAR",
      "",
    ]);
  });

  it("escapes backslashes, semicolons and newlines", () => {
    const ics = icsCalendar(
      [{ uid: "x", title: "a\\b;c\nd", start: new Date(0), minutes: 5, everyDays: 3 }],
      new Date(0),
    );
    expect(ics).toContain("SUMMARY:a\\\\b\\;c\\nd");
  });
});
