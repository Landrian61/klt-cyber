"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/shadcn/sidebar";
import { SidebarBrandHeader } from "@/components/brand/SidebarBrandHeader";
import { api } from "@/lib/api";
import { useAuthQuery } from "@/lib/useAuthQuery";

// The Administration rail, built on shadcn's Sidebar (collapsible="icon") —
// the icon-only rail, mobile drawer, Cmd/Ctrl+B shortcut, and rail-drag toggle
// all come from the primitive. Themed to match the system_admin rail exactly:
// heaven-blue gradient with deep-gold active items.

interface NavItem {
  href: string;
  label: string;
  /** Active only on an exact pathname match (the section landing page). */
  exact?: boolean;
  icon: ReactNode;
  /** A live count shown beside the label. */
  countKey?: "mentorship";
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const iconClass = "h-5 w-5 shrink-0";

// The full 8-page Administration IA: every
// authorized person — HOD, delegate, System Admin — sees the same pages here.
// What differs per role is which *actions* a page offers, gated inside each
// page/mutation, not which pages appear in this list.
const NAV_GROUPS: NavGroup[] = [
  {
    label: "Overview",
    items: [
      {
        href: "/areas-of-service/admin",
        label: "Dashboard",
        exact: true,
        icon: (
          <svg
            className={iconClass}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
            <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
            <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
            <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
          </svg>
        ),
      },
    ],
  },
  {
    label: "Membership",
    items: [
      {
        href: "/areas-of-service/admin/verification",
        label: "Verification queue",
        icon: (
          <svg
            className={iconClass}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M5 4.5h11l3 3V19a.5.5 0 0 1-.5.5h-13A.5.5 0 0 1 5 19V5a.5.5 0 0 1 .5-.5Z" />
            <path d="m9 12.5 2 2 4-4.5" />
          </svg>
        ),
      },
      {
        // Spec 0030, AC-6: waiting mentorship completions, with a count.
        href: "/areas-of-service/admin/mentorship",
        label: "Mentorship",
        countKey: "mentorship",
        icon: (
          <svg
            className={iconClass}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M2.5 9 12 4.5 21.5 9 12 13.5 2.5 9Z" />
            <path d="M6.5 11v4.5c0 1.5 2.5 3 5.5 3s5.5-1.5 5.5-3V11" />
            <path d="M21.5 9v5" />
          </svg>
        ),
      },
      {
        href: "/areas-of-service/admin/members",
        label: "Members directory",
        icon: (
          <svg
            className={iconClass}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="9" cy="8" r="3.25" />
            <path d="M3.5 19.5c0-3 2.5-5 5.5-5s5.5 2 5.5 5" />
            <path d="M15.5 5.4a3.25 3.25 0 0 1 0 5.2" />
            <path d="M17.5 14.9c1.8.7 3 2.2 3 4.6" />
          </svg>
        ),
      },
      {
        href: "/areas-of-service/admin/roster",
        label: "Roster",
        icon: (
          <svg
            className={iconClass}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M4 20.5V6.5a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v14" />
            <path d="M12 20.5v-9a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v9" />
            <path d="M2.5 20.5h19" />
            <path d="M7 9h2M7 12.5h2M15.5 14h2" />
          </svg>
        ),
      },
      {
        // Spec 0021, AC-4: every department and who leads it.
        href: "/areas-of-service/admin/departments",
        label: "Departments",
        icon: (
          <svg
            className={iconClass}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="9" y="3.5" width="6" height="5" rx="1" />
            <rect x="3.5" y="15.5" width="6" height="5" rx="1" />
            <rect x="14.5" y="15.5" width="6" height="5" rx="1" />
            <path d="M12 8.5v3.5M6.5 15.5V12h11v3.5" />
          </svg>
        ),
      },
      {
        // Spec 0021, AC-4: the 12 clans and their elders.
        href: "/areas-of-service/admin/clans",
        label: "Clans",
        icon: (
          <svg
            className={iconClass}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 3.5 4.5 7v5c0 4.2 3.2 7.6 7.5 8.5 4.3-.9 7.5-4.3 7.5-8.5V7L12 3.5Z" />
            <path d="M9 12h6M12 9v6" />
          </svg>
        ),
      },
    ],
  },
  {
    label: "Programs & content",
    items: [
      {
        href: "/areas-of-service/admin/weekly-program",
        label: "Weekly program",
        icon: (
          <svg
            className={iconClass}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="3.5" y="4.5" width="17" height="16" rx="2" />
            <path d="M3.5 9.5h17" />
            <path d="M8 3v3M16 3v3" />
            <path d="M12 13.5a2.5 2.5 0 1 1 2.5 2.5" />
            <path d="m12.2 13.3.9 1" />
          </svg>
        ),
      },
      {
        href: "/areas-of-service/admin/events",
        label: "Events",
        icon: (
          <svg
            className={iconClass}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="3.5" y="4.5" width="17" height="16" rx="2" />
            <path d="M3.5 9.5h17" />
            <path d="M8 3v3M16 3v3" />
            <path d="m12 12.7 1 2 2.2.3-1.6 1.5.4 2.2-2-1-2 1 .4-2.2-1.6-1.5 2.2-.3Z" />
          </svg>
        ),
      },
      {
        href: "/areas-of-service/admin/announcements",
        label: "Announcements",
        icon: (
          <svg
            className={iconClass}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M4 11v3a1 1 0 0 0 1 1h1.3l1.4 4.2a1 1 0 0 0 1 .7h.9a1 1 0 0 0 .95-1.3L9.6 15H11l8-3.6v-3L11 5 4 8.6v2.4Z" />
            <path d="M19 8.4v6.2" />
          </svg>
        ),
      },
    ],
  },
  {
    label: "Planning",
    items: [
      {
        href: "/areas-of-service/admin/year-planner",
        label: "Year planner",
        icon: (
          <svg
            className={iconClass}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="3.5" y="4.5" width="17" height="16" rx="2" />
            <path d="M3.5 9.5h17" />
            <path d="M8 3v3M16 3v3" />
            <path d="M7.5 13h2M11 13h2M14.5 13h2M7.5 16.5h2M11 16.5h2" />
          </svg>
        ),
      },
    ],
  },
];

// The System Admin only group (spec 0011). Kept out of NAV_GROUPS because it
// is the one group whose visibility is conditional: every other page here is
// shown to every authorized person and differs only in which *actions* it
// offers. These pages are not shown at all to an HOD or delegate, since
// the route group beneath them redirects anyone without the role.
//
// Hiding a link is never the guard — the layout redirects and Convex refuses
// — but showing a link that leads straight to a redirect is a dead end, and
// the platform's costs are not an HOD's business to be teased with either.
const SYSTEM_ADMIN_GROUP: NavGroup = {
  label: "Platform",
  items: [
    // Accounts and the audit log moved here from the old separate System
    // Admin area (spec 0004, System Admin relocation, AC-1, AC-2).
    {
      href: "/areas-of-service/admin/accounts",
      label: "Accounts",
      icon: (
        <svg
          className={iconClass}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="9" cy="8" r="3.5" />
          <path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5" />
          <path d="M16 4.5a3.5 3.5 0 0 1 0 7M18.5 14.8c1.7.9 2.7 2.6 3 5.2" />
        </svg>
      ),
    },
    {
      href: "/areas-of-service/admin/activity",
      label: "Audit log",
      icon: (
        <svg
          className={iconClass}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
          <path d="M3 3v5h5" />
          <path d="M12 7v5l3 2" />
        </svg>
      ),
    },
    {
      href: "/areas-of-service/admin/analytics",
      label: "Analytics",
      icon: (
        <svg
          className={iconClass}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
        </svg>
      ),
    },
    {
      href: "/areas-of-service/admin/costs",
      label: "Costs",
      icon: (
        <svg
          className={iconClass}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="2.5" y="5.5" width="19" height="13" rx="2" />
          <path d="M2.5 10h19" />
          <path d="M6 14.5h4" />
        </svg>
      ),
    },
  ],
};

// Dark blue dominates ~58% before easing into the brighter royal at the foot.
const SIDEBAR_GRADIENT =
  "[&_[data-slot=sidebar-inner]]:bg-[linear-gradient(180deg,var(--color-heaven-deep)_0%,var(--color-heaven-deep)_58%,var(--color-heaven)_82%,var(--color-heaven-bright)_100%)]";

export function AdminSidebar({
  /** Whether the viewer holds system_admin — decided by the layout, which
   * has already resolved the account server-side, not re-fetched here. */
  isSystemAdmin = false,
}: {
  isSystemAdmin?: boolean;
}) {
  const pathname = usePathname();
  const mentorshipCount = useAuthQuery(api.mentorship.countMentorshipRequests, {});
  const counts: Record<NonNullable<NavItem["countKey"]>, number> = {
    mentorship: mentorshipCount ?? 0,
  };
  const groups = isSystemAdmin
    ? [...NAV_GROUPS, SYSTEM_ADMIN_GROUP]
    : NAV_GROUPS;

  return (
    <Sidebar collapsible="icon" className={SIDEBAR_GRADIENT}>
      <SidebarBrandHeader href="/areas-of-service/admin" caption="Admin" />

      <SidebarContent>
        {groups.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            <SidebarMenu>
              {group.items.map((item) => {
                const active = item.exact
                  ? pathname === item.href
                  : pathname === item.href ||
                    pathname.startsWith(`${item.href}/`);
                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      asChild
                      isActive={active}
                      tooltip={item.label}
                      className="text-white/70 hover:text-white data-[active=true]:text-sidebar-primary"
                    >
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                      >
                        {item.icon}
                        <span>{item.label}</span>
                      </Link>
                    </SidebarMenuButton>
                    {item.countKey && counts[item.countKey] > 0 && (
                      <SidebarMenuBadge className="font-mono text-sidebar-primary">
                        {counts[item.countKey]}
                      </SidebarMenuBadge>
                    )}
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroup>
        ))}
      </SidebarContent>

      {/* No switcher here — switching Areas of Service lives in exactly one
          place, the top bar's DepartmentSwitcher. */}

      <SidebarRail />
    </Sidebar>
  );
}
