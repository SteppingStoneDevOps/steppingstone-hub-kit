/*
 * One export (design: OutreachDetail.dc.html). REAL: v_outreach_jobs + v_outreach_history, and the
 * "Since then" effect (getOutreachEffect, v_outreach_effect). The sample label shows only if the adapter
 * answers with fixtures.
 */
import Link from "next/link";
import { Card } from "../../Card";
import type { CrsGroupRow, CrsOutreachEffect, CrsOutreachJobRow, CrsOutreachMessageRow, Sample } from "../types";
import { formatDate, formatDateTime } from "../derive";
import { SampleDataNote, crsRoutes } from "../ui";
import { OutreachDetailMessages, type OutreachStudentContact } from "./OutreachDetailMessages";
import { groupName, groupNames, jobYear } from "./outreachShared";

export type { OutreachStudentContact };

export interface OutreachDetailViewProps {
  /** "tab" when the page already has an h1 (the Admin Hub school tabs): the title becomes an h2. */
  variant?: "page" | "tab";
  base: string;
  job: CrsOutreachJobRow;
  messages: CrsOutreachMessageRow[];
  /** student_id -> name and email. */
  students: Record<string, OutreachStudentContact>;
  groups: CrsGroupRow[];
  /** v_outreach_effect for this job (getOutreachEffect). */
  effect?: Sample<CrsOutreachEffect>;
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Card className="p-4">
      <dt className="text-[11px] font-medium uppercase tracking-wide text-muted">{label}</dt>
      <dd className="mt-1 text-sm text-fg">{children}</dd>
    </Card>
  );
}

export function OutreachDetailView({ base, job, messages, students, groups, effect, variant = "page" }: OutreachDetailViewProps) {
  const TitleTag = variant === "tab" ? "h2" : "h1";
  const group = groupName(groupNames(groups), job.engagement_group_id);
  const title = job.mode === "broadcast" ? `One message to ${group}` : `Personal messages to ${group}`;
  const statusYear = [job.status, jobYear(job.program_year)].filter(Boolean).join(" · ");

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4 px-6 py-6">
      <Link href={crsRoutes.outreach(base)} className="text-sm text-indigo underline-offset-2 hover:underline">
        ← Outreach history
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <TitleTag className="font-display text-2xl font-bold text-fg">{title}</TitleTag>
          <p className="mt-0.5 text-sm text-muted">
            Exported {formatDate(job.last_at)} · {job.students} {job.students === 1 ? "student" : "students"} ·{" "}
            {statusYear}
          </p>
        </div>
        <a
          href={crsRoutes.outreachCsv(base, job.job_id)}
          className="inline-flex h-9 items-center rounded-full border border-border px-4 text-sm font-semibold text-fg hover:bg-hover focus-visible:ring-2 focus-visible:ring-indigo/60"
        >
          Download the CSV again
        </a>
      </div>

      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Fact label="Kind">
          {job.mode === "broadcast" ? "One message for the group" : "A personal message for each student"}
          {job.mode === "broadcast" && job.subject ? (
            <div className="mt-0.5 text-xs text-muted">{job.subject}</div>
          ) : null}
        </Fact>
        <Fact label="Started">
          {job.sender_name ?? job.started_by ?? "—"}
          <div className="mt-0.5 text-xs text-muted">{formatDateTime(job.created_at)}</div>
        </Fact>
        <Fact label="Approved and exported">
          {job.exported_by ?? "—"}
          {job.approved != null ? (
            <div className="mt-0.5 text-xs text-muted" data-testid="approved-line">
              {job.approved} approved, {job.edited ?? 0} edited before approval
            </div>
          ) : null}
          <div className="mt-0.5 text-xs text-muted">
            {job.exported} exported · {formatDateTime(job.first_exported_at ?? job.last_at)}
          </div>
        </Fact>
        <Fact label="Since then">
          {effect ? (
            <>
              {effect.sample ? <SampleDataNote className="mb-1" /> : null}
              <div>
                {effect.data.moved_up == null
                  ? "Too soon to tell"
                  : `${effect.data.moved_up} of ${effect.data.reached} moved up`}
              </div>
              <div className="mt-0.5 text-xs text-muted">
                {effect.data.moved_up == null ? "Shown 30 days after the export" : "a status, since the export"}
              </div>
            </>
          ) : (
            <span className="text-muted">Not available yet</span>
          )}
        </Fact>
      </dl>

      <OutreachDetailMessages base={base} messages={messages} students={students} />

      <p className="text-xs text-faint">
        What you see is exactly what went into the CSV. An exported message can&apos;t be changed. Only messages
        that were approved and exported are kept here.
      </p>
    </div>
  );
}
