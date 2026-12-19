/*
 * Admin: one school's calendar (design: AdminSchoolCalendar.dc.html). Read only: the terms come from the
 * platform (CRS v_school_terms) and are edited there. Sits under SchoolTabs, so its headings start at h2.
 */
import { Card } from "../../Card";
import type { CrsSchoolCalendar, Sample } from "../types";
import { formatDate } from "../derive";
import { SampleDataNote } from "../ui";

export interface CalendarViewProps {
  calendar: Sample<CrsSchoolCalendar>;
}

export function CalendarView({ calendar }: CalendarViewProps) {
  const { terms, current_year_start, synced_at } = calendar.data;
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4 px-6 py-6">
      <Card className="flex flex-col gap-4">
        <div className="max-w-3xl">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-lg font-semibold text-fg">School calendar</h2>
            {calendar.sample ? <SampleDataNote /> : null}
          </div>
          <p className="mt-1 text-sm text-muted">
            Terms come from the platform and are edited there. CRS starts each school year on the{" "}
            <b className="text-fg">Fall term start</b>; with none entered it uses 15 August.
          </p>
          {current_year_start || synced_at ? (
            <p className="mt-1 text-sm text-muted">
              {current_year_start ? <>Current CRS year started {formatDate(current_year_start)}.</> : null}
              {current_year_start && synced_at ? " " : null}
              {synced_at ? <>Last synced {formatDate(synced_at)}.</> : null}
            </p>
          ) : null}
        </div>

        {terms.length === 0 ? (
          <p className="text-sm text-muted">The platform hasn&apos;t sent this school&apos;s terms yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <caption className="sr-only">School terms{calendar.sample ? " (sample data)" : ""}</caption>
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wide text-muted">
                  <th scope="col" className="bg-panel-2 px-3.5 py-2.5 font-medium">
                    School year
                  </th>
                  <th scope="col" className="bg-panel-2 px-3.5 py-2.5 font-medium">
                    Term
                  </th>
                  <th scope="col" className="bg-panel-2 px-3.5 py-2.5 font-medium">
                    Starts
                  </th>
                  <th scope="col" className="bg-panel-2 px-3.5 py-2.5 font-medium">
                    Ends
                  </th>
                  <th scope="col" className="bg-panel-2 px-3.5 py-2.5 font-medium">
                    Notes
                  </th>
                </tr>
              </thead>
              <tbody>
                {terms.map((t) => {
                  const notes = [t.starts_crs_year ? "Starts the CRS year" : null, t.is_active ? "Active" : null]
                    .filter(Boolean)
                    .join(" · ");
                  return (
                    <tr key={t.term_id} className="border-t border-border-soft">
                      <td className="px-3.5 py-3 text-fg">{t.school_year}</td>
                      <th scope="row" className="px-3.5 py-3 text-left font-medium text-fg">
                        {t.name}
                      </th>
                      <td className="px-3.5 py-3 text-fg">
                        {t.starts ? formatDate(t.starts) : <span className="text-faint">Not set</span>}
                      </td>
                      <td className="px-3.5 py-3 text-fg">
                        {t.ends ? formatDate(t.ends) : <span className="text-faint">Not set</span>}
                      </td>
                      <td className="px-3.5 py-3 text-muted">{notes}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
