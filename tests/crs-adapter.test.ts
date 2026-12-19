import { describe, expect, it, vi } from "vitest";
import type { CrsClient, CrsQuery } from "../src/crs-server/client";
import { clearCrsTokenCache, createCrsClient, CrsError } from "../src/crs-server/client";
import {
  approveAllOutreachDrafts,
  draftBroadcast,
  editOutreachDraft,
  exportOutreachCsv,
  getActiveConfig,
  getGroupContext,
  getOutreachEffect,
  getSchoolCalendar,
  getSchoolInsights,
  getStudentActivity,
  getStudentFoundationPieces,
  previewConfigChange,
  retryOutreachDraft,
  STAFF_BROADCAST_START,
  startOutreachJob,
  toGroupContext,
} from "../src/crs-server/pending";

type Call = { kind: string; path: string; query?: CrsQuery; body?: unknown; method?: string };

/** A fake client answering by path. */
function fake(routes: Record<string, unknown>, opts: { outreachOn?: boolean } = {}) {
  const calls: Call[] = [];
  const answer = (path: string) => {
    if (!(path in routes)) throw new Error(`unexpected read ${path}`);
    const v = routes[path];
    return typeof v === "function" ? (v as () => unknown)() : v;
  };
  const client: CrsClient = {
    session: async () => ({ scope: "all_schools", schoolId: null, expiresAt: 0 }),
    get: async <T,>(path: string, query?: CrsQuery) => {
      calls.push({ kind: "get", path, query });
      return answer(path) as T[];
    },
    getPage: async <T,>(path: string, query?: CrsQuery) => {
      calls.push({ kind: "getPage", path, query });
      const rows = answer(path) as T[];
      return { rows, total: rows.length };
    },
    post: async <T,>(path: string, body: unknown) => {
      calls.push({ kind: "post", path, body });
      return answer(path) as T[];
    },
    outreachOn: opts.outreachOn ?? false,
    outreach: async <T,>(method: string, path: string, o: { body?: unknown; query?: CrsQuery } = {}) => {
      calls.push({ kind: "outreach", method, path, body: o.body, query: o.query });
      return answer(`${method} ${path}`) as T;
    },
  };
  return { client, calls };
}

describe("student detail adapters (real reads)", () => {
  it("maps activity, by-area and the 30-day totals", async () => {
    const { client, calls } = fake({
      v_student_activity: [
        { occurred_at: "2026-12-14T10:00:00Z", label: "Job applied", area: "Jobs", event_code: "job_applied" },
        { occurred_at: "2026-12-13T10:00:00Z", label: "Hub visit", area: "Weird", event_code: "hub_visit" },
      ],
      v_student_activity_by_area: [
        { area: "Ask Stella", actions_30d: 2 },
        { area: "Jobs", actions_30d: 5 },
      ],
      v_student_activity_summary: [
        { actions_30d: 7, actions_prev_30d: 3, last_active_at: "2026-12-14T10:00:00Z", last_activity_label: "Job applied", applications_this_year: 4, advanced_this_year: 1 },
      ],
    });
    const a = await getStudentActivity(client, "s1");
    expect(a.sample).toBe(false);
    expect(a.data.items[0]).toEqual({ at: "2026-12-14T10:00:00Z", label: "Job applied", area: "Jobs" });
    expect(a.data.items[1].area).toBe("Other");
    expect(a.data.last30).toBe(7);
    expect(a.data.prior30).toBe(3);
    expect(a.data.byArea30.map((x) => x.area)).toEqual(["Jobs", "Ask Stella"]);
    expect(a.data.applicationsThisYear).toBe(4);
    expect(calls.find((c) => c.path === "v_student_activity")?.query).toMatchObject({ student_id: "eq.s1", order: "occurred_at.desc" });
  });

  it("maps Foundation pieces: facet -> id, in_place -> done", async () => {
    const { client } = fake({
      v_student_foundation: [
        { facet: "onboarding", label: "Onboarding", in_place: true, first_at: "2026-09-01T00:00:00Z", sort_order: 1 },
        { facet: "phone", label: "Phone", in_place: false, first_at: null, sort_order: 15 },
      ],
    });
    const p = await getStudentFoundationPieces(client, { student_id: "s1" });
    expect(p).toEqual({
      sample: false,
      data: [
        { id: "onboarding", label: "Onboarding", done: true, since: "2026-09-01T00:00:00Z" },
        { id: "phone", label: "Phone", done: false, since: null },
      ],
    });
  });
});

