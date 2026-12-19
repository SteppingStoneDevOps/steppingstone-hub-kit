/*
 * CRS student list for one school (design: StudentList.dc.html). Server-safe: no state. Every filter
 * is a link or a GET form, so the list works without JavaScript; the hub reads the same params with
 * `parseStudentListParams` and pages on the server.
 *
 * Left out of the design on purpose: the Classes column, the ID line and the class filter (CRS has no
 * student ID number; classes are out of scope). Major is CRS's since 210 (sparse until the platform re-sends
 * profiles).
 */
import Link from "next/link";
import { ChevronLeft, ChevronRight, Download, Mail, Search, Users } from "lucide-react";
import { Card } from "../../Card";
import { EmptyState } from "../../EmptyState";
import { Input, Label, Select } from "../../form";
import { cn } from "../../cn";
import type { CrsGroupRow, CrsResultRow } from "../types";
import {
  YEAR_UNKNOWN_LABEL,
  formatDate,
  outcomeLabel,
  studentName,
  yearLabel,
  type StatusMix,
} from "../derive";
import { StatusBadge, crsRoutes, statusFill, type StudentListParams } from "../ui";

/** The outcome status values CRS stores (crs_result.outcome_status). */
export const OUTCOME_STATUS_OPTIONS = [
  "Seeking employment",
  "Not seeking employment",
  "Going to grad school",
] as const;

export interface StudentListViewProps {
  /** "tab" when the page already has an h1 (the Admin Hub school tabs): the title becomes an h2. */
  variant?: "page" | "tab";
  /** The hub's CRS base path ("/advisor/crs", "/admin/crs/schools/<id>"). */
  base: string;
  params: StudentListParams;
  /** This page of students. */
  rows: CrsResultRow[];
  /** Students matching the filters, across all pages. */
  total: number;
  pageSize: number;
  /** Status chip counts (statusMix of the school's group counts, for the selected year). */
  mix: StatusMix;
  groups: CrsGroupRow[];
  /** Admin passes false for now. */
  canStartOutreach: boolean;
  /** Shown above the heading (Admin). */
  schoolName?: string;
}

const linkButton =
  "inline-flex h-9 items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold whitespace-nowrap focus:outline-hidden focus-visible:ring-2 focus-visible:ring-indigo/60 forced-colors:border forced-colors:border-[ButtonText]";
const primaryLink = cn(linkButton, "bg-button text-white shadow-[var(--shadow-primary)] hover:brightness-110");
const ghostLink = cn(linkButton, "border border-border text-fg hover:bg-hover");

const chip =
  "inline-flex min-h-10 items-center gap-2 rounded-full border border-border px-3.5 text-sm text-muted hover:bg-hover focus:outline-hidden focus-visible:ring-2 focus-visible:ring-indigo/60";
const chipOn = "border-indigo bg-indigo/15 font-semibold text-fg";

