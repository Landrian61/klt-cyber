"use client";

import { useState } from "react";
import Link from "next/link";
import { History } from "lucide-react";
import type { GivingHistoryFilter } from "@klt-cyber/shared";

import { api } from "@/lib/api";
import { churchDateTimeLabel } from "@/lib/churchTime";
import { useAuthPaginatedQuery } from "@/lib/useAuthPaginatedQuery";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { FilterBar, SegmentedFilter } from "@/components/ui/FilterBar";
import { Heading } from "@/components/ui/Heading";
import { CardSkeleton } from "@/components/ui/Skeletons";
import { ACTION_LABELS, ChangeTable, type GivingChangeView } from "./givingShared";

const PAGE_SIZE = 25;

const FILTERS: { value: "all" | GivingHistoryFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "categories", label: "Categories" },
  { value: "banks", label: "Bank accounts" },
  { value: "mobile_money", label: "Mobile money" },
  { value: "reference_format", label: "Reference format" },
];

/**
 * Change history (spec 0028, AC-25): every giving change, newest first, 25 at
 * a time, with who made it, their role, Kampala time and the full old and new
 * values. Nothing here can be edited or removed.
 */
export function GivingHistoryPage() {
  const [filter, setFilter] = useState<"all" | GivingHistoryFilter>("all");
  const { results, status, loadMore } = useAuthPaginatedQuery(
    api.giving.listChanges,
    filter === "all" ? {} : { filter },
    { initialNumItems: PAGE_SIZE },
  );
  const rows = status === "LoadingFirstPage" ? undefined : (results as GivingChangeView[]);

  return (
    <div className="space-y-6">
      <header className="min-w-0">
        <Heading as="h1" size="xl">
          Change history
        </Heading>
        <p className="font-body text-sm text-on-surface-variant">
          Every change to giving, kept for good. Nobody can edit or remove an entry.
        </p>
      </header>

      <FilterBar>
        <SegmentedFilter
          ariaLabel="Show changes to"
          value={filter}
          onChange={(value) => setFilter(value as "all" | GivingHistoryFilter)}
          options={FILTERS}
        />
      </FilterBar>

      {rows === undefined ? (
        <div className="space-y-3">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<History className="size-10" aria-hidden />}
          title="No changes yet"
          message="Changes to categories, payment methods and the reference format appear here."
        />
      ) : (
        <ol className="space-y-3">
          {rows.map((row) => (
            <li key={row.id}>
              <ChangeCard change={row} />
            </li>
          ))}
        </ol>
      )}

      {status === "CanLoadMore" && (
        <div className="flex justify-center">
          <Button variant="secondary" size="sm" onClick={() => loadMore(PAGE_SIZE)}>
            Load more
          </Button>
        </div>
      )}
    </div>
  );
}

/** One change, in full. Shared by Change history and the single change page. */
export function ChangeCard({ change, linkToPage }: { change: GivingChangeView; linkToPage?: boolean }) {
  return (
    <article className="space-y-3 rounded-xl bg-surface-lowest p-4 shadow-e1">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-body text-md font-semibold text-on-surface">
          {ACTION_LABELS[change.action]}: {change.entityLabel}
        </p>
        <p className="font-mono text-xs text-on-surface-variant">{churchDateTimeLabel(change.at)}</p>
      </div>
      <p className="font-body text-sm text-on-surface-variant">
        By {change.actorName} ({change.actorRoleLabel})
        {change.notified && " · Pastoral HOD and System Admins alerted"}
      </p>
      <ChangeTable changes={change.changes} showOld={change.action !== "created"} />
      {linkToPage && (
        <Link
          href={`/giving-changes/${change.id}`}
          className="font-body text-sm font-semibold text-primary underline-offset-4 hover:underline"
        >
          Open this change
        </Link>
      )}
    </article>
  );
}
