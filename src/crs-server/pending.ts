/*
 * THE ADAPTER BETWEEN THE SCREENS AND CRS.
 *
 * Every function returns `{ sample, data }`. Since CRS's 18 Dec reads (db/schema 140-190) almost everything is
 * real (`sample: false`); what's left as sample is listed in crs-data-needs.md (package root):
 *   - outreach actions when the hub has no CRS_OUTREACH_URL: drafts, jobs, review, export run on fixtures in
 *     the API's own shapes. With CRS_OUTREACH_URL set they are the real calls (outreach/api.py). Drafting with
 *     Stella can still be off in a lane (503): the compose screen then says so and staff write the broadcast;
 *   - the settings screens fall back to the reference package only if CRS returns no active configuration.
 *
 * Fixture values are deterministic per id (seeded), so a page renders the same on every load.
 */
import type {
  CrsActiveConfig,
  CrsApiDraftRow,
  CrsApiJob,
  CrsArea,
  CrsBroadcastDraft,
  CrsBroadcastDraftResponse,
  CrsCalendarTerm,
  CrsConfigPreviewRow,
  CrsFoundationPiece,
  CrsGridRow,
  CrsGroupContext,
  CrsGroupContextResponse,
  CrsGroupEdit,
  CrsOutreachDraft,
  CrsOutreachEffect,
  CrsOutreachJobDraft,
  CrsResultRow,
  CrsReviewCounts,
  CrsSchoolCalendar,
  CrsSchoolInsights,
  CrsSettingsCounts,
  CrsSettingsResult,
  CrsSettingsSaveOptions,
  CrsStudentActivity,
  CrsThresholds,
  Sample,
} from "../crs/types";
import { isCrsError, type CrsClient, type CrsQuery } from "./client";
import { fillMergeFields } from "../crs/views/outreachShared";
import { REFERENCE_CONFIG_VERSION, REFERENCE_GRID, REFERENCE_THRESHOLDS } from "./referenceConfig";
import {
  getConfigActive,
  getOutreachEffectSummary,
  getOutreachEffects,
  getSchoolActivity,
  getSchoolActivityByArea,
  getSchoolFoundation,
  getSchoolTerms,
  getStudentActivityByArea,
  getStudentActivityRows,
  getStudentActivitySummary,
  getStudentFoundation,
  listConfigVersions,
  listSchools,
  previewConfigSummary,
} from "./reads";

const sample = <T>(data: T): Sample<T> => ({ sample: true, data });
const real = <T>(data: T): Sample<T> => ({ sample: false, data });
const num = (v: unknown) => Number(v) || 0;
const pctOf = (n: number, total: number) => (total > 0 ? Math.round((n / total) * 100) : 0);

