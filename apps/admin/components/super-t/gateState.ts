/**
 * How a Super T gate's state reads on a page (spec 0031, AC-14, AC-21).
 * Shared by the elder's page and Media's, so a gate reads the same in both.
 */
export type GateState =
  | "open"
  | "in_progress"
  | "observed"
  | "not_observed"
  | "awaiting_record";

export const GATE_STATE_LABEL: Record<GateState, string> = {
  open: "Not started",
  in_progress: "Happening now",
  observed: "Observed",
  not_observed: "Not observed",
  awaiting_record: "Ended",
};

export const GATE_STATE_BADGE: Record<
  GateState,
  "neutral" | "pending" | "verified" | "rejected"
> = {
  open: "neutral",
  in_progress: "pending",
  observed: "verified",
  not_observed: "rejected",
  awaiting_record: "neutral",
};