describe("outreach effect", () => {
  it("is too soon under 30 days observed, else moved_up_30d", async () => {
    const { client } = fake({
      v_outreach_effect: [
        { job_id: "j1", students_reached: 10, moved_up_30d: 4, days_observed: 12 },
        { job_id: "j2", students_reached: 11, moved_up_30d: 7, days_observed: 30 },
      ],
    });
    const e = await getOutreachEffect(client, [
      { job_id: "j1", students: 10 },
      { job_id: "j2", students: 11 },
      { job_id: "j3", students: 2 },
    ]);
    expect(e.sample).toBe(false);
    expect(e.data).toEqual([
      { job_id: "j1", reached: 10, moved_up: null },
      { job_id: "j2", reached: 11, moved_up: 7 },
      { job_id: "j3", reached: 2, moved_up: null },
    ]);
  });
});

describe("school insights", () => {
  it("adds up the school and all schools", async () => {
    const { client } = fake({
      v_school_activity: [
        { school_id: "A", scored_students: 100, active_30d: 70, not_started: 8 },
        { school_id: "B", scored_students: 100, active_30d: 50, not_started: 0 },
      ],
      v_school_activity_by_area: [
        { school_id: "A", area: "Jobs", actions_30d: 30 },
        { school_id: "A", area: "Portfolio", actions_30d: 10 },
        { school_id: "B", area: "Jobs", actions_30d: 10 },
        { school_id: "B", area: "Portfolio", actions_30d: 30 },
      ],
      v_school_foundation: [
        { school_id: "A", label: "Phone", students_with: 24, students: 100 },
        { school_id: "A", label: "Onboarding", students_with: 97, students: 100 },
      ],
      "rpc/outreach_effect_summary": [{ school_id: "A", reached: 50, reached_moved_up: 20, not_reached: 50, not_reached_moved_up: 10 }],
    });
    const i = await getSchoolInsights(client, "A", "2026-08-15");
    expect(i.sample).toBe(false);
    expect(i.data).toMatchObject({
      scored: 100,
      imported: null,
      signedIn: null,
      active30: 70,
      active30AllSchoolsPct: 60,
      notStarted: 8,
      movedUpAfterOutreach: { reached: 50, movedUp: 20, notReachedPct: 20 },
    });
    expect(i.data.effortByArea).toEqual([
      { area: "Jobs", schoolPct: 75, allPct: 50 },
      { area: "Portfolio", schoolPct: 25, allPct: 50 },
    ]);
    expect(i.data.foundationPieces.map((f) => f.label)).toEqual(["Onboarding", "Phone"]);
  });
});

describe("outreach: off (QA) answers with fixtures, never calls the API", () => {
  it("group context, broadcast draft and job are sample", async () => {
    const { client, calls } = fake({});
    expect((await getGroupContext(client, "A", "EG04", 10)).sample).toBe(true);
    expect((await draftBroadcast(client, "EG04")).sample).toBe(true);
    const job = await startOutreachJob(client, {
      mode: "broadcast",
      groupId: "EG04",
      groupName: "Ready to Convert",
      status: "At Risk",
      programYear: 3,
      startedBy: "Dana",
      students: [{ student_id: "s1", first_name: "Avery", last_name: "Chen", email: "a@x.edu", school_name: "U", program_year: 3 }],
    });
    expect(job.sample).toBe(true);
    expect(job.data.drafts[0].body).toContain("Avery");
    expect(calls.filter((c) => c.kind === "outreach")).toHaveLength(0);
  });
});

