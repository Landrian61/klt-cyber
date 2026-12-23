"use client";

import { createContext, useContext, useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { FunctionReturnType } from "convex/server";
import { useAuthQuery } from "@/lib/useAuthQuery";
import { api, type Id } from "@/lib/api";
import { Skeleton } from "@/components/shadcn/skeleton";

/**
 * The clan a portal page is about, and the caller's standing in it
 * (spec 0031, AC-1).
 *
 * A live subscription, like the department shell's: `getClanContext` turns
 * null when the caller signs out or stops being this clan's elder, and the
 * page then sends them back to the hub instead of rendering on authority they
 * no longer hold. The server re-checks every read and write, so this is
 * chrome and not the boundary.
 */
export type ClanShellContext = NonNullable<
  FunctionReturnType<typeof api.clanPortal.getClanContext>
>;

const Context = createContext<{
  /** `undefined` while loading, `null` without access. */
  shell: ClanShellContext | null | undefined;
}>({ shell: undefined });

export function ClanShellProvider({
  clanId,
  children,
}: {
  clanId: Id<"clans">;
  children: ReactNode;
}) {
  const shell = useAuthQuery(api.clanPortal.getClanContext, { clanId });
  return <Context.Provider value={{ shell }}>{children}</Context.Provider>;
}

/**
 * Wrapper for a clan portal page: renders `children(shell)` once the clan is
 * known, a skeleton while it loads, and nothing while the redirect for a
 * caller without access is in flight.
 */
export function ClanShellGate({
  children,
}: {
  children: (shell: ClanShellContext) => ReactNode;
}) {
  const shell = useContext(Context).shell;
  const router = useRouter();

  useEffect(() => {
    if (shell === null) router.replace("/areas-of-service");
  }, [shell, router]);

  if (!shell) {
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-8 w-56 rounded-full" />
        <Skeleton className="h-40 w-full rounded-2xl" />
      </div>
    );
  }
  return <>{children(shell)}</>;
}
