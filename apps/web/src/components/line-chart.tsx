import { useId, useState, type KeyboardEvent, type PointerEvent } from "react";

import { useT } from "../i18n/translate";

export interface ChartPoint {
  readonly date: Date;
  readonly value: number;
}

export interface LineChartProps {
  /** Names the chart for screen readers; the visible heading sits outside. */
  readonly label: string;
  readonly points: readonly ChartPoint[];
  readonly formatValue: (value: number) => string;
  readonly formatDate: (date: Date) => string;
  readonly valueHeading: string;
}

const WIDTH = 320;
const HEIGHT = 160;
const PAD = { top: 12, right: 12, bottom: 22, left: 44 };

/**
 * A single-series line chart in plain SVG: a 2px line, 8px markers with a surface ring, three
 * recessive grid lines, a crosshair and tooltip on hover or arrow keys, and the same numbers as
 * a table below. One series needs no legend; the heading outside names it.
 */
export function LineChart({
  label,
  points,
  formatValue,
  formatDate,
  valueHeading,
}: LineChartProps) {
  const t = useT();
  const tableId = useId();
  const [active, setActive] = useState<number | null>(null);
  if (points.length === 0) return null;

  const values = points.map((p) => p.value);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const span = high - low || Math.max(1, Math.abs(high) * 0.1);
  const yMin = low - span * 0.1;
  const yMax = high + span * 0.1;
  const plotW = WIDTH - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const x = (i: number) =>
    PAD.left + (points.length === 1 ? plotW / 2 : (i / (points.length - 1)) * plotW);
  const y = (v: number) => PAD.top + plotH - ((v - yMin) / (yMax - yMin)) * plotH;
  const path = points
    .map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`)
    .join("");
  // A flat series gets one grid line; otherwise three, dropping any whose label would repeat.
  const candidates =
    high === low
      ? [low]
      : [yMin + (yMax - yMin) * 0.1, (yMin + yMax) / 2, yMax - (yMax - yMin) * 0.1];
  const grid = candidates.filter(
    (g, i) => i === 0 || formatValue(g) !== formatValue(candidates[i - 1] ?? g),
  );
  const first = points[0];
  const last = points.at(-1);
  const current = active === null ? undefined : points[active];

  const nearest = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const px = ((event.clientX - box.left) / box.width) * WIDTH;
    let best = 0;
    for (let i = 1; i < points.length; i++) {
      if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i;
    }
    setActive(best);
  };
  const onKey = (event: KeyboardEvent<SVGSVGElement>) => {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    setActive((i) => Math.min(points.length - 1, Math.max(0, (i ?? points.length - 1) + step)));
  };

  return (
    <figure className="flex flex-col gap-2">
      <div className="relative">
        <svg
          viewBox={`0 0 ${String(WIDTH)} ${String(HEIGHT)}`}
          role="img"
          aria-label={
            first && last
              ? t("chart.summary", {
                  label,
                  from: formatDate(first.date),
                  to: formatDate(last.date),
                  latest: formatValue(last.value),
                })
              : label
          }
          aria-describedby={tableId}
          tabIndex={0}
          className="w-full touch-none rounded-sen-md focus-visible:outline-2 focus-visible:outline-sen-focus-ring"
          onPointerMove={nearest}
          onPointerDown={nearest}
          onPointerLeave={() => {
            setActive(null);
          }}
          onKeyDown={onKey}
          onBlur={() => {
            setActive(null);
          }}
        >
          {grid.map((g) => (
            <g key={g}>
              <line
                x1={PAD.left}
                x2={WIDTH - PAD.right}
                y1={y(g)}
                y2={y(g)}
                stroke="var(--sen-color-border-subtle)"
                strokeWidth={1}
              />
              <text
                x={PAD.left - 6}
                y={y(g)}
                textAnchor="end"
                dominantBaseline="middle"
                fontSize={10}
                fill="var(--sen-color-fg-muted)"
              >
                {formatValue(g)}
              </text>
            </g>
          ))}
          {first && (
            <text
              x={points.length === 1 ? x(0) : PAD.left}
              y={HEIGHT - 6}
              textAnchor={points.length === 1 ? "middle" : "start"}
              fontSize={10}
              fill="var(--sen-color-fg-muted)"
            >
              {formatDate(first.date)}
            </text>
          )}
          {last && points.length > 1 && (
            <text
              x={WIDTH - PAD.right}
              y={HEIGHT - 6}
              textAnchor="end"
              fontSize={10}
              fill="var(--sen-color-fg-muted)"
            >
              {formatDate(last.date)}
            </text>
          )}
          {active !== null && (
            <line
              x1={x(active)}
              x2={x(active)}
              y1={PAD.top}
              y2={PAD.top + plotH}
              stroke="var(--sen-color-border)"
              strokeWidth={1}
              strokeDasharray="3 3"
            />
          )}
          <path
            d={path}
            fill="none"
            stroke="var(--fit-chart-line)"
            strokeWidth={2}
            strokeLinejoin="round"
          />
          {points.map((p, i) => (
            <circle
              key={p.date.toISOString() + String(i)}
              cx={x(i)}
              cy={y(p.value)}
              r={i === active ? 5 : 4}
              fill="var(--fit-chart-line)"
              stroke="var(--sen-color-bg)"
              strokeWidth={2}
            />
          ))}
        </svg>
        {current && active !== null && (
          <div
            role="status"
            className="pointer-events-none absolute top-0 rounded-sen-sm border border-sen-border-subtle bg-sen-bg px-2 py-1 text-sen-sm shadow-sm"
            style={{
              left: `${String((x(active) / WIDTH) * 100)}%`,
              transform: `translateX(${active > points.length / 2 ? "-100%" : "0"})`,
            }}
          >
            <span className="text-sen-fg-muted">{formatDate(current.date)}</span>{" "}
            <span className="font-semibold">{formatValue(current.value)}</span>
          </div>
        )}
      </div>
      <details className="text-sen-sm">
        <summary className="cursor-pointer text-sen-fg-muted">{t("chart.showData")}</summary>
        <table id={tableId} className="mt-2 w-full text-left">
          <caption className="sr-only">{label}</caption>
          <thead>
            <tr>
              <th scope="col" className="py-1 font-semibold">
                {t("chart.date")}
              </th>
              <th scope="col" className="py-1 text-right font-semibold">
                {valueHeading}
              </th>
            </tr>
          </thead>
          <tbody>
            {points.map((p, i) => (
              <tr
                key={p.date.toISOString() + String(i)}
                className="border-t border-sen-border-subtle"
              >
                <td className="py-1">{formatDate(p.date)}</td>
                <td className="py-1 text-right tabular-nums">{formatValue(p.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
