"use client";

import type { FunctionReturnType } from "convex/server";
import { GIVING_ACTOR_ROLE_LABELS, type GivingActorRole, type GivingFieldChange } from "@klt-cyber/shared";

import type { api } from "@/lib/api";
import { churchDateTimeLabel } from "@/lib/churchTime";
import { errorMessage } from "@/lib/content-helpers";
import { cn } from "@/lib/utils";
import { TBody, TD, TH, THead, TR, Table } from "@/components/ui/Table";

/** Everything `giving.getSettings` returns for a caller who may see it. */
export type GivingSettings = NonNullable<FunctionReturnType<typeof api.giving.getSettings>>;
export type GivingCategoryRow = GivingSettings["categories"][number];
export type GivingMethodRow = GivingSettings["methods"][number];
export type LastChange = GivingCategoryRow["lastChange"];

/** One history row, as `listChanges` and `getChange` return it. */
export type GivingChangeView = NonNullable<FunctionReturnType<typeof api.giving.getChange>>;

/** True for the server's stale edit refusal (AC-23): the form should reload. */
export function isStaleError(error: unknown): boolean {
  const raw = error instanceof Error ? error.message : String(error);
  return raw.includes("GIVING_STALE");
}

/** A giving refusal as one plain sentence. */
export function givingError(error: unknown): string {
  return errorMessage(error);
}

/** "Last changed 12 Jul 2026, 6:00 pm by Jane Nabirye (Finance HOD)". */
export function LastChangedLine({ change, className }: { change: LastChange; className?: string }) {
  if (!change) {
    return <p className={cn("font-body text-xs text-outline", className)}>No changes recorded yet</p>;
  }
  return (
    <p className={cn("font-body text-xs text-on-surface-variant", className)}>
      Last changed <span className="font-mono">{churchDateTimeLabel(change.at)}</span> by{" "}
      {change.actorName} ({GIVING_ACTOR_ROLE_LABELS[change.actorRole as GivingActorRole]})
    </p>
  );
}

/**
 * Old and new, field by field (AC-19, AC-25, AC-28). Values are shown in full:
 * these pages are authenticated, and masking belongs to the push text only.
 * Numbers and codes use the numerals face.
 */
export function ChangeTable({
  changes,
  showOld = true,
}: {
  changes: GivingFieldChange[];
  showOld?: boolean;
}) {
  return (
    <Table caption="What changed">
      <THead>
        <TR>
          <TH>Field</TH>
          {showOld && <TH>Before</TH>}
          <TH>{showOld ? "After" : "Value"}</TH>
        </TR>
      </THead>
      <TBody>
        {/* A reorder's field is an item's name, and names can repeat, so the key carries the index. */}
        {changes.map((change, index) => (
          <TR key={`${change.field}-${index}`}>
            <TD className="align-top">{change.field}</TD>
            {showOld && (
              <TD className="align-top">
                <ChangeValue value={change.old} field={change.field} muted />
              </TD>
            )}
            <TD className="align-top">
              <ChangeValue value={change.new} field={change.field} />
            </TD>
          </TR>
        ))}
      </TBody>
    </Table>
  );
}

const MONO_FIELDS = new Set([
  "Account number",
  "Pay number",
  "Dial pattern",
  "Reference code",
  "Reference format",
]);

function ChangeValue({ value, field, muted }: { value?: string; field: string; muted?: boolean }) {
  if (value === undefined) {
    return <span className="font-body text-sm text-outline">(none)</span>;
  }
  const mono = MONO_FIELDS.has(field) || /^\d+$/.test(value);
  return (
    <span
      className={cn(
        "break-all text-sm",
        mono ? "font-mono" : "font-body",
        muted ? "text-on-surface-variant line-through decoration-outline/50" : "text-on-surface",
      )}
    >
      {value}
    </span>
  );
}

/** "Created", "Updated", "Switched on" and so on, for a history row. */
export const ACTION_LABELS: Record<GivingChangeView["action"], string> = {
  created: "Added",
  updated: "Changed",
  switched_on: "Switched on",
  switched_off: "Switched off",
  reordered: "Reordered",
};
