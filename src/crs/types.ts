/*
 * CRS (Career Readiness Score) read shapes.
 *
 * CRS is a separate service with its own sign-in and a PostgREST read API (steppingstone-crs,
 * docs/hub-integration.md). The row types below mirror its views column for column
 * (db/schema/050_read_api.sql, 110_outreach_history.sql, 130_read_names_schools.sql). Every read is
 * scoped by the CRS database to what the signed-in user may see; the hub never filters for access.
 *
 * Types further down (SAMPLE DATA) describe screens CRS does not serve yet. They are filled by the
 * fixture adapter in `crs-server/pending.ts` and spelled out in `crs-data-needs.md` at the package root,
 * which CRS builds its API to match.
 */

export type CrsScope = "all_schools" | "school";

/** A level for one layer. N = Not Started (imported by the university, never signed in). */
export type CrsLevel = "H" | "M" | "L" | "N";

/** Why a classification changed (crs_result_history.reason). */
export type CrsChangeReason =
  | "signal"
  | "nightly"
  | "school_year_start"
  | "config_publish"
  | "outcome_status_change"
  | "first_sign_in"
  | "import"
  | (string & {});

/** v_result_current: one row per student. */
export interface CrsResultRow {
  student_id: string;
  school_id: string;
  program_year: number | null;
  year_unknown: boolean;
  foundation: number | null;
  momentum: number | null;
  outcome_type: string | null;
  outcome_status: string | null;
  not_started: boolean;
  foundation_level: CrsLevel | null;
  momentum_level: CrsLevel | null;
  outcomes_level: CrsLevel | null;
  combination: number | null;
  /** Null for a year-unknown student. */
  status: string | null;
  status_sort_order: number | null;
  engagement_group_id: string | null;
  engagement_group_name: string | null;
  engagement_group_engagement: string | null;
  group_sort_order: number | null;
  outreach: boolean | null;
  config_version: string;
  computed_at: string;
  latest_outreach_at: string | null;
  latest_outreach_subject: string | null;
  /** Null until the platform's reference sync sends them. */
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  school_name: string | null;
}

/** v_schools: one row per school the caller can see. */
export interface CrsSchoolRow {
  school_id: string;
  name: string | null;
  scored_students: number;
  last_computed_at: string | null;
}

/** v_group_counts and rpc/group_counts_as_of. */
export interface CrsGroupCountRow {
  school_id: string;
  program_year: number | null;
  status: string | null;
  status_sort_order: number | null;
  engagement_group_id: string | null;
  engagement_group_name: string | null;
  group_sort_order: number | null;
  student_count: number;
}

/** v_result_history and rpc/results_as_of. */
export interface CrsHistoryRow {
  history_id: number;
  student_id: string;
  school_id: string;
  changed_at: string;
  reason: CrsChangeReason;
  config_version: string;
  program_year: number | null;
  year_unknown: boolean;
  foundation: number | null;
  momentum: number | null;
  outcome_type: string | null;
  outcome_status: string | null;
  not_started: boolean;
  foundation_level: CrsLevel | null;
  momentum_level: CrsLevel | null;
  outcomes_level: CrsLevel | null;
  combination: number | null;
  status: string | null;
  engagement_group_id: string | null;
  engagement_group_name: string | null;
  outreach: boolean | null;
  prev_status: string | null;
  prev_engagement_group_id: string | null;
}

/** v_statuses. */
export interface CrsStatusRow {
  status: string;
  sort_order: number;
}

/** v_engagement_groups. */
export interface CrsGroupRow {
  engagement_group_id: string;
  name: string;
  engagement: string;
  sort_order: number;
  outreach: boolean;
  active: boolean;
}

/** rpc/movement. A null from_* is a student first scored after from_at. */
export interface CrsMovementRow {
  school_id: string;
  program_year: number | null;
  from_status: string | null;
  from_engagement_group_id: string | null;
  to_status: string | null;
  to_engagement_group_id: string | null;
  student_count: number;
}

/** rpc/movement_students. */
export interface CrsMovementStudentRow {
  student_id: string;
  school_id: string;
  program_year: number | null;
  from_status: string | null;
  from_engagement_group_id: string | null;
  to_status: string | null;
  to_engagement_group_id: string | null;
}

/** v_outreach_history: one row per exported (or, later, sent) message. */
export interface CrsOutreachMessageRow {
  message_id: string;
  student_id: string;
  job_id: string;
  channel: string;
  subject: string | null;
  sent_at: string;
  status: string | null;
  school_id: string;
  mode: "broadcast" | "personalized" | (string & {});
  engagement_group_id: string | null;
  student_status: string | null;
  actor_name: string | null;
  body: string | null;
  draft_id: string;
}

