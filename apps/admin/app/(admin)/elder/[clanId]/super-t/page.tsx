"use client";

import { ClanShellGate } from "@/components/clan/ClanShellProvider";
import { ClanSuperT } from "@/components/clan/ClanSuperT";

export default function ClanSuperTPage() {
  return <ClanShellGate>{(shell) => <ClanSuperT clanId={shell.clan._id} />}</ClanShellGate>;
}
