"use client";

import { ClanShellGate } from "@/components/clan/ClanShellProvider";
import { ClanMembers } from "@/components/clan/ClanMembers";

export default function ClanMembersPage() {
  return (
    <ClanShellGate>
      {(shell) => <ClanMembers clanId={shell.clan._id} clanName={shell.clan.name} />}
    </ClanShellGate>
  );
}
