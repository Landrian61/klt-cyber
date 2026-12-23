"use client";

import { useState } from "react";
import Link from "next/link";
import { useAction } from "convex/react";
import { formatUgx } from "@klt-cyber/shared";

import { api } from "@/lib/api";
import { useAuthQuery } from "@/lib/useAuthQuery";
import { formatRelativeTime } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { hospitalityError } from "../hospitalityErrors";

/**
 * The Africa's Talking credit (spec 0033, AC-15, AC-16).
 *
 * It shows the last reading and when it was taken, marks it low below the
 * level in Settings, and lets any operator ask for a fresh reading. Until the
 * account is set up it says so instead. Used on the SMS page and the
 * Hospitality Dashboard, where `href` swaps Check now for a link to the SMS
 * page.
 */
export function SmsCreditCard({ href }: { href?: string }) {
  const status = useAuthQuery(api.hospitalitySms.getStatus, {});
  const check = useAction(api.hospitalitySms.checkCredit);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!status) return null;

  async function checkNow() {
    setBusy(true);
    setError(null);
    try {
      await check({});
    } catch (caught) {
      setError(hospitalityError(caught));
    } finally {
      setBusy(false);
    }
  }

  const credit = status.credit;
  const figure =
    credit?.balanceUgx !== undefined
      ? formatUgx(credit.balanceUgx)
      : credit?.balanceText ?? "Not read yet";

  return (
    <section
      aria-label="SMS credit"
      className={`rounded-md border p-5 shadow-e1 ${
        credit?.low ? "border-warning bg-warning-light" : "border-border bg-surface-lowest"
      }`}
    >
      <p className="font-body text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
        SMS credit
      </p>
      {!status.configured ? (
        <p className="mt-2 font-body text-sm text-on-surface-variant">SMS is not set up yet.</p>
      ) : (
        <>
          <p className="mt-2 font-mono text-2xl text-on-surface">{figure}</p>
          <p className="mt-1 font-body text-xs text-on-surface-variant">
            {credit ? `Read ${formatRelativeTime(credit.checkedAt)}` : "Not read yet"}
            {credit?.low && `. Below the low credit level of ${formatUgx(status.settings.lowCreditUgx)}.`}
          </p>
          {credit?.error && (
            <p className="mt-1 font-body text-xs text-error">The last check failed: {credit.error}</p>
          )}
          {error && (
            <p role="alert" className="mt-1 font-body text-xs text-error">
              {error}
            </p>
          )}
          {!href && (
            <Button className="mt-3" variant="secondary" size="sm" loading={busy} disabled={busy} onClick={checkNow}>
              Check now
            </Button>
          )}
        </>
      )}
      {href && (
        <Link href={href} className="mt-3 inline-block font-body text-sm font-semibold text-primary hover:underline">
          Open SMS
        </Link>
      )}
    </section>
  );
}
