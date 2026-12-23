"use client";

import { useMemo, useState } from "react";
import type { FunctionReturnType } from "convex/server";
import { Mail, Phone, UserRound } from "lucide-react";

import { api, type Id } from "@/lib/api";
import { useAuthQuery } from "@/lib/useAuthQuery";
import { Badge } from "@/components/shadcn/badge";
import { Button } from "@/components/shadcn/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/shadcn/sheet";
import { ErrorState } from "@/components/ui/ErrorState";
import { Heading } from "@/components/ui/Heading";
import { CardSkeleton } from "@/components/ui/Skeletons";
import { MembershipGrowthChart } from "@/app/(admin)/areas-of-service/admin/MembershipGrowthChart";

type ContactRow = NonNullable<
  FunctionReturnType<typeof api.pastoral.getClanMembers>
>["verified"][number];

type Opened =
  | { kind: "department"; id: Id<"departments">; name: string }
  | { kind: "clan"; id: Id<"clans">; name: string };

/**
 * Pastoral's read-only view of the whole church (spec 0029, AC-16 to AC-18;
 * SRS PS3-01 to PS3-03): every department and clan with its leaders, each
 * roster on a tap, and the membership totals with the growth chart. Nothing
 * here changes anything: there are no action buttons, and the reads behind it
 * return no write handles.
 */
