"use client";

import Link from "next/link";
import type { FunctionReturnType } from "convex/server";

import { api } from "@/lib/api";
import { churchDateTimeLabel } from "@/lib/churchTime";
import { SmsStatusBadge } from "./SmsStatusBadge";

export type SmsHistoryRow = FunctionReturnType<typeof api.hospitalitySms.listForVisitor>[number];

/**
 * Church SMS as a list (spec 0033, AC-11): when, who it went to, the text,
 * parts, status with Africa's Talking's detail, cost, and who sent it.
 * `visitorBase` links each name to the visitor's record; leave it out on the
 * record page itself, where the name would only repeat.
 */
export function SmsHistoryList({
  rows,
  visitorBase,
}: {
  rows: SmsHistoryRow[];
  visitorBase?: string;
}) {
  return (
    <ul className="divide-y divide-border rounded-md border border-border bg-surface-lowest">
      {rows.map((row) => (
        <li key={row._id} className="space-y-2 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-body text-sm font-semibold text-on-surface">
              {visitorBase === undefined ? (
                churchDateTimeLabel(row.createdAt)
              ) : row.visitorOpen ? (
                <Link href={`${visitorBase}/${row.visitorId}`} className="text-primary hover:underline">
                  {row.visitorName}
                </Link>
              ) : (
                row.visitorName
              )}
            </p>
            <SmsStatusBadge status={row.status} />
          </div>
          <p className="whitespace-pre-wrap font-body text-sm text-on-surface">
            {row.body || "Text removed with the visitor's details."}
          </p>
          <p className="font-body text-xs text-on-surface-variant">
            {visitorBase !== undefined && `${churchDateTimeLabel(row.createdAt)} · `}
            <span className="font-mono">{row.parts}</span> {row.parts === 1 ? "part" : "parts"}
            {row.costText && ` · ${row.costText}`}
            {" · "}
            {row.kind === "thank_you" ? "Automatic thank you" : `Sent by ${row.sentBy ?? "a former team member"}`}
            {row.providerStatus && ` · Africa's Talking: ${row.providerStatus}`}
          </p>
          {row.failureReason && (
            <p className="font-body text-xs text-error">{row.failureReason}</p>
          )}
        </li>
      ))}
    </ul>
  );
}
