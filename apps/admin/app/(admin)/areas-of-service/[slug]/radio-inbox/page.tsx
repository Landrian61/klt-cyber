"use client";

import { DepartmentShellGate } from "@/components/department/DepartmentShellProvider";
import { RadioInboxPage } from "@/components/radio/RadioInboxPage";

/**
 * Pastoral's Radio inbox (spec 0029, AC-12 to AC-15). The same page as
 * Media's, gated on `managePastoral`, so only Pastoral's HOD, its delegates
 * and System Admin reach it. Pastoral also gets Hide, Unhide and "Show
 * hidden", because the query says this caller may hide.
 */
export default function PastoralRadioInboxPage() {
  return (
    <DepartmentShellGate requires="managePastoral">
      {() => <RadioInboxPage />}
    </DepartmentShellGate>
  );
}