/** A small seeded generator (mulberry32 over a string hash). */
function rng(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The 15 Foundation pieces (reference package facet_weights), in the order the design lists them. */
export const FOUNDATION_PIECES: { id: string; label: string }[] = [
  { id: "onboarding", label: "Onboarding" },
  { id: "snapshot", label: "Snapshot" },
  { id: "resume", label: "Résumé" },
  { id: "base_resume", label: "Base résumé" },
  { id: "professional_statement", label: "Professional statement" },
  { id: "career_direction", label: "Career direction" },
  { id: "education", label: "Education" },
  { id: "portfolio_item", label: "Portfolio item" },
  { id: "search_preferences", label: "Search preferences" },
  { id: "skills", label: "Skills" },
  { id: "profile_details", label: "Profile details" },
  { id: "home_location", label: "Home location" },
  { id: "assessment", label: "Assessment" },
  { id: "profile_photo", label: "Profile photo" },
  { id: "phone", label: "Phone" },
];

export const AREAS: CrsArea[] = [
  "Jobs",
  "Portfolio",
  "Ask Stella",
  "Advisor Services",
  "Goals",
  "Internship Requests",
  "Profile",
  "Other",
];

const ACTIVITY_LABELS: { label: string; area: CrsArea }[] = [
  { label: "Applied to a job", area: "Jobs" },
  { label: "Saved a job", area: "Jobs" },
  { label: "Applied to a job found elsewhere", area: "Jobs" },
  { label: "Talked with Stella", area: "Ask Stella" },
  { label: "Booked an advising appointment", area: "Advisor Services" },
  { label: "Advanced a goal", area: "Goals" },
  { label: "Updated résumé", area: "Portfolio" },
  { label: "Added a portfolio item", area: "Portfolio" },
  { label: "Submitted an internship request", area: "Internship Requests" },
  { label: "Updated profile details", area: "Profile" },
];

const KNOWN_AREAS = new Set<string>(AREAS);
const asArea = (a: string): CrsArea => (KNOWN_AREAS.has(a) ? (a as CrsArea) : "Other");

// ---------------------------------------------------------------------------------------------------
// Student detail (real: v_student_activity, v_student_activity_by_area, v_student_activity_summary,
// v_student_foundation)
// ---------------------------------------------------------------------------------------------------

/** Recent counted actions, the last 30 days by area, and the 30-day totals. */
export async function getStudentActivity(client: CrsClient, studentId: string): Promise<Sample<CrsStudentActivity>> {
  const [rows, byArea, summary] = await Promise.all([
    getStudentActivityRows(client, studentId, 20),
    getStudentActivityByArea(client, studentId),
    getStudentActivitySummary(client, studentId),
  ]);
  return real({
    items: rows.map((r) => ({ at: r.occurred_at, label: r.label, area: asArea(r.area) })),
    last30: num(summary?.actions_30d),
    prior30: num(summary?.actions_prev_30d),
    byArea30: byArea
      .map((a) => ({ area: asArea(a.area), count: num(a.actions_30d) }))
      .filter((a) => a.count > 0)
      .sort((a, b) => b.count - a.count),
    lastActiveAt: summary?.last_active_at ?? null,
    lastActivityLabel: summary?.last_activity_label ?? null,
    applicationsThisYear: summary ? num(summary.applications_this_year) : null,
    advancedThisYear: summary ? num(summary.advanced_this_year) : null,
  });
}

/** The 15 Foundation pieces, in place or not. */
export async function getStudentFoundationPieces(
  client: CrsClient,
  student: Pick<CrsResultRow, "student_id">,
): Promise<Sample<CrsFoundationPiece[]>> {
  const rows = await getStudentFoundation(client, student.student_id);
  return real(rows.map((r) => ({ id: r.facet, label: r.label, done: Boolean(r.in_place), since: r.first_at })));
}

// ---------------------------------------------------------------------------------------------------
// Outreach effect (real: v_outreach_effect). Under 30 days observed = too soon to tell.
// ---------------------------------------------------------------------------------------------------

export async function getOutreachEffect(
  client: CrsClient,
  jobs: { job_id: string; students: number; last_at?: string }[],
): Promise<Sample<CrsOutreachEffect[]>> {
  const rows = await getOutreachEffects(client, jobs.map((j) => j.job_id));
  const byJob = new Map(rows.map((r) => [r.job_id, r]));
  return real(
    jobs.map((j) => {
      const e = byJob.get(j.job_id);
      if (!e) return { job_id: j.job_id, reached: j.students, moved_up: null };
      return {
        job_id: j.job_id,
        reached: num(e.students_reached),
        moved_up: num(e.days_observed) < 30 ? null : num(e.moved_up_30d),
      };
    }),
  );
}

// ---------------------------------------------------------------------------------------------------
// School insights (real: v_school_activity, v_school_activity_by_area, v_school_foundation,
// rpc/outreach_effect_summary). Imported and signed-in come from v_school_activity (220); null if not served.
// ---------------------------------------------------------------------------------------------------

export async function getSchoolInsights(
  client: CrsClient,
  schoolId: string,
  since: Date | string,
): Promise<Sample<CrsSchoolInsights>> {
  // Staff see every school's rows, which give the "all schools" comparisons.
  const [activity, areas, foundation, effect] = await Promise.all([
    getSchoolActivity(client),
    getSchoolActivityByArea(client),
    getSchoolFoundation(client, { schoolId }),
    getOutreachEffectSummary(client, since, { schoolId }),
  ]);
  const mine = activity.find((a) => a.school_id === schoolId);
  const allScored = activity.reduce((t, a) => t + num(a.scored_students), 0);
  const allActive = activity.reduce((t, a) => t + num(a.active_30d), 0);
  const schoolAreas = areas.filter((a) => a.school_id === schoolId);
  const schoolTotal = schoolAreas.reduce((t, a) => t + num(a.actions_30d), 0);
  const allTotal = areas.reduce((t, a) => t + num(a.actions_30d), 0);
  const allByArea = new Map<string, number>();
  for (const a of areas) allByArea.set(asArea(a.area), (allByArea.get(asArea(a.area)) ?? 0) + num(a.actions_30d));
  const schoolByArea = new Map<string, number>();
  for (const a of schoolAreas) schoolByArea.set(asArea(a.area), (schoolByArea.get(asArea(a.area)) ?? 0) + num(a.actions_30d));
  const effortByArea = AREAS.filter((a) => schoolByArea.has(a) || allByArea.has(a))
    .map((area) => ({
      area,
      schoolPct: pctOf(schoolByArea.get(area) ?? 0, schoolTotal),
      allPct: pctOf(allByArea.get(area) ?? 0, allTotal),
    }))
    .sort((a, b) => b.schoolPct - a.schoolPct);
  const e = effect.find((x) => x.school_id === schoolId);
  return real({
    scored: num(mine?.scored_students),
    imported: mine?.imported == null ? null : num(mine.imported),
    signedIn: mine?.imported_signed_in == null ? null : num(mine.imported_signed_in),
    active30: num(mine?.active_30d),
    active30AllSchoolsPct: pctOf(allActive, allScored),
    notStarted: num(mine?.not_started),
    movedUpAfterOutreach: {
      reached: num(e?.reached),
      movedUp: num(e?.reached_moved_up),
      notReachedPct: pctOf(num(e?.not_reached_moved_up), num(e?.not_reached)),
    },
    effortByArea,
    foundationPieces: foundation
      .map((f) => ({ label: f.label, pct: pctOf(num(f.students_with), num(f.students)) }))
      .sort((a, b) => b.pct - a.pct),
  });
}

// ---------------------------------------------------------------------------------------------------
// Outreach (outreach/api.py). Off on QA: every call answers with fixtures in the API's shapes until the hub
// sets CRS_OUTREACH_URL (client.outreachOn).
// ---------------------------------------------------------------------------------------------------

export interface OutreachTargetInput {
  /** Staff (all_schools) must name the school; a university user's own school is implied. */
  schoolId?: string | null;
  /** Null for Year-unknown students, who have no group: the target is then `studentIds`. */
  groupId: string | null;
  status?: string | null;
  programYear?: number | null;
  studentIds?: string[];
}

function targetBody(t: OutreachTargetInput) {
  return {
    ...(t.schoolId ? { school_id: t.schoolId } : {}),
    ...(t.groupId ? { engagement_group_id: t.groupId } : {}),
    ...(t.status ? { status: t.status } : {}),
    ...(t.programYear != null ? { program_year: t.programYear } : {}),
    ...(t.studentIds?.length ? { student_ids: t.studentIds } : {}),
  };
}

/** Foundation facet ids as group-context sends them, to display labels. */
const FACET_LABEL: Record<string, string> = {
  onboarding: "Onboarding",
  snapshot: "Snapshot",
  resume: "Résumé",
  "base resume": "Base résumé",
  statement: "Professional statement",
  "career direction": "Career direction",
  education: "Education",
  portfolio: "Portfolio item",
  "search preferences": "Search preferences",
  skills: "Skills",
  profile: "Profile details",
  location: "Home location",
  assessment: "Assessment",
  photo: "Profile photo",
  phone: "Phone",
};

/** Map POST /outreach/group-context's answer to what the compose screen shows. */
export function toGroupContext(r: CrsGroupContextResponse): CrsGroupContext {
  const w = r.students_with ?? {};
  const key = (prefix: string) => Object.keys(w).find((k) => k.startsWith(prefix));
  const top = r.top_missing_facets?.[0];
  return {
    students: num(r.students),
    withApplication180: num(w[key("application_last_") ?? ""]),
    withInternshipRequest: num(w.internship_request),
    sawAdvisor180: num(w[key("advisor_appointment_last_") ?? ""]),
    mostOftenMissing: top ? FACET_LABEL[top.facet] ?? top.facet : null,
  };
}

/** What a broadcast draft is built from (the group as a whole, no names). */
export async function getGroupContext(
  client: CrsClient,
  schoolId: string | null,
  groupId: string | null,
  students: number,
  target: Omit<OutreachTargetInput, "schoolId" | "groupId"> = {},
): Promise<Sample<CrsGroupContext>> {
  if (client.outreachOn) {
    const r = await client.outreach<CrsGroupContextResponse>("POST", "outreach/group-context", {
      body: targetBody({ schoolId, groupId, ...target }),
    });
    return real(toGroupContext(r));
  }
  const r = rng(`ctx:${schoolId}:${groupId}`);
  return sample({
    students,
    withApplication180: Math.floor(r() * (students + 1)),
    withInternshipRequest: Math.floor(r() * (students / 3 + 1)),
    sawAdvisor180: Math.floor(r() * (students + 1)),
    mostOftenMissing: ["Mock interview", "Profile photo", "Assessment", "Phone"][Math.floor(r() * 4)],
  });
}

const BROADCAST_SUBJECT = "Your next step this term";
const BROADCAST_BODY = `Hi {{first_name}},

You've put real work into your Career Readiness profile this year. The next step is the one that matters most right now: getting a few applications out.

Two things that help:
• Apply to two or three roles you've already saved in the Student Hub this month.
• Book a 20-minute session with Career Services.

Reply to this email and I'll help you pick where to start.

{{sender_name}}
Career Services, {{school_name}}`;

/** What staff start from when Stella drafting is off: the greeting and sign-off, the rest theirs to write. */
export const STAFF_BROADCAST_START = `Hi {{first_name}},



{{sender_name}}
Career Services, {{school_name}}`;

/** CRS's own words, should a 503 come back without them. */
const STELLA_OFF_FALLBACK = "Drafting with Stella isn't switched on yet. Write the message and send it as one message for the group.";

/**
 * Draft one message for a group (POST /outreach/broadcast-drafts). Call again for a fresh draft. A 503 means
 * drafting with Stella is off in this lane: the answer is then a blank start and CRS's message (`stellaOff`).
 *
 * Stella drafts only for a group whose `outreach` flag is on (it needs the group's prompt). For any other
 * group, and for Year-unknown students (no group), pass `stella: false`: the answer is the blank start, and
 * CRS isn't asked.
 */
export async function draftBroadcast(
  client: CrsClient,
  groupId: string | null,
  target: Omit<OutreachTargetInput, "groupId"> & { senderName?: string | null; stella?: boolean } = {},
): Promise<Sample<CrsBroadcastDraft>> {
  if (target.stella === false || !groupId) {
    const start = { subject: "", body: STAFF_BROADCAST_START };
    return client.outreachOn ? real(start) : sample(start);
  }
  if (client.outreachOn) {
    try {
      const { senderName, stella: _stella, ...rest } = target;
      const r = await client.outreach<CrsBroadcastDraftResponse>("POST", "outreach/broadcast-drafts", {
        body: { ...targetBody({ groupId, ...rest }), ...(senderName ? { sender_name: senderName } : {}) },
      });
      return real({ subject: r.subject, body: r.body });
    } catch (err) {
      if (isCrsError(err) && err.status === 503) {
        return real({ subject: "", body: STAFF_BROADCAST_START, stellaOff: err.serverMessage ?? STELLA_OFF_FALLBACK });
      }
      throw err;
    }
  }
  return sample({ subject: BROADCAST_SUBJECT, body: BROADCAST_BODY });
}

export { fillMergeFields };

export interface StartOutreachJobInput {
  mode: "broadcast" | "personalized";
  /** Null for Year-unknown students (no group): CRS targets `student_ids`, which are always sent. */
  groupId: string | null;
  groupName: string;
  status: string;
  programYear: number | null;
  startedBy: string;
  students: Pick<CrsResultRow, "student_id" | "first_name" | "last_name" | "email" | "school_name" | "program_year">[];
  subject?: string;
  body?: string;
  /** Staff only: the school the job is for. */
  schoolId?: string | null;
}

const toDraft = (
  d: CrsApiDraftRow,
  who: Map<string, Pick<CrsResultRow, "first_name" | "last_name" | "email">>,
): CrsOutreachDraft => {
  const p = who.get(d.student_id);
  return {
    draft_id: d.draft_id,
    student_id: d.student_id,
    first_name: p?.first_name ?? "",
    last_name: p?.last_name ?? "",
    email: p?.email ?? "",
    subject: d.subject ?? "",
    body: d.body ?? "",
    state: d.status,
    ...(d.error ? { error: d.error } : {}),
  };
};

/** GET /outreach/jobs/{id}/drafts, every page. */
export async function getOutreachDrafts(client: CrsClient, jobId: string): Promise<CrsApiDraftRow[]> {
  const out: CrsApiDraftRow[] = [];
  for (let offset = 0; offset < 10_000; offset += 200) {
    const q: CrsQuery = { offset, limit: 200 };
    const page = await client.outreach<{ drafts: CrsApiDraftRow[]; total: number }>(
      "GET",
      `outreach/jobs/${encodeURIComponent(jobId)}/drafts`,
      { query: q },
    );
    out.push(...page.drafts);
    if (out.length >= page.total || page.drafts.length === 0) break;
  }
  return out;
}

/** GET /outreach/jobs/{id}: state (queued, running, done, failed) and review tallies. */
export async function getOutreachJobStatus(client: CrsClient, jobId: string): Promise<CrsApiJob> {
  return client.outreach<CrsApiJob>("GET", `outreach/jobs/${encodeURIComponent(jobId)}`);
}

/**
 * Start a job (POST /outreach/jobs), wait for the worker (up to `waitMs`), and return its drafts. With the
 * outreach API off, sample drafts for the real students; nothing is stored.
 */
export async function startOutreachJob(
  client: CrsClient,
  input: StartOutreachJobInput,
  opts: { now?: Date; waitMs?: number; pollMs?: number } = {},
): Promise<Sample<CrsOutreachJobDraft>> {
  const now = opts.now ?? new Date();
  if (!client.outreachOn) return sampleOutreachJob(input, now);
  const { job_id } = await client.outreach<{ job_id: string; status: string }>("POST", "outreach/jobs", {
    body: {
      ...targetBody({
        schoolId: input.schoolId,
        groupId: input.groupId,
        status: input.status || null,
        programYear: input.programYear,
        studentIds: input.students.map((s) => s.student_id),
      }),
      mode: input.mode,
      sender_name: input.startedBy,
      ...(input.mode === "broadcast" ? { subject: input.subject, body: input.body } : {}),
    },
  });
  const deadline = Date.now() + (opts.waitMs ?? 25_000);
  let job = await getOutreachJobStatus(client, job_id);
  while ((job.state === "queued" || job.state === "running") && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, opts.pollMs ?? 1_000));
    job = await getOutreachJobStatus(client, job_id);
  }
  const who = new Map(input.students.map((s) => [s.student_id, s]));
  const drafts = job.state === "queued" || job.state === "running" ? [] : await getOutreachDrafts(client, job_id);
  return real({
    job_id,
    mode: input.mode,
    engagement_group_id: input.groupId,
    group_name: input.groupName,
    status: input.status,
    program_year: input.programYear,
    started_by: input.startedBy,
    started_at: job.started_at ?? job.created_at,
    drafts: drafts.map((d) => toDraft(d, who)),
  });
}