export function ChurchOverviewPage() {
  const [opened, setOpened] = useState<Opened | null>(null);

  return (
    <div className="space-y-8">
      <header className="space-y-1">
        <Heading as="h1" size="xl">
          Church overview
        </Heading>
        <p className="font-body text-sm text-on-surface-variant">
          Every department and clan, who leads them, and how the membership is growing. Read only.
        </p>
      </header>

      <Departments onOpen={setOpened} />
      <Clans onOpen={setOpened} />
      <Membership />

      <Sheet open={opened !== null} onOpenChange={(next) => !next && setOpened(null)}>
        <SheetContent side="right" className="gap-0">
          {opened && <PeopleSheet opened={opened} />}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function Departments({ onOpen }: { onOpen: (o: Opened) => void }) {
  const rows = useAuthQuery(api.departments.listForAdministration, {});
  if (rows === undefined) return <CardSkeleton />;
  if (rows === null) return <ErrorState retry={() => window.location.reload()} />;

  return (
    <section className="space-y-3">
      <Heading as="h2" size="lg">
        Departments
      </Heading>
      <ul className="space-y-2">
        {rows.map((row) => (
          <li
            key={row._id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-surface-lowest px-4 py-3 shadow-e1"
          >
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-body text-sm font-semibold text-on-surface">{row.name}</p>
                {row.paused && <Badge variant="neutral">Not open yet</Badge>}
              </div>
              <p className="font-body text-xs text-on-surface-variant">
                {row.hod ? `HOD: ${row.hod.name}` : "No HOD"} ·{" "}
                <span className="font-mono">{row.delegateCount}</span>{" "}
                {row.delegateCount === 1 ? "delegate" : "delegates"} ·{" "}
                <span className="font-mono">{row.verifiedRosterCount}</span> on the roster
              </p>
            </div>
            {!row.paused && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onOpen({ kind: "department", id: row._id, name: row.name })}
              >
                See roster
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Clans({ onOpen }: { onOpen: (o: Opened) => void }) {
  const rows = useAuthQuery(api.clans.listForAdministration, {});
  if (rows === undefined) return <CardSkeleton />;
  if (rows === null) return null;

  return (
    <section className="space-y-3">
      <Heading as="h2" size="lg">
        Clans
      </Heading>
      <ul className="space-y-2">
        {rows.map((row) => (
          <li
            key={row._id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-surface-lowest px-4 py-3 shadow-e1"
          >
            <div className="min-w-0 space-y-0.5">
              <p className="font-body text-sm font-semibold text-on-surface">{row.name}</p>
              <p className="font-body text-xs text-on-surface-variant">
                {row.elder ? `Elder: ${row.elder.name}` : "No elder"} ·{" "}
                <span className="font-mono">{row.verifiedMemberCount}</span> verified{" "}
                {row.verifiedMemberCount === 1 ? "member" : "members"}
              </p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onOpen({ kind: "clan", id: row._id, name: row.name })}
            >
              See members
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Membership() {
  const profiles = useAuthQuery(api.memberProfiles.listProfilesForAnalytics, {});
  const totals = useMemo(() => {
    if (!profiles) return null;
    return {
      verified: profiles.filter((p) => p.profileStatus === "verified").length,
      pending: profiles.filter((p) => p.profileStatus === "pending_verification").length,
      sentBack: profiles.filter((p) => p.profileStatus === "sent_back").length,
    };
  }, [profiles]);
  const verifiedProfiles = useMemo(
    () => profiles?.filter((p) => p.profileStatus === "verified"),
    [profiles]
  );

  if (profiles === undefined) return <CardSkeleton />;
  if (profiles === null || totals === null) return null;

  return (
    <section className="space-y-4">
      <Heading as="h2" size="lg">
        Membership
      </Heading>
      <div className="grid gap-4 sm:grid-cols-3">
        <Total label="Verified" value={totals.verified} />
        <Total label="Waiting for review" value={totals.pending} />
        <Total label="Sent back" value={totals.sentBack} />
      </div>
      <div className="rounded-xl bg-surface-lowest p-4 shadow-e1">
        <MembershipGrowthChart profiles={verifiedProfiles ?? []} />
      </div>
    </section>
  );
}

function Total({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md bg-surface-lowest p-4 shadow-e1">
      <p className="font-body text-xs text-on-surface-variant">{label}</p>
      <p className="font-mono text-3xl font-semibold text-on-surface">{value}</p>
    </div>
  );
}

function PeopleSheet({ opened }: { opened: Opened }) {
  return (
    <>
      <SheetHeader className="pr-8">
        <SheetTitle>{opened.name}</SheetTitle>
        <SheetDescription>Read only.</SheetDescription>
      </SheetHeader>
      <div className="subtle-scrollbar mt-5 flex-1 overflow-y-auto">
        {opened.kind === "department" ? (
          <DepartmentPeople departmentId={opened.id} />
        ) : (
          <ClanPeople clanId={opened.id} />
        )}
      </div>
    </>
  );
}

function DepartmentPeople({ departmentId }: { departmentId: Id<"departments"> }) {
  const data = useAuthQuery(api.pastoral.getDepartmentRoster, { departmentId });
  if (data === undefined) return <CardSkeleton />;
  if (data === null) return <ErrorState retry={() => window.location.reload()} />;
  if (data.members.length === 0) {
    return <p className="font-body text-sm text-on-surface-variant">Nobody is on this roster yet.</p>;
  }
  return (
    <ul className="space-y-2">
      {data.members.map((member) => (
        <Person key={member.userId} person={member} position={member.positionTitle} />
      ))}
    </ul>
  );
}

function ClanPeople({ clanId }: { clanId: Id<"clans"> }) {
  const data = useAuthQuery(api.pastoral.getClanMembers, { clanId });
  if (data === undefined) return <CardSkeleton />;
  if (data === null) return <ErrorState retry={() => window.location.reload()} />;
  return (
    <div className="space-y-6">
      <PeopleGroup title="Verified" people={data.verified} empty="No verified members yet." />
      <PeopleGroup title="Waiting for review" people={data.pending} empty="Nobody is waiting." />
    </div>
  );
}

function PeopleGroup({ title, people, empty }: { title: string; people: ContactRow[]; empty: string }) {
  return (
    <section className="space-y-2">
      <p className="font-body text-sm font-semibold text-on-surface">
        {title} <span className="font-mono text-on-surface-variant">({people.length})</span>
      </p>
      {people.length === 0 ? (
        <p className="font-body text-sm text-on-surface-variant">{empty}</p>
      ) : (
        <ul className="space-y-2">
          {people.map((person) => (
            <Person key={person.userId} person={person} />
          ))}
        </ul>
      )}
    </section>
  );
}

function Person({ person, position }: { person: ContactRow; position?: string | null }) {
  return (
    <li className="flex items-start gap-3 rounded-md bg-surface-lowest p-3 shadow-e1">
      {person.photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={person.photoUrl} alt="" className="size-10 rounded-full object-cover" />
      ) : (
        <span className="flex size-10 items-center justify-center rounded-full bg-surface-low text-on-surface-variant">
          <UserRound className="size-5" aria-hidden />
        </span>
      )}
      <div className="min-w-0 space-y-0.5">
        <p className="font-body text-sm font-semibold text-on-surface">{person.name}</p>
        {position && <p className="font-body text-xs text-on-surface-variant">{position}</p>}
        {person.phone && (
          <p className="flex items-center gap-1 font-mono text-xs text-on-surface-variant">
            <Phone className="size-3.5" aria-hidden /> {person.phone}
          </p>
        )}
        {person.email && (
          <p className="flex items-center gap-1 break-all font-body text-xs text-on-surface-variant">
            <Mail className="size-3.5" aria-hidden /> {person.email}
          </p>
        )}
      </div>
    </li>
  );
}
