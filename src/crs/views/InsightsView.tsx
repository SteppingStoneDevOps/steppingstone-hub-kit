/*
 * Admin: one school's Insights (the Insights block of AdminUniversityCRS.dc.html), SteppingStone staff
 * only. Everything is real CRS data; the sample label shows only if the adapter answers with fixtures. Sits under SchoolTabs, so its headings start at h2.
 */
import { Card } from "../../Card";
import { Badge, tintText } from "../../Badge";
import type { CrsSchoolInsights, Sample } from "../types";
import { pct, type StatusMix } from "../derive";
import { SampleDataNote } from "../ui";
import { MixBar, MixLegend, ValueBar, mixLine } from "./mixParts";

export interface InsightsViewProps {
  schoolName: string | null;
  /** This school's status mix. */
  mix: StatusMix;
  /** Every school's mix combined (statusMix over all v_group_counts rows). */
  allSchools: StatusMix;
  insights: Sample<CrsSchoolInsights>;
}

function compareSentence(name: string, mix: StatusMix, all: StatusMix): string {
  const first = mix.slices[0];
  const last = mix.slices[mix.slices.length - 1];
  if (!first || !last || mix.scored === 0 || all.scored === 0) return "";
  const allPct = (status: string) => all.slices.find((s) => s.status === status)?.pct ?? 0;
  const top = first.pct - allPct(first.status);
  const bottom = last.pct - allPct(last.status);
  const pts = (v: number) => `${Math.abs(v)} ${Math.abs(v) === 1 ? "point" : "points"}`;
  const a =
    top === 0
      ? `level with all schools on ${first.status}`
      : `${pts(top)} ${top > 0 ? "ahead" : "behind"} on ${first.status}`;
  const b =
    bottom === 0 ? `level on ${last.status}` : `${pts(bottom)} ${bottom > 0 ? "higher" : "lower"} on ${last.status}`;
  return `${name} is ${a} and ${b}.`;
}

