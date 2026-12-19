"use client";

/*
 * New outreach: compose (OutreachCompose.dc.html), then review and export (OutreachReview.dc.html).
 *
 * SAMPLE. The outreach API is off on QA, so drafting, approving and exporting run on sample drafts
 * (crs-server/pending.ts startOutreachJob / draftBroadcast) for REAL students. Nothing is saved and
 * nothing is sent: the CSV is built in the browser, every subject is prefixed "[SAMPLE - do not send] "
 * and the file name starts "SAMPLE-". Outreach is export-only even when live: staff send the CSV from
 * their own email service.
 *
 * `startJob` and `redraft` are server actions the hub page passes in (the hub wraps startOutreachJob and
 * draftBroadcast with its CRS client).
 */
import { useId, useMemo, useState } from "react";
import Link from "next/link";
import { MailX } from "lucide-react";
import { Badge } from "../../Badge";
import { Button } from "../../Button";
import { Card } from "../../Card";
import { EmptyState } from "../../EmptyState";
import { Modal } from "../../Modal";
import { Field, Input, Textarea } from "../../form";
import type {
  CrsDraftState,
  CrsGroupContext,
  CrsGroupRow,
  CrsOutreachDraft,
  CrsOutreachJobDraft,
  Sample,
} from "../types";
import { EXPORT_HEADER, draftsToCsv, formatDateTime, isoDate, studentName } from "../derive";
import { SampleDataNote, StatusBadge, crsRoutes } from "../ui";
import { MERGE_FIELDS, fillMergeFields, jobYear } from "./outreachShared";

export const SAMPLE_SUBJECT_PREFIX = "[SAMPLE - do not send] ";

/** A real student the job is for (v_result_current columns). */
export interface OutreachFlowStudent {
  student_id: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  school_name: string | null;
  program_year: number | null;
}

/** What the `startJob` server action receives: startOutreachJob's input (crs-server/pending.ts). */
export interface StartJobInput {
  mode: "broadcast" | "personalized";
  groupId: string;
  groupName: string;
  /** "" for year-unknown students (no status). */
  status: string;
  programYear: number | null;
  startedBy: string;
  students: OutreachFlowStudent[];
  /** Broadcast only: the edited subject and message, merge fields unfilled. */
  subject?: string;
  body?: string;
}

export interface OutreachFlowProps {
  base: string;
  group: CrsGroupRow;
  status: string | null;
  programYear: number | "unknown" | null;
  students: OutreachFlowStudent[];
  senderName: string;
  context: Sample<CrsGroupContext>;
  initialDraft: Sample<{ subject: string; body: string }>;
  startJob: (input: StartJobInput) => Promise<Sample<CrsOutreachJobDraft>>;
  redraft: () => Promise<Sample<{ subject: string; body: string }>>;
}

const STATE_BADGE: Record<CrsDraftState, { label: string; tone: "muted" | "yellow" | "green" | "red" | "indigo" }> = {
  draft: { label: "Draft", tone: "muted" },
  edited: { label: "Edited", tone: "yellow" },
  approved: { label: "Approved", tone: "green" },
  failed: { label: "Failed", tone: "red" },
  exported: { label: "Exported", tone: "indigo" },
};

const PERSONAL_SAMPLE_BODY = `Hi {{first_name}},

This is a sample personal message. When CRS drafting is switched on, Stella writes it from your recent activity on the platform.

{{sender_name}}
Career Services, {{school_name}}`;

function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "group";
}

function opening(body: string): string {
  const flat = body.replace(/\s+/g, " ").trim();
  return flat.length > 110 ? `${flat.slice(0, 110)}…` : flat;
}

/** The sample CSV: approved drafts, every subject prefixed so nobody sends it by mistake. */
export function sampleCsv(drafts: CrsOutreachDraft[]): string {
  return draftsToCsv(drafts.map((d) => ({ ...d, subject: `${SAMPLE_SUBJECT_PREFIX}${d.subject}` })));
}

export function sampleCsvFileName(groupName: string, today: Date = new Date()): string {
  return `SAMPLE-outreach-${slug(groupName)}-${isoDate(today)}.csv`;
}

