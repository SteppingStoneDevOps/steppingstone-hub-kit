/*
 * Small pieces every CRS screen shares: status colours, the sample-data label, the error states, and
 * the route layout under a hub's CRS base path.
 *
 * ROUTES. Each hub mounts the CRS screens under one base path ("/advisor/crs" in the Advisor Hub,
 * "/admin/crs/schools/<schoolId>" for one school in the Admin Hub) and uses this layout beneath it, so
 * the shared views can build links from a plain string (functions can't cross into client components).
 */
import type { ReactNode } from "react";
import { FlaskConical, Lock, RefreshCw, LogIn, Settings2 } from "lucide-react";
import { Badge, tintText } from "../Badge";
import { cn } from "../cn";
import { YEAR_UNKNOWN_LABEL } from "./derive";

export type CrsTone = "green" | "yellow" | "red" | "muted";

export function statusTone(status: string | null | undefined): CrsTone {
  switch (status) {
    case "On Track":
      return "green";
    case "At Risk":
      return "yellow";
    case "High Priority":
      return "red";
    default:
      return "muted";
  }
}

/** Fill class for bars and dots. */
export function statusFill(status: string | null | undefined): string {
  switch (statusTone(status)) {
    case "green":
      return "bg-green";
    case "yellow":
      return "bg-yellow";
    case "red":
      return "bg-red";
    default:
      return "bg-faint";
  }
}

export function statusText(status: string | null | undefined): string {
  const t = statusTone(status);
  return t === "muted" ? "text-muted" : tintText[t];
}

/** Status chip. A null status is a year-unknown student. */
export function StatusBadge({ status, className }: { status: string | null | undefined; className?: string }) {
  return (
    <Badge tone={statusTone(status)} className={className}>
      {status ?? YEAR_UNKNOWN_LABEL}
    </Badge>
  );
}

/**
 * The label on anything showing fixture data (crs-server/pending.ts). Always visible, so a tester never
 * reads sample numbers as real ones.
 */
export function SampleDataNote({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border border-dashed border-yellow/60 bg-yellow/10 px-1.5 py-0.5 text-[11px] font-semibold",
        tintText.yellow,
        className,
      )}
    >
      <FlaskConical size={12} aria-hidden />
      {children ?? "Sample data"}
    </span>
  );
}

export type CrsErrorKindView = "session_ended" | "not_available" | "unavailable" | "not_configured";

const ERROR_COPY: Record<CrsErrorKindView, { title: string; body: string; Icon: typeof Lock }> = {
  not_available: {
    title: "CRS isn't available for your account",
    body: "Career readiness is shown to university staff and SteppingStone staff.",
    Icon: Lock,
  },
  session_ended: {
    title: "Your session has ended",
    body: "Sign in again to see career readiness.",
    Icon: LogIn,
  },
  unavailable: {
    title: "Career readiness can't be reached right now",
    body: "Nothing is wrong with your account. Try again in a minute.",
    Icon: RefreshCw,
  },
  not_configured: {
    title: "Career readiness isn't set up on this site yet",
    body: "The CRS addresses aren't configured for this deployment.",
    Icon: Settings2,
  },
};

/** The whole-screen state for a CRS sign-in or read that failed. `action` is the retry or sign-in link. */
export function CrsErrorView({ kind, action }: { kind: CrsErrorKindView; action?: ReactNode }) {
  const { title, body, Icon } = ERROR_COPY[kind];
  return (
    <div className="mx-auto max-w-xl px-6 py-16 text-center" role={kind === "not_available" ? undefined : "alert"}>
      <Icon className="mx-auto mb-3 text-muted" size={28} aria-hidden />
      <h1 className="font-display text-xl font-bold text-fg">{title}</h1>
      <p className="mt-2 text-sm text-muted">{body}</p>
      {action ? <div className="mt-5 flex justify-center">{action}</div> : null}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------
// Routes under a hub's CRS base path
// ---------------------------------------------------------------------------------------------------

export interface StudentListParams {
  year?: number | "unknown";
  status?: string;
  group?: string;
  q?: string;
  outcome?: string;
  /** Part of a major (210), matched case-insensitively. */
  major?: string;
  page?: number;
}

function qs(params: Record<string, string | number | undefined | null>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
}

export const crsRoutes = {
  overview: (base: string) => base,
  students: (base: string, f: StudentListParams = {}) =>
    `${base}/students${qs({ year: f.year, status: f.status, group: f.group, q: f.q, outcome: f.outcome, major: f.major, page: f.page && f.page > 1 ? f.page : undefined })}`,
  studentsCsv: (base: string, f: StudentListParams = {}) =>
    `${base}/students/csv${qs({ year: f.year, status: f.status, group: f.group, q: f.q, outcome: f.outcome, major: f.major })}`,
  student: (base: string, studentId: string) => `${base}/students/${encodeURIComponent(studentId)}`,
  outreach: (base: string) => `${base}/outreach`,
  outreachJob: (base: string, jobId: string) => `${base}/outreach/${encodeURIComponent(jobId)}`,
  outreachCsv: (base: string, jobId: string) => `${base}/outreach/${encodeURIComponent(jobId)}/csv`,
  /** New outreach to a group (any group), or with no group to Year-unknown students (`year: "unknown"`). */
  newOutreach: (base: string, f: { group?: string | null; status?: string | null; year?: number | "unknown" | null; student?: string }) =>
    `${base}/outreach/new${qs({ group: f.group ?? undefined, status: f.status ?? undefined, year: f.year ?? undefined, student: f.student })}`,
  movement: (base: string, from: string) => `${base}/students${qs({ moved: "up", from })}`,
};

/** Parse the student-list search params a page receives. */
export function parseStudentListParams(sp: Record<string, string | string[] | undefined>): StudentListParams {
  const one = (k: string) => {
    const v = sp[k];
    return Array.isArray(v) ? v[0] : v;
  };
  const y = one("year");
  const page = Number(one("page"));
  return {
    year: y === "unknown" ? "unknown" : y && /^[1-9]$/.test(y) ? Number(y) : undefined,
    status: one("status") || undefined,
    group: one("group") || undefined,
    q: one("q") || undefined,
    outcome: one("outcome") || undefined,
    major: one("major")?.trim() || undefined,
    page: Number.isFinite(page) && page > 1 ? Math.floor(page) : 1,
  };
}