const byNameField = (byName?: string | null) => (byName?.trim() ? { by_name: byName.trim() } : {});

/**
 * PATCH /outreach/drafts/{id}: edit subject/body, or approve. Returns the draft's new state. `byName` is the
 * signed-in staff member's display name (the hub reads it from its own session, never from the browser).
 */
export async function editOutreachDraft(
  client: CrsClient,
  draftId: string,
  change: { subject?: string; body?: string; approve?: boolean },
  byName?: string | null,
): Promise<{ draft_id: string; status: string }> {
  return client.outreach("PATCH", `outreach/drafts/${encodeURIComponent(draftId)}`, {
    body: { ...change, ...byNameField(byName) },
  });
}

/** POST /outreach/jobs/{id}/approve-all. `byName` as for editOutreachDraft. */
export async function approveAllOutreachDrafts(
  client: CrsClient,
  jobId: string,
  byName?: string | null,
): Promise<{ job_id: string; approved: number; review: CrsReviewCounts }> {
  return client.outreach("POST", `outreach/jobs/${encodeURIComponent(jobId)}/approve-all`, { body: byNameField(byName) });
}

/**
 * POST /outreach/drafts/{id}/retry: make a failed message again. With `jobId`, the draft is read back
 * (GET /outreach/jobs/{id}/drafts) so the screen can show the new text.
 */
