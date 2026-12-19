"use client";

import { Printer } from "lucide-react";
import { Button } from "../../Button";

/** Prints the overview (the browser's print dialog, which can also save a PDF). */
export function OverviewPrintButton() {
  return (
    <Button type="button" variant="ghost" onClick={() => window.print()}>
      <Printer className="size-4" aria-hidden />
      Print
    </Button>
  );
}
