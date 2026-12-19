# CRS data the hub screens need

What the Admin Hub and Advisor Hub CRS screens read or do that the CRS API doesn't serve yet. The hubs show
these with sample data from one adapter (`src/crs-server/pending.ts`), labelled "Sample data" on screen. CRS
builds its API to match this file; when a read ships, only the matching adapter function changes.

Every read below is scoped like the existing views: staff see every school, a university user sees their own
school, and the database enforces it. Dates are ISO 8601 timestamps (UTC) unless marked `date`.

Screens that already read real CRS data aren't listed. They are: the school list, overview counts, status
mix, readiness by year, the student list, student header and status history, movement between two dates, and
outreach history with re-download. The hub computes the movement summary ("X moved up, Y down") from
`rpc/movement` and the status sort order, and the before/after percentages from `rpc/group_counts_as_of`.

## 1. Student detail: recent activity

Adapter: `getStudentActivity(studentId)`. Screen: student detail, "Recent activity" and the "Actions, last
30 days" tile.

| Field | Type | Notes |
|---|---|---|
| `student_id` | uuid | filter `eq` |
| `at` | timestamptz | newest first; the screen shows the latest 20 |
| `label` | text | plain words, e.g. "Applied to Audit Intern, Summer 2027" |
| `area` | text | Jobs, Portfolio, Ask Stella, Advisor Services, Goals, Internship Requests, Profile, Other |

Counted signals only: a signal that doesn't count (opening a tile, dismissing a job) isn't listed. The screen
also needs per student:

| Field | Type | Notes |
|---|---|---|
| `last30` | int | counted actions, last 30 days |
| `prior30` | int | counted actions, the 30 days before that |
| `by_area_30` | `{area, count}[]` | last 30 days, by area |

## 2. Student detail: Foundation pieces

Adapter: `getStudentFoundationPieces(studentId)`. Screen: student detail, "Foundation pieces" and the "n of 15"
tile.

| Field | Type | Notes |
|---|---|---|
| `student_id` | uuid | filter `eq` |
| `piece_id` | text | the facet id from the package (`facet_weights`) |
| `label` | text | display name, e.g. "Base résumé" |
| `done` | boolean | once in place, stays counted even if later removed |
| `sort_order` | int | the order the screen lists them in |

## 3. Outreach effect

Adapter: `getOutreachEffect(jobs)`. Screens: the overview's outreach table ("Moved up since") and the outreach
detail's "Since then".

| Field | Type | Notes |
|---|---|---|
| `job_id` | uuid | filter `in.(...)` |
| `reached` | int | students the job's messages were exported to |
| `moved_up` | int, null | of those, how many moved up a status since the export; null when under 14 days |
| `window_days` | int | the window `moved_up` is measured over (the design says "within 30 days") |

## 4. School insights (Admin Hub, staff only)

Adapter: `getSchoolInsights(schoolId)`. Screen: Admin, one school, Insights tab.

| Field | Type | Notes |
|---|---|---|
| `imported` | int | students the university imported |
| `signed_in` | int | of those, signed in at least once |
| `active_30` | int | students with a counted signal in the last 30 days |
| `active_30_all_schools_pct` | int | the same across every school |
| `not_started` | int | imported and never signed in |
| `outreach_reached` / `outreach_moved_up` | int | students reached by outreach this school year, and how many moved up after |
| `not_reached_moved_up_pct` | int | moved-up rate for students not reached, for comparison |
| `effort_by_area` | `{area, school_pct, all_pct}[]` | share of counted signals by area, last 30 days |
| `foundation_pieces` | `{piece_id, label, pct}[]` | share of signed-in students with each piece |

The status-mix comparison with all schools is real already (from `v_group_counts`).

## 5. Outreach actions (Advisor Hub; staff will use them in the Admin Hub later)

Adapters: `draftBroadcast`, `getGroupContext`, `startOutreachJob`, plus the review actions in the screen.
Screens: Outreach compose, Review and export. The outreach API is off on QA, so all of this runs on sample
data and nothing is stored.

| Action | Input | Returns |
|---|---|---|
| Group context | `school_id`, `engagement_group_id`, `program_year` (or year unknown), `status` | `students`, `with_application_180`, `with_internship_request`, `saw_advisor_180`, `most_often_missing` (no names) |
| Draft one message for a group | same | `subject`, `body` with merge fields |
| Start a job | `mode` (broadcast, personalized), group, status, year, `subject` and `body` (broadcast), `sender_name` | `job_id`, then each draft: `draft_id`, `student_id`, `subject`, `body`, `state` |
| Read a job in progress | `job_id` | the job, plus each draft with `state` (draft, edited, approved, failed, exported) and `error` |
| Edit a draft | `draft_id`, `subject`, `body` | the draft, `state` edited |
| Approve one / approve all | `draft_id` or `job_id` | the drafts |
| Retry a failed draft | `draft_id` | the draft |
| Export approved | `job_id` | the CSV: `email, first_name, last_name, subject, message`, merge fields filled; marks them exported |
| Jobs in progress | `school_id` | jobs with unexported drafts, so a user can return to one |

The outreach detail screen also needs, per exported message: `edited` (boolean), `approved_by`, `approved_at`.
`v_outreach_history` has `actor_name` and `sent_at` (the export) but not these.

The design's `student_id` export column (the school's student ID number) isn't in the export: the platform
doesn't hold that number.

## 6. Settings (Admin Hub, staff only)

Adapters: `getActiveConfig`, `previewConfigChange`. Screen: Admin, Readiness settings, and Groups & outreach.
Until these ship, the screen shows the reference package's values, labelled as sample. Statuses and groups are
already real (`v_statuses`, `v_engagement_groups`).

| Read or action | Fields |
|---|---|
| Active config | `version`, `saved_by`, `saved_at`, `thresholds` (`foundation`/`momentum` × `medium_from`/`high_from`), `grid` rows (`year`, `foundation`, `momentum`, `outcomes`, `combination`, `status`, `engagement_group_id`), groups with prompts |
| Version history | `version`, `summary`, `saved_by`, `saved_at`, `live` |
| Preview an edit | input: a draft config (thresholds and grid). Output per school: `school_id`, `school_name`, `status_up`, `status_down`, `group_only`, and the students behind each count |
| Save | the draft config, which becomes a new version and re-scores |
| Roll back | `version`, saved as a new version with the old values |

## 7. School calendar (Admin Hub, staff only)

Adapter: `getSchoolCalendar(schoolId)`. Screen: Admin, one school, Calendar tab.

| Field | Type | Notes |
|---|---|---|
| `term_id` | text | |
| `school_year` | text | e.g. "2026–27" |
| `name` | text | e.g. "Fall 2026" |
| `starts`, `ends` | date, null | null = not set |
| `starts_crs_year` | boolean | the Fall term that starts the CRS year |
| `last_changed_by`, `last_changed_in`, `last_changed_at` | text, text, timestamptz | e.g. "Dana Whitfield", "Advisor Hub" |

Save (add, change or remove a term) is needed for SteppingStone staff. The hubs also need the school's current
CRS year start. Until it's served, the screens use 15 August, the package's fallback.

## 8. Fields not in CRS yet (the screens leave these out)

These are left out of the screens rather than faked. Each needs the platform to send it first.

| Field | Where it would show |
|---|---|
| graduation year | year and status for every student (all are "year unknown" until it flows) |
| major | student list column and filter, student header |
| imported by university, first sign-in | Not Started counts, school list, insights |
| outcome status: who set it and when | student detail outcome card |
| last activity date | student list column |
