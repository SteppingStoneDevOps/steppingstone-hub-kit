"use client";

/*
 * CRS settings, Admin Hub, SteppingStone staff (designs: SignalSettings.dc.html (7) and
 * GroupsOutreach.dc.html (8)). One page, two sections.
 *
 * Readiness is REAL (getActiveConfig, previewConfigChange: rpc/config_active, v_config_versions,
 * rpc/config_preview_summary); it falls back to the labelled reference package only if CRS returns no
 * configuration. Thresholds and groups are saved, and earlier versions rolled back, through the hub's `save` and
 * `rollBack` server actions (saveSettings, rollBackSettings: the CRS settings API). Without them (CRS_SETTINGS_URL
 * unset) the screen previews only.
 *
 * Every save carries a one-line note. A threshold change moves students, so CRS saves it only with the preview
 * totals the screen showed; when CRS's own count differs it answers "confirm" with fresh totals, shown here
 * before a second click saves.
 *
 * Left out: editing the grid, the signals editor (deferred), prompt editing, the model card, "Add a group".
 */
import { useId, useMemo, useState } from "react";
import { Badge } from "../../Badge";
import { Button } from "../../Button";
import { Card } from "../../Card";
import type {
  CrsActiveConfig,
  CrsConfigPreviewRow,
  CrsGroupEdit,
  CrsGroupRow,
  CrsLevel,
  CrsSettingsCounts,
  CrsSettingsResult,
  CrsSettingsSaveOptions,
  CrsStatusRow,
  CrsThresholds,
  Sample,
} from "../types";
import { DEFAULT_STATUSES, EXPORT_HEADER, formatDate } from "../derive";
import { SampleDataNote, StatusBadge } from "../ui";
import { TD, TH, groupName, groupNames } from "./outreachShared";

export interface SettingsViewProps {
  config: Sample<CrsActiveConfig>;
  groups: CrsGroupRow[];
  statuses: CrsStatusRow[];
  /** Server action: "who changes" for unsaved thresholds. Nothing is saved. */
  preview: (thresholds: CrsThresholds) => Promise<Sample<CrsConfigPreviewRow[]>>;
  /** Server action: save edited thresholds or groups as a new version. Absent: saving is off for this deployment. */
  save?: (change: { thresholds?: CrsThresholds; groups?: CrsGroupEdit[] }, opts: CrsSettingsSaveOptions) => Promise<CrsSettingsResult>;
  /** Server action: restore an earlier version as a new version. Absent: rolling back is off. */
  rollBack?: (version: string, opts: CrsSettingsSaveOptions) => Promise<CrsSettingsResult>;
}

const MAX_NOTE = 200;
const OFF_NOTE = "Saving isn't switched on for this deployment.";
const INPUT =
  "h-9 rounded-lg border border-[color-mix(in_srgb,var(--color-muted)_55%,var(--color-border))] bg-bg/60 px-2 text-sm text-fg focus:border-brand/70 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-brand";

type SaveState =
  | { kind: "idle" }
  | { kind: "pending" }
  | { kind: "confirm"; counts: CrsSettingsCounts; errors: string[] }
  | { kind: "errors"; errors: string[] }
  | { kind: "saved"; version: string; reclassify: boolean };

function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

/**
 * The note, the save button and what CRS answered. `run` makes the call; a "confirm" answer shows CRS's totals and a
 * second button that sends them back as `expected`. A gap in the grid (no_row) can't be confirmed.
 */
