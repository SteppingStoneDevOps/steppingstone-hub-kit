/*
 * The CRS connection check (/admin/crs-check, /advisor/crs-check): what this hub's CRS sign-in can see.
 * Server-safe and presentational.
 */
import { Card } from "../../Card";
import type { CrsConnectionCheck } from "../types";

export interface CrsCheckViewProps {
  check: CrsConnectionCheck;
  hub: "Admin Hub" | "Advisor Hub";
}

export function CrsCheckView({ check, hub }: CrsCheckViewProps) {
  const every = check.scope === "all_schools";
  const rows: { label: string; value: string }[] = [
    { label: "Hub", value: hub },
    { label: "Scope", value: every ? "Every school" : "One school" },
    { label: "School id", value: check.schoolId ?? "—" },
    { label: "School name", value: check.schoolName ?? (check.schoolId ? "Name not synced yet" : "—") },
    { label: "Rows in v_result_current", value: check.resultRows.toLocaleString("en-US") },
    { label: "Schools visible", value: check.schoolsVisible.toLocaleString("en-US") },
  ];
  return (
    <div className="mx-auto max-w-3xl px-6 py-6">
      <h1 className="font-display text-2xl font-bold text-fg">CRS connection check</h1>
      <p className="mt-0.5 text-sm text-muted">What the {hub} can read from CRS with your sign-in.</p>
      <Card className="mt-5">
        <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-[14rem_1fr]">
          {rows.map((r) => (
            <div key={r.label} className="contents">
              <dt className="text-muted">{r.label}</dt>
              <dd className="break-all font-medium text-fg">{r.value}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <p className="mt-4 text-sm text-muted">
        {every
          ? `The connection works. You are SteppingStone staff, so CRS shows you every school: ${check.schoolsVisible.toLocaleString("en-US")} visible, ${check.resultRows.toLocaleString("en-US")} scored students.`
          : `The connection works. CRS limits you to your own school, so you see ${check.resultRows.toLocaleString("en-US")} scored students there and no other school.`}{" "}
        CRS decides what you can see; the hub doesn&apos;t filter it.
      </p>
    </div>
  );
}