export async function retryOutreachDraft(
  client: CrsClient,
  draftId: string,
  jobId?: string,
): Promise<{ draft_id: string; status: string; subject?: string | null; body?: string | null; error?: string | null }> {
  const r = await client.outreach<{ draft_id: string; status: string }>(
    "POST",
    `outreach/drafts/${encodeURIComponent(draftId)}/retry`,
  );
  if (!jobId) return r;
  const d = (await getOutreachDrafts(client, jobId)).find((x) => x.draft_id === draftId);
  return d ? { draft_id: draftId, status: d.status, subject: d.subject, body: d.body, error: d.error } : r;
}

/** POST /outreach/broadcast-preview: a broadcast's text with one student's merge fields filled in. */
export async function previewBroadcast(
  client: CrsClient,
  input: { schoolId?: string | null; studentId: string; subject: string; body: string; senderName?: string | null },
): Promise<{ student_id: string; subject: string; body: string }> {
  return client.outreach("POST", "outreach/broadcast-preview", {
    body: {
      ...(input.schoolId ? { school_id: input.schoolId } : {}),
      student_id: input.studentId,
      subject: input.subject,
      body: input.body,
      ...(input.senderName ? { sender_name: input.senderName } : {}),
    },
  });
}

/**
 * GET /outreach/jobs/{id}/export: the approved messages as CSV, marked exported. `again` re-downloads what was
 * exported, unchanged, recording nothing. `byName` is recorded as the exporter (actor_name).
 */
