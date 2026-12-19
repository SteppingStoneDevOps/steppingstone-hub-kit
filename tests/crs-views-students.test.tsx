// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { axe } from "vitest-axe";
import * as axeMatchers from "vitest-axe/matchers";
import type { AxeMatchers } from "vitest-axe/matchers";
import { StudentListView } from "../src/crs/views/StudentListView";
import { StudentDetailView, historyMove } from "../src/crs/views/StudentDetailView";
import { statusMix, statusOrder, DEFAULT_STATUSES } from "../src/crs/derive";
import type {
  CrsFoundationPiece,
  CrsGroupCountRow,
  CrsGroupRow,
  CrsHistoryRow,
  CrsOutreachMessageRow,
  CrsResultRow,
  CrsStudentActivity,
  Sample,
} from "../src/crs/types";

expect.extend(axeMatchers);
declare module "vitest" {
  interface Assertion extends AxeMatchers {}
}

afterEach(cleanup);

const AXE_OPTIONS = {
  runOnly: { type: "tag" as const, values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
  rules: { "color-contrast": { enabled: false } },
};

const BASE = "/advisor/crs";

function student(over: Partial<CrsResultRow> = {}): CrsResultRow {
  return {
    student_id: "s1",
    school_id: "sch1",
    program_year: 3,
    year_unknown: false,
    foundation: 0.8,
    momentum: 0.6,
    outcome_type: null,
    outcome_status: "Seeking employment",
    not_started: false,
    foundation_level: "H",
    momentum_level: "M",
    outcomes_level: "L",
    combination: 7,
    status: "At Risk",
    status_sort_order: 2,
    engagement_group_id: "g-rtc",
    engagement_group_name: "Ready to Convert",
    engagement_group_engagement: "Outcome related outreach + referral to Career Services",
    group_sort_order: 1,
    outreach: true,
    config_version: "v1",
    computed_at: "2026-12-14T00:00:00Z",
    latest_outreach_at: "2026-12-10T15:00:00Z",
    latest_outreach_subject: "Your next step toward a summer internship",
    first_name: "Avery",
    last_name: "Chen",
    email: "avery.chen@sample.edu",
    school_name: "Sample University",
    last_active_at: "2026-12-14T10:00:00Z",
    last_activity_label: "Applied to a job",
    ...over,
  };
}

const UNKNOWN = student({
  student_id: "s2",
  program_year: null,
  year_unknown: true,
  status: null,
  status_sort_order: null,
  engagement_group_id: null,
  engagement_group_name: null,
  engagement_group_engagement: null,
  outreach: null,
  latest_outreach_at: null,
  latest_outreach_subject: null,
  first_name: null,
  last_name: null,
  email: null,
  last_active_at: null,
  last_activity_label: null,
});

const GROUPS: CrsGroupRow[] = [
  { engagement_group_id: "g-rtc", name: "Ready to Convert", engagement: "Outcome outreach", sort_order: 1, outreach: true, active: true },
  { engagement_group_id: "g-ub", name: "Unbalanced Progress", engagement: "Nudge", sort_order: 2, outreach: false, active: true },
];

const COUNTS: CrsGroupCountRow[] = [
  { school_id: "sch1", program_year: 3, status: "On Track", status_sort_order: 1, engagement_group_id: "g-ot", engagement_group_name: "Thriving", group_sort_order: 1, student_count: 58 },
  { school_id: "sch1", program_year: 3, status: "At Risk", status_sort_order: 2, engagement_group_id: "g-rtc", engagement_group_name: "Ready to Convert", group_sort_order: 1, student_count: 10 },
  { school_id: "sch1", program_year: 3, status: "At Risk", status_sort_order: 2, engagement_group_id: "g-ub", engagement_group_name: "Unbalanced Progress", group_sort_order: 2, student_count: 17 },
  { school_id: "sch1", program_year: null, status: null, status_sort_order: null, engagement_group_id: null, engagement_group_name: null, group_sort_order: null, student_count: 5 },
];
const MIX = statusMix(COUNTS, DEFAULT_STATUSES);

describe("StudentListView", () => {
  it("shows the heading, chips, rows, filters and links", async () => {
    render(
      <StudentListView
        base={BASE}
        params={{ year: 3, status: "At Risk", group: "g-rtc", page: 1 }}
        rows={[student()]}
        total={10}
        pageSize={25}
        mix={MIX}
        groups={GROUPS}
        canStartOutreach
      />,
    );
    expect(screen.getByRole("heading", { level: 1, name: "Year 3 · At Risk" })).toBeTruthy();
    expect(screen.getByText("10 students")).toBeTruthy();

    const status = screen.getByRole("navigation", { name: "Status" });
    expect(within(status).getByRole("link", { name: /At Risk · 27/ }).getAttribute("href")).toBe(
      "/advisor/crs/students?year=3&status=At+Risk",
    );
    expect(within(status).getByRole("link", { name: /Year unknown · 5/ }).getAttribute("href")).toBe(
      "/advisor/crs/students?year=unknown",
    );
    const groups = screen.getByRole("navigation", { name: "Engagement group" });
    expect(within(groups).getByRole("link", { name: /Unbalanced Progress\s*17/ }).getAttribute("href")).toBe(
      "/advisor/crs/students?year=3&status=At+Risk&group=g-ub",
    );

    expect(screen.getByRole("link", { name: "Avery Chen" }).getAttribute("href")).toBe("/advisor/crs/students/s1");
    expect(screen.getByText("avery.chen@sample.edu")).toBeTruthy();
    expect(screen.getByText("Outcome related outreach + referral to Career Services")).toBeTruthy();
    expect(screen.getByText("None yet")).toBeTruthy();
    expect(screen.getByText("Your next step toward a summer internship")).toBeTruthy();
    const headers = screen.getAllByRole("columnheader").map((h) => h.textContent);
    expect(headers.indexOf("Last activity")).toBe(headers.indexOf("Outcome status") + 1);
    const last = screen.getByTestId("last-activity-s1");
    expect(last.textContent).toBe("Applied to a job14 Dec");

    expect(screen.getByRole("link", { name: /Export CSV/ }).getAttribute("href")).toBe(
      "/advisor/crs/students/csv?year=3&status=At+Risk&group=g-rtc",
    );
    expect(screen.getByRole("link", { name: /Start outreach to this group \(10\)/ }).getAttribute("href")).toBe(
      "/advisor/crs/outreach/new?group=g-rtc&status=At+Risk&year=3",
    );
    expect(screen.getByRole("searchbox", { name: "Search name or email" })).toBeTruthy();
    const outcome = screen.getByRole("combobox", { name: "Outcome status" });
    expect(within(outcome).getAllByRole("option").map((o) => o.textContent)).toEqual([
      "Any",
      "Seeking employment",
      "Not seeking employment",
      "Going to grad school",
    ]);
    expect(within(screen.getByRole("combobox", { name: "Year" })).getByRole("option", { name: "Year unknown" })).toBeTruthy();
    expect(screen.getByRole("searchbox", { name: "Major" })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Major" })).toBeTruthy();
    expect(screen.queryByText(/Classes/)).toBeNull();
    expect(await axe(document.body, AXE_OPTIONS)).toHaveNoViolations();
  });

  it("offers outreach on every group (flag off too) and hides it only when not allowed or no group is picked", () => {
    const { rerender } = render(
      <StudentListView base={BASE} params={{ status: "At Risk", group: "g-rtc" }} rows={[student()]} total={1} pageSize={25} mix={MIX} groups={GROUPS} canStartOutreach={false} />,
    );
    expect(screen.queryByRole("link", { name: /Start outreach/ })).toBeNull();
    rerender(
      <StudentListView base={BASE} params={{ status: "At Risk", group: "g-ub" }} rows={[student()]} total={1} pageSize={25} mix={MIX} groups={GROUPS} canStartOutreach />,
    );
    expect(screen.getByRole("link", { name: /Start outreach to this group/ }).getAttribute("href")).toBe(
      "/advisor/crs/outreach/new?group=g-ub&status=At+Risk",
    );
    rerender(
      <StudentListView base={BASE} params={{ year: "unknown" }} rows={[student()]} total={1} pageSize={25} mix={MIX} groups={GROUPS} canStartOutreach />,
    );
    expect(screen.getByRole("link", { name: /Start outreach to these students/ }).getAttribute("href")).toBe(
      "/advisor/crs/outreach/new?year=unknown",
    );
    rerender(
      <StudentListView base={BASE} params={{ status: "At Risk" }} rows={[student()]} total={1} pageSize={25} mix={MIX} groups={GROUPS} canStartOutreach />,
    );
    expect(screen.queryByRole("link", { name: /Start outreach/ })).toBeNull();
  });

  it("lists a year-unknown student with a null name plainly", async () => {
    render(
      <StudentListView base={BASE} params={{ year: "unknown" }} rows={[UNKNOWN]} total={1} pageSize={25} mix={MIX} groups={GROUPS} canStartOutreach />,
    );
    expect(screen.getByRole("heading", { level: 1, name: "Year unknown" })).toBeTruthy();
    const row = screen.getByRole("link", { name: "Name not synced yet" }).closest("tr")!;
    expect(within(row).getByText("Year unknown")).toBeTruthy();
    expect(within(row).getByText("No status")).toBeTruthy();
    expect(within(row).getByText("Never")).toBeTruthy();
    expect(within(screen.getByTestId("last-activity-s2")).getByText("None yet")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(await axe(document.body, AXE_OPTIONS)).toHaveNoViolations();
  });

  it("shows an empty state and 'All students' with no filters", async () => {
    render(<StudentListView base={BASE} params={{}} rows={[]} total={0} pageSize={25} mix={MIX} groups={GROUPS} canStartOutreach />);
    expect(screen.getByRole("heading", { level: 1, name: "All students" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "No students match these filters" })).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: "Pages" })).toBeNull();
    expect(await axe(document.body, AXE_OPTIONS)).toHaveNoViolations();
  });

  it("pages with Previous and Next", () => {
    const rows = Array.from({ length: 25 }, (_, i) => student({ student_id: `p${i}`, first_name: `P${i}` }));
    render(
      <StudentListView base={BASE} params={{ status: "At Risk", page: 2 }} rows={rows} total={60} pageSize={25} mix={MIX} groups={GROUPS} canStartOutreach />,
    );
    expect(screen.getByText("Showing 26–50 of 60")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Previous/ }).getAttribute("href")).toBe("/advisor/crs/students?status=At+Risk");
    expect(screen.getByRole("link", { name: /Next/ }).getAttribute("href")).toBe("/advisor/crs/students?status=At+Risk&page=3");
    cleanup();
    render(
      <StudentListView base={BASE} params={{ page: 3 }} rows={rows.slice(0, 10)} total={60} pageSize={25} mix={MIX} groups={GROUPS} canStartOutreach />,
    );
    expect(screen.getByText("Showing 51–60 of 60")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Next/ })).toBeNull();
  });
});

