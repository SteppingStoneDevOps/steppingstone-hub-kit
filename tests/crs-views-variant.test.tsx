// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { OutreachHistoryView } from "../src/crs/views/OutreachHistoryView";
import { SchoolListView } from "../src/crs/views/SchoolListView";

afterEach(cleanup);

describe("CRS views under a page that already has an h1", () => {
  it('variant="tab" makes the title an h2', () => {
    render(<OutreachHistoryView base="/b" jobs={[]} groups={[]} filters={{}} variant="tab" />);
    expect(screen.queryByRole("heading", { level: 1 })).toBeNull();
    expect(screen.getByRole("heading", { level: 2, name: "Outreach history" })).toBeTruthy();
  });

  it("defaults to an h1", () => {
    render(<OutreachHistoryView base="/b" jobs={[]} groups={[]} filters={{}} />);
    expect(screen.getByRole("heading", { level: 1, name: "Outreach history" })).toBeTruthy();
  });

  it("the school list renders header actions", () => {
    render(<SchoolListView rows={[]} since="2026-08-15" allOnTrackDeltaPts={null} actions={<a href="/s">Readiness settings</a>} />);
    expect(screen.getByRole("link", { name: "Readiness settings" })).toBeTruthy();
  });
});
