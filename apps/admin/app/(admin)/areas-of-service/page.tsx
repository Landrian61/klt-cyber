import { redirect } from "next/navigation";
import { fetchAuthQuery } from "@/lib/auth-server";
import { api } from "@/lib/api";
import { ErrorState } from "@/components/ui/ErrorState";
import {
  AreasOfServiceClient,
  type DepartmentTile,
  type PausedTile,
  type ClanTile,
} from "./AreasOfServiceClient";
import { departmentIconKey } from "@klt-cyber/shared";
import { canEnterDepartment, departmentHref } from "@/lib/departmentRoutes";

const OFFLINE_FALLBACK = (
  <div className="flex min-h-dvh items-center justify-center bg-background">
    <ErrorState cause="offline" />
  </div>
);

export default async function AreasOfServicePage() {
  let account;
  try {
    account = await fetchAuthQuery(api.profile.getMyAccount);
  } catch {
    return OFFLINE_FALLBACK;
  }
  if (!account) redirect("/sign-in");

  const { user, activeRoles } = account;

  let hubData;
  try {
    hubData = await fetchAuthQuery(
      api.departmentMemberships.listMyDepartmentsForHub
    );
  } catch {
    return OFFLINE_FALLBACK;
  }

  if (!hubData) {
    redirect("/unauthorized");
  }

  const departments: DepartmentTile[] = hubData.active.map(
    ({ department, roles, isSystemAdmin }) => ({
      id: department._id,
      name: department.name,
      description: department.description ?? null,
      // `null` for a department with no pages for this caller, which renders
      // the tile as a plain card rather than a link. A tile that led to a
      // layout which turned you around would send you straight back to this
      // very page, which is why the name and the verified flag go in: a
      // verified roster member of Media, Hospitality or Library does now have
      // pages inside, and anyone else on a roster still does not (F3-19, spec
      // 0015 AC-3).
      href: canEnterDepartment(roles, isSystemAdmin, {
        name: department.name,
        profileVerified: hubData.profileVerified,
      })
        ? departmentHref(department.name)
        : null,
      // Each department's own fixed mark, the same one its portal header shows
      // (AC-7). Resolved from the shared name-to-key map, so a department added
      // later with no entry gets the fallback rather than an empty square.
      iconKey: departmentIconKey(department.name),
    })
  );

  const pausedTiles: PausedTile[] = hubData.paused.map(({ department }) => ({
    id: department._id,
    name: department.name,
    iconKey: departmentIconKey(department.name),
  }));

  // The clans this caller may lead from the portal: the ones they are elder
  // of, or every clan for the System Admin (spec 0031, AC-2). Asked only when
  // the caller holds one of those roles, so nobody else pays for the query.
  const isSystemAdmin = activeRoles.some(
    (role) => role.roleType === "system_admin"
  );
  const leadsAClan = activeRoles.some((role) => role.roleType === "clan_elder");
  let myClans;
  try {
    myClans =
      isSystemAdmin || leadsAClan
        ? await fetchAuthQuery(api.clanPortal.listMyClans)
        : [];
  } catch {
    return OFFLINE_FALLBACK;
  }

  const clanTiles: ClanTile[] = (myClans ?? []).map((clan) => ({
    id: clan._id,
    clanName: clan.name,
    href: `/elder/${clan._id}`,
  }));

  if (
    departments.length === 0 &&
    pausedTiles.length === 0 &&
    clanTiles.length === 0
  ) {
    redirect("/unauthorized");
  }

  const displayName = user.firstName ?? user.email;

  return (
    <AreasOfServiceClient
      displayName={displayName}
      departments={departments}
      pausedDepartments={pausedTiles}
      clans={clanTiles}
      isSystemAdmin={isSystemAdmin}
    />
  );
}
