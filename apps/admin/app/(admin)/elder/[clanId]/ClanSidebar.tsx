"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarDays,
  Flame,
  MessageSquare,
  Radio,
  Users,
  type LucideIcon,
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/shadcn/sidebar";
import { SidebarBrandHeader } from "@/components/brand/SidebarBrandHeader";

/** The five clan portal pages, Members first (spec 0031, AC-3). */
const NAV: { segment: string; label: string; icon: LucideIcon }[] = [
  { segment: "members", label: "Members", icon: Users },
  { segment: "super-t", label: "Super T", icon: Flame },
  { segment: "listening", label: "Listening", icon: Radio },
  { segment: "messages", label: "Messages", icon: MessageSquare },
  { segment: "activities", label: "Activities", icon: CalendarDays },
];

const SIDEBAR_GRADIENT =
  "[&_[data-slot=sidebar-inner]]:bg-[linear-gradient(180deg,var(--color-heaven-deep)_0%,var(--color-heaven-deep)_58%,var(--color-heaven)_82%,var(--color-heaven-bright)_100%)]";

export function ClanSidebar({
  clanId,
  clanName,
}: {
  clanId: string;
  clanName: string;
}) {
  const pathname = usePathname();
  const base = `/elder/${clanId}`;

  return (
    <Sidebar collapsible="icon" className={SIDEBAR_GRADIENT}>
      <SidebarBrandHeader href={`${base}/members`} caption={`Clan ${clanName}`} />
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Clan</SidebarGroupLabel>
          <SidebarMenu>
            {NAV.map((item) => {
              const href = `${base}/${item.segment}`;
              const active = pathname === href || pathname.startsWith(`${href}/`);
              const Icon = item.icon;
              return (
                <SidebarMenuItem key={item.segment}>
                  <SidebarMenuButton
                    asChild
                    isActive={active}
                    tooltip={item.label}
                    className="text-white/70 hover:text-white data-[active=true]:text-sidebar-primary"
                  >
                    <Link href={href} aria-current={active ? "page" : undefined}>
                      <Icon className="h-5 w-5 shrink-0" />
                      <span>{item.label}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              );
            })}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
      <SidebarRail />
    </Sidebar>
  );
}
