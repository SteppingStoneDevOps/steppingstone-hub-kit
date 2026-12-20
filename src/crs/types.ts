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
  /** The student's last counted action (140). */
  last_active_at: string | null;
  last_activity_label: string | null;
  /** From the platform's profile sync (210). Sparse until the platform re-sends existing students. */
  major?: string | null;
  /** The student file's year, else the portfolio graduation date; null = year unknown (210). */
  graduation_year?: number | null;
  graduation_year_source?: "university_file" | "profile" | null;
}

/** v_schools: one row per school the caller can see. */
export interface CrsSchoolRow {
  school_id: string;
  name: string | null;
  scored_students: number;
  last_computed_at: string | null;
  /** When the school's current CRS year started (its Fall term start, else 15 Aug). ISO date. */
  school_year_start: string | null;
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
  /** Staff edited the draft before approving it (160). */
  edited: boolean | null;
  approved_at: string | null;
  /** Who edited and who approved the draft, as the hub sent by_name (200). */
  edited_by_name?: string | null;
  approved_by_name?: string | null;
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
  started_at: string | null;
  first_exported_at: string | null;
  /** Messages approved, and of those edited before approval (160). */
  approved: number | null;
  edited: number | null;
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

/**
 * Data from the adapter (`crs-server/pending.ts`). `sample` is true when it is fixture data, which the screen must
 * label; false when CRS served it.
 */
export interface Sample<T> {
  sample: boolean;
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
  lastActiveAt?: string | null;
  lastActivityLabel?: string | null;
  /** Since the school year started. */
  applicationsThisYear?: number | null;
  advancedThisYear?: number | null;
}

export interface CrsFoundationPiece {
  id: string;
  label: string;
  done: boolean;
  /** When it was first put in place. */
  since?: string | null;
}

/** Per exported job: of the students reached, how many moved up a status since. */
export interface CrsOutreachEffect {
  job_id: string;
  reached: number;
  /** Null when too soon to tell (under 30 days observed). */
  moved_up: number | null;
}

export interface CrsSchoolInsights {
  /** Scored students; imported = active students the university imported, signedIn = of those, signed in (220). */
  scored: number;
  imported: number | null;
  signedIn: number | null;
  active30: number;
  active30AllSchoolsPct: number;
  notStarted: number;
  movedUpAfterOutreach: { reached: number; movedUp: number; notReachedPct: number };
  effortByArea: { area: CrsArea; schoolPct: number; allPct: number }[];
  foundationPieces: { label: string; pct: number }[];
}

export type CrsDraftState = "draft" | "edited" | "approved" | "failed" | "exported" | "sent" | "delivery_failed";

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
  engagement_group_id: string | null;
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
  summary: string | null;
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

/** A group as the Groups & outreach screen edits it (prompts and anything else CRS holds are kept as they are). */
export interface CrsGroupEdit {
  engagement_group_id: string;
  name: string;
  engagement: string;
  outreach: boolean;
  active: boolean;
  sort_order: number;
}

/** Preview totals summed over schools, as the settings API counts them. */
export interface CrsSettingsCounts {
  up: number;
  down: number;
  group: number;
  /** Students the change would leave with no grid row (a gap in the grid). */
  no_row?: number;
}

/** How a save or roll back went (settings API: 200 saved, 409 confirm, 422 invalid or unchanged). */
export type CrsSettingsResult =
  | { status: "saved"; version: string; reclassify: boolean; enqueued: number; preview: CrsSettingsCounts | null }
  | { status: "confirm"; preview: CrsSettingsCounts; errors: string[] }
  | { status: "invalid" | "unchanged"; errors: string[] };

/** What the screen sends with a save or roll back. */
export interface CrsSettingsSaveOptions {
  /** One-line note for the version history (required, at most 200 characters). */
  summary: string;
  /** The preview totals the screen showed; required by CRS for a threshold or grid change. */
  expected?: { up: number; down: number; group: number };
}

/** "Who would change" for an unsaved edit, per school. */
export interface CrsConfigPreviewRow {
  school_id: string;
  school_name: string;
  status_up: number;
  status_down: number;
  group_only: number;
  /** Students the edit would leave with no grid row. */
  no_row: number;
}

export interface CrsCalendarTerm {
  term_id: string;
  school_year: string;
  name: string;
  /** ISO date or null when not set. */
  starts: string | null;
  ends: string | null;
  starts_crs_year: boolean;
  is_active?: boolean | null;
}

export interface CrsSchoolCalendar {
  terms: CrsCalendarTerm[];
  /** When the school's current CRS year started (ISO date). */
  current_year_start?: string | null;
  /** When the platform last sent the terms. Terms are edited on the platform, not in CRS. */
  synced_at?: string | null;
  last_changed: { by: string; where: string; at: string } | null;
}

// ---------------------------------------------------------------------------------------------------
// Rows CRS added on 18 Dec (db/schema 140-190)
// ---------------------------------------------------------------------------------------------------

/** v_student_activity: one counted action. */
export interface CrsActivityRow {
  signal_id: number | string;
  student_id: string;
  school_id: string;
  occurred_at: string;
  event_code: string;
  label: string;
  tile: string;
  area: string;
  band: string;
}

/** v_student_activity_by_area. */
export interface CrsActivityByAreaRow {
  student_id: string;
  school_id: string;
  area: string;
  actions_30d: number;
}

/** v_student_foundation: one Foundation piece for one student. */
export interface CrsStudentFoundationRow {
  student_id: string;
  school_id: string;
  facet: string;
  label: string;
  weight: number;
  in_place: boolean;
  first_at: string | null;
  sort_order: number | null;
}

/** v_student_activity_summary. */
export interface CrsActivitySummaryRow {
  student_id: string;
  school_id: string;
  last_active_at: string | null;
  last_activity_label: string | null;
  actions_30d: number;
  actions_prev_30d: number;
  school_year_start: string | null;
  applications_this_year: number;
  advanced_this_year: number;
  foundation_in_place: number;
  foundation_total: number;
}

/** rpc/movement_summary. */
export interface CrsMovementSummaryRow {
  school_id: string;
  program_year: number | null;
  students: number;
  moved_up: number;
  moved_down: number;
  group_only: number;
  no_status_then: number;
}

/** v_outreach_effect: one exported job. */
export interface CrsOutreachEffectRow {
  job_id: string;
  school_id: string;
  first_reached_at: string;
  students_reached: number;
  moved_up_30d: number;
  moved_down_30d: number;
  days_observed: number;
  window_complete: boolean;
}

/** rpc/config_active (staff only). */
export interface CrsConfigActiveRow {
  version: string;
  created_by: string | null;
  created_at: string;
  published_at: string | null;
  // The full scoring configuration (crs_config.json shape).
  config: Record<string, unknown>;
}

/** v_config_versions (staff only). */
export interface CrsConfigVersionRow {
  version: string;
  created_by: string | null;
  /** Display name sent with the save (230); null for versions saved before. */
  created_by_name?: string | null;
  /** The one-line note sent with the save (230). */
  summary?: string | null;
  created_at: string;
  published_at: string | null;
  live: boolean;
}

/** rpc/config_preview_summary. */
export interface CrsConfigPreviewSummaryRow {
  school_id: string;
  school_name: string | null;
  moved_up: number;
  moved_down: number;
  group_only: number;
  no_row: number;
}

/** v_school_activity. */
export interface CrsSchoolActivityRow {
  school_id: string;
  scored_students: number;
  active_30d: number;
  not_started: number;
  /** 220: active students the university imported, and of those how many have signed in. */
  imported?: number | null;
  imported_signed_in?: number | null;
}

/** v_school_activity_by_area. */
export interface CrsSchoolAreaRow {
  school_id: string;
  area: string;
  actions_30d: number;
  students_30d: number;
}

/** v_school_foundation. */
export interface CrsSchoolFoundationRow {
  school_id: string;
  facet: string;
  label: string;
  weight: number;
  students_with: number;
  students: number;
}

/** rpc/outreach_effect_summary. */
export interface CrsOutreachEffectSummaryRow {
  school_id: string;
  reached: number;
  reached_moved_up: number;
  not_reached: number;
  not_reached_moved_up: number;
}

/** v_school_terms. */
export interface CrsSchoolTermRow {
  school_id: string;
  term_id: string | null;
  name: string | null;
  starts: string;
  ends: string | null;
  is_active: boolean | null;
  crs_year: number | null;
  starts_crs_year: boolean;
  synced_at: string | null;
}

/** v_outreach_jobs_open: a job still in progress. */
export interface CrsOutreachOpenJobRow {
  job_id: string;
  school_id: string;
  created_at: string;
  started_by: string | null;
  sender_name: string | null;
  mode: "broadcast" | "personalized" | (string & {});
  engagement_group_id: string | null;
  status: string | null;
  program_year: number | null;
  state: string;
  subject: string | null;
  draft: number;
  edited: number;
  approved: number;
  failed: number;
  total: number;
}

// ---------------------------------------------------------------------------------------------------
// The outreach API (steppingstone-crs outreach/api.py). Off on QA: the adapter answers with fixtures in
// these same shapes until a hub sets CRS_OUTREACH_URL.
// ---------------------------------------------------------------------------------------------------

/** A target: a group (with optional status and year) or chosen students. */
export interface CrsOutreachTarget {
  school_id?: string;
  engagement_group_id: string;
  status?: string | null;
  program_year?: number | null;
  student_ids?: string[];
}

/** POST /outreach/group-context. */
export interface CrsGroupContextResponse {
  engagement_group_id: string;
  engagement_group: string;
  engagement: string;
  statuses: string[];
  school_name: string | null;
  program_years: number[];
  students: number;
  top_missing_facets: { facet: string; students: number }[];
  /** Keys carry the configured windows, e.g. application_last_180_days. */
  students_with: Record<string, number>;
}

/** POST /outreach/broadcast-drafts. */
/**
 * A broadcast draft for the compose screen. `stellaOff` carries CRS's message when drafting with Stella isn't
 * switched on in this lane (503 on broadcast-drafts): staff write the message themselves.
 */
export interface CrsBroadcastDraft {
  subject: string;
  body: string;
  stellaOff?: string | null;
}

export interface CrsBroadcastDraftResponse {
  request_id: string;
  subject: string;
  body: string;
}

/** GET /outreach/jobs/{id}/drafts, one row. `status` is the draft's state. */
export interface CrsApiDraftRow {
  draft_id: string;
  student_id: string;
  engagement_group_id: string | null;
  student_status: string | null;
  subject: string | null;
  body: string | null;
  status: CrsDraftState;
  error: string | null;
  edited_by: string | null;
  edited_at: string | null;
  approved_by: string | null;
  approved_at: string | null;
  edited_by_name?: string | null;
  approved_by_name?: string | null;
}

/** Review tallies (GET /outreach/jobs/{id} `review`, approve-all). */
export interface CrsReviewCounts {
  draft: number;
  edited: number;
  approved: number;
  failed: number;
  exported: number;
  sent: number;
  delivery_failed: number;
  total: number;
  edited_ever: number;
}

/** GET /outreach/jobs/{id}. `state` is queued | running | done | failed. */
export interface CrsApiJob {
  job_id: string;
  school_id: string;
  mode: "broadcast" | "personalized";
  engagement_group_id: string | null;
  status: string | null;
  program_year: number | null;
  state: string;
  counts: { students?: number; made?: number; skipped?: number; failed?: number } | null;
  subject: string | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  error: string | null;
  review: CrsReviewCounts;
}
