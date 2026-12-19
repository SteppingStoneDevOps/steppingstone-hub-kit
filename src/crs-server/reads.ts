/*
 * Typed reads over the CRS read API (PostgREST). Each takes a `CrsClient` (see ./client). Filters here
 * only NARROW what a user sees (e.g. staff picking one school); access is enforced by the CRS database.
 */
import { sanitizeSearch, isoDate } from "../crs/derive";
import type {
  CrsConnectionCheck,
  CrsGroupCountRow,
  CrsGroupRow,
  CrsHistoryRow,
  CrsMovementRow,
  CrsMovementStudentRow,
  CrsOutreachJobRow,
  CrsOutreachMessageRow,
  CrsOutreachSummaryRow,
  CrsPage,
  CrsResultRow,
  CrsSchoolRow,
  CrsStatusRow,
} from "../crs/types";
import type { CrsClient, CrsQuery } from "./client";

const eq = (v: string | number | boolean | null | undefined) =>
  v === undefined || v === null || v === "" ? undefined : `eq.${v}`;

/** Accepts a Date or an ISO string; sends an ISO timestamp. */
function at(d: Date | string): string {
  return typeof d === "string" ? d : d.toISOString();
}

export async function listSchools(c: CrsClient): Promise<CrsSchoolRow[]> {
  return c.get<CrsSchoolRow>("v_schools", { order: "name.asc.nullslast" });
}

export async function getStatuses(c: CrsClient): Promise<CrsStatusRow[]> {
  return c.get<CrsStatusRow>("v_statuses", { order: "sort_order.asc" });
}

export async function getGroups(c: CrsClient): Promise<CrsGroupRow[]> {
  return c.get<CrsGroupRow>("v_engagement_groups", { order: "sort_order.asc" });
}

export async function getGroupCounts(
  c: CrsClient,
  f: { schoolId?: string; programYear?: number } = {},
): Promise<CrsGroupCountRow[]> {
  return c.get<CrsGroupCountRow>("v_group_counts", {
    school_id: eq(f.schoolId),
    program_year: eq(f.programYear),
  });
}

export async function getGroupCountsAsOf(
  c: CrsClient,
  asOf: Date | string,
  f: { schoolId?: string } = {},
): Promise<CrsGroupCountRow[]> {
  return c.get<CrsGroupCountRow>("rpc/group_counts_as_of", { as_of: at(asOf), school_id: eq(f.schoolId) });
}

export interface StudentListFilter {
  schoolId?: string;
  /** A program year, or "unknown" for year-unknown students. */
  year?: number | "unknown";
  status?: string;
  groupId?: string;
  outcomeStatus?: string;
  search?: string;
  /** PostgREST order, e.g. "last_name.asc". Defaults to status, group, then name. */
  order?: string;
  limit?: number;
  offset?: number;
}

export const STUDENT_LIST_DEFAULT_ORDER =
  "status_sort_order.asc.nullslast,group_sort_order.asc.nullslast,last_name.asc.nullslast,first_name.asc.nullslast";

export function studentListQuery(f: StudentListFilter): CrsQuery {
  const q: CrsQuery = {
    school_id: eq(f.schoolId),
    status: eq(f.status),
    engagement_group_id: eq(f.groupId),
    outcome_status: eq(f.outcomeStatus),
    order: f.order || STUDENT_LIST_DEFAULT_ORDER,
    limit: f.limit ?? 50,
    offset: f.offset ?? 0,
  };
  if (f.year === "unknown") q.year_unknown = "is.true";
  else if (typeof f.year === "number") q.program_year = `eq.${f.year}`;
  const s = sanitizeSearch(f.search);
  if (s) q.or = `(first_name.ilike.*${s}*,last_name.ilike.*${s}*,email.ilike.*${s}*)`;
  return q;
}

export async function listStudents(c: CrsClient, f: StudentListFilter = {}): Promise<CrsPage<CrsResultRow>> {
  return c.getPage<CrsResultRow>("v_result_current", studentListQuery(f));
}

export async function getStudent(c: CrsClient, studentId: string): Promise<CrsResultRow | null> {
  const rows = await c.get<CrsResultRow>("v_result_current", { student_id: `eq.${studentId}`, limit: 1 });
  return rows[0] ?? null;
}

/** Rows for a set of students (names and emails for an export). */
export async function getStudentsByIds(c: CrsClient, ids: string[]): Promise<CrsResultRow[]> {
  if (!ids.length) return [];
  const out: CrsResultRow[] = [];
  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100);
    out.push(...(await c.get<CrsResultRow>("v_result_current", { student_id: `in.(${chunk.join(",")})` })));
  }
  return out;
}

