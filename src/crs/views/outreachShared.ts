/*
 * Small helpers the outreach and settings views share. Pure and client-safe.
 *
 * `fillMergeFields` lives here (client-safe); crs-server/pending.ts re-exports it. The
 * compose screen (a client component) fills the preview in the browser.
 */
import type { CrsGroupRow, CrsOutreachJobRow } from "../types";
import { YEAR_UNKNOWN_LABEL } from "../derive";

export const KIND_LABEL: Record<string, string> = {
  broadcast: "One message for the group",
  personalized: "Personal messages",
};

export function kindLabel(mode: string): string {
  return KIND_LABEL[mode] ?? mode;
}

/** The subject column of a job: the broadcast subject, or "Personal messages (n)". */
export function jobSubject(job: Pick<CrsOutreachJobRow, "mode" | "subject" | "students">): string {
  if (job.mode === "broadcast") return job.subject?.trim() || "(no subject)";
  return `Personal messages (${job.students})`;
}

export function groupNames(groups: CrsGroupRow[]): Map<string, string> {
  return new Map(groups.map((g) => [g.engagement_group_id, g.name]));
}

export function groupName(names: Map<string, string>, id: string | null | undefined): string {
  if (!id) return "No group";
  return names.get(id) ?? id;
}

/** "Year 3" or "Year unknown" for a job's program year. */
export function jobYear(programYear: number | null | undefined): string {
  return programYear == null ? YEAR_UNKNOWN_LABEL : `Year ${programYear}`;
}

export const MERGE_FIELDS = ["first_name", "last_name", "school_name", "program_year", "sender_name"] as const;

/** Fill the merge fields for one student. */
export function fillMergeFields(
  text: string,
  v: {
    first_name?: string | null;
    last_name?: string | null;
    school_name?: string | null;
    program_year?: number | null;
    sender_name?: string | null;
  },
): string {
  return text
    .replace(/\{\{first_name\}\}/g, v.first_name ?? "")
    .replace(/\{\{last_name\}\}/g, v.last_name ?? "")
    .replace(/\{\{school_name\}\}/g, v.school_name ?? "")
    .replace(/\{\{program_year\}\}/g, v.program_year != null ? String(v.program_year) : "")
    .replace(/\{\{sender_name\}\}/g, v.sender_name ?? "");
}

/** Shared table classes (plain tables: server views can't pass render functions to DataTable). */
export const TH = "bg-panel-2 px-3.5 py-2.5 text-left text-[11px] font-medium uppercase tracking-wide text-muted";
export const TD = "border-t border-border-soft px-3.5 py-2.5 align-top";