export function OutreachFlow({
  base,
  group,
  status,
  programYear,
  students,
  senderName,
  context,
  initialDraft,
  startJob,
  redraft,
}: OutreachFlowProps) {
  const year = programYear === "unknown" ? null : programYear;
  const yearText = jobYear(year);
  const backHref = crsRoutes.students(base, {
    group: group.engagement_group_id,
    status: status ?? undefined,
    year: programYear ?? undefined,
  });

  const [phase, setPhase] = useState<"compose" | "review">("compose");
  const [mode, setMode] = useState<"broadcast" | "personalized">("broadcast");
  const [subject, setSubject] = useState(initialDraft.data.subject);
  const [body, setBody] = useState(initialDraft.data.body);
  const [showPreview, setShowPreview] = useState(false);
  const [busy, setBusy] = useState<null | "redraft" | "create">(null);
  const [error, setError] = useState<string | null>(null);
  const [job, setJob] = useState<CrsOutreachJobDraft | null>(null);
  const [drafts, setDrafts] = useState<CrsOutreachDraft[]>([]);
  const [editing, setEditing] = useState<CrsOutreachDraft | null>(null);
  const [editSubject, setEditSubject] = useState("");
  const [editBody, setEditBody] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const modeName = useId();

  const counts = useMemo(() => {
    const c = { draft: 0, edited: 0, approved: 0, failed: 0, exported: 0 };
    for (const d of drafts) c[d.state] += 1;
    return c;
  }, [drafts]);

  const banner = (
    <div
      role="note"
      className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-yellow/60 bg-yellow/10 px-4 py-3 text-sm text-fg"
    >
      <SampleDataNote>Sample</SampleDataNote>
      <span>
        Sample: outreach drafting is off on QA. Names and emails are real; drafts are sample text; nothing is saved.
      </span>
    </div>
  );

  if (students.length === 0 || group.outreach === false) {
    return (
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-6 py-6">
        <Link href={backHref} className="text-sm text-indigo underline-offset-2 hover:underline">
          ← Back to the group
        </Link>
        <h1 className="font-display text-2xl font-bold text-fg">New outreach</h1>
        <Card>
          <EmptyState
            icon={MailX}
            headingLevel={2}
            title={group.outreach === false ? `Outreach is off for ${group.name}` : "No students to write to"}
            description={
              group.outreach === false
                ? "This group has outreach switched off (Not Started students haven't signed in yet). Pick another group."
                : `No students are in ${group.name} for ${status ?? "this status"} · ${yearText} right now.`
            }
          />
        </Card>
      </div>
    );
  }

  const first = students[0];
  const fill = (text: string, s: OutreachFlowStudent) => fillMergeFields(text, { ...s, sender_name: senderName });

  async function onRedraft() {
    setBusy("redraft");
    setError(null);
    try {
      const d = await redraft();
      setSubject(d.data.subject);
      setBody(d.data.body);
    } catch {
      setError("A new draft couldn't be made. Try again.");
    } finally {
      setBusy(null);
    }
  }

  async function onCreate() {
    setBusy("create");
    setError(null);
    try {
      const res = await startJob({
        mode,
        groupId: group.engagement_group_id,
        groupName: group.name,
        status: status ?? "",
        programYear: year,
        startedBy: senderName,
        students,
        ...(mode === "broadcast" ? { subject, body } : {}),
      });
      setJob(res.data);
      setDrafts(res.data.drafts);
      setNotice(null);
      setPhase("review");
    } catch {
      setError("The messages couldn't be created. Try again.");
    } finally {
      setBusy(null);
    }
  }

  function update(id: string, patch: Partial<CrsOutreachDraft>) {
    setDrafts((ds) => ds.map((d) => (d.draft_id === id ? { ...d, ...patch } : d)));
  }

  function retry(d: CrsOutreachDraft) {
    const s = students.find((x) => x.student_id === d.student_id) ?? {
      ...d,
      school_name: null,
      program_year: null,
    };
    const broadcast = job?.mode === "broadcast";
    update(d.draft_id, {
      subject: broadcast ? fill(subject, s) : "A next step for this term",
      body: fill(broadcast ? body : PERSONAL_SAMPLE_BODY, s),
      state: "draft",
      error: undefined,
    });
  }

  function openEdit(d: CrsOutreachDraft) {
    setEditing(d);
    setEditSubject(d.subject);
    setEditBody(d.body);
  }

  function saveEdit() {
    if (!editing) return;
    update(editing.draft_id, { subject: editSubject, body: editBody, state: "edited" });
    setEditing(null);
  }

  function approveAll() {
    setDrafts((ds) => ds.map((d) => (d.state === "draft" || d.state === "edited" ? { ...d, state: "approved" } : d)));
  }

  function exportApproved() {
    const approved = drafts.filter((d) => d.state === "approved");
    if (approved.length === 0) return;
    const csv = sampleCsv(approved);
    const name = sampleCsvFileName(group.name);
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    const ids = new Set(approved.map((d) => d.draft_id));
    setDrafts((ds) => ds.map((d) => (ids.has(d.draft_id) ? { ...d, state: "exported" } : d)));
    setNotice(`Exported ${approved.length} sample ${approved.length === 1 ? "message" : "messages"} to ${name}. Nothing was saved or sent.`);
  }

  // -------------------------------------------------------------------------------------------------
  // Review and export
  // -------------------------------------------------------------------------------------------------
  if (phase === "review" && job) {
    const total = drafts.length;
    const drafted = total - counts.failed;
    const stats: { label: string; value: string }[] = [
      { label: "Drafted", value: `${drafted} of ${total}` },
      { label: "Approved", value: String(counts.approved) },
      { label: "Edited, not approved", value: String(counts.edited) },
      { label: "Not looked at", value: String(counts.draft) },
      { label: "Couldn't draft", value: String(counts.failed) },
    ];
    if (counts.exported > 0) stats.push({ label: "Exported", value: String(counts.exported) });

    return (
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-6 py-6">
        {banner}
        <button
          type="button"
          onClick={() => setPhase("compose")}
          className="self-start text-sm text-indigo underline-offset-2 hover:underline"
        >
          ← Back to the draft
        </button>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-bold text-fg">Review and export</h1>
            <p className="mt-0.5 text-sm text-muted">
              {job.mode === "broadcast" ? "One message for the group" : "Personal messages"} · {group.name} · {yearText} ·
              started by {job.started_by}, {formatDateTime(job.started_at)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="ghost" onClick={approveAll} disabled={counts.draft + counts.edited === 0}>
              Approve all drafts
            </Button>
            <Button onClick={exportApproved} disabled={counts.approved === 0}>
              Export {counts.approved} approved (CSV)
            </Button>
          </div>
        </div>

        <div role="status" aria-live="polite" className="text-sm text-fg empty:hidden">
          {notice}
        </div>

        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {stats.map((s) => (
            <Card key={s.label} className="p-4">
              <dt className="text-[11px] font-medium uppercase tracking-wide text-muted">{s.label}</dt>
              <dd className="mt-1 font-display text-xl font-bold text-fg" data-testid={`count-${s.label}`}>
                {s.value}
              </dd>
            </Card>
          ))}
        </dl>

        <Card className="overflow-x-auto p-0">
          <table className="w-full border-separate border-spacing-0 text-sm">
            <caption className="sr-only">Drafted messages</caption>
            <thead>
              <tr>
                {["Student", "Subject and opening", "State", "Actions"].map((h) => (
                  <th
                    key={h}
                    scope="col"
                    className="bg-panel-2 px-3.5 py-2.5 text-left text-[11px] font-medium uppercase tracking-wide text-muted"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {drafts.map((d) => {
                const name = studentName(d);
                const badge = STATE_BADGE[d.state];
                return (
                  <tr key={d.draft_id} data-testid={`draft-${d.student_id}`}>
                    <th scope="row" className="border-t border-border-soft px-3.5 py-2.5 text-left align-top font-medium text-fg">
                      {name}
                      <div className="text-xs font-normal text-muted">{d.email || "Email not synced yet"}</div>
                    </th>
                    <td className="border-t border-border-soft px-3.5 py-2.5 align-top">
                      {d.state === "failed" ? (
                        <span className="text-muted">{d.error ?? "The draft couldn't be made."}</span>
                      ) : (
                        <>
                          <div className="font-semibold text-fg">{d.subject}</div>
                          <div className="mt-0.5 text-xs text-muted">{opening(d.body)}</div>
                        </>
                      )}
                    </td>
                    <td className="border-t border-border-soft px-3.5 py-2.5 align-top">
                      <Badge tone={badge.tone}>{badge.label}</Badge>
                    </td>
                    <td className="border-t border-border-soft px-3.5 py-2.5 align-top">
                      <div className="flex flex-wrap gap-2">
                        {d.state === "failed" ? (
                          <Button size="sm" variant="ghost" onClick={() => retry(d)} aria-label={`Try again for ${name}`}>
                            Try again
                          </Button>
                        ) : d.state === "exported" ? (
                          <span className="text-xs text-muted">Exported, can&apos;t be edited</span>
                        ) : (
                          <>
                            <Button size="sm" variant="ghost" onClick={() => openEdit(d)} aria-label={`Edit message to ${name}`}>
                              Edit
                            </Button>
                            {d.state !== "approved" ? (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => update(d.draft_id, { state: "approved" })}
                                aria-label={`Approve message to ${name}`}
                              >
                                Approve
                              </Button>
                            ) : null}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
        <p className="text-xs text-faint">
          Only approved messages are exported. An exported message is marked exported and can&apos;t be edited. Send
          them from your own email service: the platform can&apos;t see whether they were sent or opened.
        </p>

        <Modal
          open={editing !== null}
          onClose={() => setEditing(null)}
          title={editing ? `Edit message to ${studentName(editing)}` : "Edit message"}
          width="max-w-2xl"
          footer={
            <>
              <Button variant="subtle" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button onClick={saveEdit}>Save</Button>
            </>
          }
        >
          <Field label="Subject">
            <Input value={editSubject} onChange={(e) => setEditSubject(e.target.value)} />
          </Field>
          <Field label="Message">
            <Textarea rows={12} value={editBody} onChange={(e) => setEditBody(e.target.value)} />
          </Field>
        </Modal>
      </div>
    );
  }

  // -------------------------------------------------------------------------------------------------
  // Compose
  // -------------------------------------------------------------------------------------------------
  const ctx = context.data;
  const used: { label: string; value: string }[] = [
    { label: "Students", value: String(ctx.students) },
    { label: "With an application (180 days)", value: String(ctx.withApplication180) },
    { label: "With an internship request", value: String(ctx.withInternshipRequest) },
    { label: "Saw an advisor (180 days)", value: String(ctx.sawAdvisor180) },
    { label: "Most often missing", value: ctx.mostOftenMissing ?? "—" },
  ];

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4 px-6 py-6">
      {banner}
      <Link href={backHref} className="self-start text-sm text-indigo underline-offset-2 hover:underline">
        ← Back to the group
      </Link>
      <div>
        <h1 className="font-display text-2xl font-bold text-fg">New outreach</h1>
        <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-sm text-muted">
          To: <b className="text-fg">{group.name}</b> · {yearText} ·{" "}
          <b className="text-fg">
            {students.length} {students.length === 1 ? "student" : "students"}
          </b>
          {status ? (
            <>
              {" "}
              · <StatusBadge status={status} />
            </>
          ) : null}
        </p>
      </div>

      <fieldset className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <legend className="sr-only">Kind of message</legend>
        {(
          [
            {
              value: "broadcast",
              title: "One message for the group",
              text: "Stella drafts one message from what the group has in common. You edit it; each student's name and details are filled in when you export.",
            },
            {
              value: "personalized",
              title: "A personal message for each student",
              text: "Stella drafts one message per student from their own platform activity. You review and edit each one.",
            },
          ] as const
        ).map((o) => (
          <label
            key={o.value}
            className={`flex cursor-pointer gap-3 rounded-xl border bg-panel p-4 ${
              mode === o.value ? "border-indigo" : "border-border"
            }`}
          >
            <input
              type="radio"
              name={modeName}
              value={o.value}
              checked={mode === o.value}
              onChange={() => setMode(o.value)}
              className="mt-1"
            />
            <span>
              <span className="block text-sm font-semibold text-fg">{o.title}</span>
              <span className="mt-0.5 block text-xs text-muted">{o.text}</span>
            </span>
          </label>
        ))}
      </fieldset>

      {error ? (
        <p role="alert" className="text-sm text-red">
          {error}
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card>
          {mode === "broadcast" ? (
            <>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-fg">
                  Draft <SampleDataNote />
                </h2>
                <Button size="sm" variant="ghost" onClick={onRedraft} disabled={busy !== null}>
                  {busy === "redraft" ? "Drafting…" : "↻ New draft"}
                </Button>
              </div>
              <Field label="Subject">
                <Input value={subject} onChange={(e) => setSubject(e.target.value)} />
              </Field>
              <Field label="Message">
                <Textarea rows={14} value={body} onChange={(e) => setBody(e.target.value)} />
              </Field>
              <p className="text-xs text-muted">
                Filled in for each student:{" "}
                {MERGE_FIELDS.map((f) => (
                  <code key={f} className="mr-1 rounded bg-chip px-1 py-0.5 text-[11px] text-fg">
                    {`{{${f}}}`}
                  </code>
                ))}
              </p>
              {showPreview ? (
                <section aria-labelledby="oc-preview" className="mt-4 rounded-lg border border-border-soft bg-panel-2 p-4">
                  <h3 id="oc-preview" className="text-xs font-semibold uppercase tracking-wide text-muted">
                    Preview for {studentName(first)}
                  </h3>
                  <p className="mt-2 text-sm font-semibold text-fg" data-testid="preview-subject">
                    {fill(subject, first)}
                  </p>
                  <p className="mt-2 whitespace-pre-wrap text-sm text-fg" data-testid="preview-body">
                    {fill(body, first)}
                  </p>
                </section>
              ) : null}
            </>
          ) : (
            <>
              <h2 className="mb-2 font-display text-sm font-semibold text-fg">Personal messages</h2>
              <p className="text-sm text-muted">
                Stella drafts a message for each of the {students.length} students when you create them. You review,
                edit and approve each one on the next screen.
              </p>
            </>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {mode === "broadcast" ? (
              <Button variant="ghost" onClick={() => setShowPreview((v) => !v)} aria-expanded={showPreview}>
                {showPreview ? "Hide preview" : "Preview for one student"}
              </Button>
            ) : null}
            <Button
              onClick={onCreate}
              disabled={busy !== null || (mode === "broadcast" && (!subject.trim() || !body.trim()))}
            >
              {busy === "create" ? "Creating…" : `Create ${students.length} ${students.length === 1 ? "message" : "messages"}`}
            </Button>
          </div>
        </Card>

        <div className="flex flex-col gap-4">
          <Card>
            <h2 className="mb-1 flex items-center gap-2 font-display text-sm font-semibold text-fg">
              What Stella used <SampleDataNote />
            </h2>
            <p className="mb-3 text-xs text-muted">The group as a whole. No names or individual details.</p>
            <dl className="space-y-1.5 text-sm">
              {used.map((u) => (
                <div key={u.label} className="flex justify-between gap-3">
                  <dt className="text-muted">{u.label}</dt>
                  <dd className="font-semibold text-fg">{u.value}</dd>
                </div>
              ))}
            </dl>
          </Card>
          <Card>
            <h2 className="mb-3 font-display text-sm font-semibold text-fg">How it goes out</h2>
            <dl className="space-y-1.5 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Format</dt>
                <dd className="text-right font-semibold text-fg">CSV, one row per student</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Columns</dt>
                <dd className="text-right font-semibold text-fg">{EXPORT_HEADER.join(", ")}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Signed as</dt>
                <dd className="text-right font-semibold text-fg">{senderName}</dd>
              </div>
            </dl>
            <p className="mt-3 text-xs text-muted">
              The platform doesn&apos;t send email. Import the CSV into your email service (mail merge, Handshake,
              Outlook) and send from there. Each export is recorded in outreach history under your name.
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}
