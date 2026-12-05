import { HOME_REFERENCE } from "@fit/core";
import type { BloodPressure, BpLocation } from "@fit/db";
import { useId } from "react";

import { useT } from "../i18n/translate";

const WIDTH = 320;
const HEIGHT = 180;
const PAD = { top: 10, right: 12, bottom: 22, left: 34 };
const Y_MIN = 50;
const Y_MAX = 180;

/** One colour and one marker shape per place, so identity never rests on colour alone. */
const STYLE: Readonly<
  Record<BpLocation, { color: string; shape: "circle" | "square" | "diamond" | "triangle" }>
> = {
  home: { color: "var(--fit-chart-line)", shape: "circle" },
  station: { color: "#f47230", shape: "square" },
  clinic: { color: "#00b894", shape: "diamond" },
  other: { color: "#888780", shape: "triangle" },
};

function marker(shape: string, x: number, y: number, r: number, color: string, filled: boolean) {
  const common = {
    fill: filled ? color : "var(--sen-color-bg)",
    stroke: filled ? "var(--sen-color-bg)" : color,
    strokeWidth: 2,
  };
  if (shape === "square")
    return <rect x={x - r} y={y - r} width={r * 2} height={r * 2} {...common} />;
  if (shape === "diamond") {
    return (
      <polygon
        points={`${String(x)},${String(y - r - 1)} ${String(x + r + 1)},${String(y)} ${String(x)},${String(y + r + 1)} ${String(x - r - 1)},${String(y)}`}
        {...common}
      />
    );
  }
  if (shape === "triangle") {
    return (
      <polygon
        points={`${String(x)},${String(y - r - 1)} ${String(x + r + 1)},${String(y + r)} ${String(x - r - 1)},${String(y + r)}`}
        {...common}
      />
    );
  }
  return <circle cx={x} cy={y} r={r} {...common} />;
}

export interface BpChartProps {
  readonly readings: readonly BloodPressure[];
  readonly formatDate: (date: Date) => string;
}

/**
 * Systolic (filled) and diastolic (hollow) readings over time on one mmHg axis, coloured and
 * shaped by where they were taken, with the home reference lines. The same readings follow as a
 * table.
 */
export function BpChart({ readings, formatDate }: BpChartProps) {
  const t = useT();
  const tableId = useId();
  if (readings.length === 0) return null;
  const sorted = [...readings].sort((a, b) => a.measuredAt.getTime() - b.measuredAt.getTime());
  const first = sorted[0]?.measuredAt.getTime() ?? 0;
  const last = sorted.at(-1)?.measuredAt.getTime() ?? first;
  const plotW = WIDTH - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const x = (at: Date) =>
    PAD.left + (last === first ? plotW / 2 : ((at.getTime() - first) / (last - first)) * plotW);
  const y = (v: number) =>
    PAD.top + plotH - ((Math.min(Y_MAX, Math.max(Y_MIN, v)) - Y_MIN) / (Y_MAX - Y_MIN)) * plotH;
  const places = [...new Set(sorted.map((r) => r.location))];

  return (
    <figure className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-3 text-sen-sm text-sen-fg-muted">
        {places.map((place) => (
          <span key={place} className="flex items-center gap-1">
            <svg width="12" height="12" aria-hidden="true">
              {marker(STYLE[place].shape, 6, 6, 4, STYLE[place].color, true)}
            </svg>
            {t(`bp.location.${place}`)}
          </span>
        ))}
        <span>
          ● {t("bp.systolicShort")} · ○ {t("bp.diastolicShort")}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${String(WIDTH)} ${String(HEIGHT)}`}
        role="img"
        aria-label={t("bp.chart")}
        aria-describedby={tableId}
        className="w-full"
      >
        {[60, 90, 120, 150].map((v) => (
          <g key={v}>
            <line
              x1={PAD.left}
              x2={WIDTH - PAD.right}
              y1={y(v)}
              y2={y(v)}
              stroke="var(--sen-color-border-subtle)"
              strokeWidth={1}
            />
            <text
              x={PAD.left - 6}
              y={y(v)}
              textAnchor="end"
              dominantBaseline="middle"
              fontSize={10}
              fill="var(--sen-color-fg-muted)"
            >
              {v}
            </text>
          </g>
        ))}
        {[HOME_REFERENCE.systolic, HOME_REFERENCE.diastolic].map((v) => (
          <line
            key={v}
            x1={PAD.left}
            x2={WIDTH - PAD.right}
            y1={y(v)}
            y2={y(v)}
            stroke="var(--sen-color-border)"
            strokeWidth={1}
            strokeDasharray="4 3"
          />
        ))}
        <text x={PAD.left} y={HEIGHT - 6} fontSize={10} fill="var(--sen-color-fg-muted)">
          {formatDate(new Date(first))}
        </text>
        {last !== first && (
          <text
            x={WIDTH - PAD.right}
            y={HEIGHT - 6}
            textAnchor="end"
            fontSize={10}
            fill="var(--sen-color-fg-muted)"
          >
            {formatDate(new Date(last))}
          </text>
        )}
        {sorted.map((r) => (
          <g key={r.id}>
            <line
              x1={x(r.measuredAt)}
              x2={x(r.measuredAt)}
              y1={y(r.systolic)}
              y2={y(r.diastolic)}
              stroke={STYLE[r.location].color}
              strokeWidth={1}
              opacity={0.5}
            />
            {marker(
              STYLE[r.location].shape,
              x(r.measuredAt),
              y(r.systolic),
              4,
              STYLE[r.location].color,
              true,
            )}
            {marker(
              STYLE[r.location].shape,
              x(r.measuredAt),
              y(r.diastolic),
              4,
              STYLE[r.location].color,
              false,
            )}
          </g>
        ))}
      </svg>
      <details className="text-sen-sm">
        <summary className="cursor-pointer text-sen-fg-muted">{t("chart.showData")}</summary>
        <table id={tableId} className="mt-2 w-full text-left">
          <caption className="sr-only">{t("bp.chart")}</caption>
          <thead>
            <tr>
              <th scope="col" className="py-1 font-semibold">
                {t("chart.date")}
              </th>
              <th scope="col" className="py-1 font-semibold">
                {t("bp.location")}
              </th>
              <th scope="col" className="py-1 text-right font-semibold">
                mmHg
              </th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((r) => (
              <tr key={r.id} className="border-t border-sen-border-subtle">
                <td className="py-1">{formatDate(r.measuredAt)}</td>
                <td className="py-1">{t(`bp.location.${r.location}`)}</td>
                <td className="py-1 text-right tabular-nums">
                  {r.systolic}/{r.diastolic}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
