"use client";

import { Suspense } from "react";
import { DepartmentShellGate } from "@/components/department/DepartmentShellProvider";
import { RadioInsightsPrintPage } from "@/components/radio/insights/RadioInsightsPrintPage";

/** The print view of Media's Radio Insights (spec 0032, AC-15), gated alike. */
export default function MediaRadioInsightsPrintPage() {
  return (
    <DepartmentShellGate requires="manageRadio">
      {() => (
        <Suspense fallback={null}>
          <RadioInsightsPrintPage />
        </Suspense>
      )}
    </DepartmentShellGate>
  );
}
