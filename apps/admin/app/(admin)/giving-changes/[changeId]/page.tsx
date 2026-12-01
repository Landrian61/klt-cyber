import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { fetchAuthQuery } from "@/lib/auth-server";
import { api } from "@/lib/api";
import { Heading } from "@/components/ui/Heading";
import { ChangeCard } from "@/components/giving/GivingHistoryPage";

/**
 * One giving change, read only and unmasked (spec 0028, AC-28): where the N42
 * bell item opens. The Finance HOD, Finance delegates, the active Pastoral HOD
 * and System Admins can open it; `giving.getChange` returns null for anyone
 * else, and that is a not found page here.
 *
 * It sits outside any department shell on purpose: the Pastoral HOD has no
 * Finance shell to open it in.
 */
export default async function GivingChangePage({
  params,
}: {
  params: Promise<{ changeId: string }>;
}) {
  const { changeId } = await params;
  let change;
  try {
    change = await fetchAuthQuery(api.giving.getChange, { changeId });
  } catch {
    change = null;
  }
  if (!change) notFound();

  return (
    <main className="min-h-dvh bg-parchment px-6 py-8 md:px-10">
      <div className="mx-auto max-w-3xl space-y-6">
        <Link
          href="/areas-of-service"
          className="inline-flex items-center gap-2 rounded-full bg-surface-low px-4 py-2 font-body text-sm font-medium text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface"
        >
          <ArrowLeft className="size-4" aria-hidden />
          Areas of Service
        </Link>
        <header>
          <Heading as="h1" size="xl">
            Giving change
          </Heading>
          <p className="font-body text-sm text-on-surface-variant">
            Exactly what changed in how members give, and who changed it. This record can&apos;t be
            edited or removed.
          </p>
        </header>
        <ChangeCard change={change} />
      </div>
    </main>
  );
}
