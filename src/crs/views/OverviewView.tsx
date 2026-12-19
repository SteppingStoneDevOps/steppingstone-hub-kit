/*
 * CRS Executive Overview for one school (design: Main.dc.html; the Overview tab of
 * AdminUniversityCRS.dc.html is the same content). Server-safe and presentational: the page reads CRS and
 * passes plain data. Left out on purpose: "By class" and "Readiness by Class" (classes are out of scope),
 * the "As of" date and "Pick a date" (no free date picker in this build), "Export PDF" (Print covers it),
 * and "See who moved" (the student list has no movement filter yet).
 */
import type { ReactNode } from "react";
import Link from "next/link";
import { Card } from "../../Card";
import { cn } from "../../cn";
import { tintText } from "../../Badge";
import type { CrsOutreachEffect, CrsOutreachJobRow, Sample } from "../types";
import {
  YEAR_UNKNOWN_LABEL,
  daysAgo,
  formatDate,
  isoDate,
  schoolYearStart,
  type MovementSummary,
  type StatusMix,
  type YearRow,
} from "../derive";
import { SampleDataNote, crsRoutes, statusFill, statusText } from "../ui";
import { MixBar, MixLegend, PointsChange, ValueBar } from "./mixParts";
import { OverviewPrintButton } from "./OverviewPrintButton";

/** One choice in the "Since" period picker. `since` is an ISO date (YYYY-MM-DD). */
export interface CrsSinceOption {
  label: string;
  since: string;
}

/**
 * The picker's three periods: start of the school year (with its date), last 30 and last 90 days. `yearStart` is
 * the school's CRS year start (v_schools.school_year_start, ISO date); without it, 15 August (schoolYearStart).
 */
export function crsSinceOptions(today: Date = new Date(), yearStart?: string | null): CrsSinceOption[] {
  const start = yearStart ? yearStart.slice(0, 10) : isoDate(schoolYearStart(today));
  return [
    { label: `Start of the school year (${formatDate(start, { short: true })})`, since: start },
    { label: "Last 30 days", since: isoDate(daysAgo(30, today)) },
    { label: "Last 90 days", since: isoDate(daysAgo(90, today)) },
  ];
}

export interface OverviewViewProps {
  /** The hub's CRS base path, e.g. "/advisor/crs" or "/admin/crs/schools/<id>". */
  base: string;
  schoolName: string | null;
  /** ISO time of the last nightly run (v_schools.last_computed_at). */
  lastRun: string | null;
  /** Today's status mix (statusMix of v_group_counts). */
  mix: StatusMix;
  /** byYear of the same counts. */
  years: YearRow[];
  /** The selected period start, ISO date. */
  since: string;
  sinceOptions: CrsSinceOption[];
  /** summarizeMovement of rpc/movement from `since` to now. */
  movement: MovementSummary;
  /** The status mix at `since` (rpc/group_counts_as_of). */
  thenMix: StatusMix;
  /** Today's mix again for the comparison (normally the same value as `mix`). */
  nowMix: StatusMix;
  /** v_outreach_jobs for this school; the view shows those started on or after `since`. */
  outreachJobs: CrsOutreachJobRow[];
  outreachEffect: Sample<CrsOutreachEffect[]>;
  /** Group names by id, for the outreach "To" column. Falls back to the groups in `mix`. */
  groupNames?: Record<string, string>;
  /** Extra header buttons (Admin: "See it as the school does", "Start outreach for this school"). */
  actions?: ReactNode;
  /**
   * "page" (default): the view owns the page's h1 ("Executive Overview"). "tab": it sits under
   * SchoolTabs, which owns the h1, so its headings start at h2.
   */
  variant?: "page" | "tab";
}

