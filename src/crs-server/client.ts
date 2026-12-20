/*
 * The CRS client: server-side only (steppingstone-crs docs/hub-integration.md).
 *
 * 1. The hub reads its headless session token from the `ss_session` cookie (`getSessionToken()`).
 * 2. It POSTs that token to CRS_SIGNIN_URL and gets a short-lived CRS token, which is cached here per
 *    session until a minute before it expires. Concurrent reads on one page share one sign-in.
 * 3. Reads go to CRS_API_URL (PostgREST) with the CRS token.
 * 4. A 401 from a read signs in again once and retries once. A 401 from sign-in means the hub session
 *    has ended: the user signs in to the hub again.
 *
 * Neither token is ever returned to a caller that could hand it to the browser, put on a URL, or
 * logged: errors carry a kind and an HTTP status, never a token. The one piece of a response body an error
 * carries is the outreach API's own `{"error": "..."}` text (`serverMessage`), which CRS writes for people to
 * read (for example "Drafting with Stella isn't switched on yet. ...").
 */
import type { CrsPage, CrsScope } from "../crs/types";

/** What went wrong, as a screen needs to know it. */
export type CrsErrorKind =
  /** The hub session is invalid or has ended: send the user to sign in to the hub again. */
  | "session_ended"
  /** CRS has nothing to show this user (a student): "CRS isn't available for your account". */
  | "not_available"
  /** CRS sign-in or the read API can't be reached or failed: show a retry. */
  | "unavailable"
  /** CRS_SIGNIN_URL or CRS_API_URL isn't set for this deployment. */
  | "not_configured";

export class CrsError extends Error {
  readonly kind: CrsErrorKind;
  readonly status: number | null;
  /** Outreach API only: CRS's `{"error": "..."}` text, written for staff to read. */
  readonly serverMessage: string | null;
  constructor(kind: CrsErrorKind, message: string, status: number | null = null, serverMessage: string | null = null) {
    super(message);
    this.name = "CrsError";
    this.kind = kind;
    this.status = status;
    this.serverMessage = serverMessage;
  }
}

export function isCrsError(err: unknown): err is CrsError {
  return err instanceof CrsError;
}

/** What sign-in tells the hub about the user. Display only: the CRS database enforces scope. */
export interface CrsSessionInfo {
  scope: CrsScope;
  schoolId: string | null;
  expiresAt: number;
}

interface CachedSession extends CrsSessionInfo {
  token: string;
}

export type CrsQuery = Record<string, string | number | boolean | null | undefined>;

export interface CrsClientOptions {
  /** Reads the hub's headless session token from its cookie. */
  getSessionToken: () => Promise<string | null>;
  /** The hub passes process.env.CRS_SIGNIN_URL. Empty or missing: every call fails as not_configured. */
  signInUrl: string | undefined;
  /** The hub passes process.env.CRS_API_URL. */
  apiUrl: string | undefined;
  /** The hub passes process.env.CRS_OUTREACH_URL. Unset: the outreach API is off (QA) and the adapter uses fixtures. */
  outreachUrl?: string | undefined;
  /** The hub passes process.env.CRS_SETTINGS_URL. Unset: saving and rolling back the settings is off. */
  settingsUrl?: string | undefined;
  fetch?: typeof fetch;
  /** Milliseconds since the epoch; injectable for tests. */
  now?: () => number;
  /** Per-request timeout in ms. */
  timeoutMs?: number;
}

export interface CrsClient {
  /** Signs in (or reuses the cached token) and returns the scope. */
  session(): Promise<CrsSessionInfo>;
  /** GET a view or a STABLE rpc (`rpc/<name>`) with PostgREST query params. */
  get<T>(path: string, query?: CrsQuery): Promise<T[]>;
  /** As `get`, plus the total row count (Prefer: count=exact). */
  getPage<T>(path: string, query?: CrsQuery): Promise<CrsPage<T>>;
  /** POST a JSON body to a PostgREST rpc (e.g. `rpc/config_preview_summary`). */
  post<T>(path: string, body: unknown): Promise<T[]>;
  /** True when CRS_OUTREACH_URL is set (the outreach API is on for this deployment). */
  readonly outreachOn: boolean;
  /**
   * Call the outreach API with the CRS token. JSON in and out; `text` for the CSV export. A 4xx/5xx raises
   * CrsError (`unavailable`, with the status and CRS's `error` text as `serverMessage`) except 401 (re-sign-in
   * once) and 403 (`not_available`).
   */
  outreach<T>(method: "GET" | "POST" | "PATCH", path: string, opts?: { body?: unknown; query?: CrsQuery; text?: boolean }): Promise<T>;
  /** True when CRS_SETTINGS_URL is set (saving the scoring settings is on for this deployment). */
  readonly settingsOn: boolean;
  /**
   * POST to the settings API with the CRS token. 200, 409 (confirm the preview) and 422 (invalid, unchanged) come
   * back as { status, body } for the screen to show. Anything else raises CrsError as `outreach` does, with CRS's
   * `error` text as `serverMessage` (400, 404 unknown version).
   */
  settings<T>(path: string, body: unknown): Promise<{ status: number; body: T }>;
}