function hist(id: number, at: string, status: string | null, prev: string | null, over: Partial<CrsHistoryRow> = {}): CrsHistoryRow {
  return {
    history_id: id,
    student_id: "s1",
    school_id: "sch1",
    changed_at: at,
    reason: "signal",
    config_version: "v1",
    program_year: 3,
    year_unknown: false,
    foundation: null,
    momentum: null,
    outcome_type: null,
    outcome_status: null,
    not_started: false,
    foundation_level: null,
    momentum_level: null,
    outcomes_level: null,
    combination: null,
    status,
    engagement_group_id: "g-rtc",
    engagement_group_name: "Ready to Convert",
    outreach: true,
    prev_status: prev,
    prev_engagement_group_id: "g-fb",
    ...over,
  };
}

const HISTORY: CrsHistoryRow[] = [
  hist(1, "2026-04-02T00:00:00Z", "On Track", null, { engagement_group_name: "Thriving", reason: "import" }),
  hist(2, "2026-09-01T00:00:00Z", "High Priority", "On Track", { engagement_group_name: "Falling Behind", reason: "school_year_start" }),
  hist(3, "2026-11-18T00:00:00Z", "At Risk", "High Priority"),
];

const MESSAGES: CrsOutreachMessageRow[] = [
  {
    message_id: "m1",
    student_id: "s1",
    job_id: "j1",
    channel: "csv_export",
    subject: "Finishing your Career Readiness basics",
    sent_at: "2026-10-02T12:00:00Z",
    status: "exported",
    school_id: "sch1",
    mode: "broadcast",
    engagement_group_id: "g-fb",
    student_status: "High Priority",
    actor_name: "Dana Whitfield",
    body: "Hi Avery,\nA few pieces are left.",
    draft_id: "d1",
    edited: false,
    approved_at: null,
  },
];

