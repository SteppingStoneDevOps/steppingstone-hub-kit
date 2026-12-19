/*
 * Admin: career readiness at every school (design: AdminUniversities.dc.html). Server-safe and
 * presentational; the page computes every value from CRS reads. "Export CSV" is left out (not in the CRS
 * contract).
 */
import type { ReactNode } from "react";
import Link from "next/link";
import { Card } from "../../Card";
import { cn } from "../../cn";
import { formatDate, pct, type StatusMix } from "../derive";
import { MixBar, MixLegend, PointsChange, mixLine } from "./mixParts";

export interface CrsSchoolListRow {
  schoolId: string;
  /** Null until the reference sync sends it. */
  name: string | null;
  scored: number;
  mix: StatusMix;
  /** On Track percentage-point change since the start of the school year; null when there is nothing to compare. */
  onTrackDeltaPts: number | null;
  notStarted: number;
  yearUnknown: number;
  /** Outreach this school year. */
  exports: number;
  messages: number;
  lastExportAt: string | null;
}

export interface SchoolListViewProps {
  rows: CrsSchoolListRow[];
  /** Start of the school year, ISO date (the "since" for the change column). */
  since: string;
  /** On Track change across all schools since `since`, in points. */
  allOnTrackDeltaPts: number | null;
  /** Header actions (e.g. the Admin Hub's "Readiness settings" link), right of the title. */
  actions?: ReactNode;
}

const n = (v: number) => v.toLocaleString("en-US");

export function SchoolListView({ rows, since, allOnTrackDeltaPts, actions }: SchoolListViewProps) {
  const sinceShort = formatDate(since, { short: true });
  const scored = rows.reduce((t, r) => t + r.scored, 0);
  const statuses = rows[0]?.mix.slices.map((s) => s.status) ?? ["On Track", "At Risk", "High Priority"];
  const onTrackName = statuses[0];
  const hpName = statuses[statuses.length - 1];
  const sumStatus = (status: string | undefined) =>
    rows.reduce((t, r) => t + (r.mix.slices.find((s) => s.status === status)?.count ?? 0), 0);
  const placed = rows.reduce((t, r) => t + r.mix.scored, 0);
  const hpCount = sumStatus(hpName);
  const messages = rows.reduce((t, r) => t + r.messages, 0);
  const exportsTotal = rows.reduce((t, r) => t + r.exports, 0);

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4 px-6 py-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-fg">Universities</h1>
          <p className="mt-0.5 text-sm text-muted">
            Career readiness at every school. Open a school for its full CRS view, outreach and insights.
          </p>
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Summary label="Students scored" value={n(scored)} sub={`${rows.length} ${rows.length === 1 ? "school" : "schools"}`} />
        <Summary
          label={onTrackName ?? "On Track"}
          value={`${pct(sumStatus(onTrackName), placed)}%`}
          sub={
            <>
              <PointsChange delta={allOnTrackDeltaPts} /> since {sinceShort}
            </>
          }
        />
        <Summary label={hpName ?? "High Priority"} value={`${pct(hpCount, placed)}%`} sub={`${n(hpCount)} students`} />
        <Summary
          label="Messages exported"
          value={n(messages)}
          sub={`${n(exportsTotal)} ${exportsTotal === 1 ? "export" : "exports"} this school year`}
        />
      </div>

      <Card className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <caption className="sr-only">Career readiness by university</caption>
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wide text-muted">
                <th scope="col" className="bg-panel-2 px-3.5 py-2.5 font-medium">University</th>
                <th scope="col" className="bg-panel-2 px-3.5 py-2.5 text-right font-medium">Students</th>
                <th scope="col" className="bg-panel-2 px-3.5 py-2.5 font-medium">Status mix</th>
                <th scope="col" className="bg-panel-2 px-3.5 py-2.5 font-medium">On Track since {sinceShort}</th>
                <th scope="col" className="bg-panel-2 px-3.5 py-2.5 text-right font-medium">Not Started</th>
                <th scope="col" className="bg-panel-2 px-3.5 py-2.5 font-medium">Outreach this year</th>
                <th scope="col" className="bg-panel-2 px-3.5 py-2.5 text-right font-medium">Year unknown</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const parts = r.mix.slices.map((s) => ({ status: s.status, pct: s.pct }));
                return (
                  <tr key={r.schoolId} className="border-t border-border-soft align-top">
                    <th scope="row" className="px-3.5 py-3 text-left font-medium">
                      <Link
                        href={`/admin/crs/schools/${encodeURIComponent(r.schoolId)}`}
                        className={cn("hover:underline", r.name ? "text-indigo" : "italic text-muted")}
                      >
                        {r.name ?? "Name not synced yet"}
                      </Link>
                    </th>
                    <td className="px-3.5 py-3 text-right text-fg">{n(r.scored)}</td>
                    <td className="min-w-40 px-3.5 py-3">
                      <MixBar parts={parts} />
                      <div className="mt-1 text-xs text-muted">{r.mix.scored > 0 ? mixLine(parts) : "No one placed in a year yet"}</div>
                    </td>
                    <td className="px-3.5 py-3">
                      <PointsChange delta={r.onTrackDeltaPts} short />
                    </td>
                    <td className="px-3.5 py-3 text-right text-fg">{n(r.notStarted)}</td>
                    <td className="px-3.5 py-3 text-fg">
                      {r.exports > 0 ? (
                        <>
                          {n(r.exports)} {r.exports === 1 ? "export" : "exports"} · {n(r.messages)}{" "}
                          {r.messages === 1 ? "message" : "messages"}
                          {r.lastExportAt ? (
                            <div className="text-xs text-muted">last {formatDate(r.lastExportAt, { short: true })}</div>
                          ) : null}
                        </>
                      ) : (
                        <span className="text-muted">None yet</span>
                      )}
                    </td>
                    <td className="px-3.5 py-3 text-right text-fg">{n(r.yearUnknown)}</td>
                  </tr>
                );
              })}
              {rows.length === 0 ? (
                <tr className="border-t border-border-soft">
                  <td colSpan={7} className="px-3.5 py-6 text-center text-muted">
                    No schools have CRS results yet.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="flex flex-col gap-1.5">
        <MixLegend statuses={statuses} />
        <p className="text-xs text-muted">Status mix is the share of students placed in a year: {statuses.join(" · ")}.</p>
        <p className="text-xs text-muted">Not Started: imported by the school, never signed in.</p>
        <p className="text-xs text-muted">
          Year unknown: CRS can&apos;t place these students in a year until a graduation year arrives, so they have no
          status yet.
        </p>
      </div>
    </div>
  );
}

function Summary({ label, value, sub }: { label: string; value: string; sub: React.ReactNode }) {
  return (
    <Card>
      <div className="text-xs font-medium uppercase tracking-wide text-muted">{label}</div>
      <div className="mt-1 font-display text-3xl font-bold text-fg">{value}</div>
      <div className="mt-0.5 text-sm text-muted">{sub}</div>
    </Card>
  );
}
