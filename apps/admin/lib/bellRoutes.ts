import type { FunctionReturnType } from "convex/server";
import { PASTORAL_DEPARTMENT_NAME } from "@klt-cyber/shared";
import type { api } from "@/lib/api";
import { departmentHref } from "@/lib/departmentRoutes";

/** One bell item, exactly as `listMyBellNotifications` returns it. */
export type BellItem = NonNullable<
  FunctionReturnType<typeof api.notifications.listMyBellNotifications>
>["items"][number];

/** Where a bell item opens, as the server resolved it. */
export type BellTarget = BellItem["target"];

type BellDepartmentPage = NonNullable<
  Extract<NonNullable<BellTarget>, { type: "department" }>["page"]
>;

/**
 * The portal URL a bell item opens (spec 0027, *Bell destinations*). The server
 * resolves WHERE (`target`); this file owns the route strings, so they live
 * only in the admin app.
 *
 * Two departments have bespoke portals that predate the shared shell, and
 * each has only some of the shell's pages. A target naming a page its portal
 * lacks goes to that department's root instead of a dead link.
 */
const BESPOKE_PAGES: Record<string, readonly BellDepartmentPage[]> = {
  // `/areas-of-service/admin`: no messages, activities, stock or follow ups.
  Administration: ["roster"],
  // `/areas-of-service/media`: its own messages, activities and roster.
  Media: ["messages", "activities", "roster"],
};

function departmentPageHref(departmentName: string, page?: BellDepartmentPage): string {
  const root = departmentHref(departmentName);
  if (!page) return root;
  const bespoke = BESPOKE_PAGES[departmentName];
  if (bespoke && !bespoke.includes(page)) return root;
  return `${root}/${page}`;
}

/** The URL for a bell target, or null when the item has nowhere to open. */
export function bellHref(target: BellTarget): string | null {
  if (!target) return null;
  switch (target.type) {
    case "profile_review":
      return `/areas-of-service/admin/verification/${target.id}`;
    case "department":
      return departmentPageHref(target.departmentName, target.page);
    case "radio_inbox":
      // N34 goes to Pastoral's HOD and delegates, who can't open Media's
      // portal, so it opens Pastoral's own inbox page (spec 0029, AC-15).
      return `${departmentHref(PASTORAL_DEPARTMENT_NAME)}/radio-inbox`;
    case "mentorship":
      return "/areas-of-service/admin/mentorship";
    case "costs":
      return "/areas-of-service/admin/costs";
    case "system_admin":
      // The System Admin pages sit inside Administration now (spec 0004).
      return "/areas-of-service/admin";
    case "giving_change":
      // N42 (spec 0028, AC-28): one giving change, read only.
      return `/giving-changes/${target.id}`;
    case "clan_super_t":
      // N29 and N32 (spec 0031): the clan portal's Super T page.
      return `/elder/${target.clanId}/super-t`;
  }
}

const KAMPALA_DAY = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Africa/Kampala",
  day: "numeric",
  month: "short",
});

/**
 * How long ago a bell item arrived (AC-11): `now` under a minute, then `5m`,
 * `2h`, `3d`, and a short Kampala date (`12 Nov`) from 7 days on.
 */
export function bellTimeAgo(sentAt: number, now: number): string {
  const seconds = Math.max(0, Math.floor((now - sentAt) / 1000));
  if (seconds < 60) return "now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return KAMPALA_DAY.format(new Date(sentAt));
}

/** The badge text: nothing at 0, the count up to 99, then `99+` (AC-10). */
export function bellBadgeText(count: number): string | null {
  if (count <= 0) return null;
  return count > 99 ? "99+" : String(count);
}
