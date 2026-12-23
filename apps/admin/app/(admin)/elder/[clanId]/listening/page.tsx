"use client";

import { ClanShellGate } from "@/components/clan/ClanShellProvider";
import { ClanListening } from "@/components/clan/ClanListening";

export default function ClanListeningPage() {
  return <ClanShellGate>{(shell) => <ClanListening clanId={shell.clan._id} />}</ClanShellGate>;
}