/** Refresh when the token has less than this left (hub-integration.md section 3). */
const REFRESH_MARGIN_MS = 60_000;
const MAX_CACHED_SESSIONS = 500;

/** Module-level so one server instance shares it across requests. Keyed by a hash of the session token. */
const cache = new Map<string, CachedSession>();
const inflight = new Map<string, Promise<CachedSession>>();

/** For tests. */
export function clearCrsTokenCache(): void {
  cache.clear();
  inflight.clear();
}

async function keyFor(sessionToken: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(sessionToken));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

function prune(now: number): void {
  for (const [k, v] of cache) if (v.expiresAt * 1000 <= now) cache.delete(k);
  while (cache.size > MAX_CACHED_SESSIONS) {
    const first = cache.keys().next().value;
    if (first === undefined) break;
    cache.delete(first);
  }
}

export function buildQuery(query: CrsQuery | undefined): string {
  if (!query) return "";
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === null || v === "") continue;
    params.append(k, String(v));
  }
  const s = params.toString();
  return s ? `?${s}` : "";
}

/** Total from a PostgREST Content-Range header ("0-24/286", or "*\/0" when empty). */
export function parseContentRangeTotal(header: string | null, fallback: number): number {
  if (!header) return fallback;
  const total = header.split("/")[1];
  const n = total === undefined || total === "*" ? NaN : Number(total);
  return Number.isFinite(n) ? n : fallback;
}

