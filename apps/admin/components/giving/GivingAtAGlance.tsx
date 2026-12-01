"use client";

import Link from "next/link";
import { AlertTriangle, HandCoins } from "lucide-react";
import { givingMethodLabel } from "@klt-cyber/shared";

import { api } from "@/lib/api";
import { useAuthQuery } from "@/lib/useAuthQuery";
import { CountUp } from "@/components/motion/CountUp";
import { CardSkeleton } from "@/components/ui/Skeletons";
import { LastChangedLine } from "./givingShared";

/**
 * "Giving at a glance" (spec 0028, AC-29), on Finance's Dashboard only: how
 * many categories are on, which payment methods members can use right now and
 * who last touched each, and the two states worth a warning.
 */
export function GivingAtAGlance({ basePath }: { basePath: string }) {
  const summary = useAuthQuery(api.giving.getDashboardSummary, {});
  if (summary === undefined) return <CardSkeleton />;
  if (summary === null) return null;

  return (
    <section
      aria-labelledby="giving-glance-heading"
      className="space-y-4 rounded-xl bg-surface-lowest p-6 shadow-e1"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-full bg-primary-light text-primary">
            <HandCoins className="size-5" aria-hidden />
          </span>
          <h2 id="giving-glance-heading" className="font-display text-xl font-bold text-on-surface">
            Giving at a glance
          </h2>
        </div>
        <Link
          href={`${basePath}/giving-settings`}
          className="font-body text-sm font-semibold text-primary underline-offset-4 hover:underline"
        >
          Giving settings
        </Link>
      </div>

      {summary.noActiveMethod && (
        <Warning>No payment method is on. Members see “details being updated”.</Warning>
      )}
      {summary.pastoralHodVacant && (
        <Warning>The Pastoral HOD seat is empty, so giving alerts reach System Admins only.</Warning>
      )}

      <div className="grid gap-6 md:grid-cols-[minmax(0,12rem)_1fr]">
        <div>
          <p className="font-body text-xs text-on-surface-variant">Active categories</p>
          <p className="font-mono text-3xl font-semibold text-on-surface">
            <CountUp value={summary.activeCategoryCount} />
          </p>
        </div>
        <div className="space-y-2">
          <p className="font-body text-xs text-on-surface-variant">Payment methods on</p>
          {summary.activeMethods.length === 0 ? (
            <p className="font-body text-sm text-outline">None</p>
          ) : (
            <ul className="space-y-2">
              {summary.activeMethods.map((method) => (
                <li key={method.id} className="rounded-lg bg-surface-low px-3 py-2">
                  <p className="font-body text-sm font-semibold text-on-surface">
                    {givingMethodLabel(method.details)}
                  </p>
                  <LastChangedLine change={method.lastChange} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

function Warning({ children }: { children: React.ReactNode }) {
  return (
    <p role="status" className="flex items-start gap-2 rounded-md bg-warning-light px-3 py-2 font-body text-sm text-on-surface">
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
      {children}
    </p>
  );
}
