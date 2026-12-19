/*
 * Outreach history (design: OutreachHistory.dc.html). REAL: v_outreach_jobs.
 *
 * Every export a school made. Filters are a plain GET form (from, to, group, kind, by), so the page
 * works without JavaScript; the hub page reads the same params and passes them to listOutreachJobs.
 * Starting outreach happens from a group, so there is no "New outreach" button here.
 */
import Link from "next/link";
import { Send } from "lucide-react";
import { Card } from "../../Card";
import { Button } from "../../Button";
import { EmptyState } from "../../EmptyState";
import { Input, Label, Select } from "../../form";
import type { CrsGroupRow, CrsOutreachJobRow } from "../types";
import { formatDate } from "../derive";
import { StatusBadge, crsRoutes } from "../ui";
import { TD, TH, groupName, groupNames, jobSubject, jobYear, kindLabel } from "./outreachShared";

export interface OutreachHistoryFilters {
  /** ISO date (yyyy-mm-dd), inclusive. */
  from?: string;
  /** ISO date (yyyy-mm-dd). */
  to?: string;
  /** engagement_group_id */
  group?: string;
  kind?: "broadcast" | "personalized";
  /** Free text matched against exported_by. */
  by?: string;
}

export interface OutreachHistoryViewProps {
  /** "tab" when the page already has an h1 (the Admin Hub school tabs): the title becomes an h2. */
  variant?: "page" | "tab";
  base: string;
  jobs: CrsOutreachJobRow[];
  groups: CrsGroupRow[];
  filters: OutreachHistoryFilters;
  schoolName?: string;
}

export interface OutreachHistoryTotals {
  studentsReached: number;
  messagesExported: number;
  exports: number;
  groupsReached: number;
}

/**
 * The four numbers above the table. "Students reached" sums each export's students, so a student in
 * two exports counts twice (job rows don't carry student ids).
 */
export function outreachTotals(jobs: CrsOutreachJobRow[]): OutreachHistoryTotals {
  const groups = new Set<string>();
  let studentsReached = 0;
  let messagesExported = 0;
  for (const j of jobs) {
    studentsReached += Number(j.students) || 0;
    messagesExported += Number(j.exported) || 0;
    if (j.engagement_group_id) groups.add(j.engagement_group_id);
  }
  return { studentsReached, messagesExported, exports: jobs.length, groupsReached: groups.size };
}