export async function exportOutreachCsv(
  client: CrsClient,
  jobId: string,
  opts: { again?: boolean; byName?: string | null } = {},
): Promise<string> {
  const q: CrsQuery = { ...(opts.again ? { again: "true" } : {}), ...byNameField(opts.byName) };
  return client.outreach<string>("GET", `outreach/jobs/${encodeURIComponent(jobId)}/export`, {
    query: Object.keys(q).length ? q : undefined,
    text: true,
  });
}

/** Fixture: sample drafts for real students. Nothing is stored. */
function sampleOutreachJob(
  input: {
    mode: "broadcast" | "personalized";
    groupId: string | null;
    groupName: string;
    status: string;
    programYear: number | null;
    startedBy: string;
    students: Pick<CrsResultRow, "student_id" | "first_name" | "last_name" | "email" | "school_name" | "program_year">[];
    subject?: string;
    body?: string;
  },
  now: Date = new Date(),
): Sample<CrsOutreachJobDraft> {
  const jobId = `sample-${now.getTime().toString(36)}`;
  const drafts: CrsOutreachDraft[] = input.students.map((s, i) => {
    const r = rng(`draft:${jobId}:${s.student_id}`);
    const failed = input.mode === "personalized" && input.students.length > 3 && i === input.students.length - 1;
    const vars = { ...s, sender_name: input.startedBy };
    const subject =
      input.mode === "broadcast"
        ? fillMergeFields(input.subject ?? BROADCAST_SUBJECT, vars)
        : ["A next step for this term", "Picking up where you left off", "Checking in on your search"][Math.floor(r() * 3)];
    const body =
      input.mode === "broadcast"
        ? fillMergeFields(input.body ?? BROADCAST_BODY, vars)
        : fillMergeFields(
            `Hi {{first_name}},\n\nThis is a sample personal message. When CRS drafting is switched on, Stella writes it from your recent activity on the platform.\n\n{{sender_name}}\nCareer Services, {{school_name}}`,
            vars,
          );
    return {
      draft_id: `${jobId}-${i}`,
      student_id: s.student_id,
      first_name: s.first_name ?? "",
      last_name: s.last_name ?? "",
      email: s.email ?? "",
      subject: failed ? "" : subject,
      body: failed ? "" : body,
      state: failed ? "failed" : "draft",
      ...(failed ? { error: "The draft couldn't be made (sample failure)." } : {}),
    };
  });
  return sample({
    job_id: jobId,
    mode: input.mode,
    engagement_group_id: input.groupId,
    group_name: input.groupName,
    status: input.status,
    program_year: input.programYear,
    started_by: input.startedBy,
    started_at: now.toISOString(),
    drafts,
  });
}

