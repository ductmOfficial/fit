import type { LucideIcon } from "lucide-react";
import { useId, type ReactNode } from "react";

import type { Locale } from "../lib/preferences";

import { CARD, type Tone } from "./metrics";

/** The one primary action of a page, lime on any background. */
export const LIME_CTA =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[10px] bg-sen-accent px-[1.125rem] font-bold text-sen-on-accent no-underline hover:bg-sen-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fit-lime)]";
/** A secondary action beside the primary one, on the page background. */
export const QUIET_LINK =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[10px] border border-sen-border px-3.5 text-sen-sm font-medium text-sen-fg no-underline hover:bg-[var(--fit-row-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fit-lime)]";
/** A quiet button on the dark hero. */
export const HERO_GHOST =
  "inline-flex min-h-11 items-center gap-1.5 rounded-[10px] border border-zinc-700 px-3.5 text-sen-sm font-medium no-underline hover:bg-white/8 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fit-lime)]";
/** A link back up the trail on the dark hero. */
export const HERO_BACK =
  "-ml-1 inline-flex min-h-11 items-center gap-1 text-sen-sm text-[var(--fit-lime)] no-underline hover:underline";
/** Four figures in the hero, two a row on a phone; they keep clear of the drawing when wide. */
export const HERO_STATS =
  "grid grid-cols-2 gap-x-4 gap-y-5 @xl:grid-cols-4 @xl:gap-6 @5xl:max-w-[calc(100%-18rem)]";
/** Three figures in the hero. */
export const HERO_STATS_3 =
  "grid grid-cols-2 gap-4 @md:grid-cols-3 @2xl:gap-8 @5xl:max-w-[calc(100%-18rem)]";

/** Icon tiles carry meaning: fat orange, muscle and lean blue, heart red, water sky, goals lime. */
export type TileTone = "neutral" | "fat" | "muscle" | "heart" | "water" | "lime";

const TILE_SIZE = { sm: "size-7 rounded-lg", md: "size-8 rounded-[10px]" } as const;
// Written out in full so Tailwind finds every class.
const TILE_COLOURS: Readonly<Record<TileTone, string>> = {
  neutral: "bg-[var(--fit-tile-neutral-bg)] text-[var(--fit-tile-neutral-fg)]",
  fat: "bg-[var(--fit-tile-fat-bg)] text-[var(--fit-tile-fat-fg)]",
  muscle: "bg-[var(--fit-tile-muscle-bg)] text-[var(--fit-tile-muscle-fg)]",
  heart: "bg-[var(--fit-tile-heart-bg)] text-[var(--fit-tile-heart-fg)]",
  water: "bg-[var(--fit-tile-water-bg)] text-[var(--fit-tile-water-fg)]",
  lime: "bg-[var(--fit-tile-lime-bg)] text-[var(--fit-tile-lime-fg)]",
};

export function IconTile({
  icon: Icon,
  tone = "neutral",
  size = "md",
  onDark = false,
}: {
  readonly icon: LucideIcon;
  readonly tone?: TileTone;
  readonly size?: keyof typeof TILE_SIZE;
  readonly onDark?: boolean;
}) {
  const colours = onDark
    ? "bg-[color-mix(in_srgb,var(--fit-lime)_14%,transparent)] text-[var(--fit-lime)]"
    : TILE_COLOURS[tone];
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center ${TILE_SIZE[size]} ${colours}`}
    >
      <Icon className={size === "sm" ? "size-4" : "size-[1.125rem]"} />
    </span>
  );
}

/**
 * Barbell plates and a rising progress line, drawn here rather than a photo: light, offline and
 * free of licences. It fades out to the left so the hero's text always reads. Decorative only.
 */
export function HeroArt() {
  const id = useId();
  const points: readonly (readonly [number, number])[] = [
    [40, 182],
    [120, 168],
    [190, 150],
    [260, 138],
    [330, 112],
    [400, 96],
    [470, 70],
    [540, 46],
  ];
  const line = points.map(([x, y]) => `${String(x)},${String(y)}`).join(" ");
  const area = `M40,220 L${points.map(([x, y]) => `${String(x)},${String(y)}`).join(" L")} L540,220 Z`;
  return (
    <svg
      viewBox="0 0 560 220"
      aria-hidden="true"
      className="pointer-events-none absolute top-0 right-0 h-auto w-[26rem] max-w-[75%] opacity-60 md:top-auto md:bottom-0 @xl:opacity-35 @5xl:opacity-100"
    >
      <defs>
        <linearGradient id={`${id}fade`} x1="0" x2="1">
          <stop offset="0" stopColor="var(--fit-hero)" stopOpacity="1" />
          <stop offset="0.35" stopColor="var(--fit-hero)" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`${id}area`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--fit-lime)" stopOpacity="0.22" />
          <stop offset="1" stopColor="var(--fit-lime)" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[30, 68, 106, 144, 182].map((y) => (
        <line key={y} x1="0" x2="560" y1={y} y2={y} stroke="var(--fit-hero-line)" />
      ))}
      <g transform="translate(300 0)" strokeWidth="2">
        <rect x="0" y="104" width="300" height="10" rx="5" fill="#3f3f46" />
        <rect
          x="18"
          y="34"
          width="34"
          height="150"
          rx="8"
          fill="#27272a"
          stroke="var(--fit-lime)"
          strokeOpacity="0.55"
        />
        <rect
          x="58"
          y="52"
          width="26"
          height="114"
          rx="7"
          fill="#27272a"
          stroke="var(--fit-lime)"
          strokeOpacity="0.35"
        />
        <rect x="90" y="70" width="18" height="78" rx="6" fill="#27272a" stroke="#52525b" />
        <rect x="112" y="96" width="14" height="26" rx="3" fill="#52525b" />
      </g>
      <path d={area} fill={`url(#${id}area)`} />
      <polyline
        points={line}
        fill="none"
        stroke="var(--fit-lime)"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {points
        .filter((_, i) => i % 2 === 1)
        .map(([x, y]) => (
          <circle
            key={x}
            cx={x}
            cy={y}
            r="4"
            fill="var(--fit-hero)"
            stroke="var(--fit-lime)"
            strokeWidth="2"
          />
        ))}
      <rect width="560" height="220" fill={`url(#${id}fade)`} />
    </svg>
  );
}

