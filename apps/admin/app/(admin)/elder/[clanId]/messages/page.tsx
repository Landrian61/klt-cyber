"use client";

import { ClanShellGate } from "@/components/clan/ClanShellProvider";
import { ClanMessages } from "@/components/clan/ClanMessages";

export default function ClanMessagesPage() {
  return (
    <ClanShellGate>
      {(shell) => <ClanMessages clanId={shell.clan._id} clanName={shell.clan.name} />}
    </ClanShellGate>
  );
}
