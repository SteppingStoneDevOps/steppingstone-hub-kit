import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildQuery,
  clearCrsTokenCache,
  createCrsClient,
  CrsError,
  parseContentRangeTotal,
} from "../src/crs-server/client";
import { checkConnection, listStudents, studentListQuery } from "../src/crs-server/reads";

const SIGNIN = "https://signin.example/";
const API = "https://crs-api.example";
const HUB_TOKEN = "hub-session-secret";
const NOW = 1_800_000_000_000;

type Handler = (url: string, init: RequestInit) => Response | Promise<Response>;

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
}

function setup(handler: Handler, opts: { hubToken?: string | null; now?: () => number } = {}) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    calls.push({ url: u, init: init ?? {} });
    return handler(u, init ?? {});
  });
  const client = createCrsClient({
    getSessionToken: async () => (opts.hubToken === undefined ? HUB_TOKEN : opts.hubToken),
    signInUrl: SIGNIN,
    apiUrl: API + "/",
    fetch: fetchMock as unknown as typeof fetch,
    now: opts.now ?? (() => NOW),
  });
  return { client, calls, fetchMock };
}

const signedIn = (token = "crs-1", expiresIn = 3600) =>
  json({ token, expires_at: NOW / 1000 + expiresIn, scope: "school", school_id: "sch-1" });

const auth = (init: RequestInit) => (init.headers as Record<string, string>).Authorization;

beforeEach(() => clearCrsTokenCache());

describe("CRS client: sign-in and token cache", () => {
  it("sends the hub session token to sign-in and the CRS token to reads", async () => {
    const { client, calls } = setup((url) => (url === SIGNIN ? signedIn() : json([{ a: 1 }])));
    const rows = await client.get("v_result_current", { limit: 1 });
    expect(rows).toEqual([{ a: 1 }]);
    expect(calls[0].url).toBe(SIGNIN);
    expect(calls[0].init.method).toBe("POST");
    expect(auth(calls[0].init)).toBe(`Bearer ${HUB_TOKEN}`);
    expect(calls[1].url).toBe(`${API}/v_result_current?limit=1`);
    expect(auth(calls[1].init)).toBe("Bearer crs-1");
  });

  it("reuses the cached token and shares one sign-in across concurrent reads", async () => {
    const { client, calls } = setup((url) => (url === SIGNIN ? signedIn() : json([])));
    await Promise.all([client.get("a"), client.get("b"), client.get("c")]);
    await client.get("d");
    expect(calls.filter((c) => c.url === SIGNIN)).toHaveLength(1);
  });

  it("signs in again when under a minute is left", async () => {
    let t = NOW;
    const { client, calls } = setup((url) => (url === SIGNIN ? signedIn("crs-x", 90) : json([])), { now: () => t });
    await client.get("a");
    t = NOW + 31_000; // 59s left
    await client.get("b");
    expect(calls.filter((c) => c.url === SIGNIN)).toHaveLength(2);
  });

  it("keeps sessions apart: a different hub token gets its own CRS token", async () => {
    let hub = "hub-a";
    let n = 0;
    const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      if (String(url) === SIGNIN) return signedIn(`crs-${++n}`);
      return json([{ token: auth(init ?? {}) }]);
    });
    const client = createCrsClient({
      getSessionToken: async () => hub,
      signInUrl: SIGNIN,
      apiUrl: API,
      fetch: fetchMock as unknown as typeof fetch,
      now: () => NOW,
    });
    expect(await client.get("x")).toEqual([{ token: "Bearer crs-1" }]);
    hub = "hub-b";
    expect(await client.get("x")).toEqual([{ token: "Bearer crs-2" }]);
  });
});