describe("outreach: on, matches outreach/api.py", () => {
  it("maps group-context", () => {
    expect(
      toGroupContext({
        engagement_group_id: "EG04",
        engagement_group: "Ready to Convert",
        engagement: "",
        statuses: ["At Risk"],
        school_name: "U",
        program_years: [3],
        students: 10,
        top_missing_facets: [{ facet: "photo", students: 7 }],
        students_with: { application_last_180_days: 2, internship_request: 0, advisor_appointment_last_180_days: 6, outcome_this_school_year: 0 },
      }),
    ).toEqual({ students: 10, withApplication180: 2, withInternshipRequest: 0, sawAdvisor180: 6, mostOftenMissing: "Profile photo" });
  });

  it("posts the target to group-context and broadcast-drafts", async () => {
    const { client, calls } = fake(
      {
        "POST outreach/group-context": { students: 3, students_with: {}, top_missing_facets: [] },
        "POST outreach/broadcast-drafts": { request_id: "r", subject: "S", body: "B" },
      },
      { outreachOn: true },
    );
    await getGroupContext(client, "A", "EG04", 3, { status: "At Risk", programYear: 3 });
    expect(calls[0].body).toEqual({ school_id: "A", engagement_group_id: "EG04", status: "At Risk", program_year: 3 });
    const d = await draftBroadcast(client, "EG04", { senderName: "Dana" });
    expect(d).toEqual({ sample: false, data: { subject: "S", body: "B" } });
    expect(calls[1].body).toEqual({ engagement_group_id: "EG04", sender_name: "Dana" });
  });

  it("starts a job, waits for the worker, returns its drafts with names", async () => {
    let polls = 0;
    const { client, calls } = fake(
      {
        "POST outreach/jobs": { job_id: "11111111-1111-1111-1111-111111111111", status: "queued" },
        "GET outreach/jobs/11111111-1111-1111-1111-111111111111": () => ({
          state: ++polls < 2 ? "running" : "done",
          created_at: "2026-12-18T10:00:00Z",
          started_at: "2026-12-18T10:00:01Z",
        }),
        "GET outreach/jobs/11111111-1111-1111-1111-111111111111/drafts": {
          drafts: [{ draft_id: "d1", student_id: "s1", subject: "Hi", body: "Body", status: "draft", error: null }],
          total: 1,
        },
      },
      { outreachOn: true },
    );
    const job = await startOutreachJob(
      client,
      {
        mode: "personalized",
        groupId: "EG04",
        groupName: "Ready to Convert",
        status: "At Risk",
        programYear: 3,
        startedBy: "Dana",
        students: [{ student_id: "s1", first_name: "Avery", last_name: "Chen", email: "a@x.edu", school_name: "U", program_year: 3 }],
      },
      { pollMs: 1 },
    );
    expect(job.sample).toBe(false);
    expect(job.data.drafts).toEqual([
      { draft_id: "d1", student_id: "s1", first_name: "Avery", last_name: "Chen", email: "a@x.edu", subject: "Hi", body: "Body", state: "draft" },
    ]);
    expect(calls[0].body).toEqual({
      engagement_group_id: "EG04",
      status: "At Risk",
      program_year: 3,
      student_ids: ["s1"],
      mode: "personalized",
      sender_name: "Dana",
    });
  });

  it("edit, approve-all and export call their routes", async () => {
    const { client, calls } = fake(
      {
        "PATCH outreach/drafts/d1": { draft_id: "d1", status: "approved" },
        "POST outreach/jobs/j1/approve-all": { job_id: "j1", approved: 3, review: {} },
        "GET outreach/jobs/j1/export": "email,first_name\r\n",
      },
      { outreachOn: true },
    );
    await editOutreachDraft(client, "d1", { approve: true });
    await approveAllOutreachDrafts(client, "j1");
    await exportOutreachCsv(client, "j1", { again: true });
    expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual([
      "PATCH outreach/drafts/d1",
      "POST outreach/jobs/j1/approve-all",
      "GET outreach/jobs/j1/export",
    ]);
    expect(calls[0].body).toEqual({ approve: true });
    expect(calls[2].query).toEqual({ again: "true" });
  });
});

describe("insights: imported and signed in (220)", () => {
  it("reads imported and imported_signed_in", async () => {
    const { client } = fake({
      v_school_activity: [{ school_id: "A", scored_students: 100, active_30d: 70, not_started: 8, imported: 120, imported_signed_in: 90 }],
      v_school_activity_by_area: [],
      v_school_foundation: [],
      "rpc/outreach_effect_summary": [],
    });
    const i = await getSchoolInsights(client, "A", "2026-08-15");
    expect(i.data).toMatchObject({ imported: 120, signedIn: 90, notStarted: 8 });
  });
});

