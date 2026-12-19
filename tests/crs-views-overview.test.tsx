// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { axe } from "vitest-axe";
import * as axeMatchers from "vitest-axe/matchers";
import type { AxeMatchers } from "vitest-axe/matchers";
import { byYear, statusMix, type MovementSummary } from "../src/crs/derive";
import type {
  CrsGroupCountRow,
  CrsOutreachEffect,
  CrsOutreachJobRow,
  CrsSchoolCalendar,
  CrsSchoolInsights,
  CrsStatusRow,
  Sample,
} from "../src/crs/types";
import { OverviewView, crsSinceOptions } from "../src/crs/views/OverviewView";
import { SchoolListView, type CrsSchoolListRow } from "../src/crs/views/SchoolListView";
import { SchoolTabs } from "../src/crs/views/SchoolTabs";
import { InsightsView } from "../src/crs/views/InsightsView";
import { CalendarView } from "../src/crs/views/CalendarView";
import { CrsCheckView } from "../src/crs/views/CrsCheckView";

expect.extend(axeMatchers);
declare module "vitest" {
  interface Assertion extends AxeMatchers {}
}

afterEach(cleanup);

const AXE_OPTIONS = {
  runOnly: { type: "tag" as const, values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
  rules: { "color-contrast": { enabled: false } },
};
async function expectClean() {
  expect(await axe(document.body, AXE_OPTIONS)).toHaveNoViolations();
}

const STATUSES: CrsStatusRow[] = [
  { status: "On Track", sort_order: 1 },
  { status: "At Risk", sort_order: 2 },
  { status: "High Priority", sort_order: 3 },
];

function c(
  year: number | null,
  status: string | null,
  group: [string, string, number] | null,
  n: number,
): CrsGroupCountRow {
  return {
    school_id: "s1",
    program_year: year,
    status,
    status_sort_order: status ? STATUSES.find((s) => s.status === status)!.sort_order : null,
    engagement_group_id: group?.[0] ?? null,
    engagement_group_name: group?.[1] ?? null,
    group_sort_order: group?.[2] ?? null,
    student_count: n,
  };
}

const COUNTS: CrsGroupCountRow[] = [
  c(1, "On Track", ["g-on", "On Track", 1], 40),
  c(2, "On Track", ["g-on", "On Track", 1], 12),
  c(1, "At Risk", ["g-gs", "Getting Started", 2], 20),
  c(2, "At Risk", ["g-rc", "Ready to Convert", 3], 11),
  c(1, "High Priority", ["g-ns", "Not Started", 4], 8),
  c(2, "High Priority", ["g-cb", "Critically Behind", 5], 9),
  c(null, null, null, 37),
];
const THEN: CrsGroupCountRow[] = [
  c(1, "On Track", ["g-on", "On Track", 1], 30),
  c(1, "At Risk", ["g-gs", "Getting Started", 2], 40),
  c(1, "High Priority", ["g-ns", "Not Started", 4], 30),
];
const MIX = statusMix(COUNTS, STATUSES);
const THEN_MIX = statusMix(THEN, STATUSES);
const YEARS = byYear(COUNTS, STATUSES);
const MOVEMENT: MovementSummary = { up: 77, down: 14, sameStatus: 9, newlyScored: 3 };
const TODAY = new Date("2026-12-18T12:00:00Z");

function job(id: string, created: string, group: string | null, students: number): CrsOutreachJobRow {
  return {
    job_id: id,
    school_id: "s1",
    created_at: created,
    started_by: null,
    sender_name: null,
    mode: "broadcast",
    engagement_group_id: group,
    status: null,
    program_year: null,
    subject: "Hello",
    students,
    exported: students,
    sent: 0,
    delivery_failed: 0,
    exported_by: null,
    last_at: created,
    started_at: created,
    first_exported_at: created,
    approved: null,
    edited: null,
  };
}
const JOBS = [
  job("j1", "2026-12-10T10:00:00Z", "g-rc", 10),
  job("j2", "2026-11-18T10:00:00Z", "g-gs", 36),
  job("j-old", "2026-07-01T10:00:00Z", "g-cb", 5),
];
const EFFECT: Sample<CrsOutreachEffect[]> = {
  sample: true,
  data: [
    { job_id: "j1", reached: 10, moved_up: null },
    { job_id: "j2", reached: 36, moved_up: 15 },
  ],
};

describe("OverviewView", () => {
  const base = "/advisor/crs";
  const options = crsSinceOptions(TODAY);
  const since = options[0].since;

  it("builds the period options from the school-year start", () => {
    expect(options.map((o) => o.since)).toEqual(["2026-08-15", "2026-11-18", "2026-09-19"]);
    expect(options[0].label).toBe("Start of the school year (15 Aug)");
  });

  it("uses the school's own CRS year start when given", () => {
    const own = crsSinceOptions(TODAY, "2026-08-24");
    expect(own[0]).toEqual({ label: "Start of the school year (24 Aug)", since: "2026-08-24" });
    expect(own.slice(1).map((o) => o.since)).toEqual(["2026-11-18", "2026-09-19"]);
    expect(crsSinceOptions(TODAY, null)[0].since).toBe("2026-08-15");
  });

  it("labels the outreach effect only when it is sample", () => {
    render(
      <OverviewView
        base={base}
        schoolName="Sample University"
        lastRun={null}
        mix={MIX}
        years={YEARS}
        since={since}
        sinceOptions={options}
        movement={MOVEMENT}
        thenMix={THEN_MIX}
        nowMix={MIX}
        outreachJobs={JOBS}
        outreachEffect={{ ...EFFECT, sample: false }}
      />,
    );
    expect(screen.getByText("15 of 36")).toBeTruthy();
    expect(screen.queryByText("Sample data")).toBeNull();
  });

  it("renders tiles, year unknown, progress, outreach and years", async () => {
    render(
      <OverviewView
        base={base}
        schoolName="Sample University"
        lastRun="2026-12-14T03:00:00Z"
        mix={MIX}
        years={YEARS}
        since={since}
        sinceOptions={options}
        movement={MOVEMENT}
        thenMix={THEN_MIX}
        nowMix={MIX}
        outreachJobs={JOBS}
        outreachEffect={EFFECT}
        actions={<a href="/x">See it as the school does</a>}
      />,
    );
    expect(screen.getByRole("heading", { level: 1, name: "Executive Overview" })).toBeTruthy();
    expect(screen.getByText(/Career readiness for Sample University · updated nightly, last run 14 Dec 2026/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Print" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "See it as the school does" })).toBeTruthy();

    // 52 on track of 100 scored.
    expect(screen.getByText("52 of 100 students")).toBeTruthy();
    const group = screen.getByRole("link", { name: /Getting Started\s*20/ });
    expect(group.getAttribute("href")).toBe("/advisor/crs/students?status=At+Risk&group=g-gs");

    // Year unknown shown plainly with a link.
    expect(screen.getByText(/can't place these students in a year until a graduation year arrives/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "See students with year unknown" }).getAttribute("href")).toBe(
      "/advisor/crs/students?year=unknown",
    );

    // Period picker.
    const picker = screen.getByRole("navigation", { name: "Compare since" });
    const current = within(picker).getByRole("link", { name: "Start of the school year (15 Aug)" });
    expect(current.getAttribute("aria-current")).toBe("true");
    expect(current.getAttribute("href")).toBe("/advisor/crs?since=2026-08-15");
    expect(within(picker).getByRole("link", { name: "Last 30 days" }).getAttribute("aria-current")).toBeNull();

    expect(screen.getByText(/Since 15 Aug,/).textContent).toContain("77 students moved up a status and 14 moved down.");
    // On Track 30% -> 52%.
    expect(screen.getByText("up 22 points")).toBeTruthy();

    // Outreach since: the July job is before the period.
    expect(screen.getByText("2 exports, 46 students reached")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ready to Convert" }).getAttribute("href")).toBe("/advisor/crs/outreach/j1");
    expect(screen.queryByRole("link", { name: "Critically Behind" })).toBeNull();
    expect(screen.getByText("Too soon to tell")).toBeTruthy();
    expect(screen.getByText("15 of 36")).toBeTruthy();
    expect(screen.getByText("Sample data")).toBeTruthy();
    expect(screen.getByRole("link", { name: "All outreach" }).getAttribute("href")).toBe("/advisor/crs/outreach");

    // Years, year unknown last.
    const rows = screen.getAllByRole("row").map((r) => r.querySelector("th[scope=row]")?.textContent).filter(Boolean);
    expect(rows.slice(-3)).toEqual(["Year 1", "Year 2", "Year unknown"]);
    expect(screen.getByRole("link", { name: "Year unknown" }).getAttribute("href")).toBe("/advisor/crs/students?year=unknown");
    expect(screen.getByRole("img", { name: "On Track 59%, At Risk 29%, High Priority 12%" })).toBeTruthy();

    await expectClean();
  });

  it("handles every student being year unknown (tab variant)", async () => {
    const allUnknown = [c(null, null, null, 286)];
    const mix = statusMix(allUnknown, STATUSES);
    render(
      <>
        <SchoolTabs schoolId="s1" schoolName="Sample University" active="overview" scored={0} lastRun={null} />
        <OverviewView
          base="/admin/crs/schools/s1"
          schoolName={null}
          lastRun={null}
          mix={mix}
          years={byYear(allUnknown, STATUSES)}
          since={since}
          sinceOptions={options}
          movement={{ up: 0, down: 0, sameStatus: 0, newlyScored: 0 }}
          thenMix={mix}
          nowMix={mix}
          outreachJobs={[]}
          outreachEffect={{ sample: true, data: [] }}
          variant="tab"
        />
      </>,
    );
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getAllByText("286")).toHaveLength(2); // the year-unknown card and the Year unknown row
    expect(screen.getByText("No outreach exported since 15 Aug.")).toBeTruthy();
    expect(screen.getAllByText("0 of 0 students")).toHaveLength(3);
    await expectClean();
  });
});

describe("SchoolListView", () => {
  const rows: CrsSchoolListRow[] = [
    {
      schoolId: "s1",
      name: "Sample University",
      scored: 137,
      mix: MIX,
      onTrackDeltaPts: 14,
      notStarted: 8,
      yearUnknown: 37,
      exports: 4,
      messages: 61,
      lastExportAt: "2026-12-10T10:00:00Z",
    },
    {
      schoolId: "s2",
      name: null,
      scored: 100,
      mix: THEN_MIX,
      onTrackDeltaPts: -2,
      notStarted: 30,
      yearUnknown: 0,
      exports: 0,
      messages: 0,
      lastExportAt: null,
    },
  ];

  it("renders summary, rows and legend", async () => {
    render(<SchoolListView rows={rows} since="2026-08-15" allOnTrackDeltaPts={9} />);
    expect(screen.getByRole("heading", { level: 1, name: "Universities" })).toBeTruthy();
    expect(screen.getByText("237")).toBeTruthy();
    // On Track: (52 + 30) of 200 placed.
    expect(screen.getByText("41%")).toBeTruthy();
    expect(screen.getByText("up 9 points")).toBeTruthy();
    expect(screen.getByText("4 exports this school year")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Sample University" }).getAttribute("href")).toBe("/admin/crs/schools/s1");
    expect(screen.getByRole("link", { name: "Name not synced yet" }).getAttribute("href")).toBe("/admin/crs/schools/s2");
    expect(screen.getByText("52 · 31 · 17%")).toBeTruthy();
    expect(screen.getByText("down 2 points")).toBeTruthy();
    expect(screen.getByText("None yet")).toBeTruthy();
    expect(screen.getByText("last 10 Dec")).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "On Track since 15 Aug" })).toBeTruthy();
    expect(screen.getByText(/Not Started: imported by the school, never signed in/)).toBeTruthy();
    await expectClean();
  });
});

describe("SchoolTabs", () => {
  it("marks the active tab and has no Classes tab", async () => {
    render(<SchoolTabs schoolId="s 1" schoolName={null} active="insights" scored={286} lastRun="2026-12-14T03:00:00Z" />);
    expect(screen.getByRole("heading", { level: 1, name: "Name not synced yet" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Universities" }).getAttribute("href")).toBe("/admin/crs");
    const nav = screen.getByRole("navigation", { name: "School career readiness" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual(["Overview", "Students", "Outreach", "Insights", "Calendar"]);
    expect(within(nav).getByRole("link", { name: "Insights" }).getAttribute("aria-current")).toBe("page");
    expect(within(nav).getByRole("link", { name: "Calendar" }).getAttribute("href")).toBe("/admin/crs/schools/s%201/calendar");
    expect(screen.getByText("286 students scored · last nightly run 14 Dec 2026")).toBeTruthy();
    await expectClean();
  });
});

describe("InsightsView", () => {
  const data: CrsSchoolInsights = {
    scored: 286,
    imported: null,
    signedIn: null,
    active30: 143,
    active30AllSchoolsPct: 61,
    notStarted: 8,
    movedUpAfterOutreach: { reached: 51, movedUp: 23, notReachedPct: 21 },
    effortByArea: [
      { area: "Jobs", schoolPct: 34, allPct: 29 },
      { area: "Portfolio", schoolPct: 18, allPct: 22 },
    ],
    foundationPieces: [
      { label: "Onboarding", pct: 97 },
      { label: "Phone", pct: 24 },
    ],
  };
  const page = (insights: Sample<CrsSchoolInsights>) =>
    render(
      <>
        <h1>Sample University</h1>
        <InsightsView schoolName="Sample University" mix={MIX} allSchools={THEN_MIX} insights={insights} />
      </>,
    );

  it("renders real insights without sample labels", async () => {
    page({ sample: false, data });
    expect(screen.getByText("SteppingStone staff only")).toBeTruthy();
    expect(screen.getByText("Scored students")).toBeTruthy();
    expect(screen.getByText("286")).toBeTruthy();
    expect(screen.getByText("Signed-in and imported counts need the platform's import data.")).toBeTruthy();
    expect(screen.queryByText("Signed in")).toBeNull();
    // 143 of 286 scored = 50%.
    expect(screen.getByText("50%")).toBeTruthy();
    expect(screen.getByText("143 students · all schools 61%")).toBeTruthy();
    expect(screen.getByText("23 of 51 · not reached: 21%")).toBeTruthy();
    expect(screen.getAllByText("97%")).toHaveLength(1);
    expect(
      screen.getByText(/Sample University is 22 points ahead on On Track and 13 points lower on High Priority\./),
    ).toBeTruthy();
    expect(screen.queryByText("Sample data")).toBeNull();
    await expectClean();
  });

  it("labels sample data", () => {
    page({ sample: true, data });
    expect(screen.getAllByText("Sample data")).toHaveLength(3);
  });

  it("handles no outreach and empty lists", async () => {
    page({
      sample: false,
      data: { ...data, movedUpAfterOutreach: { reached: 0, movedUp: 0, notReachedPct: 0 }, effortByArea: [], foundationPieces: [] },
    });
    expect(screen.getByText("No outreach yet")).toBeTruthy();
    expect(screen.getByText("No counted activity in the last 30 days yet.")).toBeTruthy();
    expect(screen.getByText("No Foundation pieces counted for this school yet.")).toBeTruthy();
    expect(screen.queryByText("Phone")).toBeNull();
    await expectClean();
  });
});

describe("CalendarView", () => {
  const calendar: Sample<CrsSchoolCalendar> = {
    sample: false,
    data: {
      terms: [
        { term_id: "t2", school_year: "2026–27", name: "Spring 2027", starts: "2027-01-12", ends: "2027-05-08", starts_crs_year: false, is_active: false },
        { term_id: "t3", school_year: "2026–27", name: "Fall 2026", starts: "2026-08-24", ends: "2026-12-11", starts_crs_year: true, is_active: true },
      ],
      current_year_start: "2026-08-24",
      synced_at: "2026-12-17T03:00:00Z",
      last_changed: null,
    },
  };
  const page = (c: Sample<CrsSchoolCalendar>) =>
    render(
      <>
        <h1>Sample University</h1>
        <CalendarView calendar={c} />
      </>,
    );

  it("renders the platform's terms read only, no sample label", async () => {
    page(calendar);
    expect(screen.queryByText("Sample data")).toBeNull();
    expect(screen.getByText(/Terms come from the platform and are edited there\./)).toBeTruthy();
    expect(screen.getByText(/Current CRS year started 24 Aug 2026\./)).toBeTruthy();
    expect(screen.getByText(/Last synced 17 Dec 2026\./)).toBeTruthy();
    expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual([
      "School year",
      "Term",
      "Starts",
      "Ends",
      "Notes",
    ]);
    const fall = screen.getByRole("row", { name: /Fall 2026/ });
    expect(within(fall).getByText("Starts the CRS year · Active")).toBeTruthy();
    expect(screen.getByText("24 Aug 2026")).toBeTruthy();
    expect(screen.queryAllByRole("button")).toHaveLength(0);
    expect(screen.queryAllByRole("textbox")).toHaveLength(0);
    await expectClean();
  });

  it("says when the platform hasn't sent terms, and labels sample data", async () => {
    page({ sample: true, data: { terms: [], current_year_start: null, synced_at: null, last_changed: null } });
    expect(screen.getByText("The platform hasn't sent this school's terms yet.")).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.queryByText(/Current CRS year started/)).toBeNull();
    expect(screen.getByText("Sample data")).toBeTruthy();
    await expectClean();
  });
});

describe("CrsCheckView", () => {
  it("shows every-school scope", async () => {
    render(
      <CrsCheckView
        hub="Admin Hub"
        check={{ scope: "all_schools", schoolId: null, schoolName: null, resultRows: 1142, schoolsVisible: 5 }}
      />,
    );
    expect(screen.getByText("Every school")).toBeTruthy();
    expect(screen.getByText("1,142")).toBeTruthy();
    expect(screen.getByText("Admin Hub")).toBeTruthy();
    expect(screen.getByText(/CRS shows you every school/)).toBeTruthy();
    await expectClean();
  });

  it("shows one-school scope with an unsynced name", async () => {
    render(
      <CrsCheckView
        hub="Advisor Hub"
        check={{ scope: "school", schoolId: "abc-123", schoolName: null, resultRows: 286, schoolsVisible: 1 }}
      />,
    );
    expect(screen.getByText("One school")).toBeTruthy();
    expect(screen.getByText("abc-123")).toBeTruthy();
    expect(screen.getByText("Name not synced yet")).toBeTruthy();
    expect(screen.getByText(/limits you to your own school/)).toBeTruthy();
    await expectClean();
  });
});