/** The dark band at the top of a page; it stays dark in both themes. */
export function Hero({
  labelledBy,
  children,
}: {
  readonly labelledBy: string;
  readonly children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={labelledBy}
      className="@container relative overflow-hidden rounded-[20px] border border-[var(--fit-hero-line)] bg-[var(--fit-hero)] p-5 text-white md:p-8"
    >
      <HeroArt />
      <div className="relative flex flex-col gap-5">{children}</div>
    </section>
  );
}

/** Small capitals above a hero title. */
export function Eyebrow({ children }: { readonly children: ReactNode }) {
  return (
    <p className="text-xs font-bold tracking-[0.08em] text-[var(--fit-lime)] uppercase">
      {children}
    </p>
  );
}

const HERO_TONE: Readonly<Record<Tone, string>> = {
  good: "text-[var(--fit-hero-good)]",
  bad: "text-[var(--fit-hero-bad)]",
  neutral: "text-[var(--fit-hero-muted)]",
};

/** A figure inside the hero, inside a `<dl>`. */
export function HeroStat({
  icon,
  label,
  value,
  change,
  tone = "neutral",
}: {
  readonly icon: LucideIcon;
  readonly label: string;
  readonly value: string;
  readonly change?: string;
  readonly tone?: Tone;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <dt className="flex items-center gap-2 text-sen-sm text-[var(--fit-hero-muted)]">
        <IconTile icon={icon} size="sm" onDark />
        {label}
      </dt>
      <dd className="font-display text-[2.125rem] leading-none font-bold whitespace-nowrap tabular-nums @3xl:text-[2.5rem] @5xl:text-5xl">
        {value}
      </dd>
      {change && <dd className={`text-xs tabular-nums ${HERO_TONE[tone]}`}>{change}</dd>}
    </div>
  );
}

/** A measuring condition on the dark hero: device, place, fasting, caffeine. */
export function ConditionChip({
  icon: Icon,
  children,
}: {
  readonly icon: LucideIcon;
  readonly children: ReactNode;
}) {
  return (
    <li className="inline-flex min-h-[1.875rem] items-center gap-1.5 rounded-sen-full bg-white/8 px-2.5 text-xs text-zinc-200">
      <Icon aria-hidden="true" className="size-3.5" />
      {children}
    </li>
  );
}

/** Lean gain per region; `null` when there is nothing to compare with. */
export type RegionGains = Readonly<
  Record<"left_arm" | "right_arm" | "trunk" | "left_leg" | "right_leg", number | null>
>;

/**
 * A body seen from the front, so the person's right side is on the viewer's left. Each region is
 * shaded deeper the more lean mass it gained; with nothing to compare, all share one shade.
 */