// ---------------------------------------------------------------------------------------------------
// Settings (real: rpc/config_active, v_config_versions, rpc/config_preview_summary; staff only)
// ---------------------------------------------------------------------------------------------------

function referenceConfig(): CrsActiveConfig {
  return {
    version: REFERENCE_CONFIG_VERSION,
    thresholds: REFERENCE_THRESHOLDS,
    grid: REFERENCE_GRID,
    history: [{ version: REFERENCE_CONFIG_VERSION, summary: "Reference package", saved_by: "System", saved_at: "2026-12-17T00:00:00Z", live: true }],
  };
}

/** The live configuration and its versions. Sample (the reference package) only if CRS returns none. */
export async function getActiveConfig(client: CrsClient): Promise<Sample<CrsActiveConfig>> {
  const [active, versions] = await Promise.all([getConfigActive(client), listConfigVersions(client)]);
  if (!active) return sample(referenceConfig());
  const cfg = active.config as { thresholds?: Partial<CrsThresholds>; grid?: { rows?: CrsGridRow[] } };
  return real({
    version: active.version,
    thresholds: {
      foundation: cfg.thresholds?.foundation ?? REFERENCE_THRESHOLDS.foundation,
      momentum: cfg.thresholds?.momentum ?? REFERENCE_THRESHOLDS.momentum,
    },
    grid: cfg.grid?.rows ?? [],
    history: versions.map((v) => ({
      version: v.version,
      summary: v.summary?.trim() || null,
      saved_by: v.created_by_name?.trim() || v.created_by || "Unknown",
      saved_at: v.published_at ?? v.created_at,
      live: Boolean(v.live),
    })),
  });
}

