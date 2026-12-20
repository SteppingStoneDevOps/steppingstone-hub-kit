# CRS data the hub screens still need

What the Admin Hub and Advisor Hub CRS screens show or do that CRS doesn't serve yet. Everything else reads CRS
directly; the reads are in `src/crs-server/reads.ts`, and the mapping to the screens is in
`src/crs-server/pending.ts`. Checked against CRS on QA through db/schema 230, the outreach API and the settings API (CRS PR #56).

Scoping is the same as for every existing view: the database enforces it.

## 1. Fields the screens leave out

The screens leave these out rather than fake them. The platform has to send each one before CRS can serve it.

| Field | Where it would show |
|---|---|
| outcome status: who set it and when | student detail outcome card |
| the school's student ID number | student header, export file |

## Not CRS

School terms are edited on the platform (`v_school_terms` reads what it sends). If SteppingStone staff need to set
a school's dates from the Admin Hub, that is a platform write, not a CRS call.
