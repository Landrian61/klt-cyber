"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { BookOpen, Inbox, Radio, UserX, Users } from "lucide-react";
import { nextMonthThemeWarning } from "@klt-cyber/shared";

import { api } from "@/lib/api";
import { useAuthQuery } from "@/lib/useAuthQuery";
import { CardSkeleton } from "@/components/ui/Skeletons";

/**
 * Pastoral's five dashboard cards (spec 0029, AC-20), shown above the shared
 * roster section through the dashboard's `extra` slot, as Finance's giving
 * card is. Each card says plainly when it has nothing to report rather than
 * showing zeros.
 */
export function PastoralAtAGlance({ basePath }: { basePath: string }) {
  const data = useAuthQuery(api.pastoral.getPastoralDashboard, {});
  if (data === undefined) return <CardSkeleton />;
  if (data === null) return null;

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card
        icon={<Inbox className="size-5" aria-hidden />}
        title="Radio inbox, last 7 days"
        link={{ href: `${basePath}/radio-inbox`, label: "Open the inbox" }}
      >
        {data.inbox ? (
          <p className="font-body text-sm text-on-surface">
            <Num>{data.inbox.prayerRequests}</Num> prayer{" "}
            {data.inbox.prayerRequests === 1 ? "request" : "requests"} and{" "}
            <Num>{data.inbox.testimonies}</Num>{" "}
            {data.inbox.testimonies === 1 ? "testimony" : "testimonies"}.
            {data.inbox.awaitingPrayer > 0 && (
              <>
                {" "}
                <Num>{data.inbox.awaitingPrayer}</Num> still to pray for.
              </>
            )}
          </p>
        ) : (
          <Empty>Nothing came in this week.</Empty>
        )}
      </Card>

      <Card
        icon={<BookOpen className="size-5" aria-hidden />}
        title="Themes on Home"
        link={{ href: `${basePath}/home-content`, label: "Home content" }}
      >
        {data.themes.nextMonthMissing && (
          <p role="status" className="font-body text-sm font-semibold text-error">
            {nextMonthThemeWarning(data.themes.nextMonthMissing)}
          </p>
        )}
        <ThemeLine label="This year" theme={data.themes.annual} />
        <ThemeLine label="This month" theme={data.themes.monthly} />
      </Card>

      <Card icon={<UserX className="size-5" aria-hidden />} title="Without a leader">
        {data.leaderless ? (
          <div className="space-y-2 font-body text-sm text-on-surface">
            {data.leaderless.departments.length > 0 && (
              <p>
                <Num>{data.leaderless.departments.length}</Num>{" "}
                {data.leaderless.departments.length === 1 ? "department has" : "departments have"} no
                HOD: {data.leaderless.departments.join(", ")}.
              </p>
            )}
            {data.leaderless.clans.length > 0 && (
              <p>
                <Num>{data.leaderless.clans.length}</Num>{" "}
                {data.leaderless.clans.length === 1 ? "clan has" : "clans have"} no elder:{" "}
                {data.leaderless.clans.join(", ")}.
              </p>
            )}
          </div>
        ) : (
          <Empty>Every open department has an HOD and every clan an elder.</Empty>
        )}
      </Card>

      <Card
        icon={<Users className="size-5" aria-hidden />}
        title="Membership"
        link={{ href: `${basePath}/church-overview`, label: "Church overview" }}
      >
        {data.membership ? (
          <p className="font-body text-sm text-on-surface">
            <Num>{data.membership.verified}</Num> verified, <Num>{data.membership.pending}</Num>{" "}
            waiting for review, <Num>{data.membership.sentBack}</Num> sent back.
          </p>
        ) : (
          <Empty>No member profiles yet.</Empty>
        )}
      </Card>

      <Card icon={<Radio className="size-5" aria-hidden />} title="Listening, last 7 days">
        {data.listening ? (
          <p className="font-body text-sm text-on-surface">
            <Num>{data.listening.uniqueListeners}</Num>{" "}
            {data.listening.uniqueListeners === 1 ? "listener" : "listeners"},{" "}
            <Num>{data.listening.hours}</Num> hours in all.
          </p>
        ) : (
          <Empty>No one listened in the app this week.</Empty>
        )}
      </Card>
    </div>
  );
}

function Card({
  icon,
  title,
  link,
  children,
}: {
  icon: ReactNode;
  title: string;
  link?: { href: string; label: string };
  children: ReactNode;
}) {
  return (
    <section className="space-y-3 rounded-xl bg-surface-lowest p-6 shadow-e1">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex size-9 items-center justify-center rounded-full bg-primary-light text-primary">
            {icon}
          </span>
          <h2 className="font-display text-lg font-bold text-on-surface">{title}</h2>
        </div>
        {link && (
          <Link
            href={link.href}
            className="font-body text-sm font-semibold text-primary underline-offset-4 hover:underline"
          >
            {link.label}
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

function ThemeLine({
  label,
  theme,
}: {
  label: string;
  theme: { title: string; scriptureReference: string } | null;
}) {
  return (
    <p className="font-body text-sm text-on-surface">
      <span className="text-on-surface-variant">{label}: </span>
      {theme ? `${theme.title} (${theme.scriptureReference})` : "None set"}
    </p>
  );
}

function Num({ children }: { children: ReactNode }) {
  return <span className="font-mono font-semibold">{children}</span>;
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="font-body text-sm text-on-surface-variant">{children}</p>;
}