/**
 * Who an edit to the thresholds would move, per school (rpc/config_preview_summary). The candidate is the live
 * configuration with the edited thresholds. Nothing is saved.
 */
export async function previewConfigChange(
  client: CrsClient,
  thresholds: CrsThresholds,
): Promise<Sample<CrsConfigPreviewRow[]>> {
  const active = await getConfigActive(client);
  if (!active) {
    // Not staff, or no configuration: nothing to preview against.
    const schools = await listSchools(client);
    return sample(
      schools.map((s) => ({ school_id: s.school_id, school_name: s.name ?? "Unnamed school", status_up: 0, status_down: 0, group_only: 0, no_row: 0 })),
    );
  }
  const candidate = {
    ...active.config,
    thresholds: { ...((active.config as { thresholds?: object }).thresholds ?? {}), foundation: thresholds.foundation, momentum: thresholds.momentum },
  };
  const rows = await previewConfigSummary(client, candidate);
  return real(
    rows.map((r) => ({
      school_id: r.school_id,
      school_name: r.school_name ?? "Name not synced yet",
      status_up: num(r.moved_up),
      status_down: num(r.moved_down),
      group_only: num(r.group_only),
      no_row: num(r.no_row),
    })),
  );
}

// ---------------------------------------------------------------------------------------------------
// Settings save and roll back (real: the settings API, CRS_SETTINGS_URL; staff only)
// ---------------------------------------------------------------------------------------------------

function counts(v: unknown): CrsSettingsCounts | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const out: CrsSettingsCounts = { up: num(o.up as number), down: num(o.down as number), group: num(o.group as number) };
  if (o.no_row != null) out.no_row = num(o.no_row as number);
  return out;
}

function errorList(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((e): e is string => typeof e === "string" && e.trim() !== "") : [];
}

/** The settings API's reply as the screen shows it. */
function toSettingsResult(status: number, body: Record<string, unknown>): CrsSettingsResult {
  const errors = errorList(body.errors);
  if (status === 200 && body.status === "saved") {
    return {
      status: "saved",
      version: String(body.version ?? ""),
      reclassify: body.reclassify === true,
      enqueued: num(body.enqueued as number),
      preview: counts(body.preview),
    };
  }
  if (status === 409 || body.status === "confirm") {
    return { status: "confirm", preview: counts(body.preview) ?? { up: 0, down: 0, group: 0 }, errors };
  }
  return { status: body.status === "unchanged" ? "unchanged" : "invalid", errors: errors.length ? errors : ["CRS didn't save the change."] };
}

