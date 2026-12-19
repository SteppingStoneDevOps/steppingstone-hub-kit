/*
 * Pure helpers that turn CRS rows into what the screens show. No I/O, safe on server and client.
 */
import type { CrsGroupCountRow, CrsMovementRow, CrsStatusRow } from "./types";

export const YEAR_UNKNOWN_LABEL = "Year unknown";

/** Status order when the API hasn't been read (the reference package's order). */
export const DEFAULT_STATUSES: CrsStatusRow[] = [
  { status: "On Track", sort_order: 1 },
  { status: "At Risk", sort_order: 2 },
  { status: "High Priority", sort_order: 3 },
];

/**
 * The start of the current CRS school year. CRS starts a school's year on its Fall term start and
 * falls back to 15 August when no Fall term is entered (crs_config.academic_year_fallback_start).
 * School calendars aren't served to the hubs yet, so this is the fallback date.
 */
export function schoolYearStart(today: Date = new Date()): Date {
  const y = today.getUTCFullYear();
  const thisYear = Date.UTC(y, 7, 15);
  return new Date(today.getTime() >= thisYear ? thisYear : Date.UTC(y - 1, 7, 15));
}

export function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function daysAgo(n: number, today: Date = new Date()): Date {
  const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  d.setUTCDate(d.getUTCDate() - n);
  return d;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * "14 Dec 2026" (or "14 Dec" with short). UTC, so server and client agree. Month names are fixed here
 * (not Intl) because en-GB writes September as "Sept".
 */
export function formatDate(iso: string | null | undefined, opts: { short?: boolean } = {}): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const base = `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
  return opts.short ? base : `${base} ${d.getUTCFullYear()}`;
}

/** "2 Oct, 09:05" (UTC). */
export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}, ${hh}:${mm}`;
}

export function pct(n: number, total: number): number {
  return total > 0 ? Math.round((n / total) * 100) : 0;
}

export function studentName(r: { first_name: string | null; last_name: string | null }): string {
  const n = [r.first_name, r.last_name].filter(Boolean).join(" ").trim();
  return n || "Name not synced yet";
}

export function initials(r: { first_name: string | null; last_name: string | null }): string {
  const a = (r.first_name ?? "").trim()[0] ?? "";
  const b = (r.last_name ?? "").trim()[0] ?? "";
  return (a + b).toUpperCase() || "?";
}

export function yearLabel(programYear: number | null, yearUnknown: boolean): string {
  return yearUnknown || programYear == null ? YEAR_UNKNOWN_LABEL : `Year ${programYear}`;
}

export function statusOrder(statuses: CrsStatusRow[]): Map<string, number> {
  return new Map((statuses.length ? statuses : DEFAULT_STATUSES).map((s) => [s.status, s.sort_order]));
}

export interface StatusSlice {
  status: string;
  count: number;
  pct: number;
  groups: { id: string; name: string; count: number; sortOrder: number }[];
}

export interface StatusMix {
  /** Students with a status (year known). Percentages are of this. */
  scored: number;
  /** Students CRS can't place in a year yet: no status. */
  yearUnknown: number;
  slices: StatusSlice[];
}

/** Status mix (and groups within each status) from group counts. */
export function statusMix(counts: CrsGroupCountRow[], statuses: CrsStatusRow[]): StatusMix {
  const order = statusOrder(statuses);
  const bySlice = new Map<string, StatusSlice>();
  for (const s of statuses.length ? statuses : DEFAULT_STATUSES) {
    bySlice.set(s.status, { status: s.status, count: 0, pct: 0, groups: [] });
  }
  let yearUnknown = 0;
  for (const c of counts) {
    const n = Number(c.student_count) || 0;
    if (!c.status) {
      yearUnknown += n;
      continue;
    }
    let slice = bySlice.get(c.status);
    if (!slice) {
      slice = { status: c.status, count: 0, pct: 0, groups: [] };
      bySlice.set(c.status, slice);
    }
    slice.count += n;
    if (c.engagement_group_id) {
      const g = slice.groups.find((x) => x.id === c.engagement_group_id);
      if (g) g.count += n;
      else
        slice.groups.push({
          id: c.engagement_group_id,
          name: c.engagement_group_name ?? c.engagement_group_id,
          count: n,
          sortOrder: c.group_sort_order ?? 999,
        });
    }
  }
  const slices = [...bySlice.values()].sort(
    (a, b) => (order.get(a.status) ?? 99) - (order.get(b.status) ?? 99),
  );
  const scored = slices.reduce((t, s) => t + s.count, 0);
  for (const s of slices) {
    s.pct = pct(s.count, scored);
    s.groups.sort((a, b) => a.sortOrder - b.sortOrder);
  }
  return { scored, yearUnknown, slices };
}