/** v_outreach_jobs: one row per job that has exported messages. */
export interface CrsOutreachJobRow {
  job_id: string;
  school_id: string;
  created_at: string;
  started_by: string | null;
  sender_name: string | null;
  mode: "broadcast" | "personalized" | (string & {});
  engagement_group_id: string | null;
  status: string | null;
  program_year: number | null;
  subject: string | null;
  students: number;
  exported: number;
  sent: number;
  delivery_failed: number;
  exported_by: string | null;
  last_at: string;
}

/** v_outreach_summary: per school, month and group. */
export interface CrsOutreachSummaryRow {
  school_id: string;
  month: string;
  engagement_group_id: string | null;
  students_reached: number;
  messages_exported: number;
  messages_sent: number;
}

/** What the connection check shows. */
export interface CrsConnectionCheck {
  scope: CrsScope;
  schoolId: string | null;
  schoolName: string | null;
  resultRows: number;
  schoolsVisible: number;
}

/** A page of rows with the total PostgREST counted (Prefer: count=exact). */
export interface CrsPage<T> {
  rows: T[];
  total: number;
}

// ---------------------------------------------------------------------------------------------------
// SAMPLE DATA: shapes CRS does not serve yet (crs-data-needs.md). Every value of these types that a
// screen renders comes wrapped in `Sample<T>`, so the screen can label it.
// ---------------------------------------------------------------------------------------------------

/** Fixture data a screen must label as sample. */
export interface Sample<T> {
  sample: true;
  data: T;
}

/** The functional areas CRS groups signals into (tile_function_weights). */
export type CrsArea =
  | "Jobs"
  | "Portfolio"
  | "Ask Stella"
  | "Advisor Services"
  | "Goals"
  | "Internship Requests"
  | "Profile"
  | "Other";

export interface CrsActivityItem {
  at: string;
  /** Plain words, e.g. "Applied to Audit Intern, Summer 2027". */
  label: string;
  area: CrsArea;
}

export interface CrsStudentActivity {
  items: CrsActivityItem[];
  /** Counted actions in the last 30 days, and the 30 days before that. */
  last30: number;
  prior30: number;
  byArea30: { area: CrsArea; count: number }[];
}

export interface CrsFoundationPiece {
  id: string;
  label: string;
  done: boolean;
}

/** Per exported job: of the students reached, how many moved up a status since. */
export interface CrsOutreachEffect {
  job_id: string;
  reached: number;
  /** Null when too soon to tell (under 14 days). */
  moved_up: number | null;
}

export interface CrsSchoolInsights {
  imported: number;
  signedIn: number;
  active30: number;
  active30AllSchoolsPct: number;
  notStarted: number;
  movedUpAfterOutreach: { reached: number; movedUp: number; notReachedPct: number };
  effortByArea: { area: CrsArea; schoolPct: number; allPct: number }[];
  foundationPieces: { label: string; pct: number }[];
}

export type CrsDraftState = "draft" | "edited" | "approved" | "failed" | "exported";

export interface CrsOutreachDraft {
  draft_id: string;
  student_id: string;
  first_name: string;
  last_name: string;
  email: string;
  subject: string;
  body: string;
  state: CrsDraftState;
  error?: string;
}

export interface CrsOutreachJobDraft {
  job_id: string;
  mode: "broadcast" | "personalized";
  engagement_group_id: string;
  group_name: string;
  status: string;
  program_year: number | null;
  started_by: string;
  started_at: string;
  drafts: CrsOutreachDraft[];
}

/** What a group's broadcast draft was built from (group-level only, no names). */
export interface CrsGroupContext {
  students: number;
  withApplication180: number;
  withInternshipRequest: number;
  sawAdvisor180: number;
  mostOftenMissing: string | null;
}

export interface CrsThresholds {
  foundation: { medium_from: number; high_from: number };
  momentum: { medium_from: number; high_from: number };
}

export interface CrsGridRow {
  year: number;
  foundation: CrsLevel;
  momentum: CrsLevel;
  outcomes: CrsLevel;
  combination: number;
  status: string;
  engagement_group_id: string;
}

export interface CrsConfigVersion {
  version: string;
  summary: string;
  saved_by: string;
  saved_at: string;
  live: boolean;
}

export interface CrsActiveConfig {
  version: string;
  thresholds: CrsThresholds;
  grid: CrsGridRow[];
  history: CrsConfigVersion[];
}

/** "Who would change" for an unsaved edit, per school. */
export interface CrsConfigPreviewRow {
  school_id: string;
  school_name: string;
  status_up: number;
  status_down: number;
  group_only: number;
}

export interface CrsCalendarTerm {
  term_id: string;
  school_year: string;
  name: string;
  /** ISO date or null when not set. */
  starts: string | null;
  ends: string | null;
  starts_crs_year: boolean;
}

export interface CrsSchoolCalendar {
  terms: CrsCalendarTerm[];
  last_changed: { by: string; where: string; at: string } | null;
}
