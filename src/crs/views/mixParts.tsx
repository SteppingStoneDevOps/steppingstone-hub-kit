/*
 * Small presentational pieces the overview, school list and insights views share: the status-mix bar,
 * the "52 · 31 · 17%" line and the "↑ 14 points" change. Server-safe (no state).
 */
import { cn } from "../../cn";
import { tintText } from "../../Badge";
import { statusFill } from "../ui";

export interface MixPart {
  status: string;
  pct: number;
}

/** "52 · 31 · 17%" in status order. */
export function mixLine(parts: MixPart[]): string {
  if (!parts.length) return "—";
  return `${parts.map((p) => p.pct).join(" · ")}%`;
}

/** "On Track 52%, At Risk 31%, High Priority 17%": the bar's accessible name. */
export function mixLabel(parts: MixPart[]): string {
  return parts.map((p) => `${p.status} ${p.pct}%`).join(", ");
}

/** One stacked bar of the status mix. Its name carries the numbers, so colour is never the only cue. */
export function MixBar({ parts, className }: { parts: MixPart[]; className?: string }) {
  return (
    <div
      role="img"
      aria-label={parts.length ? mixLabel(parts) : "No students placed yet"}
      className={cn("flex h-2 overflow-hidden rounded-full bg-chip", className)}
    >
      {parts.map((p) =>
        p.pct > 0 ? <span key={p.status} className={cn("block h-full", statusFill(p.status))} style={{ width: `${p.pct}%` }} /> : null,
      )}
    </div>
  );
}

/** A single-value bar (0–100). `faded` draws the earlier value in a comparison. */
export function ValueBar({
  pct,
  fillClass,
  faded,
  className,
}: {
  pct: number;
  fillClass: string;
  faded?: boolean;
  className?: string;
}) {
  const w = Math.max(0, Math.min(100, pct));
  return (
    <span aria-hidden className={cn("block h-2 overflow-hidden rounded-full bg-chip", className)}>
      <span className={cn("block h-full rounded-full", fillClass, faded && "opacity-40")} style={{ width: `${w}%` }} />
    </span>
  );
}

/**
 * "↑ 14 points" / "↓ 6 points" / "No change". `goodWhenUp` colours it (On Track up is good, High
 * Priority up is not); the arrow and the words carry the meaning on their own.
 */
export function PointsChange({
  delta,
  goodWhenUp = true,
  short,
  className,
}: {
  delta: number | null;
  goodWhenUp?: boolean;
  /** "↑ 14" without the word "points" (tables); the screen-reader text still says it. */
  short?: boolean;
  className?: string;
}) {
  if (delta == null) return <span className={cn("text-faint", className)}>—</span>;
  if (delta === 0) return <span className={cn("text-muted", className)}>No change</span>;
  const up = delta > 0;
  const n = Math.abs(delta);
  const good = up === goodWhenUp;
  const words = `${up ? "up" : "down"} ${n} ${n === 1 ? "point" : "points"}`;
  return (
    <span className={cn("font-semibold", good ? tintText.green : "text-muted", className)}>
      <span aria-hidden>
        {up ? "↑" : "↓"} {n}
        {short ? "" : ` ${n === 1 ? "point" : "points"}`}
      </span>
      <span className="sr-only">{words}</span>
    </span>
  );
}

/** The three status swatches with their names (the legend under a mix bar). */
export function MixLegend({ statuses, className }: { statuses: string[]; className?: string }) {
  return (
    <ul className={cn("flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted", className)}>
      {statuses.map((s) => (
        <li key={s} className="inline-flex items-center gap-1.5">
          <span aria-hidden className={cn("inline-block size-2.5 rounded-sm", statusFill(s))} />
          {s}
        </li>
      ))}
    </ul>
  );
}