export function OverviewView(props: OverviewViewProps) {
  const {
    base,
    schoolName,
    lastRun,
    mix,
    years,
    since,
    sinceOptions,
    movement,
    thenMix,
    nowMix,
    outreachJobs,
    outreachEffect,
    groupNames,
    actions,
    variant = "page",
  } = props;
  const tab = variant === "tab";
  const H2 = tab ? "h3" : "h2";
  const sinceShort = formatDate(since, { short: true });

  const names: Record<string, string> = {};
  for (const s of mix.slices) for (const g of s.groups) names[g.id] = g.name;
  Object.assign(names, groupNames ?? {});

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4 px-6 py-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          {tab ? (
            <h2 className="sr-only">Overview</h2>
          ) : (
            <h1 className="font-display text-2xl font-bold text-fg">Executive Overview</h1>
          )}
          <p className="mt-0.5 text-sm text-muted">
            Career readiness{schoolName ? ` for ${schoolName}` : ""} · updated nightly, last run {formatDate(lastRun)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          {actions}
          <OverviewPrintButton />
        </div>
      </div>

      {/* Status tiles */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {mix.slices.map((s) => (
          <Card key={s.status}>
            <div className="text-xs font-medium uppercase tracking-wide text-muted">{s.status}</div>
            <div className={cn("mt-1 font-display text-3xl font-bold", statusText(s.status))}>{s.pct}%</div>
            <div className="mt-0.5 text-sm text-muted">
              {s.count.toLocaleString("en-US")} of {mix.scored.toLocaleString("en-US")} students
            </div>
            <ValueBar pct={s.pct} fillClass={statusFill(s.status)} className="mt-3" />
            {s.groups.length ? (
              <>
                <div className="mt-4 mb-1.5 text-xs font-medium uppercase tracking-wide text-muted">Engagement groups</div>
                <ul className="flex flex-col gap-1.5">
                  {s.groups.map((g) => (
                    <li key={g.id}>
                      <Link
                        href={crsRoutes.students(base, { status: s.status, group: g.id })}
                        className="flex items-center gap-3 rounded-lg border border-border bg-panel-2 px-3 py-2 text-sm text-fg transition-colors hover:bg-hover"
                      >
                        {g.name}
                        <span className="ml-auto font-semibold">{g.count.toLocaleString("en-US")}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <Link
                href={crsRoutes.students(base, { status: s.status })}
                className="mt-4 inline-block text-sm text-indigo hover:underline"
              >
                See {s.status} students
              </Link>
            )}
          </Card>
        ))}
      </div>
      <p className="-mt-1 text-xs text-faint">
        Groups and the status each one sits under are set by SteppingStone and can change. Not Started means imported by
        the university and never signed in. Choose a group to see its students.
      </p>

      {/* Year unknown */}
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-sm text-fg">
            <span className="font-semibold">{mix.yearUnknown.toLocaleString("en-US")}</span>{" "}
            {mix.yearUnknown === 1 ? "student" : "students"} · {YEAR_UNKNOWN_LABEL}
          </div>
          <p className="mt-0.5 text-xs text-muted">
            CRS can&apos;t place these students in a year until a graduation year arrives, so they have no status yet and
            aren&apos;t in the percentages above.
          </p>
        </div>
        <Link href={crsRoutes.students(base, { year: "unknown" })} className="text-sm text-indigo hover:underline">
          See students with year unknown
        </Link>
      </Card>

      {/* How students are progressing */}
      <Card className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <H2 className="font-display text-sm font-semibold text-fg">How students are progressing</H2>
          <nav aria-label="Compare since" className="print:hidden">
            <ul className="flex flex-wrap gap-1 rounded-xl border border-border bg-panel p-1">
              {sinceOptions.map((o) => {
                const on = o.since === since;
                return (
                  <li key={o.since + o.label}>
                    <Link
                      href={`${base}?since=${encodeURIComponent(o.since)}`}
                      aria-current={on ? "true" : undefined}
                      className={cn(
                        "inline-flex min-h-9 items-center rounded-lg px-3 text-sm",
                        on ? "bg-button font-semibold text-white" : "text-muted hover:bg-hover hover:text-fg",
                      )}
                    >
                      {o.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>

        <p className="text-[15px] leading-relaxed text-fg">
          Since {sinceShort},{" "}
          <b className={tintText.green}>
            {movement.up.toLocaleString("en-US")} {movement.up === 1 ? "student" : "students"} moved up
          </b>{" "}
          a status and <b className={tintText.red}>{movement.down.toLocaleString("en-US")} moved down</b>.
        </p>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {nowMix.slices.map((now) => {
            const then = thenMix.slices.find((t) => t.status === now.status);
            const thenPct = then?.pct ?? 0;
            return (
              <div key={now.status} className="flex flex-col gap-2 rounded-lg bg-panel-2 px-4 py-3.5">
                <div className="flex items-baseline justify-between">
                  <span className="font-semibold text-fg">{now.status}</span>
                  <PointsChange
                    delta={thenMix.scored > 0 ? now.pct - thenPct : null}
                    goodWhenUp={now.status === nowMix.slices[0]?.status}
                    className="text-[13px]"
                  />
                </div>
                <dl className="flex flex-col gap-2 text-xs">
                  <div className="grid grid-cols-[3.5rem_1fr_2.5rem] items-center gap-2">
                    <dt className="text-faint">{sinceShort}</dt>
                    <dd className="contents">
                      <ValueBar pct={thenPct} fillClass={statusFill(now.status)} faded />
                      <span className="text-right text-muted">{thenMix.scored > 0 ? `${thenPct}%` : "—"}</span>
                    </dd>
                  </div>
                  <div className="grid grid-cols-[3.5rem_1fr_2.5rem] items-center gap-2">
                    <dt className="text-faint">Today</dt>
                    <dd className="contents">
                      <ValueBar pct={now.pct} fillClass={statusFill(now.status)} />
                      <b className="text-right text-fg">{now.pct}%</b>
                    </dd>
                  </div>
                </dl>
              </div>
            );
          })}
        </div>

        <OutreachSince
          base={base}
          since={since}
          sinceShort={sinceShort}
          jobs={outreachJobs}
          effect={outreachEffect}
          names={names}
          tab={tab}
        />
      </Card>

      {/* Readiness by Year */}
      <Card>
        <H2 className="mb-3 font-display text-sm font-semibold text-fg">Readiness by Year</H2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wide text-muted">
                <th scope="col" className="bg-panel-2 px-3 py-2 font-medium">Year</th>
                <th scope="col" className="bg-panel-2 px-3 py-2 font-medium">Status mix</th>
                <th scope="col" className="bg-panel-2 px-3 py-2 text-right font-medium">On Track</th>
                <th scope="col" className="bg-panel-2 px-3 py-2 text-right font-medium">Students</th>
              </tr>
            </thead>
            <tbody>
              {years.map((y) => {
                const known = y.year !== null;
                const onTrack = y.byStatus[0];
                return (
                  <tr key={y.year ?? "unknown"} className="border-t border-border-soft">
                    <th scope="row" className="px-3 py-2.5 text-left font-medium">
                      <Link
                        href={crsRoutes.students(base, { year: known ? (y.year as number) : "unknown" })}
                        className="text-indigo hover:underline"
                      >
                        {known ? `Year ${y.year}` : YEAR_UNKNOWN_LABEL}
                      </Link>
                    </th>
                    <td className="w-1/2 px-3 py-2.5">
                      {known ? (
                        <MixBar parts={y.byStatus} />
                      ) : (
                        <span className="text-xs text-muted">No status until a graduation year arrives</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-fg">
                      {known && onTrack ? `${onTrack.pct}%` : "—"}
                    </td>
                    <td className="px-3 py-2.5 text-right text-fg">{y.total.toLocaleString("en-US")}</td>
                  </tr>
                );
              })}
              {years.length === 0 ? (
                <tr className="border-t border-border-soft">
                  <td colSpan={4} className="px-3 py-4 text-center text-muted">
                    No students scored yet.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
        <MixLegend statuses={mix.slices.map((s) => s.status)} className="mt-3" />
      </Card>
    </div>
  );
}

function OutreachSince({
  base,
  since,
  sinceShort,
  jobs,
  effect,
  names,
  tab,
}: {
  base: string;
  since: string;
  sinceShort: string;
  jobs: CrsOutreachJobRow[];
  effect: Sample<CrsOutreachEffect[]>;
  names: Record<string, string>;
  tab: boolean;
}) {
  const H3 = tab ? "h4" : "h3";
  const shown = jobs
    .filter((j) => j.created_at.slice(0, 10) >= since)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const reached = shown.reduce((t, j) => t + (Number(j.students) || 0), 0);
  const byJob = new Map(effect.data.map((e) => [e.job_id, e]));

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <H3 className="inline text-[11px] font-medium uppercase tracking-wide text-muted">Outreach since {sinceShort}</H3>{" "}
          <span className="ml-1.5 text-[13px] text-muted">
            {shown.length} {shown.length === 1 ? "export" : "exports"}, {reached.toLocaleString("en-US")} students reached
          </span>
        </div>
        <Link href={crsRoutes.outreach(base)} className="text-[13px] text-indigo hover:underline">
          All outreach
        </Link>
      </div>
      {shown.length ? (
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wide text-muted">
                <th scope="col" className="bg-panel-2 px-3 py-2 font-medium">Date</th>
                <th scope="col" className="bg-panel-2 px-3 py-2 font-medium">To</th>
                <th scope="col" className="bg-panel-2 px-3 py-2 font-medium">Students reached</th>
                <th scope="col" className="bg-panel-2 px-3 py-2 font-medium">
                  <span className="inline-flex flex-wrap items-center gap-1.5">
                    Moved up since {effect.sample ? <SampleDataNote /> : null}
                  </span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((j) => {
                const e = byJob.get(j.job_id);
                const to = j.engagement_group_id ? names[j.engagement_group_id] ?? j.engagement_group_id : "Selected students";
                return (
                  <tr key={j.job_id} className="border-t border-border-soft">
                    <td className="px-3 py-2.5 text-fg">{formatDate(j.created_at, { short: true })}</td>
                    <td className="px-3 py-2.5">
                      <Link href={crsRoutes.outreachJob(base, j.job_id)} className="text-indigo hover:underline">
                        {to}
                      </Link>
                    </td>
                    <td className="px-3 py-2.5 text-fg">{Number(j.students).toLocaleString("en-US")}</td>
                    <td className="px-3 py-2.5">
                      {!e ? (
                        <span className="text-faint">—</span>
                      ) : e.moved_up == null ? (
                        <span className="text-faint">Too soon to tell</span>
                      ) : (
                        <span className="text-fg">
                          {e.moved_up} of {e.reached}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-muted">No outreach exported since {sinceShort}.</p>
      )}
    </div>
  );
}