function SaveControls({
  label,
  confirmLabel,
  disabled,
  run,
  onSaved,
  expected,
}: {
  label: string;
  confirmLabel: string;
  disabled: boolean;
  run: (opts: CrsSettingsSaveOptions) => Promise<CrsSettingsResult>;
  onSaved?: (version: string) => void;
  /** Totals already shown to staff (the threshold preview), sent with the first click. */
  expected?: { up: number; down: number; group: number };
}) {
  const noteId = useId();
  const [note, setNote] = useState("");
  const [state, setState] = useState<SaveState>({ kind: "idle" });
  const trimmed = note.trim();
  const noteError = trimmed.length > MAX_NOTE ? `Keep the note to ${MAX_NOTE} characters.` : null;
  const busy = state.kind === "pending";

  async function send(exp?: { up: number; down: number; group: number }) {
    setState({ kind: "pending" });
    try {
      const r = await run({ summary: trimmed, ...(exp ? { expected: exp } : {}) });
      if (r.status === "saved") {
        setState({ kind: "saved", version: r.version, reclassify: r.reclassify });
        setNote("");
        onSaved?.(r.version);
      } else if (r.status === "confirm") setState({ kind: "confirm", counts: r.preview, errors: r.errors });
      else setState({ kind: "errors", errors: r.status === "unchanged" ? ["Nothing differs from the live version."] : r.errors });
    } catch {
      setState({ kind: "errors", errors: ["CRS couldn't be reached. Nothing was saved. Try again."] });
    }
  }

  return (
    <div className="flex w-full flex-col gap-2">
      <label htmlFor={noteId} className="text-xs font-medium text-fg">
        Note for the version history (required)
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <input
          id={noteId}
          type="text"
          value={note}
          maxLength={MAX_NOTE + 50}
          onChange={(e) => {
            setNote(e.target.value);
            if (state.kind !== "pending") setState({ kind: "idle" });
          }}
          placeholder="One line on what this change does"
          className={`${INPUT} min-w-0 flex-1`}
        />
        <Button onClick={() => send(expected)} disabled={disabled || busy || !trimmed || Boolean(noteError)}>
          {busy ? "Saving…" : label}
        </Button>
      </div>
      <div aria-live="polite" className="text-sm">
        {noteError ? <p className="text-xs text-red">{noteError}</p> : null}
        {state.kind === "saved" ? (
          <p className="text-fg">
            Saved as version <b>{state.version}</b>.{" "}
            {state.reclassify ? "Every active student is being re-scored." : "No one is re-scored."}
          </p>
        ) : null}
        {state.kind === "errors" ? (
          <div role="alert" className="text-red">
            <p className="font-medium">Not saved:</p>
            <ul className="list-disc pl-5">
              {state.errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {state.kind === "confirm" ? (
          <div className="flex flex-col gap-2 rounded-lg border border-border p-3" data-testid="settings-confirm">
            <p className="text-fg">
              CRS counts this change moving <b>{plural(state.counts.up, "student")} up</b> a status,{" "}
              <b>{plural(state.counts.down, "student")} down</b>, and{" "}
              <b>{plural(state.counts.group, "student")}</b> to another group only.
            </p>
            {state.counts.no_row ? (
              <p role="alert" className="text-red">
                {plural(state.counts.no_row, "student")} would have no grid row. This can&apos;t be saved until the grid
                covers them.
              </p>
            ) : (
              <div>
                <Button
                  onClick={() => send({ up: state.counts.up, down: state.counts.down, group: state.counts.group })}
                  disabled={!trimmed || Boolean(noteError)}
                >
                  {confirmLabel}
                </Button>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}

type Band = keyof CrsThresholds;
type Bound = "medium_from" | "high_from";
const BANDS: { band: Band; label: string }[] = [
  { band: "foundation", label: "Foundation" },
  { band: "momentum", label: "Momentum" },
];
const BOUNDS: { bound: Bound; label: string }[] = [
  { bound: "medium_from", label: "Medium from" },
  { bound: "high_from", label: "High from" },
];
const YEARS = [1, 2, 3, 4];

/** Where each export column's value comes from (screen 8). */
const EXPORT_HOLDS: Record<string, string> = {
  email: "The student's email on the platform",
  first_name: "From the platform",
  last_name: "From the platform",
  subject: "As approved",
  message: "As approved, merge fields filled in",
};

function LevelChip({ level }: { level: CrsLevel }) {
  const tone = level === "H" ? "green" : level === "M" ? "yellow" : level === "L" ? "red" : "muted";
  const word = level === "H" ? "High" : level === "M" ? "Medium" : level === "L" ? "Low" : "Not started";
  return (
    <Badge tone={tone}>
      <span aria-hidden>{level}</span>
      <span className="sr-only">{word}</span>
    </Badge>
  );
}

function thresholdError(t: CrsThresholds): string | null {
  for (const { band, label } of BANDS) {
    const { medium_from: m, high_from: h } = t[band];
    if (![m, h].every((n) => Number.isFinite(n) && n >= 0 && n <= 100)) return `${label}: use whole numbers from 0 to 100.`;
    if (m >= h) return `${label}: Medium must start below High.`;
  }
  return null;
}

function toEdit(g: CrsGroupRow): CrsGroupEdit {
  return {
    engagement_group_id: g.engagement_group_id,
    name: g.name,
    engagement: g.engagement ?? "",
    outreach: g.outreach,
    active: g.active,
    sort_order: g.sort_order,
  };
}

function groupEditError(edits: CrsGroupEdit[]): string | null {
  for (const g of edits) {
    if (!g.name.trim()) return `${g.engagement_group_id}: every group needs a label.`;
    if (!Number.isInteger(g.sort_order) || g.sort_order < 0) return `${g.engagement_group_id}: list position must be a whole number, 0 or more.`;
  }
  return null;
}

export function SettingsView({ config, groups, statuses, preview, save, rollBack }: SettingsViewProps) {
  const cfg = config.data;
  const names = groupNames(groups);
  const live = cfg.history.find((v) => v.live) ?? null;
  const [thresholds, setThresholds] = useState<CrsThresholds>(cfg.thresholds);
  const [year, setYear] = useState(1);
  const [rows, setRows] = useState<CrsConfigPreviewRow[] | null>(null);
  const [rowsSample, setRowsSample] = useState(false);
  const [pending, setPending] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const savedGroups = useMemo(() => [...groups].sort((a, b) => a.sort_order - b.sort_order).map(toEdit), [groups]);
  const [groupEdits, setGroupEdits] = useState<CrsGroupEdit[]>(savedGroups);
  const [rollingBack, setRollingBack] = useState<string | null>(null);
  const [rolledBack, setRolledBack] = useState<{ from: string; to: string } | null>(null);
  const canSave = Boolean(save) && !config.sample;
  const canRollBack = Boolean(rollBack) && !config.sample;

  const changes = useMemo(() => {
    let n = 0;
    for (const { band } of BANDS)
      for (const { bound } of BOUNDS) if (thresholds[band][bound] !== cfg.thresholds[band][bound]) n += 1;
    return n;
  }, [thresholds, cfg.thresholds]);
  const invalid = thresholdError(thresholds);
  const showNoRow = Boolean(rows?.some((r) => r.no_row > 0));
  const gridRows = cfg.grid.filter((r) => r.year === year).sort((a, b) => a.combination - b.combination);
  const groupChanges = groupEdits.filter((g) => {
    const was = savedGroups.find((x) => x.engagement_group_id === g.engagement_group_id);
    return !was || (Object.keys(g) as (keyof CrsGroupEdit)[]).some((k) => g[k] !== was[k]);
  }).length;
  const groupInvalid = groupEditError(groupEdits);
  const previewTotals = rows
    ? rows.reduce((t, r) => ({ up: t.up + r.status_up, down: t.down + r.status_down, group: t.group + r.group_only }), { up: 0, down: 0, group: 0 })
    : undefined;

  function setGroup(id: string, patch: Partial<CrsGroupEdit>) {
    setGroupEdits((list) => list.map((g) => (g.engagement_group_id === id ? { ...g, ...patch } : g)));
  }
  const statusList = (statuses.length ? statuses : DEFAULT_STATUSES).slice().sort((a, b) => a.sort_order - b.sort_order);

  function setValue(band: Band, bound: Bound, raw: string) {
    const n = raw === "" ? Number.NaN : Number(raw);
    setThresholds((t) => ({ ...t, [band]: { ...t[band], [bound]: n } }));
    setRows(null);
  }

  async function runPreview() {
    if (invalid) return;
    setPending(true);
    setPreviewError(null);
    try {
      const res = await preview(thresholds);
      setRows(res.data);
      setRowsSample(res.sample);
    } catch {
      setPreviewError("The preview couldn't be run. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 px-6 py-6">
      <h1 className="font-display text-2xl font-bold text-fg">CRS settings</h1>

      {/* ------------------------------------------------------------------ Readiness */}
      <section aria-labelledby="crs-settings-readiness" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="crs-settings-readiness" className="flex items-center gap-2 font-display text-xl font-bold text-fg">
              Readiness settings {config.sample ? <SampleDataNote /> : null}
            </h2>
            <p className="mt-0.5 text-sm text-muted">
              One configuration for every school. Saving a threshold change makes a new version and re-scores every
              student.
            </p>
          </div>
          <span className="rounded-full border border-border px-3 py-1 text-xs text-muted">
            Live: version {cfg.version}
            {live ? ` · saved ${formatDate(live.saved_at)} by ${live.saved_by}` : ""}
          </span>
        </div>

        <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="text-sm">
            <b className="text-fg">
              {changes} unsaved {changes === 1 ? "change" : "changes"}
            </b>
            {canSave ? (
              <span className="text-muted"> · Preview first to see who moves; CRS checks the count again when you save.</span>
            ) : (
              <span className="text-muted"> · {config.sample ? "This is the reference package, not CRS's live settings." : OFF_NOTE}</span>
            )}
          </div>
          <Button
            variant="subtle"
            onClick={() => {
              setThresholds(cfg.thresholds);
              setRows(null);
            }}
            disabled={changes === 0}
          >
            Discard
          </Button>
          {canSave && save ? (
            <SaveControls
              label="Save as a new version"
              confirmLabel="Confirm and save"
              disabled={changes === 0 || Boolean(invalid)}
              expected={previewTotals}
              run={(opts) => save({ thresholds }, opts)}
              onSaved={() => setRows(null)}
            />
          ) : (
            <Button disabled>Save as a new version</Button>
          )}
        </Card>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <h3 className="font-display text-sm font-semibold text-fg">Level thresholds</h3>
            <p className="mb-3 mt-0.5 text-xs text-muted">
              Where a Foundation or Momentum score (0–100) becomes Low, Medium or High. The same for every year.
            </p>
            <table className="w-full border-separate border-spacing-0 text-sm">
              <thead>
                <tr>
                  <th scope="col" className={TH}>Band</th>
                  {BOUNDS.map((b) => (
                    <th key={b.bound} scope="col" className={TH}>
                      {b.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {BANDS.map(({ band, label }) => (
                  <tr key={band}>
                    <th scope="row" className={`${TD} text-left font-medium text-fg`}>
                      {label}
                    </th>
                    {BOUNDS.map(({ bound, label: bl }) => {
                      const saved = cfg.thresholds[band][bound];
                      const v = thresholds[band][bound];
                      return (
                        <td key={bound} className={TD}>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step={1}
                            inputMode="numeric"
                            aria-label={`${label} ${bl.toLowerCase()}`}
                            value={Number.isFinite(v) ? v : ""}
                            onChange={(e) => setValue(band, bound, e.target.value)}
                            className="h-9 w-20 rounded-lg border border-[color-mix(in_srgb,var(--color-muted)_55%,var(--color-border))] bg-bg/60 px-2 text-sm text-fg focus:border-brand/70 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-brand"
                          />
                          {v !== saved ? <span className="ml-2 text-xs text-muted">was {saved}</span> : null}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            {invalid ? (
              <p role="alert" className="mt-2 text-xs text-red">
                {invalid}
              </p>
            ) : null}
            <p className="mt-3 text-xs text-muted">
              Outcomes has no threshold: it&apos;s High with a full-time offer, an internship (Medium in Year 4), or
              when the student isn&apos;t seeking work or is going to grad school; otherwise Low.
            </p>
          </Card>

          <Card>
            <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-fg">
              Preview: who changes {rows && rowsSample ? <SampleDataNote /> : null}
            </h3>
            <p className="mb-3 mt-0.5 text-xs text-muted">
              Your unsaved changes, run against today&apos;s students. Nothing is saved.
            </p>
            <Button variant="ghost" onClick={runPreview} disabled={pending || Boolean(invalid)}>
              {pending ? "Running…" : "Preview: who changes"}
            </Button>
            {previewError ? (
              <p role="alert" className="mt-2 text-xs text-red">
                {previewError}
              </p>
            ) : null}
            <div aria-live="polite">
              {rows ? (
                rows.length === 0 ? (
                  <p className="mt-3 text-sm text-muted">No schools to preview.</p>
                ) : (
                  <table className="mt-3 w-full border-separate border-spacing-0 text-sm">
                    <caption className="sr-only">Who would change, per school</caption>
                    <thead>
                      <tr>
                        <th scope="col" className={TH}>School</th>
                        <th scope="col" className={TH}>Status up</th>
                        <th scope="col" className={TH}>Status down</th>
                        <th scope="col" className={TH}>Group only</th>
                        {showNoRow ? (
                          <th scope="col" className={TH}>
                            No grid row
                          </th>
                        ) : null}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r) => (
                        <tr key={r.school_id}>
                          <th scope="row" className={`${TD} text-left font-medium text-fg`}>
                            {r.school_name}
                          </th>
                          <td className={`${TD} tabular-nums`}>
                            <span aria-hidden>↑ </span>
                            {r.status_up}
                          </td>
                          <td className={`${TD} tabular-nums`}>
                            <span aria-hidden>↓ </span>
                            {r.status_down}
                          </td>
                          <td className={`${TD} tabular-nums`}>{r.group_only}</td>
                          {showNoRow ? <td className={`${TD} tabular-nums`}>{r.no_row}</td> : null}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )
              ) : null}
            </div>
          </Card>
        </div>

        <Card>
          <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
            <div className="max-w-2xl">
              <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-fg">
                Classification grid {config.sample ? <SampleDataNote /> : null}
              </h3>
              <p className="mt-0.5 text-xs text-muted">
                Each row sets a status and an engagement group, changed independently. Every year also has a Not
                Started row for students imported by the university who have never signed in. Schools never see this
                grid. Statuses, best first: {statusList.map((s) => s.status).join(", ")}.
              </p>
            </div>
            <div role="group" aria-label="Year" className="flex gap-1">
              {YEARS.map((y) => (
                <Button
                  key={y}
                  size="sm"
                  variant={y === year ? "secondary" : "subtle"}
                  aria-pressed={y === year}
                  onClick={() => setYear(y)}
                >
                  Year {y}
                </Button>
              ))}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-separate border-spacing-0 text-sm">
              <caption className="sr-only">Classification grid, Year {year}</caption>
              <thead>
                <tr>
                  <th scope="col" className={TH}>#</th>
                  <th scope="col" className={TH}>Foundation</th>
                  <th scope="col" className={TH}>Momentum</th>
                  <th scope="col" className={TH}>Outcomes</th>
                  <th scope="col" className={TH}>Status</th>
                  <th scope="col" className={TH}>Engagement group</th>
                </tr>
              </thead>
              <tbody>
                {gridRows.map((r) => (
                  <tr key={`${r.year}-${r.combination}`}>
                    <th scope="row" className={`${TD} text-left font-medium text-fg tabular-nums`}>
                      {r.combination}
                    </th>
                    {r.foundation === "N" ? (
                      <td colSpan={3} className={TD}>
                        <b className="text-fg">Not Started</b>
                        <div className="text-xs text-muted">Imported, never signed in</div>
                      </td>
                    ) : (
                      <>
                        <td className={TD}>
                          <LevelChip level={r.foundation} />
                        </td>
                        <td className={TD}>
                          <LevelChip level={r.momentum} />
                        </td>
                        <td className={TD}>
                          <LevelChip level={r.outcomes} />
                        </td>
                      </>
                    )}
                    <td className={TD}>
                      <StatusBadge status={r.status} />
                    </td>
                    <td className={TD}>{groupName(names, r.engagement_group_id)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {year < 4 ? (
            <p className="mt-2 text-xs text-faint">
              Years 1–3 have no Medium Outcomes rows: Medium Outcomes exists only in Year 4.
            </p>
          ) : null}
        </Card>

        <Card>
          <h3 className="mb-3 flex items-center gap-2 font-display text-sm font-semibold text-fg">
            Version history {config.sample ? <SampleDataNote /> : null}
          </h3>
          <div aria-live="polite">
            {rolledBack ? (
              <p className="mb-2 text-sm text-fg">
                Rolled back to {rolledBack.from}: saved as version <b>{rolledBack.to}</b>.
              </p>
            ) : null}
          </div>
          <ul className="divide-y divide-border-soft">
            {cfg.history.map((v) => (
              <li key={v.version} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm">
                <div>
                  <b className="text-fg">{v.version}</b>
                  {v.summary ? <span className="text-fg"> {v.summary}</span> : null}
                  <div className="text-xs text-muted">
                    Saved by {v.saved_by} · {formatDate(v.saved_at)}
                    {v.live ? " · live" : ""}
                  </div>
                </div>
                {v.live ? (
                  <Badge tone="green">Live</Badge>
                ) : (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={!canRollBack}
                    aria-expanded={canRollBack ? rollingBack === v.version : undefined}
                    onClick={() => setRollingBack((cur) => (cur === v.version ? null : v.version))}
                  >
                    Roll back to {v.version}
                  </Button>
                )}
                {canRollBack && rollBack && rollingBack === v.version ? (
                  <div className="w-full">
                    <SaveControls
                      label={`Roll back to ${v.version}`}
                      confirmLabel="Confirm and roll back"
                      disabled={false}
                      run={(opts) => rollBack(v.version, opts)}
                      onSaved={(saved) => {
                        setRollingBack(null);
                        setRolledBack({ from: v.version, to: saved });
                      }}
                    />
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
          {!canRollBack ? <p className="mt-2 text-xs text-faint">{config.sample ? "Rolling back needs CRS's live settings." : OFF_NOTE}</p> : null}
          <p className="mt-2 text-xs text-faint">
            Rolling back saves a new version with that version&apos;s groups, thresholds and grid, so history is never lost. Every stored result keeps
            the version it was scored with.
          </p>
        </Card>
      </section>

      {/* ------------------------------------------------------------------ Groups & outreach (real) */}
      <section aria-labelledby="crs-settings-groups" className="flex flex-col gap-4">
        <div>
          <h2 id="crs-settings-groups" className="font-display text-xl font-bold text-fg">
            Engagement groups &amp; outreach
          </h2>
          <p className="mt-0.5 text-sm text-muted">
            Saving a change to labels, engagements, outreach or list position makes a new version but never re-scores
            anyone.
          </p>
        </div>

        <Card>
          <h3 className="font-display text-sm font-semibold text-fg">Engagement groups</h3>
          <p className="mb-3 mt-0.5 max-w-3xl text-xs text-muted">
            The label and engagement are what universities see. A group has no status of its own: each grid row sets
            the status (Readiness settings). Its id never changes. <b className="text-fg">List position</b> only sets
            where a group appears in lists, dropdowns and the overview. It isn&apos;t a path: a student can move from
            any group to any other.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full border-separate border-spacing-0 text-sm">
              <caption className="sr-only">Engagement groups</caption>
              <thead>
                <tr>
                  <th scope="col" className={TH}>Id</th>
                  <th scope="col" className={TH}>Label</th>
                  <th scope="col" className={TH}>Recommended engagement</th>
                  <th scope="col" className={TH}>Outreach</th>
                  <th scope="col" className={TH}>Active</th>
                  <th scope="col" className={TH}>List position</th>
                </tr>
              </thead>
              <tbody>
                {groupEdits.map((g) => (
                  <tr key={g.engagement_group_id}>
                    <th scope="row" className={`${TD} text-left font-mono text-xs font-medium text-fg`}>
                      {g.engagement_group_id}
                    </th>
                    {canSave ? (
                      <>
                        <td className={TD}>
                          <input
                            type="text"
                            aria-label={`${g.engagement_group_id} label`}
                            value={g.name}
                            onChange={(e) => setGroup(g.engagement_group_id, { name: e.target.value })}
                            className={`${INPUT} w-44`}
                          />
                        </td>
                        <td className={TD}>
                          <textarea
                            aria-label={`${g.engagement_group_id} recommended engagement`}
                            value={g.engagement}
                            rows={2}
                            onChange={(e) => setGroup(g.engagement_group_id, { engagement: e.target.value })}
                            className={`${INPUT} h-auto w-72 py-1.5`}
                          />
                        </td>
                        <td className={TD}>
                          <input
                            type="checkbox"
                            aria-label={`${g.engagement_group_id} outreach`}
                            checked={g.outreach}
                            onChange={(e) => setGroup(g.engagement_group_id, { outreach: e.target.checked })}
                            className="size-4 accent-brand"
                          />
                        </td>
                        <td className={TD}>
                          <input
                            type="checkbox"
                            aria-label={`${g.engagement_group_id} active`}
                            checked={g.active}
                            onChange={(e) => setGroup(g.engagement_group_id, { active: e.target.checked })}
                            className="size-4 accent-brand"
                          />
                        </td>
                        <td className={TD}>
                          <input
                            type="number"
                            min={0}
                            step={1}
                            inputMode="numeric"
                            aria-label={`${g.engagement_group_id} list position`}
                            value={Number.isFinite(g.sort_order) ? g.sort_order : ""}
                            onChange={(e) =>
                              setGroup(g.engagement_group_id, { sort_order: e.target.value === "" ? Number.NaN : Number(e.target.value) })
                            }
                            className={`${INPUT} w-20`}
                          />
                        </td>
                      </>
                    ) : (
                      <>
                        <td className={`${TD} text-fg`}>{g.name}</td>
                        <td className={`${TD} text-muted`}>{g.engagement || "None"}</td>
                        <td className={TD}>{g.outreach ? "Yes" : "No"}</td>
                        <td className={TD}>{g.active ? "Yes" : "No"}</td>
                        <td className={`${TD} tabular-nums`}>{g.sort_order}</td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {groupInvalid ? (
            <p role="alert" className="mt-2 text-xs text-red">
              {groupInvalid}
            </p>
          ) : null}
          <p className="mt-2 text-xs text-faint">
            Outreach on means Stella drafts tailored messages for the group. Staff can start outreach to any group.
          </p>
          {canSave && save ? (
            <div className="mt-3 flex flex-col gap-2 border-t border-border-soft pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <b className="text-fg">
                  {groupChanges} {groupChanges === 1 ? "group" : "groups"} changed
                </b>
                <Button variant="subtle" onClick={() => setGroupEdits(savedGroups)} disabled={groupChanges === 0}>
                  Discard
                </Button>
              </div>
              <SaveControls
                label="Save groups as a new version"
                confirmLabel="Confirm and save"
                disabled={groupChanges === 0 || Boolean(groupInvalid)}
                run={(opts) => save({ groups: groupEdits }, opts)}
              />
            </div>
          ) : (
            <p className="mt-2 text-xs text-faint">{config.sample ? "Editing groups needs CRS's live settings." : OFF_NOTE}</p>
          )}
          <p className="mt-2 text-xs text-faint">
            A group can&apos;t be switched off while a grid row points to it. Not Started has outreach off: these
            students haven&apos;t signed in yet.
          </p>
        </Card>

        <Card>
          <h3 className="font-display text-sm font-semibold text-fg">Export file</h3>
          <p className="mb-3 mt-0.5 text-xs text-muted">
            Outreach is export only: the platform never sends email. Staff export approved messages and send them from
            their own email service.
          </p>
          <table className="w-full border-separate border-spacing-0 text-sm">
            <thead>
              <tr>
                <th scope="col" className={TH}>Column</th>
                <th scope="col" className={TH}>Holds</th>
              </tr>
            </thead>
            <tbody>
              {EXPORT_HEADER.map((c) => (
                <tr key={c}>
                  <th scope="row" className={`${TD} text-left font-mono text-xs font-medium text-fg`}>
                    {c}
                  </th>
                  <td className={`${TD} text-muted`}>{EXPORT_HOLDS[c] ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-faint">
            There is no student_id column: the platform doesn&apos;t hold the school&apos;s student ID number.
          </p>
        </Card>
      </section>
    </div>
  );
}