export async function getStudentHistory(c: CrsClient, studentId: string): Promise<CrsHistoryRow[]> {
  return c.get<CrsHistoryRow>("v_result_history", {
    student_id: `eq.${studentId}`,
    order: "changed_at.desc,history_id.desc",
    limit: 500,
  });
}

export async function getStudentOutreach(c: CrsClient, studentId: string): Promise<CrsOutreachMessageRow[]> {
  return c.get<CrsOutreachMessageRow>("v_outreach_history", {
    student_id: `eq.${studentId}`,
    order: "sent_at.desc",
    limit: 200,
  });
}

export async function getMovement(
  c: CrsClient,
  from: Date | string,
  to: Date | string,
  f: { schoolId?: string; programYear?: number } = {},
): Promise<CrsMovementRow[]> {
  return c.get<CrsMovementRow>("rpc/movement", {
    from_at: at(from),
    to_at: at(to),
    school_id: eq(f.schoolId),
    program_year: eq(f.programYear),
  });
}

export async function getMovementStudents(
  c: CrsClient,
  from: Date | string,
  to: Date | string,
  f: { schoolId?: string; studentIds?: string[] } = {},
): Promise<CrsMovementStudentRow[]> {
  return c.get<CrsMovementStudentRow>("rpc/movement_students", {
    from_at: at(from),
    to_at: at(to),
    school_id: eq(f.schoolId),
    student_id: f.studentIds?.length ? `in.(${f.studentIds.join(",")})` : undefined,
  });
}

export interface OutreachJobFilter {
  schoolId?: string;
  from?: Date | string;
  to?: Date | string;
  groupId?: string;
  mode?: "broadcast" | "personalized";
  exportedBy?: string;
  limit?: number;
}

export async function listOutreachJobs(c: CrsClient, f: OutreachJobFilter = {}): Promise<CrsOutreachJobRow[]> {
  const q: CrsQuery = {
    school_id: eq(f.schoolId),
    engagement_group_id: eq(f.groupId),
    mode: eq(f.mode),
    order: "last_at.desc",
    limit: f.limit ?? 200,
  };
  if (f.exportedBy) q.exported_by = `ilike.*${sanitizeSearch(f.exportedBy)}*`;
  if (f.from && f.to) q.and = `(last_at.gte.${at(f.from)},last_at.lt.${at(f.to)})`;
  else if (f.from) q.last_at = `gte.${at(f.from)}`;
  else if (f.to) q.last_at = `lt.${at(f.to)}`;
  return c.get<CrsOutreachJobRow>("v_outreach_jobs", q);
}

export async function getOutreachJob(c: CrsClient, jobId: string): Promise<CrsOutreachJobRow | null> {
  const rows = await c.get<CrsOutreachJobRow>("v_outreach_jobs", { job_id: `eq.${jobId}`, limit: 1 });
  return rows[0] ?? null;
}

export async function getOutreachJobMessages(c: CrsClient, jobId: string): Promise<CrsOutreachMessageRow[]> {
  return c.get<CrsOutreachMessageRow>("v_outreach_history", { job_id: `eq.${jobId}`, order: "sent_at.asc" });
}

export async function getOutreachSummary(
  c: CrsClient,
  f: { schoolId?: string; from?: Date | string } = {},
): Promise<CrsOutreachSummaryRow[]> {
  return c.get<CrsOutreachSummaryRow>("v_outreach_summary", {
    school_id: eq(f.schoolId),
    month: f.from ? `gte.${isoDate(new Date(at(f.from))).slice(0, 7)}-01` : undefined,
    order: "month.desc",
  });
}

/**
 * The connection check (`/admin/crs-check`, `/advisor/crs-check`): the scope sign-in returned, the
 * school, and how many rows of v_result_current and v_schools this user can read.
 */
export async function checkConnection(c: CrsClient): Promise<CrsConnectionCheck> {
  const s = await c.session();
  const [results, schools] = await Promise.all([
    c.getPage<Pick<CrsResultRow, "student_id">>("v_result_current", { select: "student_id", limit: 1 }),
    c.get<CrsSchoolRow>("v_schools", {}),
  ]);
  const own = s.schoolId ? schools.find((x) => x.school_id === s.schoolId) : undefined;
  return {
    scope: s.scope,
    schoolId: s.schoolId,
    schoolName: own?.name ?? null,
    resultRows: results.total,
    schoolsVisible: schools.length,
  };
}