describe("CRS client: errors", () => {
  it("retries a read once after a 401 with a fresh sign-in", async () => {
    let reads = 0;
    let signins = 0;
    const { client } = setup((url) => {
      if (url === SIGNIN) return signedIn(`crs-${++signins}`);
      return ++reads === 1 ? json({}, 401) : json([{ ok: true }]);
    });
    expect(await client.get("v")).toEqual([{ ok: true }]);
    expect(signins).toBe(2);
    expect(reads).toBe(2);
  });

  it("a second 401 means the hub session has ended", async () => {
    const { client } = setup((url) => (url === SIGNIN ? signedIn() : json({}, 401)));
    await expect(client.get("v")).rejects.toMatchObject({ kind: "session_ended" });
  });

  it("sign-in 401 = session ended, 403 = not available, 503 = unavailable", async () => {
    for (const [status, kind] of [
      [401, "session_ended"],
      [403, "not_available"],
      [503, "unavailable"],
    ] as const) {
      clearCrsTokenCache();
      const { client } = setup(() => json({ error: "x" }, status));
      await expect(client.get("v")).rejects.toMatchObject({ kind, status });
    }
  });

  it("no hub session = session ended, without calling CRS", async () => {
    const { client, fetchMock } = setup(() => json([]), { hubToken: null });
    await expect(client.session()).rejects.toMatchObject({ kind: "session_ended" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("missing URLs = not configured", async () => {
    const client = createCrsClient({ getSessionToken: async () => HUB_TOKEN, signInUrl: "", apiUrl: undefined });
    await expect(client.get("v")).rejects.toMatchObject({ kind: "not_configured" });
  });

  it("a network failure is unavailable", async () => {
    const { client } = setup(() => {
      throw new TypeError("fetch failed");
    });
    await expect(client.session()).rejects.toMatchObject({ kind: "unavailable" });
  });

  it("an error never carries either token", async () => {
    const { client } = setup((url) => (url === SIGNIN ? signedIn("crs-secret") : json({ error: "boom" }, 500)));
    const err = await client.get("v").catch((e) => e);
    expect(err).toBeInstanceOf(CrsError);
    const text = `${err.message} ${JSON.stringify(err)} ${String(err.stack)}`;
    expect(text).not.toContain(HUB_TOKEN);
    expect(text).not.toContain("crs-secret");
  });
});

describe("CRS reads", () => {
  it("builds the student list query", () => {
    expect(studentListQuery({ year: 3, status: "At Risk", groupId: "EG04", search: "ann(", limit: 25, offset: 50 })).toMatchObject({
      program_year: "eq.3",
      status: "eq.At Risk",
      engagement_group_id: "eq.EG04",
      or: "(first_name.ilike.*ann*,last_name.ilike.*ann*,email.ilike.*ann*)",
      limit: 25,
      offset: 50,
    });
    expect(studentListQuery({ year: "unknown" })).toMatchObject({ year_unknown: "is.true" });
    expect(studentListQuery({}).program_year).toBeUndefined();
  });

  it("filters by part of a major, case-insensitively", () => {
    expect(studentListQuery({ major: "Comp(uter" }).major).toBe("ilike.*Computer*");
    expect(studentListQuery({}).major).toBeUndefined();
  });

  it("reads the total from Content-Range", async () => {
    const { client, calls } = setup((url) =>
      url === SIGNIN ? signedIn() : json([{ student_id: "s1" }], 200, { "content-range": "0-0/286" }),
    );
    const page = await listStudents(client, { limit: 1 });
    expect(page.total).toBe(286);
    expect((calls[1].init.headers as Record<string, string>).Prefer).toBe("count=exact");
  });

  it("parses Content-Range edge cases", () => {
    expect(parseContentRangeTotal("*/0", 0)).toBe(0);
    expect(parseContentRangeTotal("0-24/*", 25)).toBe(25);
    expect(parseContentRangeTotal(null, 3)).toBe(3);
  });

  it("drops empty query params", () => {
    expect(buildQuery({ a: "eq.1", b: undefined, c: null, d: "" })).toBe("?a=eq.1");
  });

  it("connection check reports scope, school and row count", async () => {
    const { client } = setup((url) => {
      if (url === SIGNIN) return signedIn();
      if (url.includes("v_result_current")) return json([{ student_id: "s" }], 200, { "content-range": "0-0/42" });
      return json([{ school_id: "sch-1", name: "Testing U", scored_students: 42, last_computed_at: null }]);
    });
    expect(await checkConnection(client)).toEqual({
      scope: "school",
      schoolId: "sch-1",
      schoolName: "Testing U",
      resultRows: 42,
      schoolsVisible: 1,
    });
  });
});

describe("CRS client: outreach errors", () => {
  it("carries the outreach API's error text, and only that", async () => {
    const client = createCrsClient({
      getSessionToken: async () => HUB_TOKEN,
      signInUrl: SIGNIN,
      apiUrl: API,
      outreachUrl: "https://outreach.example",
      fetch: (async (url: string | URL | Request) =>
        String(url) === SIGNIN
          ? signedIn()
          : json({ error: "Drafting with Stella isn't switched on yet." }, 503)) as unknown as typeof fetch,
      now: () => NOW,
    });
    const err = await client.outreach("POST", "outreach/broadcast-drafts", { body: {} }).catch((e) => e);
    expect(err).toBeInstanceOf(CrsError);
    expect(err.status).toBe(503);
    expect(err.serverMessage).toBe("Drafting with Stella isn't switched on yet.");
  });

  it("reads never carry a body", async () => {
    const { client } = setup((url) => (url === SIGNIN ? signedIn() : json({ error: "secret detail" }, 500)));
    const err = await client.get("v_result_current").catch((e) => e);
    expect(err.serverMessage).toBeNull();
  });
});

describe("CRS client: settings", () => {
  function settingsClient(reply: (url: string, init: RequestInit) => Response, settingsUrl = "https://settings.example/") {
    const calls: { url: string; init: RequestInit }[] = [];
    const client = createCrsClient({
      getSessionToken: async () => HUB_TOKEN,
      signInUrl: SIGNIN,
      apiUrl: API,
      settingsUrl,
      fetch: (async (url: string | URL | Request, init?: RequestInit) => {
        const u = String(url);
        calls.push({ url: u, init: init ?? {} });
        return u === SIGNIN ? signedIn() : reply(u, init ?? {});
      }) as unknown as typeof fetch,
      now: () => NOW,
    });
    return { client, calls };
  }

  it("posts with the CRS token and returns 200, 409 and 422 with their bodies", async () => {
    for (const [status, body] of [
      [200, { status: "saved", version: "v4" }],
      [409, { status: "confirm", preview: { up: 1, down: 0, group: 0, no_row: 0 } }],
      [422, { status: "invalid", errors: ["a", "b"] }],
    ] as const) {
      const { client, calls } = settingsClient(() => json(body, status));
      expect(client.settingsOn).toBe(true);
      expect(await client.settings("settings/save", { edits: {} })).toEqual({ status, body });
      const call = calls[calls.length - 1]!;
      expect(call.url).toBe("https://settings.example/settings/save");
      expect(call.init.method).toBe("POST");
      expect((call.init.headers as Record<string, string>).Authorization).toBe("Bearer crs-1");
      expect(call.init.body).toBe(JSON.stringify({ edits: {} }));
    }
  });

  it("raises other failures with CRS's error text, and is off without a URL", async () => {
    const { client } = settingsClient(() => json({ error: "no such version" }, 404));
    const err = await client.settings("settings/rollback", { version: "x" }).catch((e) => e);
    expect(err).toBeInstanceOf(CrsError);
    expect(err.status).toBe(404);
    expect(err.serverMessage).toBe("no such version");

    const off = settingsClient(() => json({}), "").client;
    expect(off.settingsOn).toBe(false);
    expect((await off.settings("settings/save", {}).catch((e) => e)).kind).toBe("not_configured");
  });
});