export function createCrsClient(opts: CrsClientOptions): CrsClient {
  const doFetch = opts.fetch ?? fetch;
  const now = opts.now ?? Date.now;
  const timeoutMs = opts.timeoutMs ?? 15_000;
  const signInUrl = opts.signInUrl ?? "";
  const apiUrl = (opts.apiUrl ?? "").replace(/\/+$/, "");
  const outreachUrl = (opts.outreachUrl ?? "").replace(/\/+$/, "");
  const settingsUrl = (opts.settingsUrl ?? "").replace(/\/+$/, "");

  function assertConfigured(): void {
    if (!signInUrl || !apiUrl) {
      throw new CrsError("not_configured", "CRS_SIGNIN_URL and CRS_API_URL must both be set");
    }
  }

  async function sessionToken(): Promise<string> {
    const t = await opts.getSessionToken();
    if (!t) throw new CrsError("session_ended", "No hub session", 401);
    return t;
  }

  async function signIn(hubToken: string): Promise<CachedSession> {
    let res: Response;
    try {
      res = await doFetch(signInUrl, {
        method: "POST",
        headers: { Authorization: `Bearer ${hubToken}` },
        cache: "no-store",
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      throw new CrsError("unavailable", "CRS sign-in could not be reached");
    }
    if (res.status === 401) throw new CrsError("session_ended", "CRS sign-in refused the hub session", 401);
    if (res.status === 403) throw new CrsError("not_available", "CRS isn't available for this account", 403);
    if (!res.ok) throw new CrsError("unavailable", `CRS sign-in failed (${res.status})`, res.status);
    let body: { token?: unknown; expires_at?: unknown; scope?: unknown; school_id?: unknown };
    try {
      body = await res.json();
    } catch {
      throw new CrsError("unavailable", "CRS sign-in returned an unreadable reply", res.status);
    }
    if (typeof body.token !== "string" || typeof body.expires_at !== "number") {
      throw new CrsError("unavailable", "CRS sign-in reply is missing the token or its expiry", res.status);
    }
    const scope: CrsScope = body.scope === "all_schools" ? "all_schools" : "school";
    return {
      token: body.token,
      expiresAt: body.expires_at,
      scope,
      schoolId: typeof body.school_id === "string" ? body.school_id : null,
    };
  }

  async function getSession(force = false): Promise<CachedSession> {
    assertConfigured();
    const hubToken = await sessionToken();
    const key = await keyFor(hubToken);
    const t = now();
    if (!force) {
      const hit = cache.get(key);
      if (hit && hit.expiresAt * 1000 - REFRESH_MARGIN_MS > t) return hit;
      const pending = inflight.get(key);
      if (pending) return pending;
    } else {
      cache.delete(key);
    }
    const p = signIn(hubToken)
      .then((s) => {
        prune(now());
        cache.set(key, s);
        return s;
      })
      .finally(() => inflight.delete(key));
    inflight.set(key, p);
    return p;
  }

  async function read(
    path: string,
    query: CrsQuery | undefined,
    count: boolean,
    init: { method?: string; body?: unknown; base?: string; accept?: string; readErrorMessage?: boolean; okStatuses?: number[] } = {},
  ): Promise<Response> {
    const url = `${init.base ?? apiUrl}/${path.replace(/^\/+/, "")}${buildQuery(query)}`;
    const attempt = async (s: CachedSession): Promise<Response> => {
      try {
        return await doFetch(url, {
          method: init.method ?? "GET",
          headers: {
            Authorization: `Bearer ${s.token}`,
            Accept: init.accept ?? "application/json",
            ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}),
            ...(count ? { Prefer: "count=exact" } : {}),
          },
          ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
          cache: "no-store",
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch {
        throw new CrsError("unavailable", `CRS could not be reached (${path})`);
      }
    };
    let res = await attempt(await getSession());
    if (res.status === 401) res = await attempt(await getSession(true));
    if (res.status === 401) throw new CrsError("session_ended", "CRS refused the token after a fresh sign-in", 401);
    if (res.status === 403) throw new CrsError("not_available", `CRS refused the read (${path})`, 403);
    if (!res.ok && !init.okStatuses?.includes(res.status)) {
      const said = init.readErrorMessage ? await errorText(res) : null;
      throw new CrsError("unavailable", `CRS read failed (${path}, ${res.status})`, res.status, said);
    }
    return res;
  }

  return {
    async session() {
      const s = await getSession();
      return { scope: s.scope, schoolId: s.schoolId, expiresAt: s.expiresAt };
    },
    async get<T>(path: string, query?: CrsQuery) {
      const res = await read(path, query, false);
      return (await res.json()) as T[];
    },
    async getPage<T>(path: string, query?: CrsQuery) {
      const res = await read(path, query, true);
      const rows = (await res.json()) as T[];
      return { rows, total: parseContentRangeTotal(res.headers.get("content-range"), rows.length) };
    },
    async post<T>(path: string, body: unknown) {
      const res = await read(path, undefined, false, { method: "POST", body });
      return (await res.json()) as T[];
    },
    outreachOn: Boolean(outreachUrl),
    async outreach<T>(method: "GET" | "POST" | "PATCH", path: string, o: { body?: unknown; query?: CrsQuery; text?: boolean } = {}) {
      if (!outreachUrl) throw new CrsError("not_configured", "CRS_OUTREACH_URL is not set");
      const res = await read(path, o.query, false, {
        method,
        body: o.body,
        base: outreachUrl,
        accept: o.text ? "text/csv" : "application/json",
        readErrorMessage: true,
      });
      return (o.text ? await res.text() : await res.json()) as T;
    },
    settingsOn: Boolean(settingsUrl),
    async settings<T>(path: string, body: unknown) {
      if (!settingsUrl) throw new CrsError("not_configured", "CRS_SETTINGS_URL is not set");
      const res = await read(path, undefined, false, {
        method: "POST",
        body,
        base: settingsUrl,
        readErrorMessage: true,
        okStatuses: [409, 422],
      });
      let parsed: T;
      try {
        parsed = (await res.json()) as T;
      } catch {
        throw new CrsError("unavailable", `CRS settings returned an unreadable reply (${res.status})`, res.status);
      }
      return { status: res.status, body: parsed };
    },
  };
}

/** The outreach API's `{"error": "..."}` text, if the reply has one (capped; never anything else). */
async function errorText(res: Response): Promise<string | null> {
  try {
    const j = (await res.json()) as { error?: unknown };
    return typeof j.error === "string" && j.error.trim() ? j.error.trim().slice(0, 500) : null;
  } catch {
    return null;
  }
}
