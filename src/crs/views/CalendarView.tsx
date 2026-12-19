/*
 * Admin: one school's calendar (design: AdminSchoolCalendar.dc.html). Read only: CRS doesn't serve or
 * store school calendars yet, so the terms come from the sample-data adapter and saving waits for CRS.
 * Sits under SchoolTabs, so its headings start at h2.
 */
import { Plus } from "lucide-react";
import { Card } from "../../Card";
import { Button } from "../../Button";
import type { CrsSchoolCalendar, Sample } from "../types";
import { formatDate } from "../derive";
import { SampleDataNote } from "../ui";

export interface CalendarViewProps {
  calendar: Sample<CrsSchoolCalendar>;
}

function fallbackYear(schoolYear: string): number | null {
  const y = parseInt(schoolYear, 10);
  return Number.isFinite(y) ? y : null;
}

export function CalendarView({ calendar }: CalendarViewProps) {
  const { terms, last_changed } = calendar.data;
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4 px-6 py-6">
      <Card className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-semibold text-fg">School calendar</h2>
              <SampleDataNote />
            </div>
            <p className="mt-1 text-sm text-muted">
              The school&apos;s University Admin keeps this up to date in the Advisor Hub. SteppingStone staff can set or
              fix it here too. CRS starts each school year on the <b className="text-fg">Fall term start</b>: that&apos;s
              when students move up a year and this year&apos;s outcomes reset. With no Fall term entered, CRS uses 15
              August.
            </p>
          </div>
          <div className="flex flex-col items-end gap-1">
            <Button type="button" disabled aria-describedby="crs-calendar-save-note">
              Save changes
            </Button>
            <p id="crs-calendar-save-note" className="text-xs text-muted">
              Saving waits for CRS to store school calendars.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <caption className="sr-only">School terms (sample data)</caption>
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wide text-muted">
                <th scope="col" className="bg-panel-2 px-3.5 py-2.5 font-medium">School year</th>
                <th scope="col" className="bg-panel-2 px-3.5 py-2.5 font-medium">Term</th>
                <th scope="col" className="bg-panel-2 px-3.5 py-2.5 font-medium">Starts</th>
                <th scope="col" className="bg-panel-2 px-3.5 py-2.5 font-medium">Ends</th>
                <th scope="col" className="bg-panel-2 px-3.5 py-2.5 font-medium">Notes</th>
              </tr>
            </thead>
            <tbody>
              {terms.map((t) => {
                const y = fallbackYear(t.school_year);
                const note =
                  t.starts_crs_year && !t.starts
                    ? `Not set: CRS will use 15 Aug ${y ?? ""}`.trim()
                    : t.starts_crs_year
                      ? "Starts the CRS year"
                      : "";
                return (
                  <tr key={t.term_id} className="border-t border-border-soft">
                    <td className="px-3.5 py-3 text-fg">{t.school_year}</td>
                    <th scope="row" className="px-3.5 py-3 text-left font-medium text-fg">
                      {t.name}
                    </th>
                    <td className="px-3.5 py-3 text-fg">{t.starts ? formatDate(t.starts) : <span className="text-faint">Not set</span>}</td>
                    <td className="px-3.5 py-3 text-fg">{t.ends ? formatDate(t.ends) : <span className="text-faint">Not set</span>}</td>
                    <td className="px-3.5 py-3 text-muted">{note}</td>
                  </tr>
                );
              })}
              {terms.length === 0 ? (
                <tr className="border-t border-border-soft">
                  <td colSpan={5} className="px-3.5 py-6 text-center text-muted">
                    No terms entered. CRS uses 15 August as the start of each school year.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button type="button" variant="ghost" disabled>
            <Plus className="size-4" aria-hidden />
            Add a term
          </Button>
          {last_changed ? (
            <p className="text-xs text-muted">
              Last changed by {last_changed.by} in the {last_changed.where}, {formatDate(last_changed.at)}.
            </p>
          ) : null}
        </div>
      </Card>
    </div>
  );
}