export function InsightsView({ schoolName, mix, allSchools, insights }: InsightsViewProps) {
  const name = schoolName ?? "This school";
  const d = insights.data;
  const parts = (m: StatusMix) => m.slices.map((s) => ({ status: s.status, pct: s.pct }));
  const sentence = compareSentence(name, mix, allSchools);
  const effortMax = Math.max(1, ...d.effortByArea.flatMap((e) => [e.schoolPct, e.allPct]));
  const sample = insights.sample;
  const moved = d.movedUpAfterOutreach;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4 px-6 py-6">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-display text-lg font-semibold text-fg">Insights</h2>
        <Badge tone="indigo">SteppingStone staff only</Badge>
      </div>

      <section aria-labelledby="crs-insights-activity" className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 id="crs-insights-activity" className="text-sm font-semibold text-fg">
            Sign-in and activity
          </h3>
          {sample ? <SampleDataNote /> : null}
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {d.imported == null || d.signedIn == null ? (
            <Tile
              label="Scored students"
              value={String(d.scored)}
              sub="Signed-in and imported counts need the platform's import data."
            />
          ) : d.imported === 0 ? (
            <Tile label="Signed in, of imported" value="—" sub={`No students imported yet · ${d.scored} scored`} />
          ) : (
            <Tile
              label="Signed in, of imported"
              value={`${pct(d.signedIn, d.imported)}%`}
              sub={`${d.signedIn} of ${d.imported} imported · ${d.scored} scored`}
            />
          )}
          <Tile
            label="Active, last 30 days"
            value={`${pct(d.active30, d.scored)}%`}
            sub={`${d.active30} students · all schools ${d.active30AllSchoolsPct}%`}
          />
          <Tile label="Not Started" value={String(d.notStarted)} sub="imported, never signed in" />
          {moved.reached > 0 ? (
            <Tile
              label="Moved up after outreach"
              value={`${pct(moved.movedUp, moved.reached)}%`}
              sub={`${moved.movedUp} of ${moved.reached} · not reached: ${moved.notReachedPct}%`}
            />
          ) : (
            <Tile label="Moved up after outreach" value="—" sub="No outreach yet" />
          )}
        </div>
      </section>

      {/* Real */}
      <Card>
        <h3 className="mb-3 text-sm font-semibold text-fg">Compared with all schools</h3>
        <dl className="flex flex-col gap-3 text-sm">
          {[
            { label: name, m: mix },
            { label: "All schools", m: allSchools },
          ].map(({ label, m }) => (
            <div key={label} className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[12rem_1fr_6rem]">
              <dt className="text-fg">{label}</dt>
              <dd className="contents">
                <MixBar parts={parts(m)} />
                <span className="text-muted sm:text-right">{m.scored > 0 ? mixLine(parts(m)) : "—"}</span>
              </dd>
            </div>
          ))}
        </dl>
        <MixLegend statuses={mix.slices.map((s) => s.status)} className="mt-3" />
        <p className="mt-2 text-xs text-muted">
          {mix.slices.map((s) => s.status).join(", ")}. {sentence}
        </p>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-fg">Where students put their effort, last 30 days</h3>
            {sample ? <SampleDataNote /> : null}
          </div>
          {d.effortByArea.length === 0 ? (
            <p className="text-sm text-muted">No counted activity in the last 30 days yet.</p>
          ) : (
            <>
              <ul className="mb-3 flex flex-wrap gap-4 text-xs text-muted" aria-label="Key">
                <li className="inline-flex items-center gap-1.5">
                  <span aria-hidden className="inline-block size-2.5 rounded-sm bg-indigo" />
                  {name}
                </li>
                <li className="inline-flex items-center gap-1.5">
                  <span aria-hidden className="inline-block size-2.5 rounded-sm bg-faint" />
                  All schools
                </li>
              </ul>
              <dl className="flex flex-col gap-2.5 text-[13px]">
                {d.effortByArea.map((e) => (
                  <div key={e.area} className="grid grid-cols-[8.5rem_1fr_5.5rem] items-center gap-2">
                    <dt className="text-fg">{e.area}</dt>
                    <dd className="contents">
                      <span className="flex flex-col gap-1">
                        <ValueBar pct={(e.schoolPct / effortMax) * 100} fillClass="bg-indigo" />
                        <ValueBar pct={(e.allPct / effortMax) * 100} fillClass="bg-faint" />
                      </span>
                      <span className="text-right text-muted">
                        <span className={tintText.indigo}>{e.schoolPct}%</span> · {e.allPct}%
                      </span>
                    </dd>
                  </div>
                ))}
              </dl>
            </>
          )}
        </Card>

        <Card>
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-fg">Foundation pieces in place</h3>
            {sample ? <SampleDataNote /> : null}
          </div>
          <p className="mb-3 text-xs text-muted">
            Share of scored students with each piece. The bottom of the list is where a broadcast nudge would help most.
          </p>
          {d.foundationPieces.length === 0 ? (
            <p className="text-sm text-muted">No Foundation pieces counted for this school yet.</p>
          ) : (
            <>
              <dl className="flex flex-col gap-2 text-[13px]">
                {d.foundationPieces.map((p) => (
                  <div key={p.label} className="grid grid-cols-[10rem_1fr_3rem] items-center gap-2">
                    <dt className="text-fg">{p.label}</dt>
                    <dd className="contents">
                      <ValueBar pct={p.pct} fillClass="bg-indigo" />
                      <span className="text-right text-muted">{p.pct}%</span>
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-xs text-faint">Listed from most to least complete.</p>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}

function Tile({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <Card>
      <div className="text-xs font-medium uppercase tracking-wide text-muted">{label}</div>
      <div className="mt-1 font-display text-3xl font-bold text-fg">{value}</div>
      <div className="mt-0.5 text-sm text-muted">{sub}</div>
    </Card>
  );
}
