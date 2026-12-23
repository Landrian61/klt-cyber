import { redirect } from "next/navigation";

/** Members is the clan portal's landing page (spec 0031, AC-3). */
export default async function ClanPortalIndex({
  params,
}: {
  params: Promise<{ clanId: string }>;
}) {
  const { clanId } = await params;
  redirect(`/elder/${clanId}/members`);
}