/** Call the settings API; a 400 or 404 (CRS explains in its `error` text) comes back as invalid, not thrown. */
async function callSettings(client: CrsClient, path: string, body: unknown): Promise<CrsSettingsResult> {
  try {
    const res = await client.settings<Record<string, unknown>>(path, body);
    return toSettingsResult(res.status, res.body ?? {});
  } catch (err) {
    if (isCrsError(err) && (err.status === 400 || err.status === 404)) {
      return { status: "invalid", errors: [err.serverMessage ?? "CRS refused the change."] };
    }
    throw err;
  }
}

function saveBody(opts: CrsSettingsSaveOptions, byName: string | undefined) {
  return {
    summary: opts.summary,
    ...(opts.expected ? { expected: { up: opts.expected.up, down: opts.expected.down, group: opts.expected.group } } : {}),
    ...(byName?.trim() ? { by_name: byName.trim() } : {}),
  };
}

/**
 * Save edited thresholds and/or groups as a new version (POST /settings/save). Each part goes whole, in the shape
 * rpc/config_active returns: the live thresholds with the edited bands, and the live groups with the edited fields
 * (prompts and anything else on a group are kept). Groups CRS doesn't hold are not added.
 */
export async function saveSettings(
  client: CrsClient,
  change: { thresholds?: CrsThresholds; groups?: CrsGroupEdit[] },
  opts: CrsSettingsSaveOptions,
  byName?: string,
): Promise<CrsSettingsResult> {
  const active = await getConfigActive(client);
  if (!active) return { status: "invalid", errors: ["CRS returned no live configuration to change."] };
  const cfg = active.config as { thresholds?: Record<string, unknown>; engagement_groups?: Array<Record<string, unknown>> };
  const edits: Record<string, unknown> = {};
  if (change.thresholds) {
    edits.thresholds = { ...(cfg.thresholds ?? {}), foundation: change.thresholds.foundation, momentum: change.thresholds.momentum };
  }
  if (change.groups) {
    const live = cfg.engagement_groups ?? [];
    if (!live.length) return { status: "invalid", errors: ["CRS returned no engagement groups to change."] };
    const byId = new Map(change.groups.map((g) => [g.engagement_group_id, g]));
    edits.engagement_groups = live.map((g) => {
      const e = byId.get(String(g.id));
      return e ? { ...g, name: e.name, engagement: e.engagement, outreach: e.outreach, active: e.active, sort_order: e.sort_order } : g;
    });
  }
  return callSettings(client, "settings/save", { edits, ...saveBody(opts, byName) });
}

/** Restore an earlier version's groups, thresholds and grid as a new version (POST /settings/rollback). */
export async function rollBackSettings(
  client: CrsClient,
  version: string,
  opts: CrsSettingsSaveOptions,
  byName?: string,
): Promise<CrsSettingsResult> {
  return callSettings(client, "settings/rollback", { version, ...saveBody(opts, byName) });
}

// ---------------------------------------------------------------------------------------------------
// Calendar (real: v_school_terms, v_schools.school_year_start). Terms are edited on the platform, not in CRS.
// ---------------------------------------------------------------------------------------------------

export async function getSchoolCalendar(client: CrsClient, schoolId: string): Promise<Sample<CrsSchoolCalendar>> {
  const [terms, schools] = await Promise.all([getSchoolTerms(client, schoolId), listSchools(client)]);
  const school = schools.find((s) => s.school_id === schoolId);
  const sy = (y: number | null) => (y == null ? "—" : `${y}–${String(y + 1).slice(2)}`);
  const rows: CrsCalendarTerm[] = terms.map((t, i) => ({
    term_id: t.term_id ?? `term-${i}`,
    school_year: sy(t.crs_year),
    name: t.name ?? "Unnamed term",
    starts: t.starts,
    ends: t.ends,
    starts_crs_year: Boolean(t.starts_crs_year),
    is_active: t.is_active,
  }));
  const synced = terms.map((t) => t.synced_at).filter((x): x is string => Boolean(x)).sort().pop() ?? null;
  return real({
    terms: rows,
    current_year_start: school?.school_year_start ?? null,
    synced_at: synced,
    last_changed: null,
  });
}