/** The list URL's query string without the page, for the CSV link. */
export function StudentListView({
  base,
  params,
  rows,
  total,
  pageSize,
  mix,
  groups,
  canStartOutreach,
  schoolName, variant = "page" }: StudentListViewProps) {
  const TitleTag = variant === "tab" ? "h2" : "h1";
  const page = params.page && params.page > 1 ? params.page : 1;
  const yearUnknown = params.year === "unknown";
  const slice = params.status ? mix.slices.find((s) => s.status === params.status) : undefined;
  const groupRow = params.group ? groups.find((g) => g.engagement_group_id === params.group) : undefined;
  const sliceGroup = params.group ? slice?.groups.find((g) => g.id === params.group) : undefined;

  const heading = yearUnknown
    ? YEAR_UNKNOWN_LABEL
    : [typeof params.year === "number" ? `Year ${params.year}` : null, params.status ?? null]
        .filter(Boolean)
        .join(" · ") || "All students";

  // Chip links keep the search, year and outcome filters and drop the page.
  const keep = { year: params.year, q: params.q, outcome: params.outcome, major: params.major };
  const allCount = mix.scored + mix.yearUnknown;

  // Outreach goes to any group (the group's `outreach` flag only means Stella drafts for it), and to the
  // Year-unknown students, who have no group.
  const showGroupOutreach = Boolean(canStartOutreach && params.group && groupRow);
  const showYearUnknownOutreach = Boolean(canStartOutreach && yearUnknown && !params.group && mix.yearUnknown > 0);
  const outreachCount = sliceGroup?.count ?? total;

  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  const hasPrev = page > 1;
  const hasNext = to < total;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4 px-6 py-6">
      <div>
        {schoolName ? <p className="text-sm text-muted">{schoolName}</p> : null}
        <TitleTag className="font-display text-2xl font-bold text-fg">{heading}</TitleTag>
        <p className="mt-0.5 text-sm text-muted">
          {total.toLocaleString()} {total === 1 ? "student" : "students"}
        </p>
      </div>

      <nav aria-label="Status">
        <ul className="flex flex-wrap gap-2">
          <li>
            <Link
              href={crsRoutes.students(base, { ...keep, year: yearUnknown ? undefined : params.year })}
              className={cn(chip, !params.status && !yearUnknown && chipOn)}
              aria-current={!params.status && !yearUnknown ? "true" : undefined}
            >
              All · {allCount.toLocaleString()}
            </Link>
          </li>
          {mix.slices.map((s) => {
            const on = params.status === s.status;
            return (
              <li key={s.status}>
                <Link
                  href={crsRoutes.students(base, {
                    ...keep,
                    year: yearUnknown ? undefined : params.year,
                    status: s.status,
                  })}
                  className={cn(chip, on && chipOn)}
                  aria-current={on ? "true" : undefined}
                >
                  <span aria-hidden className={cn("size-2 rounded-full", statusFill(s.status))} />
                  {s.status} · {s.count.toLocaleString()}
                </Link>
              </li>
            );
          })}
          <li>
            <Link
              href={crsRoutes.students(base, { q: params.q, outcome: params.outcome, major: params.major, year: "unknown" })}
              className={cn(chip, yearUnknown && chipOn)}
              aria-current={yearUnknown ? "true" : undefined}
            >
              {YEAR_UNKNOWN_LABEL} · {mix.yearUnknown.toLocaleString()}
            </Link>
          </li>
        </ul>
      </nav>

      {slice ? (
        <nav aria-label="Engagement group">
          <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted">Engagement group</p>
          <ul className="flex flex-wrap gap-2">
            <li>
              <Link
                href={crsRoutes.students(base, { ...keep, status: slice.status })}
                className={cn(chip, "rounded-lg", !params.group && chipOn)}
                aria-current={!params.group ? "true" : undefined}
              >
                All {slice.status} <b className="text-fg">{slice.count.toLocaleString()}</b>
              </Link>
            </li>
            {slice.groups.map((g) => {
              const on = params.group === g.id;
              return (
                <li key={g.id}>
                  <Link
                    href={crsRoutes.students(base, { ...keep, status: slice.status, group: g.id })}
                    className={cn(chip, "rounded-lg", on && chipOn)}
                    aria-current={on ? "true" : undefined}
                  >
                    {g.name} <b className="text-fg">{g.count.toLocaleString()}</b>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      ) : null}

      <form method="get" action={`${base}/students`} className="flex flex-wrap items-end gap-3" role="search">
        {params.status ? <input type="hidden" name="status" value={params.status} /> : null}
        {params.group ? <input type="hidden" name="group" value={params.group} /> : null}
        <div className="min-w-48 flex-1">
          <Label htmlFor="crs-students-q">Search name or email</Label>
          <div className="relative">
            <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <Input id="crs-students-q" type="search" name="q" defaultValue={params.q ?? ""} className="pl-9" />
          </div>
        </div>
        <div className="w-36">
          <Label htmlFor="crs-students-year">Year</Label>
          <Select id="crs-students-year" name="year" defaultValue={params.year == null ? "" : String(params.year)}>
            <option value="">All</option>
            {[1, 2, 3, 4].map((y) => (
              <option key={y} value={String(y)}>
                Year {y}
              </option>
            ))}
            <option value="unknown">{YEAR_UNKNOWN_LABEL}</option>
          </Select>
        </div>
        <div className="w-56">
          <Label htmlFor="crs-students-outcome">Outcome status</Label>
          <Select id="crs-students-outcome" name="outcome" defaultValue={params.outcome ?? ""}>
            <option value="">Any</option>
            {OUTCOME_STATUS_OPTIONS.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </Select>
        </div>
        <div className="w-48">
          <Label htmlFor="crs-students-major">Major</Label>
          <Input id="crs-students-major" type="search" name="major" defaultValue={params.major ?? ""} />
        </div>
        <button type="submit" className={ghostLink}>
          Apply
        </button>
        <div className="ml-auto flex flex-wrap gap-2">
          <Link href={crsRoutes.studentsCsv(base, params)} className={ghostLink}>
            <Download aria-hidden className="size-4" /> Export CSV
          </Link>
          {showGroupOutreach && params.group ? (
            <Link
              href={crsRoutes.newOutreach(base, { group: params.group, status: params.status, year: params.year })}
              className={primaryLink}
            >
              <Mail aria-hidden className="size-4" /> Start outreach to this group ({outreachCount.toLocaleString()})
            </Link>
          ) : null}
          {showYearUnknownOutreach ? (
            <Link href={crsRoutes.newOutreach(base, { year: "unknown" })} className={primaryLink}>
              <Mail aria-hidden className="size-4" /> Start outreach to these students ({mix.yearUnknown.toLocaleString()})
            </Link>
          ) : null}
        </div>
      </form>

      <Card className="overflow-hidden p-0">
        {rows.length === 0 ? (
          <EmptyState
            icon={Users}
            headingLevel={2}
            title="No students match these filters"
            description="Try another status, year, outcome status or major, or clear the search."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">
                {heading}: students {from} to {to} of {total}
              </caption>
              <thead>
                <tr className="border-b border-border-soft bg-panel-2 text-left text-xs font-semibold uppercase tracking-wide text-muted">
                  <th scope="col" className="px-4 py-3">Student</th>
                  <th scope="col" className="px-4 py-3">Year</th>
                  <th scope="col" className="px-4 py-3">Major</th>
                  <th scope="col" className="px-4 py-3">Status</th>
                  <th scope="col" className="px-4 py-3">Engagement group</th>
                  <th scope="col" className="px-4 py-3">Outcome this year</th>
                  <th scope="col" className="px-4 py-3">Outcome status</th>
                  <th scope="col" className="px-4 py-3">Last activity</th>
                  <th scope="col" className="px-4 py-3">Last outreach</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.student_id} className="border-t border-border-soft align-top">
                    <td className="px-4 py-3">
                      <Link href={crsRoutes.student(base, r.student_id)} className="font-medium text-fg underline-offset-2 hover:underline">
                        {studentName(r)}
                      </Link>
                      {r.email ? <div className="text-xs text-muted">{r.email}</div> : null}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-fg">{yearLabel(r.program_year, r.year_unknown)}</td>
                    <td className="px-4 py-3 text-fg">{r.major ?? <span className="text-faint">—</span>}</td>
                    <td className="px-4 py-3">
                      {r.status ? <StatusBadge status={r.status} /> : <span className="text-muted">No status</span>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-fg">{r.engagement_group_name ?? "—"}</div>
                      {r.engagement_group_engagement ? (
                        <div className="text-xs text-muted">{r.engagement_group_engagement}</div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-fg">{outcomeLabel(r.outcome_type)}</td>
                    <td className="px-4 py-3 text-fg">{r.outcome_status ?? "—"}</td>
                    <td className="px-4 py-3" data-testid={`last-activity-${r.student_id}`}>
                      {r.last_active_at ? (
                        <>
                          <div className="text-fg">{r.last_activity_label ?? "Activity"}</div>
                          <div className="text-xs text-muted">{formatDate(r.last_active_at, { short: true })}</div>
                        </>
                      ) : (
                        <span className="text-faint">None yet</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {r.latest_outreach_at ? (
                        <>
                          <div className="whitespace-nowrap text-fg">{formatDate(r.latest_outreach_at)}</div>
                          {r.latest_outreach_subject ? (
                            <div className="text-xs text-muted">{r.latest_outreach_subject}</div>
                          ) : null}
                        </>
                      ) : (
                        <span className="text-muted">Never</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {total > 0 ? (
        <nav aria-label="Pages" className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <p className="text-muted">
            Showing {from.toLocaleString()}–{to.toLocaleString()} of {total.toLocaleString()}
          </p>
          <div className="flex gap-2">
            {hasPrev ? (
              <Link href={crsRoutes.students(base, { ...params, page: page - 1 })} className={ghostLink}>
                <ChevronLeft aria-hidden className="size-4" /> Previous
              </Link>
            ) : null}
            {hasNext ? (
              <Link href={crsRoutes.students(base, { ...params, page: page + 1 })} className={ghostLink}>
                Next <ChevronRight aria-hidden className="size-4" />
              </Link>
            ) : null}
          </div>
        </nav>
      ) : null}

      <p className="text-xs text-faint">Scores and levels are never shown, only status and group.</p>
    </div>
  );
}
