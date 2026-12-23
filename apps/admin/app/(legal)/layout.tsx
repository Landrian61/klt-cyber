import type { ReactNode } from "react";
import { BackButton } from "@/components/brand/BackButton";
import { Wordmark } from "@/components/brand/Wordmark";

/**
 * Public reading layout for long legal pages (spec 0034). The privacy policy is
 * far longer than a sign in form, so it gets a wide parchment column instead of
 * the narrow `(auth)` card. Outside every authenticated layout; the middleware
 * lets each page here through without a session.
 */
export default function LegalLayout({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-dvh w-full bg-parchment px-5 py-8 sm:px-8 sm:py-12">
      <div className="mx-auto w-full max-w-2xl">
        <div className="mb-8 flex items-center justify-between gap-4">
          <BackButton tone="ink" />
          <Wordmark tone="ink" size={36} />
        </div>
        {children}
      </div>
    </main>
  );
}
