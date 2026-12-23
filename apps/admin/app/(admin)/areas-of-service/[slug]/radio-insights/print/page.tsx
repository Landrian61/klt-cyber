"use client";

import { Suspense } from "react";
import { DepartmentShellGate } from "@/components/department/DepartmentShellProvider";
import { RadioInsightsPrintPage } from "@/components/radio/insights/RadioInsightsPrintPage";

/** The print view of Pastoral's Radio Insights (spec 0032, AC-15), gated alike. */
export default function PastoralRadioInsightsPrintPage() {
  return (
    <DepartmentShellGate requires="managePastoral">
      {() => (
        <Suspense fallback={null}>
          <RadioInsightsPrintPage />
        </Suspense>
      )}
    </DepartmentShellGate>
  );
}
