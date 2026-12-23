"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useSearchParams } from "next/navigation";
import {
  CHURCH_NAME,
  RADIO_INSIGHTS_RANGE_ERROR_MESSAGES,
  kampalaToday,
  radioInsightsFiltersFromParams,
  radioInsightsRangeError,
  type RadioInsightsFilters,
  type RadioInsightsReport,
} from "@klt-cyber/shared";

import { api } from "@/lib/api";
import { useAuthQuery } from "@/lib/useAuthQuery";
import { Skeleton } from "@/components/shadcn/skeleton";
import { Button } from "@/components/ui/Button";
import { ErrorState } from "@/components/ui/ErrorState";
import { formatDateKey, formatMoment } from "@/components/hospitality/hospitalityErrors";
import { describeFilters, type RadioInsightsOptions } from "./RadioInsightsPage";
import { RadioInsightsReportView } from "./RadioInsightsReportView";
import { useRadioInsightsReport } from "./useRadioInsightsReport";

/**
 * While this page is open, printing shows only the print root, so the
 * portal's sidebar and top bar stay off the PDF (the Hospitality pattern).
 */
const PRINT_CSS = `
@media print {
  body > *:not([data-radio-insights-print]) { display: none !important; }
  [data-radio-insights-print] { display: block !important; }
  @page { margin: 14mm; }
}
`;

/**
 * Radio Insights as a PDF (spec 0032, AC-15). The filters come from the
 * address the page's Download PDF link opened, so the printout shows exactly
 * what the screen showed, with the church name, the range, the filters in
 * words and when it was worked out. The browser's print dialog saves it.
 */
export function RadioInsightsPrintPage() {
  const search = useSearchParams();
  const today = kampalaToday();
  const filters = useMemo(() => radioInsightsFiltersFromParams(search, today), [search, today]);
  const rangeError = radioInsightsRangeError(filters.from, filters.to, today);
  const options = useAuthQuery(
    api.radioInsights.getFilterOptions,
    rangeError ? "skip" : { from: filters.from, to: filters.to },
  );
  const { state, refresh } = useRadioInsightsReport(rangeError ? null : filters);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // Print once, after the numbers and the charts have had a moment to draw.
  const [printed, setPrinted] = useState(false);
  useEffect(() => {
    if (state.status !== "ready" || options === undefined || printed) return;
    const id = setTimeout(() => {
      setPrinted(true);
      window.print();
    }, 800);
    return () => clearTimeout(id);
  }, [state.status, options, printed]);

  if (rangeError) {
    return (
      <p role="alert" className="font-body text-sm text-error">
        {RADIO_INSIGHTS_RANGE_ERROR_MESSAGES[rangeError]} Open Radio Insights and choose Download PDF again.
      </p>
    );
  }
  if (state.status === "loading" || options === undefined) {
    return <Skeleton className="h-96 w-full rounded-md" aria-busy="true" />;
  }
  if (state.status === "error") {
    return (
      <div className="space-y-2">
        <p role="alert" className="font-body text-sm text-error">
          {state.message}
        </p>
        <ErrorState retry={refresh} />
      </div>
    );
  }

  const sheet = (
    <PrintSheet report={state.report} filters={filters} options={options} madeAt={state.madeAt} />
  );
  return (
    <>
      <style>{PRINT_CSS}</style>
      <div className="space-y-4 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-body text-sm text-on-surface-variant">
            Your browser’s print dialog saves this as a PDF.
          </p>
          <Button variant="primary" size="sm" onClick={() => window.print()}>
            Print or save as PDF
          </Button>
        </div>
        <div className="rounded-md bg-surface-lowest p-6 shadow-e1">{sheet}</div>
      </div>
      {mounted &&
        createPortal(
          <div data-radio-insights-print className="hidden bg-background text-on-surface">
            {sheet}
          </div>,
          document.body,
        )}
    </>
  );
}

function PrintSheet({
  report,
  filters,
  options,
  madeAt,
}: {
  report: RadioInsightsReport;
  filters: RadioInsightsFilters;
  options: RadioInsightsOptions | null;
  madeAt: number;
}) {
  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <p className="font-body text-sm font-semibold uppercase tracking-[0.16em] text-primary">
          {CHURCH_NAME}
        </p>
        <h1 className="font-display text-2xl font-semibold text-on-surface">Radio Insights</h1>
        <p className="font-body text-sm text-on-surface-variant">
          <span className="font-mono">{formatDateKey(report.from)}</span> to{" "}
          <span className="font-mono">{formatDateKey(report.to)}</span> · Worked out{" "}
          <span className="font-mono">{formatMoment(madeAt)}</span> (Kampala time)
        </p>
        <p className="font-body text-xs text-on-surface-variant">
          {describeFilters(filters, options).join(" · ")}
        </p>
        <p className="font-body text-xs text-on-surface-variant">Totals only. Nobody is named.</p>
      </header>
      <RadioInsightsReportView report={report} print />
    </div>
  );
}
