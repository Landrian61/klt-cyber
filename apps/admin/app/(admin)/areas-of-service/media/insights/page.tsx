"use client";

import { Suspense } from "react";
import { DepartmentShellGate } from "@/components/department/DepartmentShellProvider";
import { RadioInsightsPage } from "@/components/radio/insights/RadioInsightsPage";

/**
 * Media's Radio Insights (spec 0032, AC-1, AC-2). Open to every holder of
 * Media's radio work and the System Admin; the server checks the same.
 * Suspense because the filters live in the search params.
 */
export default function MediaRadioInsightsPage() {
  return (
    <DepartmentShellGate requires="manageRadio">
      {() => (
        <Suspense fallback={null}>
          <RadioInsightsPage basePath="/areas-of-service/media/insights" />
        </Suspense>
      )}
    </DepartmentShellGate>
  );
}
