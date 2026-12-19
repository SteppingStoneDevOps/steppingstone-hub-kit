/*
 * THE ADAPTER FOR WHAT CRS DOESN'T SERVE YET.
 *
 * Every function here returns clearly marked sample data (`{ sample: true, data }`) so the screens can be
 * built and tested now. When CRS ships the read or action (crs-data-needs.md, package root), the body of
 * the matching function changes to call `client`; the screens don't. Nothing here writes anywhere.
 *
 * Values are deterministic per id (seeded), so a page renders the same on every load.
 */
import type {
  CrsActiveConfig,
  CrsActivityItem,
  CrsArea,
  CrsConfigPreviewRow,
  CrsFoundationPiece,
  CrsGroupContext,
  CrsOutreachDraft,
  CrsOutreachEffect,
  CrsOutreachJobDraft,
  CrsResultRow,
  CrsSchoolCalendar,
  CrsSchoolInsights,
  CrsSchoolRow,
  CrsStudentActivity,
  Sample,
} from "../crs/types";
import type { CrsClient } from "./client";
import { REFERENCE_CONFIG_VERSION, REFERENCE_GRID, REFERENCE_THRESHOLDS } from "./referenceConfig";

const sample = <T>(data: T): Sample<T> => ({ sample: true, data });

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

/** Per-student activity: recent counted actions and the last 30 days by area. */
export async function getStudentActivity(
  _client: CrsClient,
  studentId: string,
  today: Date = new Date(),
): Promise<Sample<CrsStudentActivity>> {
  const r = rng(`activity:${studentId}`);
  const n = 4 + Math.floor(r() * 8);
  const items: CrsActivityItem[] = [];
  let day = 0;
  for (let i = 0; i < n; i++) {
    day += 1 + Math.floor(r() * 4);
    const pick = ACTIVITY_LABELS[Math.floor(r() * ACTIVITY_LABELS.length)];
    const d = new Date(today.getTime() - day * 86_400_000);
    items.push({ at: d.toISOString(), label: pick.label, area: pick.area });
  }
  const counts = new Map<CrsArea, number>();
  for (const a of AREAS) counts.set(a, Math.floor(r() * 9));
  const byArea30 = [...counts].map(([area, count]) => ({ area, count })).filter((x) => x.count > 0);
  byArea30.sort((a, b) => b.count - a.count);
  const last30 = byArea30.reduce((t, x) => t + x.count, 0);
  return sample({ items, last30, prior30: Math.max(0, last30 + Math.floor(r() * 21) - 10), byArea30 });
}

/** Per-student Foundation pieces, done or not. */
export async function getStudentFoundationPieces(
  _client: CrsClient,
  student: Pick<CrsResultRow, "student_id" | "foundation">,
): Promise<Sample<CrsFoundationPiece[]>> {
  const r = rng(`pieces:${student.student_id}`);
  // Roughly in line with the student's real Foundation score when there is one.
  const share = student.foundation != null ? Math.min(1, Math.max(0, Number(student.foundation) / 100)) : r();
  const done = Math.round(share * FOUNDATION_PIECES.length);
  return sample(FOUNDATION_PIECES.map((p, i) => ({ ...p, done: i < done })));
}

/** Outreach effect per exported job: of the students reached, how many moved up a status since. */
export async function getOutreachEffect(
  _client: CrsClient,
  jobs: { job_id: string; students: number; last_at: string }[],
  today: Date = new Date(),
): Promise<Sample<CrsOutreachEffect[]>> {
  return sample(
    jobs.map((j) => {
      const r = rng(`effect:${j.job_id}`);
      const tooSoon = today.getTime() - new Date(j.last_at).getTime() < 14 * 86_400_000;
      return {
        job_id: j.job_id,
        reached: j.students,
        moved_up: tooSoon ? null : Math.floor(r() * (j.students + 1)),
      };
    }),
  );
}

/** Staff-only insights for one school. */
export async function getSchoolInsights(
  _client: CrsClient,
  schoolId: string,
  scoredStudents: number,
): Promise<Sample<CrsSchoolInsights>> {
  const r = rng(`insights:${schoolId}`);
  const imported = Math.max(scoredStudents, 1);
  const signedIn = Math.round(imported * (0.85 + r() * 0.14));
  const reached = 20 + Math.floor(r() * 40);
  const effort = AREAS.map((area) => ({ area, schoolPct: 2 + Math.floor(r() * 30), allPct: 2 + Math.floor(r() * 30) }));
  effort.sort((a, b) => b.schoolPct - a.schoolPct);
  const pieces = FOUNDATION_PIECES.map((p) => ({ label: p.label, pct: 20 + Math.floor(r() * 78) }));
  pieces.sort((a, b) => b.pct - a.pct);
  return sample({
    imported,
    signedIn,
    active30: Math.round(signedIn * (0.5 + r() * 0.3)),
    active30AllSchoolsPct: 61,
    notStarted: imported - signedIn,
    movedUpAfterOutreach: { reached, movedUp: Math.floor(reached * (0.3 + r() * 0.3)), notReachedPct: 21 },
    effortByArea: effort,
    foundationPieces: pieces,
  });
}