const ACTIVITY: Sample<CrsStudentActivity> = {
  sample: true,
  data: {
    items: [{ at: "2026-12-14T00:00:00Z", label: "Applied to Audit Intern, Summer 2027", area: "Jobs" }],
    last30: 34,
    prior30: 19,
    byArea30: [{ area: "Jobs", count: 16 }],
  },
};
const PIECES: Sample<CrsFoundationPiece[]> = {
  sample: true,
  data: [
    { id: "resume", label: "Résumé", done: true },
    { id: "phone", label: "Phone", done: false },
  ],
};

function detail(over: Partial<React.ComponentProps<typeof StudentDetailView>> = {}) {
  return render(
    <StudentDetailView
      base={BASE}
      student={student()}
      history={HISTORY}
      outreach={MESSAGES}
      statuses={DEFAULT_STATUSES}
      activity={ACTIVITY}
      pieces={PIECES}
      canStartOutreach
      backHref="/advisor/crs/students?group=g-rtc"
      backLabel="Ready to Convert"
      today="2026-12-18"
      {...over}
    />,
  );
}

function section(name: string): HTMLElement {
  return screen.getByRole("heading", { name: new RegExp(`^${name}`) }).closest("div.rounded-xl, section") as HTMLElement;
}

describe("StudentDetailView", () => {
  it("shows the class year and major when CRS has them", () => {
    detail({ student: student({ graduation_year: 2028, graduation_year_source: "university_file", major: "Biology" }) });
    expect(screen.getByText("Class of 2028")).toBeTruthy();
    expect(screen.getByText("Biology")).toBeTruthy();
  });

  it("shows the header, since date, recommendation and the message link", async () => {
    detail();
    expect(screen.getByRole("heading", { level: 1, name: "Avery Chen" })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Back to Ready to Convert/ }).getAttribute("href")).toBe("/advisor/crs/students?group=g-rtc");
    expect(screen.getByText("since 18 Nov 2026")).toBeTruthy();
    expect(screen.getByText("Recommended: Outcome related outreach + referral to Career Services")).toBeTruthy();
    expect(screen.getByText(/avery\.chen@sample\.edu · Sample University/)).toBeTruthy();
    expect(screen.getByRole("link", { name: /Message Avery/ }).getAttribute("href")).toBe(
      "/advisor/crs/outreach/new?group=g-rtc&status=At+Risk&year=3&student=s1",
    );
    expect(screen.getByText("Set by the student in the Student Hub")).toBeTruthy();
    expect(screen.queryByText(/Record an outcome/)).toBeNull();
    expect(screen.queryByText(/Ask Stella/)).toBeNull();
    expect(await axe(document.body, AXE_OPTIONS)).toHaveNoViolations();
  });

  it("puts Last active first, with the applications line, last outreach and piece dates", () => {
    detail({
      activity: {
        sample: false,
        data: { ...ACTIVITY.data, applicationsThisYear: 3, advancedThisYear: 1 },
      },
      pieces: {
        sample: false,
        data: [
          { id: "resume", label: "Résumé", done: true, since: "2026-09-03T00:00:00Z" },
          { id: "phone", label: "Phone", done: false, since: null },
        ],
      },
    });
    const pulse = screen.getByRole("heading", { name: "At a glance" }).closest("section")!;
    const tiles = within(pulse).getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(tiles[0]).toBe("Last active");
    expect(within(pulse).getByText("14 Dec 2026")).toBeTruthy();
    expect(within(pulse).getByText("Applied to a job")).toBeTruthy();
    expect(within(pulse).getByText("3 applications this school year, 1 advanced · resets each Fall")).toBeTruthy();
    expect(screen.getByTestId("last-outreach").textContent).toBe("Last outreach: 10 Dec 2026");
    expect(screen.getByText(/^since 3 Sept?$/)).toBeTruthy();
    expect(screen.queryByText("Sample data")).toBeNull();
  });

  it("says No activity yet, and leaves out the applications line when CRS has none", () => {
    detail({ student: student({ last_active_at: null, last_activity_label: null, latest_outreach_at: null }) });
    expect(screen.getByText("No activity yet")).toBeTruthy();
    expect(screen.getByText("Resets each Fall")).toBeTruthy();
    expect(screen.queryByText(/applications this school year/)).toBeNull();
    expect(screen.getByTestId("last-outreach").textContent).toBe("Last outreach: never");
  });

  it("uses the school's CRS year start for progress when given", () => {
    detail({ yearStart: "2026-09-15" });
    const list = screen.getByRole("list", { name: "Changes and messages this school year" });
    // 1 Sep is before a 15 Sep year start: left out.
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
  });

  it("labels the sample sections and only those", () => {
    detail();
    for (const name of ["Actions, last 30 days", "Foundation pieces", "Recent activity"]) {
      for (const h of screen.getAllByRole("heading", { name: new RegExp(`^${name}`) })) {
        expect(within(h).getByText("Sample data")).toBeTruthy();
      }
    }
    for (const name of ["Last active", "Outcome this school year", "Progress this school year", "Outreach history"]) {
      for (const h of screen.getAllByRole("heading", { name: new RegExp(`^${name}`) })) {
        expect(within(h).queryByText("Sample data")).toBeNull();
      }
    }
    expect(screen.getByText("Missing: phone")).toBeTruthy();
    expect(screen.getByText("↑ from 19")).toBeTruthy();
  });

  it("merges this school year's history and messages with up/down markers", () => {
    detail();
    const list = screen.getByRole("list", { name: "Changes and messages this school year" });
    const items = within(list).getAllByRole("listitem");
    // 2 Apr is last school year: left out of progress, kept in full history.
    expect(items).toHaveLength(3);
    expect(items[0].textContent).toMatch(/1 Sept? 2026/);
    expect(items[0].textContent).toContain("↓ moved down");
    expect(items[0].textContent).toContain("new school year");
    expect(items[1].textContent).toContain("Finishing your Career Readiness basics");
    expect(items[1].textContent).toContain("Dana Whitfield");
    expect(items[2].textContent).toContain("↑ moved up");
    expect(items[2].textContent).toContain("after new activity");
    expect(screen.getByText("Full history (3)")).toBeTruthy();
    expect(screen.getByText("imported by the university")).toBeTruthy();
    expect(historyMove(HISTORY[0], statusOrder(DEFAULT_STATUSES))).toBeNull();
  });

  it("shows each outreach message's exact subject and body", () => {
    detail();
    const card = section("Outreach history");
    expect(within(card).getByText(/Hi Avery,\s*A few pieces are left\./)).toBeTruthy();
    expect(within(card).getByText("Exported by Dana Whitfield · 2 Oct 2026")).toBeTruthy();
  });

  it("handles a year-unknown student with no name and no outreach", async () => {
    detail({ student: UNKNOWN, history: [], outreach: [] });
    expect(screen.getByRole("heading", { level: 1, name: "Name not synced yet" })).toBeTruthy();
    expect(screen.getAllByText("Year unknown").length).toBeGreaterThan(0);
    // No group, but staff can still write to them (CRS targets student_ids).
    expect(screen.getByRole("link", { name: /Message/ }).getAttribute("href")).toMatch(/\/outreach\/new\?year=unknown&student=/);
    expect(screen.getByText("No outreach to this student yet.")).toBeTruthy();
    expect(screen.getByText("No changes or messages yet this school year.")).toBeTruthy();
    expect(await axe(document.body, AXE_OPTIONS)).toHaveNoViolations();
  });

  it("hides the message link when outreach can't be started", () => {
    detail({ canStartOutreach: false });
    expect(screen.queryByRole("link", { name: /Message Avery/ })).toBeNull();
  });
});
