/*
 * One student's CRS page (design: StudentDetail.dc.html). Server-safe: no state; the disclosures are
 * native <details>.
 *
 * REAL: everything. Activity and Foundation pieces come through crs-server/pending.ts and carry the sample
 * label only when the adapter answers with fixtures (`sample: true`).
 *
 * Left out of the design on purpose: Ask Stella, Career Launch Plan, Advising, Classes, Direction, the
 * student ID, "On the platform since", Class of, major, the "Record an outcome" form, and who/when set
 * the outcome status (CRS doesn't serve those).
 */
import Link from "next/link";
import { ArrowLeft, Mail } from "lucide-react";
import { Badge } from "../../Badge";
import { Card } from "../../Card";
import { cn } from "../../cn";
import type {
  CrsFoundationPiece,
  CrsHistoryRow,
  CrsOutreachMessageRow,
  CrsResultRow,
  CrsStatusRow,
  CrsStudentActivity,
  Sample,
} from "../types";
import {
  YEAR_UNKNOWN_LABEL,
  formatDate,
  initials,
  outcomeLabel,
  reasonLabel,
  schoolYearStart,
  statusOrder,
  studentName,
  yearLabel,
} from "../derive";
import { SampleDataNote, StatusBadge, crsRoutes } from "../ui";

export interface StudentDetailViewProps {
  /** "tab" when the page already has an h1 (the Admin Hub school tabs): the title becomes an h2. */
  variant?: "page" | "tab";
  base: string;
  student: CrsResultRow;
  history: CrsHistoryRow[];
  outreach: CrsOutreachMessageRow[];
  statuses: CrsStatusRow[];
  activity: Sample<CrsStudentActivity>;
  pieces: Sample<CrsFoundationPiece[]>;
  canStartOutreach: boolean;
  backHref: string;
  backLabel: string;
  /** ISO date standing in for today (tests). */
  today?: string;
  /** The school's CRS year start (v_schools.school_year_start). Without it, schoolYearStart(today). */
  yearStart?: string | null;
}

const linkButton =
  "inline-flex h-9 items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold whitespace-nowrap bg-button text-white shadow-[var(--shadow-primary)] hover:brightness-110 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-indigo/60 forced-colors:border forced-colors:border-[ButtonText]";

const byDateDesc = <T,>(at: (x: T) => string) => (a: T, b: T) => at(b).localeCompare(at(a));

/** "up" when the status got better (lower sort order), "down" when worse, else null. */
export function historyMove(row: CrsHistoryRow, order: Map<string, number>): "up" | "down" | null {
  if (!row.prev_status || !row.status || row.prev_status === row.status) return null;
  const a = order.get(row.prev_status);
  const b = order.get(row.status);
  if (a === undefined || b === undefined) return null;
  return b < a ? "up" : "down";
}

function MoveMarker({ move }: { move: "up" | "down" | null }) {
  if (!move) return null;
  return move === "up" ? (
    <span className="text-xs font-semibold text-green">↑ moved up</span>
  ) : (
    <span className="text-xs font-semibold text-red">↓ moved down</span>
  );
}

function H2({ children, sample, aside }: { children: React.ReactNode; sample?: boolean; aside?: React.ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <h2 className="flex flex-wrap items-center gap-2 font-display text-sm font-semibold text-fg">
        {children}
        {sample ? <SampleDataNote /> : null}
      </h2>
      {aside}
    </div>
  );
}

function Tile({ label, sample, children }: { label: string; sample?: boolean; children: React.ReactNode }) {
  return (
    <Card className="p-4">
      <h3 className="mb-1 flex flex-wrap items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted">
        {label}
        {sample ? <SampleDataNote /> : null}
      </h3>
      {children}
    </Card>
  );
}

type ProgressItem =
  | { kind: "history"; at: string; key: string; row: CrsHistoryRow }
  | { kind: "message"; at: string; key: string; row: CrsOutreachMessageRow };

