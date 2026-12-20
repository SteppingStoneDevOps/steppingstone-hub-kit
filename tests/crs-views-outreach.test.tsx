// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { axe } from "vitest-axe";
import * as axeMatchers from "vitest-axe/matchers";
import type { AxeMatchers } from "vitest-axe/matchers";
import type {
  CrsActiveConfig,
  CrsGroupRow,
  CrsOutreachJobDraft,
  CrsOutreachJobRow,
  CrsOutreachMessageRow,
  CrsThresholds,
  Sample,
} from "../src/crs/types";
import { OutreachHistoryView, outreachTotals } from "../src/crs/views/OutreachHistoryView";
import { OutreachDetailView } from "../src/crs/views/OutreachDetailView";
import { OutreachFlow, type OutreachFlowApi, type StartJobInput } from "../src/crs/views/OutreachFlow";
import { SettingsView } from "../src/crs/views/SettingsView";
import { REFERENCE_GRID, REFERENCE_THRESHOLDS } from "../src/crs-server/referenceConfig";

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

const BASE = "/advisor/crs";
const GROUPS: CrsGroupRow[] = [
  { engagement_group_id: "EG00", name: "On Track", engagement: "", sort_order: 0, outreach: false, active: true },
  { engagement_group_id: "EG03", name: "Not Started", engagement: "No defined engagement", sort_order: 3, outreach: false, active: true },
  { engagement_group_id: "EG04", name: "Ready to Convert", engagement: "Outcome related outreach", sort_order: 4, outreach: true, active: true },
  { engagement_group_id: "EG05", name: "Falling Behind", engagement: "Foundation + outcomes", sort_order: 5, outreach: true, active: true },
];

function job(p: Partial<CrsOutreachJobRow>): CrsOutreachJobRow {
  return {
    job_id: "j1",
    school_id: "s1",
    created_at: "2026-12-09T15:20:00Z",
    started_by: "u1",
    sender_name: "Dana Whitfield",
    mode: "broadcast",
    engagement_group_id: "EG04",
    status: "At Risk",
    program_year: 3,
    subject: "Your next step",
    students: 10,
    exported: 10,
    sent: 0,
    delivery_failed: 0,
    exported_by: "Dana Whitfield",
    last_at: "2026-12-10T09:05:00Z",
    started_at: "2026-12-09T15:20:00Z",
    first_exported_at: "2026-12-10T09:05:00Z",
    approved: null,
    edited: null,
    ...p,
  };
}

const JOBS = [
  job({}),
  job({ job_id: "j2", mode: "personalized", engagement_group_id: "EG05", status: null, program_year: null, subject: null, students: 4, exported: 4, last_at: "2026-12-03T09:00:00Z" }),
  job({ job_id: "j3", engagement_group_id: "EG04", students: 6, exported: 5, last_at: "2026-11-18T09:00:00Z" }),
];

describe("OutreachHistoryView", () => {
  it("computes the four numbers from the job rows", () => {
    expect(outreachTotals(JOBS)).toEqual({ studentsReached: 20, messagesExported: 19, exports: 3, groupsReached: 2 });
  });

  it("shows the numbers, links each date to the job and the file to its CSV", async () => {
    render(<OutreachHistoryView base={BASE} jobs={JOBS} groups={GROUPS} filters={{ group: "EG04" }} schoolName="Sample University" />);
    expect(screen.getByTestId("total-Students reached").textContent).toBe("20");
    expect(screen.getByTestId("total-Messages exported").textContent).toBe("19");
    expect(screen.getByTestId("total-Exports").textContent).toBe("3");
    expect(screen.getByTestId("total-Groups reached").textContent).toBe("2");

    const rows = screen.getAllByRole("row").slice(1);
    expect(rows).toHaveLength(3);
    const first = within(rows[0]);
    expect(first.getByRole("link", { name: "10 Dec 2026: Your next step" }).getAttribute("href")).toBe("/advisor/crs/outreach/j1");
    expect(first.getByRole("link", { name: /Download CSV/ }).getAttribute("href")).toBe("/advisor/crs/outreach/j1/csv");
    expect(first.getByText("One message for the group")).toBeTruthy();
    const second = within(rows[1]);
    expect(second.getByText("Personal messages (4)")).toBeTruthy();
    expect(second.getByText("Year unknown")).toBeTruthy();
    expect(second.getByText("Falling Behind")).toBeTruthy();
    expect((screen.getByLabelText("Group") as HTMLSelectElement).value).toBe("EG04");
    expect(screen.queryByText(/New outreach/)).toBeNull();
    await expectClean();
  });

  it("explains an empty result", async () => {
    render(<OutreachHistoryView base={BASE} jobs={[]} groups={GROUPS} filters={{}} />);
    expect(screen.getByText("No outreach exported yet")).toBeTruthy();
    await expectClean();
  });
});