describe("outreach: who acted, and Stella drafting off", () => {
  it("sends by_name on edit, approve-all and export", async () => {
    const { client, calls } = fake(
      {
        "PATCH outreach/drafts/d1": { draft_id: "d1", status: "edited" },
        "POST outreach/jobs/j1/approve-all": { job_id: "j1", approved: 1, review: {} },
        "GET outreach/jobs/j1/export": "",
      },
      { outreachOn: true },
    );
    await editOutreachDraft(client, "d1", { subject: "S", body: "B" }, "Dana Whitfield");
    await approveAllOutreachDrafts(client, "j1", "Dana Whitfield");
    await exportOutreachCsv(client, "j1", { byName: "Dana Whitfield" });
    expect(calls[0].body).toEqual({ subject: "S", body: "B", by_name: "Dana Whitfield" });
    expect(calls[1].body).toEqual({ by_name: "Dana Whitfield" });
    expect(calls[2].query).toEqual({ by_name: "Dana Whitfield" });
  });

  it("a 503 from broadcast-drafts returns CRS's message and a blank start", async () => {
    const msg = "Drafting with Stella isn't switched on yet. Write the message and send it as one message for the group.";
    const { client } = fake(
      {
        "POST outreach/broadcast-drafts": () => {
          throw new CrsError("unavailable", "CRS read failed (outreach/broadcast-drafts, 503)", 503, msg);
        },
      },
      { outreachOn: true },
    );
    const d = await draftBroadcast(client, "EG04");
    expect(d.sample).toBe(false);
    expect(d.data.stellaOff).toBe(msg);
    expect(d.data.subject).toBe("");
    expect(d.data.body).toBe(STAFF_BROADCAST_START);
  });

  it("doesn't ask Stella for a group she doesn't draft for, or for no group", async () => {
    const { client, calls } = fake({}, { outreachOn: true });
    const own = await draftBroadcast(client, "EG03", { stella: false });
    expect(own).toEqual({ sample: false, data: { subject: "", body: STAFF_BROADCAST_START } });
    expect((await draftBroadcast(client, null)).data.body).toBe(STAFF_BROADCAST_START);
    expect(calls).toEqual([]);
  });

  it("targets Year-unknown students by student_ids, with no group", async () => {
    const { client, calls } = fake(
      {
        "POST outreach/jobs": { job_id: "22222222-2222-2222-2222-222222222222", status: "queued" },
        "GET outreach/jobs/22222222-2222-2222-2222-222222222222": { state: "done", created_at: "2026-12-19T10:00:00Z", started_at: null },
        "GET outreach/jobs/22222222-2222-2222-2222-222222222222/drafts": { drafts: [], total: 0 },
      },
      { outreachOn: true },
    );
    await startOutreachJob(
      client,
      {
        mode: "broadcast",
        groupId: null,
        groupName: "Year unknown",
        status: "",
        programYear: null,
        startedBy: "Dana",
        students: [{ student_id: "s9", first_name: "A", last_name: "B", email: null, school_name: null, program_year: null }],
        subject: "S",
        body: "B",
      },
      { pollMs: 1 },
    );
    expect(calls[0].body).toEqual({ student_ids: ["s9"], mode: "broadcast", sender_name: "Dana", subject: "S", body: "B" });
  });

  it("other outreach failures still raise", async () => {
    const { client } = fake(
      {
        "POST outreach/broadcast-drafts": () => {
          throw new CrsError("unavailable", "CRS read failed (outreach/broadcast-drafts, 500)", 500);
        },
      },
      { outreachOn: true },
    );
    await expect(draftBroadcast(client, "EG04")).rejects.toBeInstanceOf(CrsError);
  });
});

describe("outreach retry", () => {
  it("reads the draft back so the new text shows", async () => {
    const { client } = fake(
      {
        "POST outreach/drafts/d2/retry": { draft_id: "d2", status: "draft" },
        "GET outreach/jobs/j1/drafts": { drafts: [{ draft_id: "d2", student_id: "s", subject: "New", body: "Text", status: "draft", error: null }], total: 1 },
      },
      { outreachOn: true },
    );
    expect(await retryOutreachDraft(client, "d2", "j1")).toEqual({ draft_id: "d2", status: "draft", subject: "New", body: "Text", error: null });
  });
});

