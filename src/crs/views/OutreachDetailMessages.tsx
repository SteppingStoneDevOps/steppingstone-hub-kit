"use client";

/*
 * The message list and the selected message on the outreach detail screen (OutreachDetail.dc.html).
 * The only client state on that screen: which message is open.
 */
import { useState } from "react";
import Link from "next/link";
import { Card } from "../../Card";
import type { CrsOutreachMessageRow } from "../types";
import { formatDateTime, studentName } from "../derive";
import { crsRoutes } from "../ui";

export interface OutreachStudentContact {
  first_name: string | null;
  last_name: string | null;
  email: string | null;
}

export function OutreachDetailMessages({
  base,
  messages,
  students,
}: {
  base: string;
  messages: CrsOutreachMessageRow[];
  /** student_id -> name and email (from getStudentsByIds). */
  students: Record<string, OutreachStudentContact>;
}) {
  const [selectedId, setSelectedId] = useState(messages[0]?.message_id ?? null);
  const selected = messages.find((m) => m.message_id === selectedId) ?? messages[0] ?? null;
  const contact = (id: string): OutreachStudentContact =>
    students[id] ?? { first_name: null, last_name: null, email: null };

  if (!selected) {
    return (
      <Card>
        <p className="text-sm text-muted">No messages are recorded for this export.</p>
      </Card>
    );
  }
  const who = contact(selected.student_id);
  const editedCount = messages.filter((m) => m.edited).length;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
      <Card className="p-0">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border-soft px-4 py-3">
          <h2 className="text-sm font-semibold text-fg">Messages ({messages.length})</h2>
          {editedCount > 0 ? <span className="text-xs text-muted">{editedCount} edited before approval</span> : null}
        </div>
        <ul className="max-h-[32rem] overflow-y-auto" aria-label="Messages in this export">
          {messages.map((m) => {
            const on = m.message_id === selected.message_id;
            return (
              <li key={m.message_id}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => setSelectedId(m.message_id)}
                  className={`block w-full border-b border-border-soft px-4 py-2.5 text-left transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-indigo ${
                    on ? "bg-panel-2 shadow-[inset_3px_0_0_var(--color-indigo)]" : ""
                  }`}
                >
                  <span className="block text-sm font-semibold text-fg">{studentName(contact(m.student_id))}</span>
                  <span className="mt-0.5 block truncate text-xs text-muted">
                    {m.subject || "(no subject)"}
                    {m.edited ? " · edited" : ""}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </Card>

      <Card>
        <h2 className="sr-only">Selected message</h2>
        <dl className="space-y-3 text-sm">
          <div>
            <dt className="text-[11px] font-medium uppercase tracking-wide text-muted">To</dt>
            <dd className="mt-0.5 text-fg">
              {studentName(who)} · {who.email ?? "Email not synced yet"}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-medium uppercase tracking-wide text-muted">Subject</dt>
            <dd className="mt-0.5 font-semibold text-fg" data-testid="detail-subject">
              {selected.subject ?? ""}
            </dd>
          </div>
          <div>
            <dt className="sr-only">Body</dt>
            <dd
              className="whitespace-pre-wrap rounded-lg border border-border-soft bg-panel-2 p-4 leading-relaxed text-fg"
              data-testid="detail-body"
            >
              {selected.body ?? ""}
            </dd>
          </div>
        </dl>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
          {selected.edited ? (
            <span>Edited before approval{selected.edited_by_name ? ` by ${selected.edited_by_name}` : ""}</span>
          ) : null}
          {selected.approved_at ? (
            <span>
              {selected.approved_by_name
                ? `Approved by ${selected.approved_by_name}, ${formatDateTime(selected.approved_at)}`
                : `Approved ${formatDateTime(selected.approved_at)}`}
            </span>
          ) : null}
          <span>Exported {formatDateTime(selected.sent_at)}</span>
          <Link
            href={crsRoutes.student(base, selected.student_id)}
            className="text-indigo underline-offset-2 hover:underline"
          >
            Open {who.first_name ? `${who.first_name}'s` : "the student's"} page
          </Link>
        </div>
      </Card>
    </div>
  );
}
