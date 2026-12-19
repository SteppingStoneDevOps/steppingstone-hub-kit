# CRS data the hub screens still need

What the Admin Hub and Advisor Hub CRS screens show or do that CRS doesn't serve yet. Everything else now reads
CRS directly; the reads are in `src/crs-server/reads.ts`, and the mapping to the screens is in
`src/crs-server/pending.ts`. A screen labels anything that is still sample data "Sample data".

Scoping is the same as for every existing view: the database enforces it.

## 1. Outreach on QA

The outreach calls (`outreach/api.py`) are matched in `pending.ts`:
- group-context
- broadcast-drafts
- broadcast-preview
- jobs (POST), then polled until the worker finishes
- drafts
- PATCH draft
- approve-all
- retry
- export, including `again=true`

The function is off on QA (`OutreachOn`), so the compose and review screens run on fixtures in the same shapes.
To switch them on:
- deploy the outreach function on QA;
- give the hubs its URL. The Advisor Hub reads it as `CRS_OUTREACH_URL`, and setting it there is a Netlify change.

Nothing else changes in the hubs.

One gap in the target: a list filtered to "Year unknown" students can't be named as an outreach target, because
`program_year: null` means every year. The screen needs either a `year_unknown: true` target, or to always send
`student_ids` for that case (it can).

## 2. Outreach detail: who edited and approved

`v_outreach_history` has `edited` and `approved_at`. The design also shows who, for example "Drafted by Stella,
edited by Dana Whitfield". The drafts API returns `edited_by` and `approved_by` as staff ids, not names. The
screen needs these per exported message:

| Field | Type | Notes |
|---|---|---|
| `edited_by_name` | text, null | staff member's name, as `actor_name` |
| `approved_by_name` | text, null | |

## 3. Insights: imported and signed in

Scored students, active in the last 30 days, Not Started, effort by area, Foundation pieces and outreach effect
are all real. The "Signed in, of the students the university imported" tile needs the following for each school:

| Field | Type | Notes |
|---|---|---|
| `imported` | int | students the university imported |
| `signed_in` | int | of those, signed in at least once |

As the CRS capabilities doc notes, this needs the platform's import and first sign-in inputs.

## 4. Settings: save and roll back (Admin Hub, staff only)

Reading the live configuration, its versions and the preview are real. These are still needed:

| Action | Input | Notes |
|---|---|---|
| Save | the edited configuration | becomes a new version and re-scores |
| Roll back | `version` | saved as a new version with the old values |

The screen shows Save and Roll back disabled until these exist. Version history would also read better with a
one-line summary of what each version changed (`summary`, text).

## 5. Fields the screens leave out

The screens leave these out rather than fake them. The platform has to send each one before CRS can serve it.

| Field | Where it would show |
|---|---|
| graduation year | the year and status of every student (all show "Year unknown" until it flows) |
| major | student list column and filter, student header |
| imported by university, first sign-in | Not Started counts and Insights (section 3) |
| outcome status: who set it and when | student detail outcome card |
| the school's student ID number | student header, export file |

## Not CRS

School terms are edited on the platform (`v_school_terms` reads what it sends). If SteppingStone staff need to set
a school's dates from the Admin Hub, that is a platform write, not a CRS call.
