"use client";

import { DepartmentShellGate } from "@/components/department/DepartmentShellProvider";
import { HomeContentPage } from "@/components/pastoral/HomeContentPage";

/** Pastoral's Home content page (spec 0029, AC-4 to AC-10), on `managePastoral`. */
export default function PastoralHomeContentPage() {
  return (
    <DepartmentShellGate requires="managePastoral">
      {() => <HomeContentPage />}
    </DepartmentShellGate>
  );
}
