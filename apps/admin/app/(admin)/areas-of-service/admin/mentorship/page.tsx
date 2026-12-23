import { Suspense } from "react";
import { ListPageSkeleton } from "@/components/ui/Skeletons";
import { MentorshipClient } from "./MentorshipClient";

/** Administration's Mentorship page (spec 0030, AC-6 to AC-10). */
export default function MentorshipPage() {
  return (
    <Suspense fallback={<ListPageSkeleton columns={4} rows={4} actions={0} />}>
      <MentorshipClient />
    </Suspense>
  );
}
