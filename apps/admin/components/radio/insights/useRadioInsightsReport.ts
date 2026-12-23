"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAction } from "convex/react";
import { ConvexError } from "convex/values";
import {
  RADIO_INSIGHTS_RANGE_ERROR_MESSAGES,
  type RadioInsightsFilters,
  type RadioInsightsRangeError,
  type RadioInsightsReport,
} from "@klt-cyber/shared";

import { api } from "@/lib/api";

export type ReportState =
  | { status: "loading" }
  | { status: "ready"; report: RadioInsightsReport; madeAt: number }
  | { status: "error"; message: string };

function messageFor(error: unknown): string {
  const code =
    error instanceof ConvexError && typeof error.data === "object" && error.data !== null
      ? (error.data as { code?: string }).code
      : undefined;
  if (code && code in RADIO_INSIGHTS_RANGE_ERROR_MESSAGES) {
    return RADIO_INSIGHTS_RANGE_ERROR_MESSAGES[code as RadioInsightsRangeError];
  }
  if (code === "RADIO_INSIGHTS_NOT_AUTHORIZED") {
    return "You no longer have access to Radio Insights.";
  }
  return "The report could not be worked out. Please try again.";
}

/**
 * Works the report out on the server whenever the filters change (spec 0032).
 * The report is not live: `refresh` works it out again. An answer for filters
 * that have since changed is dropped, so a slow old run never overwrites a
 * newer one.
 */
export function useRadioInsightsReport(filters: RadioInsightsFilters | null) {
  const getReport = useAction(api.radioInsights.getReport);
  const [state, setState] = useState<ReportState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const latest = useRef(0);
  const key = filters ? JSON.stringify(filters) : null;

  useEffect(() => {
    if (!key) return;
    const run = ++latest.current;
    setState({ status: "loading" });
    getReport({ filters: JSON.parse(key) as RadioInsightsFilters })
      .then((report) => {
        if (run === latest.current) setState({ status: "ready", report, madeAt: Date.now() });
      })
      .catch((error: unknown) => {
        if (run === latest.current) setState({ status: "error", message: messageFor(error) });
      });
  }, [key, attempt, getReport]);

  const refresh = useCallback(() => setAttempt((n) => n + 1), []);
  return { state, refresh };
}