const MESSAGES: CrsOutreachMessageRow[] = ["a", "b"].map((id, i) => ({
  message_id: `m-${id}`,
  student_id: `st-${id}`,
  job_id: "j2",
  channel: "export",
  subject: i === 0 ? "Finishing your basics" : "One profile step left",
  sent_at: "2026-12-03T09:00:00Z",
  status: "exported",
  school_id: "s1",
  mode: "personalized",
  engagement_group_id: "EG05",
  student_status: null,
  actor_name: "Dana Whitfield",
  body: i === 0 ? "Hi Avery,\n\nBody A" : "Hi Marcus,\n\nBody B",
  draft_id: `d-${id}`,
  edited: i === 0,
  approved_at: i === 0 ? "2026-12-03T08:58:00Z" : null,
}));

describe("OutreachDetailView", () => {
  it("switches the open message", async () => {
    const user = userEvent.setup();
    render(
      <OutreachDetailView
        base={BASE}
        job={JOBS[1]}
        messages={MESSAGES}
        students={{
          "st-a": { first_name: "Avery", last_name: "Chen", email: "avery@sample.edu" },
          "st-b": { first_name: "Marcus", last_name: "Hill", email: "marcus@sample.edu" },
        }}
        groups={GROUPS}
        effect={{ sample: true, data: { job_id: "j2", reached: 4, moved_up: 2 } }}
      />,
    );
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Personal messages to Falling Behind");
    expect(screen.getByText("2 of 4 moved up")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Download the CSV again" }).getAttribute("href")).toBe("/advisor/crs/outreach/j2/csv");
    expect(screen.getByTestId("detail-subject").textContent).toBe("Finishing your basics");
    await expectClean();

    await user.click(screen.getByRole("button", { name: /Marcus Hill/ }));
    expect(screen.getByTestId("detail-subject").textContent).toBe("One profile step left");
    expect(screen.getByTestId("detail-body").textContent).toBe("Hi Marcus,\n\nBody B");
    expect(screen.getByText(/marcus@sample.edu/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Open Marcus's page" }).getAttribute("href")).toBe("/advisor/crs/students/st-b");
    expect(screen.getByRole("button", { name: /Marcus Hill/ }).getAttribute("aria-pressed")).toBe("true");
  });

  it("shows approvals and edits, and labels the effect only when it is sample", async () => {
    const user = userEvent.setup();
    render(
      <OutreachDetailView
        base={BASE}
        job={{ ...JOBS[1], approved: 4, edited: 1 }}
        messages={MESSAGES}
        students={{}}
        groups={GROUPS}
        effect={{ sample: false, data: { job_id: "j2", reached: 4, moved_up: null } }}
      />,
    );
    expect(screen.getByText("Approved and exported")).toBeTruthy();
    expect(screen.getByTestId("approved-line").textContent).toBe("4 approved, 1 edited before approval");
    expect(screen.getByText("Too soon to tell")).toBeTruthy();
    expect(screen.queryByText("Sample data")).toBeNull();
    expect(screen.getByText("1 edited before approval")).toBeTruthy();
    expect(screen.getByText(/Finishing your basics · edited/)).toBeTruthy();
    expect(screen.getByText("Edited before approval")).toBeTruthy();
    expect(screen.getByText(/^Approved \d/)).toBeTruthy();
    expect(screen.getByText(/^Exported \d+ Dec, \d/)).toBeTruthy();
    await expectClean();

    await user.click(screen.getByRole("button", { name: /One profile step left/ }));
    expect(screen.queryByText("Edited before approval")).toBeNull();
    expect(screen.queryByText(/^Approved \d/)).toBeNull();
  });

  it("leaves out the approval line when CRS has no counts, and labels a sample effect", () => {
    render(
      <OutreachDetailView
        base={BASE}
        job={JOBS[1]}
        messages={MESSAGES}
        students={{}}
        groups={GROUPS}
        effect={{ sample: true, data: { job_id: "j2", reached: 4, moved_up: 2 } }}
      />,
    );
    expect(screen.queryByTestId("approved-line")).toBeNull();
    expect(screen.getByText("Sample data")).toBeTruthy();
  });
});

const STUDENTS = ["Avery", "Marcus", "Priya", "Sofia"].map((n, i) => ({
  student_id: `st-${i}`,
  first_name: n,
  last_name: "Test",
  email: `${n.toLowerCase()}@sample.edu`,
  school_name: "Sample University",
  program_year: 3,
}));

function jobDraft(input: StartJobInput, failLast = false): Sample<CrsOutreachJobDraft> {
  return {
    sample: true,
    data: {
      job_id: "sample-1",
      mode: input.mode,
      engagement_group_id: input.groupId,
      group_name: input.groupName,
      status: input.status,
      program_year: input.programYear,
      started_by: input.startedBy,
      started_at: "2026-12-18T10:02:00Z",
      drafts: input.students.map((s, i) => {
        const failed = failLast && i === input.students.length - 1;
        return {
          draft_id: `d${i}`,
          student_id: s.student_id,
          first_name: s.first_name ?? "",
          last_name: s.last_name ?? "",
          email: s.email ?? "",
          subject: failed ? "" : (input.subject ?? "Personal").replace("{{first_name}}", s.first_name ?? ""),
          body: failed ? "" : `Hi ${s.first_name}, body`,
          state: failed ? "failed" : "draft",
          ...(failed ? { error: "The draft couldn't be made (sample failure)." } : {}),
        };
      }),
    },
  };
}

function realJob(input: StartJobInput, failLast = false): Sample<CrsOutreachJobDraft> {
  const j = jobDraft(input, failLast);
  return { sample: false, data: { ...j.data, job_id: "job-real" } };
}

async function blobText(b: Blob): Promise<string> {
  return new Promise<string>((resolve) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.readAsText(b);
  });
}

function flowProps(startJob: (i: StartJobInput) => Promise<Sample<CrsOutreachJobDraft>>) {
  return {
    base: BASE,
    group: GROUPS[2],
    status: "At Risk",
    programYear: 3 as const,
    students: STUDENTS,
    senderName: "Dana Whitfield",
    context: { sample: true as const, data: { students: 4, withApplication180: 1, withInternshipRequest: 0, sawAdvisor180: 2, mostOftenMissing: "Mock interview" } },
    initialDraft: { sample: true as const, data: { subject: "Next step, {{first_name}}", body: "Hi {{first_name}},\n\n{{sender_name}}" } },
    startJob,
    redraft: vi.fn(async () => ({ sample: true as const, data: { subject: "Redrafted", body: "New body {{first_name}}" } })),
  };
}

describe("OutreachFlow", () => {
  let blobs: Blob[];
  let clicked: string[];
  beforeEach(() => {
    blobs = [];
    clicked = [];
    URL.createObjectURL = vi.fn((b: Blob) => {
      blobs.push(b);
      return "blob:sample";
    }) as typeof URL.createObjectURL;
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push(this.download);
    });
  });
  afterEach(() => vi.restoreAllMocks());

  it("composes, creates, approves and exports a SAMPLE CSV", async () => {
    const user = userEvent.setup();
    const startJob = vi.fn(async (i: StartJobInput) => jobDraft(i));
    const props = flowProps(startJob);
    render(<OutreachFlow {...props} />);
    expect(screen.getByText(/Sample: outreach drafting is off on QA/)).toBeTruthy();
    await expectClean();

    await user.click(screen.getByRole("button", { name: "Preview for one student" }));
    expect(screen.getByTestId("preview-subject").textContent).toBe("Next step, Avery");
    expect(screen.getByTestId("preview-body").textContent).toBe("Hi Avery,\n\nDana Whitfield");

    await user.click(screen.getByRole("button", { name: "↻ New draft" }));
    expect(props.redraft).toHaveBeenCalledTimes(1);
    expect((screen.getByLabelText("Subject") as HTMLInputElement).value).toBe("Redrafted");

    await user.click(screen.getByRole("button", { name: "Create 4 messages" }));
    expect(startJob).toHaveBeenCalledTimes(1);
    const input = startJob.mock.calls[0][0];
    expect(input).toMatchObject({ mode: "broadcast", groupId: "EG04", status: "At Risk", programYear: 3, startedBy: "Dana Whitfield", subject: "Redrafted" });
    expect(input.students).toHaveLength(4);

    await screen.findByRole("heading", { name: "Review and export" });
    expect(screen.getByTestId("count-Not looked at").textContent).toBe("4");
    await expectClean();

    await user.click(screen.getByRole("button", { name: "Approve message to Avery Test" }));
    expect(screen.getByTestId("count-Approved").textContent).toBe("1");
    expect(screen.getByRole("button", { name: "Export 1 approved (CSV)" })).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Approve all drafts" }));
    expect(screen.getByTestId("count-Approved").textContent).toBe("4");

    await user.click(screen.getByRole("button", { name: "Export 4 approved (CSV)" }));
    expect(blobs).toHaveLength(1);
    const csv = await new Promise<string>((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.readAsText(blobs[0]);
    });
    const lines = csv.trim().split("\r\n");
    expect(lines[0]).toBe("email,first_name,last_name,subject,message");
    expect(lines).toHaveLength(5);
    for (const l of lines.slice(1)) expect(l.split(",")[3].startsWith("[SAMPLE - do not send] ")).toBe(true);
    expect(clicked[0]).toMatch(/^SAMPLE-outreach-ready-to-convert-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(screen.getByTestId("count-Exported").textContent).toBe("4");
    expect(screen.queryByRole("button", { name: /^Edit message/ })).toBeNull();
  });

  it("edits a draft in a dialog and retries a failed one", async () => {
    const user = userEvent.setup();
    const startJob = vi.fn(async (i: StartJobInput) => jobDraft(i, true));
    render(<OutreachFlow {...flowProps(startJob)} />);
    await user.click(screen.getByRole("radio", { name: /A personal message for each student/ }));
    await user.click(screen.getByRole("button", { name: "Create 4 messages" }));
    expect(startJob.mock.calls[0][0].mode).toBe("personalized");
    expect(startJob.mock.calls[0][0].subject).toBeUndefined();

    await screen.findByRole("heading", { name: "Review and export" });
    expect(screen.getByTestId("count-Couldn't draft").textContent).toBe("1");
    expect(screen.getByText(/sample failure/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Try again for Sofia Test" }));
    expect(screen.getByTestId("count-Couldn't draft").textContent).toBe("0");
    expect(screen.getByTestId("count-Not looked at").textContent).toBe("4");
    expect(within(screen.getByTestId("draft-st-3")).getByText(/sample personal message/)).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Edit message to Avery Test" }));
    const dialog = screen.getByRole("dialog", { name: "Edit message to Avery Test" });
    await expectClean();
    const subj = within(dialog).getByLabelText("Subject");
    await user.clear(subj);
    await user.type(subj, "Changed subject");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(screen.getByText("Changed subject")).toBeTruthy();
    expect(screen.getByTestId("count-Edited, not approved").textContent).toBe("1");
  });

  it("with the API and a real job: edit, approve, approve all, retry and export go through the API", async () => {
    const user = userEvent.setup();
    const api = {
      edit: vi.fn<OutreachFlowApi["edit"]>(async (id, change) => ({ draft_id: id, status: change.approve ? "approved" : "edited" })),
      approveAll: vi.fn<OutreachFlowApi["approveAll"]>(async () => ({ approved: 3 })),
      retry: vi.fn<OutreachFlowApi["retry"]>(async (id) => ({ draft_id: id, status: "failed" })),
      exportCsv: vi.fn<OutreachFlowApi["exportCsv"]>(async () => "email,first_name,last_name,subject,message\r\navery@sample.edu,Avery,Test,Real subject,Hi\r\n"),
      preview: vi.fn<NonNullable<OutreachFlowApi["preview"]>>(async () => ({ subject: "Server subject", body: "Server body" })),
    };
    const startJob = vi.fn(async (i: StartJobInput) => realJob(i, true));
    const props = {
      ...flowProps(startJob),
      context: { sample: false, data: flowProps(startJob).context.data },
      initialDraft: { sample: false, data: flowProps(startJob).initialDraft.data },
      api,
    };
    render(<OutreachFlow {...props} />);
    expect(screen.queryByText(/Sample: outreach drafting is off on QA/)).toBeNull();
    expect(screen.queryByText("Sample data")).toBeNull();

    await user.click(screen.getByRole("button", { name: "Preview for one student" }));
    expect(api.preview).toHaveBeenCalledWith("st-0", "Next step, {{first_name}}", "Hi {{first_name}},\n\n{{sender_name}}");
    await waitFor(() => expect(screen.getByTestId("preview-subject").textContent).toBe("Server subject"));

    await user.click(screen.getByRole("button", { name: "Create 4 messages" }));
    await screen.findByRole("heading", { name: "Review and export" });
    expect(screen.queryByText(/Sample: outreach drafting is off on QA/)).toBeNull();

    // Edit
    await user.click(screen.getByRole("button", { name: "Edit message to Avery Test" }));
    const dialog = screen.getByRole("dialog", { name: "Edit message to Avery Test" });
    const subj = within(dialog).getByLabelText("Subject");
    await user.clear(subj);
    await user.type(subj, "Edited live");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(api.edit).toHaveBeenCalledWith("d0", { subject: "Edited live", body: "Hi Avery, body" }));
    await waitFor(() => expect(screen.getByTestId("count-Edited, not approved").textContent).toBe("1"));

    // Approve one
    await user.click(screen.getByRole("button", { name: "Approve message to Marcus Test" }));
    await waitFor(() => expect(api.edit).toHaveBeenCalledWith("d1", { approve: true }));
    await waitFor(() => expect(screen.getByTestId("count-Approved").textContent).toBe("1"));

    // Retry: the server job can still fail; its error stays
    await user.click(screen.getByRole("button", { name: "Try again for Sofia Test" }));
    await waitFor(() => expect(api.retry).toHaveBeenCalledWith("d3", expect.any(String)));
    expect(screen.getByTestId("count-Couldn't draft").textContent).toBe("1");
    expect(within(screen.getByTestId("draft-st-3")).getByText(/sample failure/)).toBeTruthy();

    // Approve all
    await user.click(screen.getByRole("button", { name: "Approve all drafts" }));
    await waitFor(() => expect(api.approveAll).toHaveBeenCalledWith("job-real"));
    await waitFor(() => expect(screen.getByTestId("count-Approved").textContent).toBe("3"));

    // Export: CRS's CSV, no SAMPLE prefix
    await user.click(screen.getByRole("button", { name: "Export 3 approved (CSV)" }));
    await waitFor(() => expect(api.exportCsv).toHaveBeenCalledWith("job-real"));
    await waitFor(() => expect(blobs).toHaveLength(1));
    const csv = await blobText(blobs[0]);
    expect(csv).not.toContain("[SAMPLE");
    expect(csv).toContain("Real subject");
    expect(clicked[0]).toMatch(/^outreach-ready-to-convert-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(screen.getByTestId("count-Exported").textContent).toBe("3");
    await expectClean();
  });

  it("keeps everything local for a sample job even when the API is given", async () => {
    const user = userEvent.setup();
    const api = { edit: vi.fn(), approveAll: vi.fn(), retry: vi.fn(), exportCsv: vi.fn(), preview: vi.fn() };
    const startJob = vi.fn(async (i: StartJobInput) => jobDraft(i));
    render(<OutreachFlow {...flowProps(startJob)} api={api} />);
    await user.click(screen.getByRole("button", { name: "Preview for one student" }));
    expect(screen.getByTestId("preview-subject").textContent).toBe("Next step, Avery");
    await user.click(screen.getByRole("button", { name: "Create 4 messages" }));
    await screen.findByRole("heading", { name: "Review and export" });
    expect(screen.getByText(/Sample: outreach drafting is off on QA/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Approve all drafts" }));
    await user.click(screen.getByRole("button", { name: "Export 4 approved (CSV)" }));
    expect(clicked[0]).toMatch(/^SAMPLE-outreach-/);
    expect(api.approveAll).not.toHaveBeenCalled();
    expect(api.exportCsv).not.toHaveBeenCalled();
    expect(api.preview).not.toHaveBeenCalled();
  });

  it("shows Sent and Delivery failed, with the delivery error, and locks both", async () => {
    const user = userEvent.setup();
    const startJob = vi.fn(async (i: StartJobInput) => {
      const j = realJob(i);
      j.data.drafts[0] = { ...j.data.drafts[0], state: "sent" };
      j.data.drafts[1] = { ...j.data.drafts[1], state: "delivery_failed", error: "Mailbox full" };
      return j;
    });
    render(<OutreachFlow {...flowProps(startJob)} />);
    await user.click(screen.getByRole("button", { name: "Create 4 messages" }));
    await screen.findByRole("heading", { name: "Review and export" });
    const sent = within(screen.getByTestId("draft-st-0"));
    expect(sent.getByText("Sent")).toBeTruthy();
    expect(sent.queryByRole("button", { name: /Edit/ })).toBeNull();
    const bounced = within(screen.getByTestId("draft-st-1"));
    expect(bounced.getByText("Delivery failed")).toBeTruthy();
    expect(bounced.getByText("Mailbox full")).toBeTruthy();
    expect(screen.getByTestId("count-Sent").textContent).toBe("1");
    expect(screen.getByTestId("count-Delivery failed").textContent).toBe("1");
  });

  it("writes to a group with outreach off: staff write it, no personal messages", async () => {
    const user = userEvent.setup();
    const startJob = vi.fn(async (i: StartJobInput) => jobDraft(i));
    render(<OutreachFlow {...flowProps(startJob)} group={GROUPS[1]} />);
    expect(screen.getByTestId("write-own").textContent).toMatch(/Stella doesn't draft for Not Started/);
    expect((screen.getByRole("radio", { name: /A personal message for each student/ }) as HTMLInputElement).disabled).toBe(true);
    expect(screen.queryByRole("button", { name: /New draft/ })).toBeNull();
    await expectClean();
    await user.click(screen.getByRole("button", { name: "Create 4 messages" }));
    expect(startJob).toHaveBeenCalledWith(expect.objectContaining({ groupId: "EG03", mode: "broadcast" }));
  });

  it("writes to Year-unknown students with no group", async () => {
    const user = userEvent.setup();
    const startJob = vi.fn(async (i: StartJobInput) => jobDraft(i));
    render(<OutreachFlow {...flowProps(startJob)} group={null} status={null} programYear="unknown" />);
    expect(screen.getByTestId("write-own").textContent).toMatch(/no group yet/);
    expect(screen.getByRole("link", { name: /Back to the students/ }).getAttribute("href")).toBe("/advisor/crs/students?year=unknown");
    expect(screen.getByText("Year unknown", { selector: "b" })).toBeTruthy();
    await expectClean();
    await user.click(screen.getByRole("button", { name: "Create 4 messages" }));
    expect(startJob).toHaveBeenCalledWith(
      expect.objectContaining({ groupId: null, groupName: "Year unknown", programYear: null, status: "" }),
    );
  });
});

describe("SettingsView", () => {
  const config: Sample<CrsActiveConfig> = {
    sample: true,
    data: {
      version: "2026-12-17.1",
      thresholds: REFERENCE_THRESHOLDS,
      grid: REFERENCE_GRID,
      history: [{ version: "2026-12-17.1", summary: "Reference package", saved_by: "System", saved_at: "2026-12-17T00:00:00Z", live: true }],
    },
  };

  it("previews with the edited thresholds, shows the grid by year and the groups", async () => {
    const user = userEvent.setup();
    const preview = vi.fn(async (_t: CrsThresholds) => ({
      sample: true as const,
      data: [{ school_id: "s1", school_name: "Sample University", status_up: 4, status_down: 9, group_only: 2, no_row: 0 }],
    }));
    render(<SettingsView config={config} groups={GROUPS} statuses={[]} preview={preview} />);
    await expectClean();

    const m = screen.getByLabelText("Momentum medium from");
    await user.clear(m);
    await user.type(m, "35");
    expect(screen.getByText("1 unsaved change")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Preview: who changes" }));
    expect(preview).toHaveBeenCalledWith({
      foundation: { medium_from: 40, high_from: 75 },
      momentum: { medium_from: 35, high_from: 65 },
    });
    const row = await screen.findByRole("row", { name: /Sample University/ });
    expect(within(row).getAllByRole("cell").map((c) => c.textContent)).toEqual(["↑ 4", "↓ 9", "2"]);
    expect(screen.queryByRole("columnheader", { name: "No grid row" })).toBeNull();
    expect(screen.getAllByText("Sample data").length).toBeGreaterThan(0);
    expect(screen.getByText(/Saved by System/)).toBeTruthy();

    expect(screen.getByRole("button", { name: "Save as a new version" }).hasAttribute("disabled")).toBe(true);

    await user.click(screen.getByRole("button", { name: "Year 3" }));
    const grid = screen.getByRole("table", { name: "Classification grid, Year 3" });
    expect(within(grid).getAllByText("Ready to Convert").length).toBeGreaterThan(0);
    expect(within(grid).getByText("Imported, never signed in")).toBeTruthy();

    expect(screen.getByText("EG04")).toBeTruthy();
    expect(screen.getByText(/no student_id column/)).toBeTruthy();
    await expectClean();
  });

  it("real config: no sample labels, a No grid row column when needed, summaries only when present", async () => {
    const user = userEvent.setup();
    const real: Sample<CrsActiveConfig> = {
      sample: false,
      data: {
        ...config.data,
        history: [
          { version: "2026-12-18.2", summary: null, saved_by: "lynn", saved_at: "2026-12-18T00:00:00Z", live: true },
          { version: "2026-12-17.1", summary: "Reference package", saved_by: "System", saved_at: "2026-12-17T00:00:00Z", live: false },
        ],
      },
    };
    const preview = vi.fn(async (_t: CrsThresholds) => ({
      sample: false,
      data: [
        { school_id: "s1", school_name: "Sample University", status_up: 4, status_down: 9, group_only: 2, no_row: 3 },
        { school_id: "s2", school_name: "Other University", status_up: 0, status_down: 1, group_only: 0, no_row: 0 },
      ],
    }));
    render(<SettingsView config={real} groups={GROUPS} statuses={[]} preview={preview} />);
    expect(screen.queryByText("Sample data")).toBeNull();
    expect(screen.getAllByText(/Saving isn.t switched on for this deployment\./).length).toBeGreaterThan(0);
    expect(screen.getByText(/Saved by lynn/)).toBeTruthy();
    expect(screen.getByText("Reference package")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Roll back to 2026-12-17.1" }).hasAttribute("disabled")).toBe(true);

    await user.click(screen.getByRole("button", { name: "Preview: who changes" }));
    const row = await screen.findByRole("row", { name: /Sample University/ });
    expect(screen.getByRole("columnheader", { name: "No grid row" })).toBeTruthy();
    expect(within(row).getAllByRole("cell").map((c) => c.textContent)).toEqual(["↑ 4", "↓ 9", "2", "3"]);
    expect(screen.queryByText("Sample data")).toBeNull();
    await expectClean();
  });
});

describe("SettingsView: save and roll back", () => {
  const live: Sample<CrsActiveConfig> = {
    sample: false,
    data: {
      version: "2026-12-19.1",
      thresholds: REFERENCE_THRESHOLDS,
      grid: REFERENCE_GRID,
      history: [
        { version: "2026-12-19.1", summary: "Tighter Momentum", saved_by: "Will Reardon", saved_at: "2026-12-19T00:00:00Z", live: true },
        { version: "2026-12-17.1", summary: "Reference package", saved_by: "System", saved_at: "2026-12-17T00:00:00Z", live: false },
      ],
    },
  };
  const noPreview = vi.fn();

  it("saves thresholds with the previewed totals and a note", async () => {
    const user = userEvent.setup();
    const preview = vi.fn(async () => ({
      sample: false as const,
      data: [
        { school_id: "a", school_name: "A", status_up: 1, status_down: 2, group_only: 3, no_row: 0 },
        { school_id: "b", school_name: "B", status_up: 4, status_down: 0, group_only: 1, no_row: 0 },
      ],
    }));
    const save = vi.fn(async () => ({ status: "saved" as const, version: "2026-12-19.2", reclassify: true, enqueued: 40, preview: null }));
    render(<SettingsView config={live} groups={GROUPS} statuses={[]} preview={preview} save={save} rollBack={vi.fn()} />);
    const m = screen.getByLabelText("Momentum medium from");
    await user.clear(m);
    await user.type(m, "35");
    const btn = screen.getByRole("button", { name: "Save as a new version" }) as HTMLButtonElement;
    expect(btn.disabled).toBe(true); // no note yet
    await user.click(screen.getByRole("button", { name: "Preview: who changes" }));
    await screen.findByRole("rowheader", { name: "B" });
    await user.type(screen.getAllByLabelText(/Note for the version history/)[0]!, "Momentum medium from 35");
    await user.click(btn);
    expect(save).toHaveBeenCalledWith(
      { thresholds: { foundation: { medium_from: 40, high_from: 75 }, momentum: { medium_from: 35, high_from: 65 } } },
      { summary: "Momentum medium from 35", expected: { up: 5, down: 2, group: 4 } },
    );
    expect(await screen.findByText(/Every active student is being re-scored/)).toBeTruthy();
    expect(screen.getByText("2026-12-19.2")).toBeTruthy();
    await expectClean();
  });

  it("shows CRS's fresh counts on confirm and resends them; shows every error at once", async () => {
    const user = userEvent.setup();
    const save = vi
      .fn()
      .mockResolvedValueOnce({ status: "confirm", preview: { up: 7, down: 1, group: 0, no_row: 0 }, errors: ["confirm the preview"] })
      .mockResolvedValueOnce({ status: "invalid", errors: ["thresholds: medium_from must be below high_from", "grid: Year 2 row 4 missing"] });
    render(<SettingsView config={live} groups={GROUPS} statuses={[]} preview={noPreview} save={save} rollBack={vi.fn()} />);
    const f = screen.getByLabelText("Foundation high from");
    await user.clear(f);
    await user.type(f, "80");
    await user.type(screen.getAllByLabelText(/Note for the version history/)[0]!, "Foundation high from 80");
    await user.click(screen.getByRole("button", { name: "Save as a new version" }));
    expect(save.mock.calls[0]![1]).toEqual({ summary: "Foundation high from 80" });
    const box = await screen.findByTestId("settings-confirm");
    expect(box.textContent).toMatch(/7 students up a status, 1 student down, and 0 students to another group only/);
    await user.click(within(box).getByRole("button", { name: "Confirm and save" }));
    expect(save.mock.calls[1]![1]).toEqual({ summary: "Foundation high from 80", expected: { up: 7, down: 1, group: 0 } });
    const alert = await screen.findByRole("alert");
    expect(within(alert).getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      "thresholds: medium_from must be below high_from",
      "grid: Year 2 row 4 missing",
    ]);
  });

  it("can't confirm when the change leaves students with no grid row", async () => {
    const user = userEvent.setup();
    const save = vi.fn(async () => ({ status: "confirm" as const, preview: { up: 0, down: 0, group: 0, no_row: 3 }, errors: [] }));
    render(<SettingsView config={live} groups={GROUPS} statuses={[]} preview={noPreview} save={save} rollBack={vi.fn()} />);
    const f = screen.getByLabelText("Foundation high from");
    await user.clear(f);
    await user.type(f, "80");
    await user.type(screen.getAllByLabelText(/Note for the version history/)[0]!, "x");
    await user.click(screen.getByRole("button", { name: "Save as a new version" }));
    const box = await screen.findByTestId("settings-confirm");
    expect(box.textContent).toMatch(/3 students would have no grid row/);
    expect(within(box).queryByRole("button")).toBeNull();
  });

  it("edits groups and sends every group whole", async () => {
    const user = userEvent.setup();
    const save = vi.fn(async () => ({ status: "saved" as const, version: "2026-12-19.2", reclassify: false, enqueued: 0, preview: null }));
    render(<SettingsView config={live} groups={GROUPS} statuses={[]} preview={noPreview} save={save} rollBack={vi.fn()} />);
    await expectClean();
    const label = screen.getByLabelText("EG04 label");
    await user.clear(label);
    await user.type(label, "Ready to Launch");
    await user.click(screen.getByLabelText("EG05 outreach"));
    expect(screen.getByText("2 groups changed")).toBeTruthy();
    await user.type(screen.getAllByLabelText(/Note for the version history/)[1]!, "Rename EG04, EG05 outreach off");
    await user.click(screen.getByRole("button", { name: "Save groups as a new version" }));
    const [change, opts] = save.mock.calls[0]! as unknown as [{ groups: { engagement_group_id: string; name: string; outreach: boolean }[] }, unknown];
    expect(change.groups).toHaveLength(4);
    expect(change.groups.find((g) => g.engagement_group_id === "EG04")!.name).toBe("Ready to Launch");
    expect(change.groups.find((g) => g.engagement_group_id === "EG05")!.outreach).toBe(false);
    expect(opts).toEqual({ summary: "Rename EG04, EG05 outreach off" });
    expect(await screen.findByText(/No one is re-scored/)).toBeTruthy();
  });

  it("rolls back an earlier version with a note", async () => {
    const user = userEvent.setup();
    const rollBack = vi.fn(async () => ({ status: "saved" as const, version: "2026-12-19.3", reclassify: true, enqueued: 12, preview: null }));
    render(<SettingsView config={live} groups={GROUPS} statuses={[]} preview={noPreview} save={vi.fn()} rollBack={rollBack} />);
    const open = screen.getByRole("button", { name: "Roll back to 2026-12-17.1" });
    await user.click(open);
    const item = within(open.closest("li")!);
    await user.type(item.getByLabelText(/Note for the version history/), "Back to the reference package");
    const buttons = item.getAllByRole("button", { name: "Roll back to 2026-12-17.1" });
    expect(buttons).toHaveLength(2);
    await user.click(buttons[1]!);
    expect(rollBack).toHaveBeenCalledWith("2026-12-17.1", { summary: "Back to the reference package" });
    expect(await screen.findByText(/Rolled back to 2026-12-17.1: saved as version/)).toBeTruthy();
    await expectClean();
  });

  it("sample config: no inputs to save, groups read only", () => {
    render(
      <SettingsView config={{ ...live, sample: true }} groups={GROUPS} statuses={[]} preview={noPreview} save={vi.fn()} rollBack={vi.fn()} />,
    );
    expect(screen.queryByLabelText(/Note for the version history/)).toBeNull();
    expect(screen.queryByLabelText("EG04 label")).toBeNull();
    expect((screen.getByRole("button", { name: "Roll back to 2026-12-17.1" }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("OutreachFlow: drafting with Stella off", () => {
  const OFF = "Drafting with Stella isn't switched on yet. Write the message and send it as one message for the group.";

  it("shows CRS's message, lets staff write the broadcast and disables personal messages", async () => {
    const user = userEvent.setup();
    const startJob = vi.fn(async (i: StartJobInput) => realJob(i));
    const props = flowProps(startJob);
    render(
      <OutreachFlow
        {...props}
        context={{ ...props.context, sample: false }}
        initialDraft={{ sample: false, data: { subject: "", body: "Hi {{first_name}},\n\n{{sender_name}}", stellaOff: OFF } }}
      />,
    );
    expect(screen.getByTestId("stella-off").textContent).toBe(OFF);
    expect(screen.queryByRole("button", { name: /New draft/ })).toBeNull();
    expect((screen.getByRole("radio", { name: /A personal message for each student/ }) as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByRole("heading", { name: /About the group/ })).toBeTruthy();
    const create = screen.getByRole("button", { name: "Create 4 messages" }) as HTMLButtonElement;
    expect(create.disabled).toBe(true);
    await user.type(screen.getByLabelText("Subject"), "A next step");
    expect(create.disabled).toBe(false);
    await expectClean();
    await user.click(create);
    expect(startJob).toHaveBeenCalledWith(expect.objectContaining({ mode: "broadcast", subject: "A next step" }));
  });

  it("warns when {{program_year}} is used and a student has no year", async () => {
    const props = flowProps(vi.fn(async (i: StartJobInput) => jobDraft(i)));
    const students = [...STUDENTS.slice(0, 3), { ...STUDENTS[3], program_year: null }];
    render(<OutreachFlow {...props} students={students} />);
    expect(screen.queryByTestId("program-year-warning")).toBeNull();
    fireEvent.change(screen.getByLabelText("Message"), { target: { value: "Year {{program_year}}" } });
    expect(screen.getByTestId("program-year-warning").textContent).toMatch(/1 of these students has no year on file/);
  });
});

describe("OutreachDetailView: who edited and approved", () => {
  it("names the editor and the approver when CRS has them", () => {
    render(
      <OutreachDetailView
        base={BASE}
        job={job({})}
        groups={GROUPS}
        messages={[
          {
            message_id: "m1",
            student_id: "st-0",
            job_id: "j1",
            channel: "email",
            subject: "Hi",
            sent_at: "2026-12-10T09:05:00Z",
            status: "exported",
            school_id: "s1",
            mode: "broadcast",
            engagement_group_id: "EG04",
            student_status: "At Risk",
            actor_name: "Dana Whitfield",
            body: "Body",
            draft_id: "d1",
            edited: true,
            approved_at: "2026-12-10T09:00:00Z",
            edited_by_name: "Dana Whitfield",
            approved_by_name: "Jordan Park",
          },
        ]}
        students={{ "st-0": { first_name: "Avery", last_name: "Test", email: "avery@sample.edu" } }}
        effect={{ sample: false, data: { job_id: "j1", reached: 1, moved_up: null } }}
      />,
    );
    expect(screen.getByText("Edited before approval by Dana Whitfield")).toBeTruthy();
    expect(screen.getByText(/Approved by Jordan Park,/)).toBeTruthy();
  });
});