/** What a group's broadcast draft is built from (group level, no names). */
export async function getGroupContext(
  _client: CrsClient,
  schoolId: string | null,
  groupId: string,
  students: number,
): Promise<Sample<CrsGroupContext>> {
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

/** Draft one message for a group (the model call CRS will make). */
export async function draftBroadcast(
  _client: CrsClient,
  _groupId: string,
): Promise<Sample<{ subject: string; body: string }>> {
  return sample({ subject: BROADCAST_SUBJECT, body: BROADCAST_BODY });
}

/** Fill the merge fields for one student. */
export function fillMergeFields(
  text: string,
  v: { first_name?: string | null; last_name?: string | null; school_name?: string | null; program_year?: number | null; sender_name?: string | null },
): string {
  return text
    .replace(/\{\{first_name\}\}/g, v.first_name ?? "")
    .replace(/\{\{last_name\}\}/g, v.last_name ?? "")
    .replace(/\{\{school_name\}\}/g, v.school_name ?? "")
    .replace(/\{\{program_year\}\}/g, v.program_year != null ? String(v.program_year) : "")
    .replace(/\{\{sender_name\}\}/g, v.sender_name ?? "");
}

/**
 * Start an outreach job (broadcast or personalized) for real students, returning sample drafts. The
 * outreach API is off on QA, so nothing is stored: the job lives in the page that started it.
 */
export async function startOutreachJob(
  _client: CrsClient,
  input: {
    mode: "broadcast" | "personalized";
    groupId: string;
    groupName: string;
    status: string;
    programYear: number | null;
    startedBy: string;
    students: Pick<CrsResultRow, "student_id" | "first_name" | "last_name" | "email" | "school_name" | "program_year">[];
    subject?: string;
    body?: string;
  },
  now: Date = new Date(),
): Promise<Sample<CrsOutreachJobDraft>> {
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

/** The active configuration beyond statuses and groups: thresholds, grid, version history. */
export async function getActiveConfig(_client: CrsClient): Promise<Sample<CrsActiveConfig>> {
  return sample({
    version: REFERENCE_CONFIG_VERSION,
    thresholds: REFERENCE_THRESHOLDS,
    grid: REFERENCE_GRID,
    history: [
      { version: REFERENCE_CONFIG_VERSION, summary: "Reference package", saved_by: "System", saved_at: "2026-12-17T00:00:00Z", live: true },
    ],
  });
}

/** "Who would change" for an unsaved settings edit, per school. Nothing is saved. */
export async function previewConfigChange(
  _client: CrsClient,
  schools: Pick<CrsSchoolRow, "school_id" | "name" | "scored_students">[],
  editKey: string,
): Promise<Sample<CrsConfigPreviewRow[]>> {
  return sample(
    schools.map((s) => {
      const r = rng(`preview:${editKey}:${s.school_id}`);
      const n = Math.max(0, Number(s.scored_students) || 0);
      return {
        school_id: s.school_id,
        school_name: s.name ?? "Unnamed school",
        status_up: Math.floor(r() * (n / 20 + 1)),
        status_down: Math.floor(r() * (n / 15 + 1)),
        group_only: Math.floor(r() * (n / 15 + 1)),
      };
    }),
  );
}

/** A school's term calendar (CRS starts each school year on the Fall term start; 15 Aug if unset). */
export async function getSchoolCalendar(
  _client: CrsClient,
  _schoolId: string,
  today: Date = new Date(),
): Promise<Sample<CrsSchoolCalendar>> {
  const y = today.getUTCMonth() >= 7 ? today.getUTCFullYear() : today.getUTCFullYear() - 1;
  const sy = (a: number) => `${a}–${String(a + 1).slice(2)}`;
  return sample({
    terms: [
      { term_id: "t1", school_year: sy(y + 1), name: `Fall ${y + 1}`, starts: null, ends: null, starts_crs_year: true },
      { term_id: "t2", school_year: sy(y), name: `Spring ${y + 1}`, starts: `${y + 1}-01-12`, ends: `${y + 1}-05-08`, starts_crs_year: false },
      { term_id: "t3", school_year: sy(y), name: `Fall ${y}`, starts: `${y}-08-24`, ends: `${y}-12-11`, starts_crs_year: true },
      { term_id: "t4", school_year: sy(y - 1), name: `Spring ${y}`, starts: `${y}-01-13`, ends: `${y}-05-09`, starts_crs_year: false },
      { term_id: "t5", school_year: sy(y - 1), name: `Fall ${y - 1}`, starts: `${y - 1}-08-25`, ends: `${y - 1}-12-12`, starts_crs_year: true },
    ],
    last_changed: null,
  });
}
