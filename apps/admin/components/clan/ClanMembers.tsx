"use client";

import { useState } from "react";
import type { FunctionReturnType } from "convex/server";
import { useAuthQuery } from "@/lib/useAuthQuery";
import { api, type Id } from "@/lib/api";
import { Heading } from "@/components/ui/Heading";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { Avatar } from "@/components/shadcn/avatar";
import { Badge } from "@/components/shadcn/badge";
import { Skeleton } from "@/components/shadcn/skeleton";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/shadcn/sheet";
import { Reveal } from "@/components/motion/Reveal";
import { churchDateLabel } from "@/lib/churchTime";

/**
 * Everyone whose profile names the clan (spec 0031, AC-4, AC-5): verified
 * members first, then those waiting for verification or sent back. Opening a
 * row shows the profile the server allows, which never carries next of kin or
 * address.
 */

type Member = NonNullable<
  FunctionReturnType<typeof api.clanPortal.listMembers>
>[number];

const STATUS_LABEL: Record<Member["status"], string> = {
  verified: "Verified",
  pending_verification: "Waiting for verification",
  sent_back: "Sent back",
};

const STATUS_BADGE: Record<Member["status"], "verified" | "pending" | "rejected"> = {
  verified: "verified",
  pending_verification: "pending",
  sent_back: "rejected",
};

export function ClanMembers({
  clanId,
  clanName,
}: {
  clanId: Id<"clans">;
  clanName: string;
}) {
  const members = useAuthQuery(api.clanPortal.listMembers, { clanId });
  const [open, setOpen] = useState<Member | null>(null);

  if (members === null) return <ErrorState />;

  const verified = members?.filter((m) => m.status === "verified").length ?? 0;

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <Heading as="h1" size="xl">
          Members
        </Heading>
        <p className="font-body text-sm text-on-surface-variant">
          {members === undefined
            ? `Everyone in Clan ${clanName}.`
            : `${members.length} ${members.length === 1 ? "person" : "people"} in Clan ${clanName}, ${verified} verified.`}
        </p>
      </header>

      {members === undefined ? (
        <div className="space-y-3" aria-busy="true">
          <Skeleton className="h-16 w-full rounded-md" />
          <Skeleton className="h-16 w-full rounded-md" />
          <Skeleton className="h-16 w-full rounded-md" />
        </div>
      ) : members.length === 0 ? (
        <EmptyState
          title="Nobody in this clan yet"
          message="People appear here once Administration places them in the clan."
        />
      ) : (
        <Reveal as="ul" className="divide-y divide-border overflow-hidden rounded-md border border-border bg-surface-lowest shadow-e1">
          {members.map((member) => (
            <li key={member.userId}>
              <button
                type="button"
                onClick={() => setOpen(member)}
                className="flex w-full items-center gap-3 p-4 text-left transition-colors hover:bg-surface-low"
              >
                <Avatar name={member.name} src={member.photoUrl} size="md" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-body text-sm font-semibold text-on-surface">
                    {member.name}
                  </span>
                  <span className="block truncate font-mono text-xs text-on-surface-variant">
                    {member.phone ?? "No phone number"}
                  </span>
                </span>
                <Badge variant={STATUS_BADGE[member.status]}>
                  {STATUS_LABEL[member.status]}
                </Badge>
              </button>
            </li>
          ))}
        </Reveal>
      )}

      {open && (
        <MemberSheet clanId={clanId} member={open} onClose={() => setOpen(null)} />
      )}
    </div>
  );
}

function MemberSheet({
  clanId,
  member,
  onClose,
}: {
  clanId: Id<"clans">;
  member: Member;
  onClose: () => void;
}) {
  const detail = useAuthQuery(api.clanPortal.getMemberProfile, {
    clanId,
    userId: member.userId,
  });

  return (
    <Sheet open onOpenChange={(next) => !next && onClose()}>
      <SheetContent className="subtle-scrollbar w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{member.name}</SheetTitle>
          <SheetDescription>{STATUS_LABEL[member.status]}</SheetDescription>
        </SheetHeader>

        {detail === undefined ? (
          <div className="space-y-3 px-4" aria-busy="true">
            <Skeleton className="h-20 w-20 rounded-full" />
            <Skeleton className="h-6 w-full rounded-md" />
            <Skeleton className="h-6 w-full rounded-md" />
          </div>
        ) : detail === null ? (
          <p className="px-4 font-body text-sm text-on-surface-variant">
            This person is no longer in the clan.
          </p>
        ) : (
          <div className="space-y-6 px-4 pb-6">
            <div className="flex items-center gap-4">
              <Avatar name={detail.name} src={detail.photoUrl} size="lg" />
              <div className="min-w-0">
                <p className="truncate font-body text-base font-semibold text-on-surface">
                  {[detail.firstName, detail.middleName, detail.lastName]
                    .filter(Boolean)
                    .join(" ")}
                </p>
                {detail.shortBio && (
                  <p className="mt-1 font-body text-sm text-on-surface-variant">
                    {detail.shortBio}
                  </p>
                )}
              </div>
            </div>

            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2.5 font-body text-sm">
              <Row label="Phone" value={detail.phone} mono />
              <Row label="Email" value={detail.email} />
              <Row label="Sex" value={capitalise(detail.sex)} />
              <Row label="Birthday" value={birthdayLabel(detail.dateOfBirth)} mono />
              <Row label="Marital status" value={capitalise(detail.maritalStatus)} />
              <Row label="Spouse" value={detail.spouseName} />
              <Row
                label="Joined"
                value={detail.joinDate !== null ? churchDateLabel(detail.joinDate) : null}
                mono
              />
              <Row label="Occupation" value={detail.occupation} />
              <Row label="Industry" value={detail.industry} />
              <Row label="Employer" value={detail.employer} />
              <Row
                label="Skills"
                value={detail.skills.length > 0 ? detail.skills.join(", ") : null}
              />
              <Row label="Mentorship" value={capitalise(detail.mentorshipStatus)} />
            </dl>

            {detail.children.length > 0 && (
              <section className="space-y-2">
                <h3 className="font-body text-xs font-semibold uppercase tracking-[0.12em] text-on-surface-variant">
                  Children
                </h3>
                <ul className="space-y-1 font-body text-sm text-on-surface">
                  {detail.children.map((child, index) => (
                    <li key={`${child.name}-${index}`}>
                      {child.name}
                      {child.dateOfBirth && (
                        <span className="ml-2 font-mono text-xs text-on-surface-variant">
                          {churchDateLabel(child.dateOfBirth)}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <p className="font-body text-xs text-outline">
              Next of kin and home address stay with Administration.
            </p>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

function Row({
  label,
  value,
  mono,
}: {
  label: string;
  value: string | null | undefined;
  mono?: boolean;
}) {
  return (
    <>
      <dt className="text-on-surface-variant">{label}</dt>
      <dd className={mono ? "font-mono text-on-surface" : "text-on-surface"}>
        {value || <span className="text-outline">Not given</span>}
      </dd>
    </>
  );
}

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

/** Day and month always; the year only when the member chose to share it. */
function birthdayLabel(
  dob: { day: number; month: number; year?: number } | null,
): string | null {
  if (!dob) return null;
  const base = `${dob.day} ${MONTHS[dob.month - 1] ?? ""}`.trim();
  return dob.year ? `${base} ${dob.year}` : base;
}

function capitalise(value: string | null | undefined): string | null {
  if (!value) return null;
  const words = value.replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}
