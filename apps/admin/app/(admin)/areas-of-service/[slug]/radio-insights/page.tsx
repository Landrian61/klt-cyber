"use client";

import { Suspense } from "react";
import { useParams } from "next/navigation";
import { DepartmentShellGate } from "@/components/department/DepartmentShellProvider";
import { RadioInsightsPage } from "@/components/radio/insights/RadioInsightsPage";

/**
 * Pastoral's Radio Insights (spec 0032, AC-1, AC-2). The same page as
 * Media's, gated on `managePastoral`, so only Pastoral's HOD, its delegates
 * and System Admin reach it; the server checks the same. Suspense because
 * the filters live in the search params.
 */
export default function PastoralRadioInsightsPage() {
  const { slug } = useParams<{ slug: string }>();
  return (
    <DepartmentShellGate requires="managePastoral">
      {() => (
        <Suspense fallback={null}>
          <RadioInsightsPage basePath={`/areas-of-service/${slug}/radio-insights`} />
        </Suspense>
      )}
    </DepartmentShellGate>
  );
}