describe("settings", () => {
  const active = {
    version: "v3",
    created_by: "J. Park",
    created_at: "2026-12-11T00:00:00Z",
    published_at: "2026-12-11T01:00:00Z",
    config: {
      thresholds: { foundation: { medium_from: 40, high_from: 75 }, momentum: { medium_from: 30, high_from: 65 } },
      grid: { rows: [{ year: 1, foundation: "H", momentum: "H", outcomes: "H", combination: 1, status: "On Track", engagement_group_id: "EG00" }] },
      statuses: [],
    },
  };

  it("reads the live config and versions", async () => {
    const { client } = fake({
      "rpc/config_active": [active],
      v_config_versions: [{ version: "v3", created_by: "J. Park", created_at: "x", published_at: "2026-12-11T01:00:00Z", live: true }],
    });
    const c = await getActiveConfig(client);
    expect(c.sample).toBe(false);
    expect(c.data.version).toBe("v3");
    expect(c.data.grid).toHaveLength(1);
    expect(c.data.history[0]).toEqual({ version: "v3", summary: null, saved_by: "J. Park", saved_at: "2026-12-11T01:00:00Z", live: true });
  });

  it("falls back to the reference package as sample when CRS returns none", async () => {
    const { client } = fake({ "rpc/config_active": [], v_config_versions: [] });
    expect((await getActiveConfig(client)).sample).toBe(true);
  });

  it("previews the live config with the edited thresholds", async () => {
    const { client, calls } = fake({
      "rpc/config_active": [active],
      "rpc/config_preview_summary": [{ school_id: "A", school_name: "U", moved_up: 4, moved_down: 9, group_only: 9, no_row: 0 }],
    });
    const t = { foundation: { medium_from: 50, high_from: 80 }, momentum: { medium_from: 30, high_from: 65 } };
    const p = await previewConfigChange(client, t);
    expect(p).toEqual({ sample: false, data: [{ school_id: "A", school_name: "U", status_up: 4, status_down: 9, group_only: 9, no_row: 0 }] });
    const body = calls.find((c) => c.kind === "post")?.body as { candidate: { thresholds: unknown; grid: unknown } };
    expect(body.candidate.thresholds).toEqual(t);
    expect(body.candidate.grid).toEqual(active.config.grid);
  });
});

describe("calendar", () => {
  it("maps the platform's terms and the current CRS year start", async () => {
    const { client } = fake({
      v_school_terms: [
        { school_id: "A", term_id: "T2", name: "Fall 2026", starts: "2026-08-24", ends: "2026-12-11", is_active: true, crs_year: 2026, starts_crs_year: true, synced_at: "2026-12-01T00:00:00Z" },
      ],
      v_schools: [{ school_id: "A", name: "U", scored_students: 1, last_computed_at: null, school_year_start: "2026-08-24" }],
    });
    const c = await getSchoolCalendar(client, "A");
    expect(c.sample).toBe(false);
    expect(c.data.terms[0]).toEqual({
      term_id: "T2",
      school_year: "2026–27",
      name: "Fall 2026",
      starts: "2026-08-24",
      ends: "2026-12-11",
      starts_crs_year: true,
      is_active: true,
    });
    expect(c.data.current_year_start).toBe("2026-08-24");
    expect(c.data.synced_at).toBe("2026-12-01T00:00:00Z");
  });
});

describe("client: post and the outreach API", () => {
  const NOW = 1_800_000_000_000;
  it("POSTs JSON to PostgREST and calls the outreach base with the CRS token", async () => {
    clearCrsTokenCache();
    const seen: { url: string; init: RequestInit }[] = [];
    const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      seen.push({ url: String(url), init: init ?? {} });
      if (String(url) === "https://signin/") {
        return new Response(JSON.stringify({ token: "crs-t", expires_at: NOW / 1000 + 3600, scope: "all_schools" }), { status: 200 });
      }
      if (String(url).includes("/export")) return new Response("a,b\r\n", { status: 200 });
      return new Response(JSON.stringify([{ ok: 1 }]), { status: 200 });
    });
    const c = createCrsClient({
      getSessionToken: async () => "hub",
      signInUrl: "https://signin/",
      apiUrl: "https://api",
      outreachUrl: "https://outreach/",
      fetch: fetchMock as unknown as typeof fetch,
      now: () => NOW,
    });
    expect(c.outreachOn).toBe(true);
    await c.post("rpc/config_preview_summary", { candidate: { a: 1 } });
    const post = seen.find((s) => s.url === "https://api/rpc/config_preview_summary")!;
    expect(post.init.method).toBe("POST");
    expect(post.init.body).toBe('{"candidate":{"a":1}}');
    expect((post.init.headers as Record<string, string>)["Content-Type"]).toBe("application/json");
    const csv = await c.outreach<string>("GET", "outreach/jobs/j1/export", { query: { again: "true" }, text: true });
    expect(csv).toBe("a,b\r\n");
    const ex = seen.find((s) => s.url.startsWith("https://outreach/"))!;
    expect(ex.url).toBe("https://outreach/outreach/jobs/j1/export?again=true");
    expect((ex.init.headers as Record<string, string>).Authorization).toBe("Bearer crs-t");
  });

  it("outreach without a URL is not_configured", async () => {
    const c = createCrsClient({ getSessionToken: async () => "hub", signInUrl: "s", apiUrl: "a" });
    expect(c.outreachOn).toBe(false);
    await expect(c.outreach("GET", "outreach/jobs/x")).rejects.toMatchObject({ kind: "not_configured" });
  });
});