export interface YearRow {
  /** Null = year unknown. */
  year: number | null;
  total: number;
  byStatus: { status: string; count: number; pct: number }[];
}

/** Status mix per program year, years ascending, year unknown last. */
export function byYear(counts: CrsGroupCountRow[], statuses: CrsStatusRow[]): YearRow[] {
  const years = new Map<number | null, CrsGroupCountRow[]>();
  for (const c of counts) {
    const y = c.status ? c.program_year : null;
    const list = years.get(y) ?? [];
    list.push(c);
    years.set(y, list);
  }
  const out: YearRow[] = [];
  for (const [year, rows] of years) {
    const mix = statusMix(rows, statuses);
    out.push({
      year,
      total: year === null ? mix.yearUnknown : mix.scored,
      byStatus: mix.slices.map((s) => ({ status: s.status, count: s.count, pct: s.pct })),
    });
  }
  return out.sort((a, b) => (a.year ?? 99) - (b.year ?? 99));
}

export interface MovementSummary {
  up: number;
  down: number;
  sameStatus: number;
  /** Students first scored after the start date (no earlier status). */
  newlyScored: number;
}

/**
 * Up/down by status between two dates (rpc/movement). A lower status sort order is better
 * (On Track = 1). Year-unknown at either end counts as neither up nor down.
 */
export function summarizeMovement(rows: CrsMovementRow[], statuses: CrsStatusRow[]): MovementSummary {
  const order = statusOrder(statuses);
  const out: MovementSummary = { up: 0, down: 0, sameStatus: 0, newlyScored: 0 };
  for (const r of rows) {
    const n = Number(r.student_count) || 0;
    if (!r.from_status && !r.from_engagement_group_id) {
      out.newlyScored += n;
      continue;
    }
    const a = r.from_status ? order.get(r.from_status) : undefined;
    const b = r.to_status ? order.get(r.to_status) : undefined;
    if (a === undefined || b === undefined) continue;
    if (b < a) out.up += n;
    else if (b > a) out.down += n;
    else out.sameStatus += n;
  }
  return out;
}

/** Keep only characters safe inside a PostgREST `or=(...ilike.*x*)` filter. */
export function sanitizeSearch(q: string | null | undefined): string {
  return (q ?? "").replace(/[^\p{L}\p{N}@.\-' ]/gu, "").trim().slice(0, 80);
}

/** RFC 4180 CSV. */
export function toCsv(header: string[], rows: (string | number | null | undefined)[][]): string {
  const cell = (v: string | number | null | undefined) => {
    const s = v == null ? "" : String(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

/**
 * The export file's columns (Groups & outreach design, screen 8, and CRS's export). The design's
 * student_id column is left out: the platform doesn't hold the school's student ID number.
 */
export const EXPORT_HEADER = ["email", "first_name", "last_name", "subject", "message"];

export function draftsToCsv(
  drafts: { email: string | null; first_name: string | null; last_name: string | null; subject: string | null; body: string | null }[],
): string {
  return toCsv(
    EXPORT_HEADER,
    drafts.map((d) => [d.email, d.first_name, d.last_name, d.subject, d.body]),
  );
}

const REASON_LABEL: Record<string, string> = {
  signal: "after new activity",
  nightly: "nightly run",
  school_year_start: "new school year",
  config_publish: "settings changed",
  outcome_status_change: "outcome status changed",
  first_sign_in: "first sign-in",
  import: "imported by the university",
};

export function reasonLabel(reason: string): string {
  return REASON_LABEL[reason] ?? reason.replace(/_/g, " ");
}

export const OUTCOME_LABEL: Record<string, string> = {
  full_time: "Full-time offer accepted",
  internship: "Internship",
};

export function outcomeLabel(outcomeType: string | null): string {
  return outcomeType ? OUTCOME_LABEL[outcomeType] ?? outcomeType.replace(/_/g, " ") : "None yet";
}
