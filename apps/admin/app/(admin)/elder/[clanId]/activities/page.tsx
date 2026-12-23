"use client";

import { ClanShellGate } from "@/components/clan/ClanShellProvider";
import { ClanActivities } from "@/components/clan/ClanActivities";

export default function ClanActivitiesPage() {
  return <ClanShellGate>{(shell) => <ClanActivities clanId={shell.clan._id} />}</ClanShellGate>;
}