export function OutreachHistoryView({ base, jobs, groups, filters, schoolName, variant = "page" }: OutreachHistoryViewProps) {
  const TitleTag = variant === "tab" ? "h2" : "h1";
  const names = groupNames(groups);
  const totals = outreachTotals(jobs);
  const filtered = Boolean(filters.from || filters.to || filters.group || filters.kind || filters.by);
  const stats: { label: string; value: number }[] = [
    { label: "Students reached", value: totals.studentsReached },
    { label: "Messages exported", value: totals.messagesExported },
    { label: "Exports", value: totals.exports },
    { label: "Groups reached", value: totals.groupsReached },
  ];

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4 px-6 py-6">
      <div>
        <TitleTag className="font-display text-2xl font-bold text-fg">Outreach history</TitleTag>
        <p className="mt-0.5 text-sm text-muted">
          Every message {schoolName ?? "your school"} exported. Drafts that were never exported aren&apos;t listed.
        </p>
      </div>

      <form method="get" action={crsRoutes.outreach(base)} aria-label="Filter outreach history">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6 lg:items-end">
          <div>
            <Label htmlFor="oh-from">From</Label>
            <Input id="oh-from" type="date" name="from" defaultValue={filters.from ?? ""} />
          </div>
          <div>
            <Label htmlFor="oh-to">To</Label>
            <Input id="oh-to" type="date" name="to" defaultValue={filters.to ?? ""} />
          </div>
          <div>
            <Label htmlFor="oh-group">Group</Label>
            <Select id="oh-group" name="group" defaultValue={filters.group ?? ""}>
              <option value="">All groups</option>
              {[...groups]
                .sort((a, b) => a.sort_order - b.sort_order)
                .map((g) => (
                  <option key={g.engagement_group_id} value={g.engagement_group_id}>
                    {g.name}
                  </option>
                ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="oh-kind">Kind</Label>
            <Select id="oh-kind" name="kind" defaultValue={filters.kind ?? ""}>
              <option value="">All</option>
              <option value="broadcast">One message for the group</option>
              <option value="personalized">Personal messages</option>
            </Select>
          </div>
          <div>
            <Label htmlFor="oh-by">Exported by</Label>
            <Input id="oh-by" type="text" name="by" defaultValue={filters.by ?? ""} placeholder="Anyone" />
          </div>
          <div className="flex items-center gap-3">
            <Button type="submit" variant="ghost">
              Apply
            </Button>
            {filtered ? (
              <Link href={crsRoutes.outreach(base)} className="text-sm text-indigo underline-offset-2 hover:underline">
                Clear
              </Link>
            ) : null}
          </div>
        </div>
      </form>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label} className="p-4">
            <div className="text-[11px] font-medium uppercase tracking-wide text-muted">{s.label}</div>
            <div className="mt-1 font-display text-2xl font-bold text-fg" data-testid={`total-${s.label}`}>
              {s.value.toLocaleString()}
            </div>
          </Card>
        ))}
      </div>

      {jobs.length === 0 ? (
        <Card>
          <EmptyState
            icon={Send}
            headingLevel={2}
            title={filtered ? "No exports match these filters" : "No outreach exported yet"}
            description={
              filtered
                ? "Change or clear the filters to see more."
                : "Start outreach from a group on the students list. Each export shows up here."
            }
          />
        </Card>
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full border-separate border-spacing-0 text-sm">
            <caption className="sr-only">Exports, newest first</caption>
            <thead>
              <tr>
                <th scope="col" className={TH}>Date</th>
                <th scope="col" className={TH}>Subject</th>
                <th scope="col" className={TH}>Group</th>
                <th scope="col" className={TH}>Exported by</th>
                <th scope="col" className={TH}>Students</th>
                <th scope="col" className={TH}>File</th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((j) => (
                <tr key={j.job_id}>
                  <td className={`${TD} whitespace-nowrap`}>
                    <Link
                      href={crsRoutes.outreachJob(base, j.job_id)}
                      className="font-medium text-indigo underline-offset-2 hover:underline"
                      aria-label={`${formatDate(j.last_at)}: ${jobSubject(j)}`}
                    >
                      {formatDate(j.last_at)}
                    </Link>
                  </td>
                  <td className={TD}>
                    <div className="text-fg">{jobSubject(j)}</div>
                    <div className="mt-0.5 text-xs text-muted">{kindLabel(j.mode)}</div>
                  </td>
                  <td className={TD}>
                    <div className="text-fg">{groupName(names, j.engagement_group_id)}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                      {j.status ? (
                        <>
                          <StatusBadge status={j.status} />
                          <span aria-hidden>·</span>
                        </>
                      ) : null}
                      <span>{jobYear(j.program_year)}</span>
                    </div>
                  </td>
                  <td className={TD}>{j.exported_by ?? "—"}</td>
                  <td className={`${TD} tabular-nums`}>{j.students}</td>
                  <td className={`${TD} whitespace-nowrap`}>
                    <a
                      href={crsRoutes.outreachCsv(base, j.job_id)}
                      className="text-indigo underline-offset-2 hover:underline"
                      aria-label={`Download CSV for ${jobSubject(j)}, ${formatDate(j.last_at)}`}
                    >
                      Download CSV
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <p className="text-xs text-faint">
        Open any row to see every message exactly as it was exported. Each student&apos;s own outreach is also on
        their page. The group shown is the one the students were in when the messages were exported.
      </p>
    </div>
  );
}