export function BodyFigure({
  gains,
  label,
}: {
  readonly gains: RegionGains;
  readonly label: string;
}) {
  const values = Object.values(gains).filter((g): g is number => g !== null);
  const top = Math.max(0, ...values);
  const opacity = (g: number | null) =>
    g === null || top === 0 ? 0.55 : 0.25 + (0.75 * Math.max(0, g)) / top;
  return (
    <svg viewBox="0 0 200 320" role="img" aria-label={label} className="h-auto w-28 md:w-40">
      <circle cx="100" cy="30" r="20" fill="var(--fit-line)" />
      <rect x="88" y="48" width="24" height="12" rx="4" fill="var(--fit-line)" />
      <path
        d="M66 64 Q100 54 134 64 L138 160 Q100 176 62 160 Z"
        fill="var(--fit-lean)"
        fillOpacity={opacity(gains.trunk)}
      />
      <rect
        x="34"
        y="66"
        width="24"
        height="112"
        rx="12"
        transform="rotate(8 46 66)"
        fill="var(--fit-lean)"
        fillOpacity={opacity(gains.right_arm)}
      />
      <rect
        x="142"
        y="66"
        width="24"
        height="112"
        rx="12"
        transform="rotate(-8 154 66)"
        fill="var(--fit-lean)"
        fillOpacity={opacity(gains.left_arm)}
      />
      <rect
        x="66"
        y="168"
        width="31"
        height="142"
        rx="14"
        fill="var(--fit-lean)"
        fillOpacity={opacity(gains.right_leg)}
      />
      <rect
        x="103"
        y="168"
        width="31"
        height="142"
        rx="14"
        fill="var(--fit-lean)"
        fillOpacity={opacity(gains.left_leg)}
      />
    </svg>
  );
}

/** One measure across reports: a line with a dot per report and the dates under it. */
export function TrendChart({
  values,
  dates,
  label,
}: {
  readonly values: readonly number[];
  readonly dates: readonly string[];
  readonly label: string;
}) {
  const min = Math.min(...values);
  const span = Math.max(...values) - min || 1;
  const step = values.length > 1 ? 188 / (values.length - 1) : 0;
  const points = values.map((v, i) => [6 + i * step, 6 + (1 - (v - min) / span) * 44] as const);
  const line = points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last) return null;
  const area = `M${first[0].toFixed(1)},56 L${line.replaceAll(" ", " L")} L${last[0].toFixed(1)},56 Z`;
  return (
    <div className="flex flex-col gap-1">
      <svg
        viewBox="0 0 200 56"
        preserveAspectRatio="none"
        role="img"
        aria-label={label}
        className="h-14 w-full"
      >
        <path d={area} fill="var(--fit-lime)" fillOpacity="0.18" />
        <polyline
          points={line}
          fill="none"
          stroke="var(--fit-trend)"
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <div aria-hidden="true" className="flex justify-between text-[0.6875rem] text-sen-fg-muted">
        <span>{dates[0]}</span>
        <span>{dates.at(-1)}</span>
      </div>
    </div>
  );
}

/** The title of a working page: lighter than a hero, so the work stays in front. */
export function PageTitle({
  id,
  eyebrow,
  title,
  action,
}: {
  readonly id?: string;
  readonly eyebrow?: string;
  readonly title: string;
  readonly action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="flex min-w-0 flex-col gap-1.5">
        {eyebrow && (
          <p className="text-xs font-bold tracking-[0.08em] text-sen-accent-text uppercase">
            {eyebrow}
          </p>
        )}
        <h1 id={id} className="font-display text-[2rem] leading-none font-bold md:text-[2.5rem]">
          {title}
        </h1>
      </div>
      {action}
    </div>
  );
}

/** A card with an icon tile and a title, labelled by its title. */
export function Card({
  id,
  icon,
  tone = "neutral",
  title,
  action,
  className = "",
  children,
}: {
  readonly id: string;
  readonly icon: LucideIcon;
  readonly tone?: TileTone;
  readonly title: string;
  readonly action?: ReactNode;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className={`flex min-w-0 flex-col gap-3 p-4 md:p-5 ${CARD} ${className}`}
    >
      <div className="flex min-h-11 flex-wrap items-center gap-2.5">
        <IconTile icon={icon} tone={tone} />
        <h2 id={id} className="flex-1 text-base font-semibold">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** A day of the month over its short month name, beside a dated row. */
export function DateTile({ date, locale }: { readonly date: Date; readonly locale: Locale }) {
  const day = new Intl.DateTimeFormat(locale, { day: "numeric" }).format(date);
  const month = new Intl.DateTimeFormat(locale, { month: "short" }).format(date);
  return (
    <span
      aria-hidden="true"
      className="inline-flex h-12 min-w-11 shrink-0 flex-col items-center justify-center rounded-[10px] bg-sen-surface px-1.5"
    >
      <span className="font-display text-[1.375rem] leading-none font-bold">{day}</span>
      <span className="text-[0.625rem] whitespace-nowrap text-sen-fg-muted uppercase">{month}</span>
    </span>
  );
}
