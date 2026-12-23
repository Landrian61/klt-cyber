import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { fetchAuthQuery } from "@/lib/auth-server";
import { api, type Id } from "@/lib/api";
import { SidebarInset, SidebarProvider } from "@/components/shadcn/sidebar";
import { ErrorState } from "@/components/ui/ErrorState";
import { ClanShellProvider } from "@/components/clan/ClanShellProvider";
import { ClanSidebar } from "./ClanSidebar";
import { ClanTopBar } from "./ClanTopBar";

/**
 * The clan portal (spec 0031, AC-1 to AC-3).
 *
 * The gate runs here, server side, so anyone who is not this clan's active
 * elder or the System Admin is sent back to the hub before anything renders.
 * The same query then runs live inside `ClanShellProvider`, which catches an
 * elder replaced or a sign-out while a page is open.
 */
const OFFLINE = (
  <div className="flex min-h-dvh items-center justify-center bg-surface-low">
    <ErrorState cause="offline" />
  </div>
);

/** A Convex id is lower-case letters and digits; anything else is not a clan. */
const ID_SHAPE = /^[a-z0-9]{10,64}$/;

export default async function ClanPortalLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ clanId: string }>;
}) {
  const { clanId: raw } = await params;
  if (!ID_SHAPE.test(raw)) redirect("/areas-of-service");
  const clanId = raw as Id<"clans">;

  let shell;
  try {
    shell = await fetchAuthQuery(api.clanPortal.getClanContext, { clanId });
  } catch {
    // A well-shaped id of another table makes the validator throw: that is a
    // wrong address, not an outage, so it goes back to the hub too. A real
    // outage would fail the account read below as well.
    shell = null;
  }
  if (!shell) redirect("/areas-of-service");

  let account;
  try {
    account = await fetchAuthQuery(api.profile.getMyAccount);
  } catch {
    return OFFLINE;
  }
  if (!account) redirect("/sign-in");

  const { user } = account;
  const fullName = `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim() || null;
  const cookieStore = await cookies();
  const defaultOpen = cookieStore.get("sidebar_state")?.value !== "false";

  return (
    <ClanShellProvider clanId={clanId}>
      <SidebarProvider defaultOpen={defaultOpen}>
        <ClanSidebar clanId={clanId} clanName={shell.clan.name} />
        <SidebarInset className="bg-surface-low">
          <ClanTopBar
            clanId={clanId}
            clanName={shell.clan.name}
            standing={shell.standing}
            name={fullName}
            email={user.email}
            avatarUrl={account.photoUrl}
          />
          <div className="w-full min-w-0 flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
            {children}
          </div>
        </SidebarInset>
      </SidebarProvider>
    </ClanShellProvider>
  );
}
