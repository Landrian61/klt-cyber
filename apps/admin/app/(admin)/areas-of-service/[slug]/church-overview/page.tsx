"use client";

import { DepartmentShellGate } from "@/components/department/DepartmentShellProvider";
import { ChurchOverviewPage } from "@/components/pastoral/ChurchOverviewPage";

/** Pastoral's Church overview (spec 0029, AC-16 to AC-18), on `managePastoral`. */
export default function PastoralChurchOverviewPage() {
  return (
    <DepartmentShellGate requires="managePastoral">
      {() => <ChurchOverviewPage />}
    </DepartmentShellGate>
  );
}