export function StudentDetailView({
  base,
  student,
  history,
  outreach,
  statuses,
  activity,
  pieces,
  canStartOutreach,
  backHref,
  backLabel,
  today,
  yearStart: schoolYearStartIso,
  variant = "page",
}: StudentDetailViewProps) {
  const TitleTag = variant === "tab" ? "h2" : "h1";
  const name = studentName(student);
  const firstName = student.first_name?.trim() || null;
  const order = statusOrder(statuses);
  const now = today ? new Date(today) : new Date();
  const yearStart = schoolYearStartIso ? schoolYearStartIso.slice(0, 10) : schoolYearStart(now).toISOString();

  const historyDesc = [...history].sort(byDateDesc((h) => h.changed_at));
  const since = historyDesc.find(
    (h) => h.status !== h.prev_status || h.engagement_group_id !== h.prev_engagement_group_id,
  );

  const outreachDesc = [...outreach].sort(byDateDesc((m) => m.sent_at));

  const progress: ProgressItem[] = [
    ...history
      .filter((h) => h.changed_at >= yearStart)
      .map((row): ProgressItem => ({ kind: "history", at: row.changed_at, key: `h${row.history_id}`, row })),
    ...outreach
      .filter((m) => m.sent_at >= yearStart)
      .map((row): ProgressItem => ({ kind: "message", at: row.sent_at, key: `m${row.message_id}`, row })),
  ].sort((a, b) => a.at.localeCompare(b.at));

  const act = activity.data;
  const delta = act.last30 - act.prior30;
  const done = pieces.data.filter((p) => p.done);
  const missing = pieces.data.filter((p) => !p.done);

  const lastActiveAt = student.last_active_at ?? act.lastActiveAt ?? null;
  const lastActivityLabel = student.last_activity_label ?? act.lastActivityLabel ?? null;
  const apps = act.applicationsThisYear;
  const advanced = act.advancedThisYear ?? 0;
  const applicationsLine =
    apps != null
      ? `${apps} ${apps === 1 ? "application" : "applications"} this school year${advanced > 0 ? `, ${advanced} advanced` : ""}`
      : null;

  // Any student can be written to; the group's `outreach` flag only decides whether Stella drafts.
  const showMessage = Boolean(canStartOutreach);

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4 px-6 py-6">
      <Link href={backHref} className="inline-flex w-fit items-center gap-1.5 text-sm text-muted hover:text-fg">
        <ArrowLeft aria-hidden className="size-4" /> Back to {backLabel}
      </Link>

      {/* Header */}
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-4">
            <div
              aria-hidden
              className="flex size-12 shrink-0 items-center justify-center rounded-full bg-indigo/20 font-display text-base font-bold text-fg"
            >
              {initials(student)}
            </div>
            <div className="min-w-0">
              <TitleTag className="font-display text-2xl font-bold text-fg">{name}</TitleTag>
              <div className="mt-1.5 flex flex-wrap gap-2">
                <Badge>{yearLabel(student.program_year, student.year_unknown)}</Badge>
                {student.graduation_year ? <Badge>Class of {student.graduation_year}</Badge> : null}
                {student.major ? <Badge>{student.major}</Badge> : null}
                {student.outcome_status ? <Badge tone="indigo">{student.outcome_status}</Badge> : null}
              </div>
              <p className="mt-1.5 text-sm break-words text-muted">
                {[student.email, student.school_name].filter(Boolean).join(" · ") || "Email not synced yet"}
              </p>
            </div>
          </div>
          {showMessage ? (
            <Link
              href={crsRoutes.newOutreach(base, {
                group: student.engagement_group_id,
                status: student.status,
                year: student.year_unknown ? "unknown" : student.program_year,
                student: student.student_id,
              })}
              className={linkButton}
            >
              <Mail aria-hidden className="size-4" /> Message {firstName ?? "this student"}
            </Link>
          ) : null}
        </div>
        <div className="mt-4 border-t border-border-soft pt-4">
          <p className="flex flex-wrap items-center gap-2 text-sm text-fg">
            {student.status ? (
              <StatusBadge status={student.status} />
            ) : (
              <Badge>{YEAR_UNKNOWN_LABEL}</Badge>
            )}
            {student.engagement_group_name ? <span className="font-semibold">{student.engagement_group_name}</span> : null}
            {since ? <span className="text-muted">since {formatDate(since.changed_at)}</span> : null}
          </p>
          {!student.status ? (
            <p className="mt-1 text-sm text-muted">No status until CRS can place this student in a year.</p>
          ) : null}
          {student.engagement_group_engagement ? (
            <p className="mt-1 text-sm text-muted">Recommended: {student.engagement_group_engagement}</p>
          ) : null}
        </div>
      </Card>

      {/* Pulse tiles */}
      <section aria-labelledby="crs-student-pulse">
        <h2 id="crs-student-pulse" className="sr-only">
          At a glance
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Tile label="Last active">
            {lastActiveAt ? (
              <>
                <div className="font-display text-2xl font-bold text-fg">{formatDate(lastActiveAt)}</div>
                {lastActivityLabel ? <div className="text-xs text-muted">{lastActivityLabel}</div> : null}
              </>
            ) : (
              <div className="font-display text-2xl font-bold text-fg">No activity yet</div>
            )}
          </Tile>
          <Tile label="Actions, last 30 days" sample={activity.sample}>
            <div className="font-display text-2xl font-bold text-fg">{act.last30}</div>
            <div className="text-xs text-muted">
              {delta > 0 ? `↑ from ${act.prior30}` : delta < 0 ? `↓ from ${act.prior30}` : `Same as the 30 days before`}
            </div>
          </Tile>
          <Tile label="Foundation pieces" sample={pieces.sample}>
            <div className="font-display text-2xl font-bold text-fg">
              {done.length} of {pieces.data.length}
            </div>
            <div className="text-xs text-muted">
              {missing.length ? `Missing: ${missing.map((p) => p.label.toLowerCase()).join(", ")}` : "All in place"}
            </div>
          </Tile>
          <Tile label="Outcome this school year">
            <div className="font-display text-2xl font-bold text-fg">{outcomeLabel(student.outcome_type)}</div>
            <div className="text-xs text-muted">{applicationsLine ? `${applicationsLine} · resets each Fall` : "Resets each Fall"}</div>
          </Tile>
        </div>
      </section>

      {/* Progress this school year */}
      <Card>
        <H2>Progress this school year</H2>
        {progress.length === 0 ? (
          <p className="text-sm text-muted">No changes or messages yet this school year.</p>
        ) : (
          <ol className="flex gap-3 overflow-x-auto pb-2" aria-label="Changes and messages this school year">
            {progress.map((item) =>
              item.kind === "history" ? (
                <li key={item.key} className="w-56 shrink-0 rounded-lg border border-border bg-panel-2 p-3 text-sm">
                  <div className="text-xs text-muted">{formatDate(item.at)}</div>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <StatusBadge status={item.row.status} />
                    <MoveMarker move={historyMove(item.row, order)} />
                  </div>
                  {item.row.engagement_group_name ? (
                    <div className="mt-1 font-medium text-fg">{item.row.engagement_group_name}</div>
                  ) : null}
                  <div className="text-xs text-muted">{reasonLabel(item.row.reason)}</div>
                </li>
              ) : (
                <li key={item.key} className="w-56 shrink-0 rounded-lg border border-border bg-panel-2 p-3 text-sm">
                  <div className="text-xs text-muted">{formatDate(item.at)}</div>
                  <div className="mt-1 text-xs font-semibold uppercase tracking-wide text-muted">Message</div>
                  <div className="mt-0.5 text-fg">{item.row.subject ?? "(no subject)"}</div>
                  {item.row.actor_name ? <div className="text-xs text-muted">{item.row.actor_name}</div> : null}
                </li>
              ),
            )}
          </ol>
        )}
        <details className="mt-3">
          <summary className="cursor-pointer text-sm font-medium text-fg">Full history ({history.length})</summary>
          {historyDesc.length === 0 ? (
            <p className="mt-2 text-sm text-muted">No history yet.</p>
          ) : (
            <div className="mt-2 overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">Every status and group change for {name}</caption>
                <thead>
                  <tr className="border-b border-border-soft text-left text-xs font-semibold uppercase tracking-wide text-muted">
                    <th scope="col" className="px-3 py-2">Date</th>
                    <th scope="col" className="px-3 py-2">Status</th>
                    <th scope="col" className="px-3 py-2">Group</th>
                    <th scope="col" className="px-3 py-2">Why</th>
                  </tr>
                </thead>
                <tbody>
                  {historyDesc.map((h) => (
                    <tr key={h.history_id} className="border-t border-border-soft">
                      <td className="px-3 py-2 whitespace-nowrap text-fg">{formatDate(h.changed_at)}</td>
                      <td className="px-3 py-2">
                        <span className="flex flex-wrap items-center gap-2">
                          <StatusBadge status={h.status} />
                          <MoveMarker move={historyMove(h, order)} />
                        </span>
                      </td>
                      <td className="px-3 py-2 text-fg">{h.engagement_group_name ?? "—"}</td>
                      <td className="px-3 py-2 text-muted">{reasonLabel(h.reason)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </details>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Recent activity */}
        <Card>
          <H2 sample={activity.sample}>Recent activity</H2>
          {act.items.length === 0 ? (
            <p className="text-sm text-muted">No counted actions yet.</p>
          ) : (
            <ul className="divide-y divide-border-soft">
              {act.items.map((a, i) => (
                <li key={i} className="grid grid-cols-[4rem_1fr_auto] items-baseline gap-3 py-2 text-sm">
                  <span className="text-xs text-muted">{formatDate(a.at, { short: true })}</span>
                  <span className="text-fg">{a.label}</span>
                  <span className="text-xs whitespace-nowrap text-muted">{a.area}</span>
                </li>
              ))}
            </ul>
          )}
          <h3 className="mt-4 mb-2 text-xs font-medium uppercase tracking-wide text-muted">Last 30 days, by area</h3>
          <ul className="space-y-1 text-sm">
            {act.byArea30.map((b) => (
              <li key={b.area} className="flex justify-between gap-3">
                <span className="text-fg">{b.area}</span>
                <span className="font-semibold text-fg">{b.count}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-faint">Counted actions only. Opening a tile or dismissing a job isn&apos;t listed.</p>
        </Card>

        <div className="flex flex-col gap-4">
          {/* Foundation pieces */}
          <Card>
            <H2 sample={pieces.sample} aside={<span className="text-xs text-muted">{done.length} of {pieces.data.length} in place</span>}>
              Foundation pieces
            </H2>
            <ul className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {pieces.data.map((p) => (
                <li
                  key={p.id}
                  className={cn(
                    "flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm",
                    p.done ? "bg-panel-2 text-fg" : "border border-dashed border-border text-muted",
                  )}
                >
                  <span aria-hidden>{p.done ? "✓" : "○"}</span>
                  {p.label}
                  <span className={p.done ? "sr-only" : "text-xs"}>{p.done ? "(in place)" : "missing"}</span>
                  {p.done && p.since ? (
                    <span className="ml-auto text-xs text-muted">since {formatDate(p.since, { short: true })}</span>
                  ) : null}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-faint">Once in place, a piece stays counted, even if it is later removed.</p>
          </Card>

          {/* Outcome (real) */}
          <Card>
            <H2 aside={<span className="text-xs text-muted">Resets each Fall term start</span>}>Outcome this school year</H2>
            <dl className="space-y-3 text-sm">
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-muted">Outcome</dt>
                <dd className="text-fg">{outcomeLabel(student.outcome_type)}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-muted">Outcome status</dt>
                <dd className="text-fg">{student.outcome_status ?? "Not set"}</dd>
                <dd className="text-xs text-muted">Set by the student in the Student Hub</dd>
              </div>
              {applicationsLine ? (
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-muted">Applications</dt>
                  <dd className="text-fg">{applicationsLine}</dd>
                </div>
              ) : null}

            </dl>
          </Card>
        </div>
      </div>

      {/* Outreach history (real) */}
      <Card>
        <H2
          aside={
            <span className="text-xs text-muted" data-testid="last-outreach">
              Last outreach: {student.latest_outreach_at ? formatDate(student.latest_outreach_at) : "never"}
            </span>
          }
        >
          Outreach history
        </H2>
        {outreachDesc.length === 0 ? (
          <p className="text-sm text-muted">No outreach to {firstName ?? "this student"} yet.</p>
        ) : (
          <ul className="divide-y divide-border-soft">
            {outreachDesc.map((m) => (
              <li key={m.message_id} className="py-2">
                <details>
                  <summary className="cursor-pointer text-sm text-fg">
                    <span className="text-muted">{formatDate(m.sent_at)}</span> · {m.subject ?? "(no subject)"}
                  </summary>
                  <div className="mt-2 rounded-lg border border-border bg-panel-2 p-3 text-sm">
                    <div className="font-semibold text-fg">{m.subject ?? "(no subject)"}</div>
                    <div className="mt-2 whitespace-pre-wrap text-fg">{m.body ?? ""}</div>
                    <div className="mt-3 text-xs text-muted">
                      Exported by {m.actor_name ?? "unknown"} · {formatDate(m.sent_at)}
                    </div>
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
