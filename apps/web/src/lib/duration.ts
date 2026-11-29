import type { MessageKey } from "../i18n/messages";
import type { Vars } from "../i18n/translate";

/** Rest choices offered in templates, in seconds. */
export const REST_CHOICES = [0, 30, 45, 60, 90, 120, 150, 180, 240, 300] as const;

/** A message key and variables describing a whole number of seconds, for `t`. */
export function describeSeconds(total: number): [MessageKey, Vars?] {
  if (total <= 0) return ["duration.none"];
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  if (minutes === 0) return ["duration.seconds", { seconds }];
  if (seconds === 0) return ["duration.minutes", { minutes }];
  return ["duration.minutesSeconds", { minutes, seconds }];
}

/** `m:ss`, for a countdown. Negative values count up past zero with a minus sign. */
export function clock(totalSeconds: number): string {
  const sign = totalSeconds < 0 ? "−" : "";
  const abs = Math.abs(Math.trunc(totalSeconds));
  return `${sign}${String(Math.floor(abs / 60))}:${String(abs % 60).padStart(2, "0")}`;
}
