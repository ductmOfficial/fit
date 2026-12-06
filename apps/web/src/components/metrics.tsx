import type { RangeStatus } from "@fit/core";
import { Link } from "@tanstack/react-router";
import { AlertTriangleIcon, CheckIcon, ChevronRightIcon } from "lucide-react";
import type { ReactNode } from "react";

/** A share between 0 and 1 as a CSS percentage. */
function percent(share: number): string {
  return `${String(share * 100)}%`;
}

/** Pages the metrics blocks link to. */
export type MetricsLink = "/body" | "/body/scans" | "/body/bp" | "/body/tape" | "/body/regions";

/** A titled block of the metrics page, with a link to the page behind it. */
/** A card on the page: a step above the page, hairline border, no shadow. */
/** A card one step above the page. */
export const CARD = "rounded-2xl border border-[var(--fit-line)] bg-[var(--fit-card)]";

export function MetricsCard({
  id,
  title,
  link,
  className = "",
  children,
}: {
  readonly id: string;
  readonly title: string;
  readonly link?: { readonly to: MetricsLink; readonly label: string };
  /** Grid placement on the metrics page. */
  readonly className?: string;
  readonly children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className={`flex min-w-0 flex-col gap-3 p-4 md:p-5 ${CARD} ${className}`}
    >
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h2 id={id} className="text-base font-semibold">
          {title}
        </h2>
        {link && (
          <Link
            to={link.to}
            className="inline-flex min-h-11 shrink-0 items-center gap-1 text-sen-sm text-sen-accent-text underline-offset-4 hover:underline"
          >
            {link.label}
            <ChevronRightIcon aria-hidden="true" className="size-4" />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

/** A small trend line over a faint area; decoration only, the numbers sit beside it. */
export function Sparkline({ values }: { readonly values: readonly number[] }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const points = values.map((v, i) => [
    2 + (i * 96) / (values.length - 1),
    4 + (1 - (v - min) / span) * 30,
  ]);
  const line = points.map((p) => p.join(",")).join(" ");
  const first = points[0] ?? [0, 0];
  const last = points.at(-1) ?? [0, 0];
  const area = `M${String(first[0])},40 L${line.replaceAll(" ", " L")} L${String(last[0])},40 Z`;
  return (
    <svg
      viewBox="0 0 100 40"
      className="h-10 w-full xl:h-12"
      aria-hidden="true"
      preserveAspectRatio="none"
    >
      <path d={area} fill="var(--fit-chart-line)" fillOpacity={0.1} />
      <polyline
        points={line}
        fill="none"
        stroke="var(--fit-chart-line)"
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export type Tone = "good" | "bad" | "neutral";

const TONE_CLASS: Readonly<Record<Tone, string>> = {
  good: "text-[var(--fit-good)]",
  bad: "text-[var(--fit-warn)]",
  neutral: "text-sen-fg-muted",
};

/** One headline number: label, value, change and a trend line. */
export function KpiTile({
  label,
  value,
  change,
  tone,
  trend,
}: {
  readonly label: string;
  readonly value: string;
  readonly change: string | null;
  readonly tone: Tone;
  readonly trend: readonly number[];
}) {
  return (
    <div className={`flex min-w-0 flex-col gap-0.5 px-4 py-3 md:px-5 md:py-4 ${CARD}`}>
      <dt className="text-sen-sm text-sen-fg-muted">{label}</dt>
      <dd className="font-display text-[2rem] leading-none font-bold tabular-nums @4xl:text-[2.5rem]">
        {value}
      </dd>
      {change && <dd className={`text-sen-sm ${TONE_CLASS[tone]}`}>{change}</dd>}
      <dd className="mt-2">
        <Sparkline values={trend} />
      </dd>
    </div>
  );
}

export interface CompositionRow {
  readonly label: string;
  readonly leanG: number;
  readonly fatG: number;
  /** Bare numbers drawn inside the bars; the legend names them. */
  readonly leanText: string;
  readonly fatText: string;
  /** The whole row in words, for screen readers. */
  readonly srText: string;
  readonly totalText: string;
}

/** Each report's weight as one bar split into lean and fat, on a shared scale. */
export function CompositionBars({
  rows,
  legend,
}: {
  readonly rows: readonly CompositionRow[];
  readonly legend: { readonly lean: string; readonly fat: string };
}) {
  const max = Math.max(...rows.map((r) => r.leanG + r.fatG));
  return (
    <>
      <p aria-hidden="true" className="flex gap-4 text-sen-sm text-sen-fg-muted">
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sen-sm bg-[var(--fit-lean)]" />
          {legend.lean}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sen-sm bg-[var(--fit-fat)]" />
          {legend.fat}
        </span>
      </p>
      <ul className="flex flex-col gap-2">
        {rows.map((r) => (
          <li
            key={r.label}
            className="grid grid-cols-[3rem_minmax(0,1fr)_4.5rem] items-center gap-2 text-sen-sm"
          >
            <span className="text-sen-fg-muted">{r.label}</span>
            <span className="sr-only">{r.srText}</span>
            <span aria-hidden="true" className="flex h-7 gap-0.5 tabular-nums">
              <span
                className="flex items-center overflow-hidden rounded-l-sen-md bg-[var(--fit-lean)] pl-2 whitespace-nowrap text-white"
                style={{ width: percent(r.leanG / max) }}
              >
                {r.leanText}
              </span>
              <span
                className="flex items-center justify-center overflow-hidden rounded-r-sen-md bg-[var(--fit-fat)] whitespace-nowrap text-white"
                style={{ width: percent(r.fatG / max) }}
              >
                {r.fatText}
              </span>
            </span>
            <span className="text-right tabular-nums">{r.totalText}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

export interface RangeRow {
  readonly key: string;
  readonly label: string;
  readonly value: number;
  readonly previous: number | null;
  readonly low?: number;
  readonly high?: number;
  readonly min: number;
  readonly max: number;
  readonly status: RangeStatus;
  readonly valueText: string;
  readonly statusText: string;
}

/** Where each value sits on the device's normal range, with the earlier report as a grey dot. */
export function RangeTracks({ rows }: { readonly rows: readonly RangeRow[] }) {
  return (
    // Sized by the card, not the screen: three columns only when the card is wide.
    <ul className="@container flex flex-col gap-3">
      {rows.map((r) => {
        const at = (v: number) => percent((v - r.min) / (r.max - r.min));
        const low = r.low ?? r.min;
        const high = r.high ?? r.max;
        const ok = r.status === "normal";
        return (
          <li
            key={r.key}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-sen-sm @lg:grid-cols-[9rem_minmax(0,1fr)_10.5rem]"
          >
            <span>{r.label}</span>
            <span className="relative order-last col-span-2 h-2.5 rounded-sen-full bg-sen-surface @lg:order-none @lg:col-span-1">
              <span
                className="absolute inset-y-0 rounded-sen-full bg-[var(--fit-band)]"
                style={{ left: at(low), width: `calc(${at(high)} - ${at(low)})` }}
              />
              {r.previous !== null && (
                <span
                  className="absolute top-0 size-2.5 -translate-x-1/2 rounded-sen-full bg-sen-fg-muted"
                  style={{ left: at(r.previous) }}
                />
              )}
              <span
                className={`absolute -top-1 size-4.5 -translate-x-1/2 rounded-sen-full border-2 border-[var(--fit-card)] ${ok ? "bg-[var(--fit-good)]" : "bg-[var(--fit-warn)]"}`}
                style={{ left: at(r.value) }}
              />
            </span>
            <span className="flex items-center justify-end gap-1 tabular-nums">
              {ok ? (
                <CheckIcon aria-hidden="true" className="size-4 text-[var(--fit-good)]" />
              ) : (
                <AlertTriangleIcon aria-hidden="true" className="size-4 text-[var(--fit-warn)]" />
              )}
              {r.valueText} · {r.statusText}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export interface DeltaRow {
  readonly key: string;
  readonly label: string;
  readonly change: number;
  readonly changeText: string;
}

/** Changes either side of zero: gains to the right, losses to the left. */
export function DeltaBars({ rows }: { readonly rows: readonly DeltaRow[] }) {
  const max = Math.max(...rows.map((r) => Math.abs(r.change))) || 1;
  return (
    <ul className="flex flex-col gap-2">
      {rows.map((r) => {
        const width = percent(Math.abs(r.change) / max / 2);
        const gain = r.change >= 0;
        return (
          <li
            key={r.key}
            className="grid grid-cols-[5.5rem_minmax(0,1fr)_3.5rem] items-center gap-2 text-sen-sm"
          >
            <span>{r.label}</span>
            <span className="relative h-4">
              <span className="absolute inset-y-[-2px] left-1/2 w-px bg-sen-border" />
              <span
                className={`absolute top-0.5 h-3 ${gain ? "left-1/2 rounded-r-sen-md bg-[var(--fit-lean)]" : "right-1/2 rounded-l-sen-md bg-[var(--fit-loss)]"}`}
                style={{ width }}
              />
            </span>
            <span className="text-right tabular-nums">{r.changeText}</span>
          </li>
        );
      })}
    </ul>
  );
}

export interface BpPoint {
  readonly id: string;
  readonly systolic: number;
  readonly diastolic: number;
  readonly home: boolean;
}

const W = 320;
const H = 190;
const PAD = { left: 34, right: 8, top: 20, bottom: 26 };

function axis(values: readonly number[], floor: number, ceiling: number) {
  const lo = Math.min(floor, Math.floor((Math.min(...values) - 5) / 10) * 10);
  const hi = Math.max(ceiling, Math.ceil((Math.max(...values) + 5) / 10) * 10);
  const ticks: number[] = [];
  for (let v = lo; v <= hi; v += 10) ticks.push(v);
  return { lo, hi, ticks };
}

/**
 * Systolic against diastolic, one mark per reading: circles at home, squares elsewhere, with the
 * home reference as dashed lines. The marks differ in shape as well as colour.
 */
export function BpScatter({
  points,
  reference,
  label,
  axisLabels,
}: {
  readonly points: readonly BpPoint[];
  readonly reference: { readonly systolic: number; readonly diastolic: number };
  readonly label: string;
  readonly axisLabels: { readonly x: string; readonly y: string };
}) {
  const xs = axis(points.map((p) => p.systolic).concat(reference.systolic), 100, 150);
  const ys = axis(points.map((p) => p.diastolic).concat(reference.diastolic), 60, 100);
  const x = (v: number) => PAD.left + ((v - xs.lo) / (xs.hi - xs.lo)) * (W - PAD.left - PAD.right);
  const y = (v: number) =>
    PAD.top + (1 - (v - ys.lo) / (ys.hi - ys.lo)) * (H - PAD.top - PAD.bottom);
  return (
    <svg viewBox={`0 0 ${String(W)} ${String(H)}`} className="w-full" role="img" aria-label={label}>
      {xs.ticks.map((v) => (
        <g key={`x${String(v)}`}>
          <line
            x1={x(v)}
            x2={x(v)}
            y1={PAD.top}
            y2={H - PAD.bottom}
            stroke="var(--sen-color-border-subtle)"
          />
          <text
            x={x(v)}
            y={H - PAD.bottom + 13}
            fontSize={10}
            textAnchor="middle"
            fill="var(--sen-color-fg-muted)"
          >
            {v}
          </text>
        </g>
      ))}
      {ys.ticks.map((v) => (
        <g key={`y${String(v)}`}>
          <line
            x1={PAD.left}
            x2={W - PAD.right}
            y1={y(v)}
            y2={y(v)}
            stroke="var(--sen-color-border-subtle)"
          />
          <text
            x={PAD.left - 5}
            y={y(v) + 3}
            fontSize={10}
            textAnchor="end"
            fill="var(--sen-color-fg-muted)"
          >
            {v}
          </text>
        </g>
      ))}
      <text
        x={W - PAD.right}
        y={H - 2}
        fontSize={10}
        textAnchor="end"
        fill="var(--sen-color-fg-muted)"
      >
        {axisLabels.x}
      </text>
      <text x={PAD.left} y={11} fontSize={10} fill="var(--sen-color-fg-muted)">
        {axisLabels.y}
      </text>
      <line
        x1={x(reference.systolic)}
        x2={x(reference.systolic)}
        y1={PAD.top}
        y2={H - PAD.bottom}
        stroke="var(--sen-color-fg-muted)"
        strokeDasharray="4 3"
      />
      <line
        x1={PAD.left}
        x2={W - PAD.right}
        y1={y(reference.diastolic)}
        y2={y(reference.diastolic)}
        stroke="var(--sen-color-fg-muted)"
        strokeDasharray="4 3"
      />
      {points.map((p) =>
        p.home ? (
          <circle
            key={p.id}
            cx={x(p.systolic)}
            cy={y(p.diastolic)}
            r={5.5}
            fill="var(--fit-chart-line)"
            stroke="var(--sen-color-bg)"
            strokeWidth={2}
          />
        ) : (
          <rect
            key={p.id}
            x={x(p.systolic) - 5.5}
            y={y(p.diastolic) - 5.5}
            width={11}
            height={11}
            fill="var(--fit-fat)"
            stroke="var(--sen-color-bg)"
            strokeWidth={2}
          />
        ),
      )}
    </svg>
  );
}

export interface GoalRow {
  readonly key: string;
  readonly label: string;
  readonly share: number;
  readonly doneText: string;
  readonly reached: boolean;
}

/** Progress bars, each with how far it has come in words. */
export function GoalBars({ rows }: { readonly rows: readonly GoalRow[] }) {
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((r) => (
        <li key={r.key} className="flex flex-col gap-1 text-sen-sm">
          <span className="flex flex-wrap justify-between gap-x-3">
            <span>{r.label}</span>
            <span
              className={`flex items-center gap-1 tabular-nums ${r.reached ? "text-[var(--fit-good)]" : "text-sen-fg-muted"}`}
            >
              {r.reached && <CheckIcon aria-hidden="true" className="size-4" />}
              {r.doneText}
            </span>
          </span>
          <span
            role="progressbar"
            aria-label={r.label}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(r.share * 100)}
            aria-valuetext={r.doneText}
            className="h-2 overflow-hidden rounded-sen-full bg-sen-surface"
          >
            <span
              className={`block h-full rounded-sen-full ${r.reached ? "bg-[var(--fit-good)]" : "bg-[var(--fit-chart-line)]"}`}
              style={{ width: percent(r.share) }}
            />
          </span>
        </li>
      ))}
    </ul>
  );
}
