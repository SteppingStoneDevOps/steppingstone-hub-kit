/*
 * Admin: one school's CRS header and tabs (design: AdminUniversityCRS.dc.html). Owns the page's h1, so the
 * view under it starts its headings at h2 (OverviewView variant="tab"). No Classes tab: classes are out of
 * scope.
 */
import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { cn } from "../../cn";
import { formatDate } from "../derive";

export type CrsSchoolTab = "overview" | "students" | "outreach" | "insights" | "calendar";

export interface SchoolTabsProps {
  schoolId: string;
  /** Null until the reference sync sends it. */
  schoolName: string | null;
  active: CrsSchoolTab;
  /** v_schools.scored_students and last_computed_at, for the line under the name. */
  scored?: number;
  lastRun?: string | null;
  /** Header buttons (e.g. "See it as the school does"). */
  actions?: ReactNode;
}

const TABS: { id: CrsSchoolTab; label: string; path: string }[] = [
  { id: "overview", label: "Overview", path: "" },
  { id: "students", label: "Students", path: "/students" },
  { id: "outreach", label: "Outreach", path: "/outreach" },
  { id: "insights", label: "Insights", path: "/insights" },
  { id: "calendar", label: "Calendar", path: "/calendar" },
];

export function crsSchoolBase(schoolId: string): string {
  return `/admin/crs/schools/${encodeURIComponent(schoolId)}`;
}

export function SchoolTabs({ schoolId, schoolName, active, scored, lastRun, actions }: SchoolTabsProps) {
  const base = crsSchoolBase(schoolId);
  const sub = [
    scored != null ? `${scored.toLocaleString("en-US")} students scored` : null,
    lastRun !== undefined ? `last nightly run ${formatDate(lastRun)}` : null,
  ].filter(Boolean);
  return (
    <div className="mx-auto max-w-6xl px-6 pt-6">
      <Link href="/admin/crs" className="inline-flex items-center gap-1 text-sm text-indigo hover:underline print:hidden">
        <ArrowLeft className="size-4" aria-hidden />
        Universities
      </Link>
      <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className={cn("font-display text-2xl font-bold", schoolName ? "text-fg" : "italic text-muted")}>
            {schoolName ?? "Name not synced yet"}
          </h1>
          {sub.length ? <p className="mt-0.5 text-sm text-muted">{sub.join(" · ")}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2 print:hidden">{actions}</div> : null}
      </div>
      <nav aria-label="School career readiness" className="mt-4 border-b border-border print:hidden">
        <ul className="-mb-px flex flex-wrap gap-1">
          {TABS.map((t) => {
            const on = t.id === active;
            return (
              <li key={t.id}>
                <Link
                  href={`${base}${t.path}`}
                  aria-current={on ? "page" : undefined}
                  className={cn(
                    "inline-flex min-h-10 items-center border-b-2 px-3.5 text-sm",
                    on ? "border-indigo font-semibold text-fg" : "border-transparent text-muted hover:text-fg",
                  )}
                >
                  {t.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
