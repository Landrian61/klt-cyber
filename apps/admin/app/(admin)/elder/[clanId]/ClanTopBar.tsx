"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, LogOut } from "lucide-react";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { authClient } from "@/lib/auth";
import { Avatar } from "@/components/shadcn/avatar";
import { Badge } from "@/components/shadcn/badge";
import { SidebarTrigger } from "@/components/shadcn/sidebar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/shadcn/dropdown-menu";

const PAGE_TITLES: Record<string, string> = {
  members: "Members",
  "super-t": "Super T",
  listening: "Listening",
  messages: "Messages",
  activities: "Activities",
};

export function ClanTopBar({
  clanId,
  clanName,
  standing,
  name,
  email,
  avatarUrl,
}: {
  clanId: string;
  clanName: string;
  standing: "elder" | "system_admin";
  name: string | null;
  email: string;
  avatarUrl: string | null;
}) {
  const pathname = usePathname();
  const [signingOut, setSigningOut] = useState(false);
  const displayName = name ?? email;
  const segment = pathname.split(`/elder/${clanId}/`)[1]?.split("/")[0];
  const title = (segment && PAGE_TITLES[segment]) ?? `Clan ${clanName}`;

  async function handleSignOut() {
    setSigningOut(true);
    await authClient.signOut();
    window.location.assign("/sign-in");
  }

  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-3 bg-parchment/85 pl-1.5 pr-3 shadow-header backdrop-blur-xl lg:pl-2 lg:pr-6">
      <div className="flex min-w-0 items-center gap-2">
        <SidebarTrigger className="size-8 text-on-surface-variant hover:bg-surface-low hover:text-primary" />
        <Link
          href="/areas-of-service"
          className="flex items-center gap-1.5 rounded-full px-2.5 py-1.5 font-body text-sm font-semibold text-on-surface transition-colors hover:bg-surface-low"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          <span className="hidden sm:inline">Clan {clanName}</span>
          <span className="sr-only sm:hidden">Back to areas of service</span>
        </Link>
        <p className="min-w-0 truncate font-body text-base font-semibold text-on-surface lg:hidden">
          {title}
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <NotificationBell />
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Account menu"
              className="shrink-0 rounded-full outline-none transition hover:opacity-90 focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-parchment"
            >
              <Avatar variant="gradient" name={name} email={email} src={avatarUrl} size="md" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            <DropdownMenuLabel className="flex items-center gap-3 py-2.5">
              <Avatar variant="gradient" name={name} email={email} src={avatarUrl} size="md" />
              <span className="flex min-w-0 flex-col">
                <span className="truncate font-body text-sm font-semibold text-on-surface">
                  {displayName}
                </span>
                <span className="truncate font-body text-xs font-normal text-on-surface-variant">
                  {email}
                </span>
              </span>
            </DropdownMenuLabel>
            <div className="px-2 pb-1.5">
              <Badge variant="role">
                Clan {clanName} · {standing === "elder" ? "Elder" : "System Admin"}
              </Badge>
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              disabled={signingOut}
              onSelect={(event) => {
                event.preventDefault();
                handleSignOut();
              }}
            >
              <LogOut aria-hidden="true" />
              {signingOut ? "Signing out…" : "Sign out"}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
