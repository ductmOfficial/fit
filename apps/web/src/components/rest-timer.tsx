import type { WorkoutDetail } from "@fit/db";
import { useEffect, useRef, useState } from "react";

import { useT } from "../i18n/translate";
import { clock } from "../lib/duration";
import {
  OVERTIME_LIMIT_S,
  currentRest,
  readAdjustment,
  secondsLeft,
  writeAdjustment,
  type RestAdjustment,
} from "../lib/rest";
import { useNow } from "../lib/use-now";

/** Plays a short tone; browsers that block audio stay silent. */
function beep(): void {
  try {
    const context = new AudioContext();
    const oscillator = context.createOscillator();
    oscillator.frequency.value = 880;
    oscillator.connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.2);
    oscillator.addEventListener("ended", () => void context.close());
  } catch {
    // No audio: the vibration and the on-screen message still tell the user.
  }
}

/**
 * Counts down the rest after the latest completed set, pinned above the navigation. When it ends
 * the phone vibrates and beeps once, and the bar counts the time past zero for a few minutes.
 */
export function RestTimerBar({ detail }: { readonly detail: WorkoutDetail }) {
  const t = useT();
  const now = useNow(1000);
  const [adjustment, setAdjustment] = useState<RestAdjustment | null>(readAdjustment);
  const timer = currentRest(detail, adjustment);
  const left = timer ? secondsLeft(timer, now.getTime()) : 0;
  const over = timer !== null && left <= 0;
  const alertedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!timer || !over || alertedRef.current === timer.setId) return;
    alertedRef.current = timer.setId;
    // Only alert at the moment the rest ends, not when reopening an old one.
    if (left > -3) {
      if ("vibrate" in navigator) navigator.vibrate(300);
      beep();
    }
  }, [timer, over, left]);

  if (!timer || left < -OVERTIME_LIMIT_S) return null;

  const adjust = (patch: Partial<Omit<RestAdjustment, "setId">>) => {
    const base = adjustment?.setId === timer.setId ? adjustment : null;
    const next: RestAdjustment = {
      setId: timer.setId,
      extraS: patch.extraS ?? base?.extraS ?? 0,
      dismissed: patch.dismissed ?? false,
    };
    writeAdjustment(next);
    setAdjustment(next);
  };
  const extra = adjustment?.setId === timer.setId ? adjustment.extraS : 0;
  const button =
    "min-h-11 rounded-sen-md px-3 font-medium hover:bg-sen-surface-hover focus-visible:outline-2 focus-visible:outline-sen-focus-ring";

  return (
    <div
      role="region"
      aria-label={t("rest.label")}
      className={`sticky bottom-20 z-10 flex items-center gap-2 rounded-sen-lg border-2 p-2 shadow-md md:bottom-4 ${
        over
          ? "border-sen-accent bg-sen-accent text-sen-on-accent"
          : "border-sen-border-subtle bg-sen-bg"
      }`}
    >
      <div className="flex min-w-0 flex-1 flex-col pl-2">
        <span className="text-sen-sm">{over ? t("rest.over") : t("rest.label")}</span>
        <span role="timer" className="text-2xl font-bold tabular-nums">
          {over ? `+${clock(-left)}` : clock(left)}
        </span>
      </div>
      {!over && (
        <>
          <button
            type="button"
            className={button}
            aria-label={t("rest.less")}
            onClick={() => {
              adjust({ extraS: extra - 15 });
            }}
          >
            −15
          </button>
          <button
            type="button"
            className={button}
            aria-label={t("rest.more")}
            onClick={() => {
              adjust({ extraS: extra + 15 });
            }}
          >
            +15
          </button>
        </>
      )}
      <button
        type="button"
        className={button}
        onClick={() => {
          adjust({ dismissed: true });
        }}
      >
        {over ? t("rest.dismiss") : t("rest.skip")}
      </button>
      {/* Announced once, when the rest ends; the ticking timer itself is not read aloud. */}
      <span role="status" className="sr-only">
        {over ? t("rest.over") : ""}
      </span>
    </div>
  );
}
