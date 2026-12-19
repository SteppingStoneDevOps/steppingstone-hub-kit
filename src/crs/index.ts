// CRS (Career Readiness Score) screens, shared by the Admin Hub and the Advisor Hub. Client-safe: types,
// pure helpers and views. The server-side client (sign-in, token cache, reads, the sample-data adapter)
// is a separate entry point, "@steppingstone/hub-kit/crs-server", so it never reaches a browser bundle.
export * from "./types";
export * from "./derive";
export * from "./ui";

// Views (see crs-data-needs.md for which parts are sample data).
export * from "./views/OverviewView";
export * from "./views/SchoolListView";
export * from "./views/SchoolTabs";
export * from "./views/InsightsView";
export * from "./views/CalendarView";
export * from "./views/CrsCheckView";
export * from "./views/StudentListView";
export * from "./views/StudentDetailView";
export * from "./views/OutreachHistoryView";
export * from "./views/OutreachDetailView";
export * from "./views/OutreachFlow";
export * from "./views/SettingsView";
export { MERGE_FIELDS, fillMergeFields, kindLabel } from "./views/outreachShared";
