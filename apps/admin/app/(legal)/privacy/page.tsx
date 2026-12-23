import type { Metadata } from "next";
import Link from "next/link";
import {
  DELETE_ACCOUNT_PATH,
  PRIVACY_POLICY,
  formatPolicyDate,
  type PrivacySection,
} from "@klt-cyber/shared";
import { Card } from "@/components/shadcn/card";

/**
 * The public privacy policy (spec 0034, AC-1 to AC-9).
 *
 * Every word comes from `PRIVACY_POLICY` in `@klt-cyber/shared`, so the page,
 * the app's Privacy policy row and the store answers describe the same thing.
 * This is the address the Apple and Google listings give, so it must stand on
 * its own for a reader with no account. Unlike `/delete-account` it may be
 * indexed: a privacy policy is meant to be found.
 */
export const metadata: Metadata = {
  title: "Privacy policy · KLT Cyber Church",
  description:
    "What the KLT Cyber Church app keeps about you, who can see it, and how to remove it.",
};

const linkClass =
  "font-semibold text-primary underline-offset-4 hover:underline";

function SectionBody({ section }: { section: PrivacySection }) {
  return (
    <>
      {section.paragraphs.map((text) => (
        <p
          key={text}
          className="mt-2 font-body text-sm leading-relaxed text-on-surface-variant"
        >
          {text}
        </p>
      ))}
      {section.bullets && section.bullets.length > 0 ? (
        <ul className="mt-2 space-y-1.5">
          {section.bullets.map((item) => (
            <li
              key={item}
              className="flex gap-2.5 font-body text-sm leading-relaxed text-on-surface-variant"
            >
              <span
                aria-hidden="true"
                className="mt-[0.5rem] size-1.5 shrink-0 rounded-full bg-primary"
              />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {section.after?.map((text) => (
        <p
          key={text}
          className="mt-2 font-body text-sm leading-relaxed text-on-surface-variant"
        >
          {text}
        </p>
      ))}
      {section.id === "choices" ? (
        // AC-8: the web route out, for people who no longer have the app.
        <p className="mt-2 font-body text-sm leading-relaxed text-on-surface-variant">
          Without the app:{" "}
          <Link href={DELETE_ACCOUNT_PATH} className={linkClass}>
            delete your account on the web
          </Link>
          .
        </p>
      ) : null}
    </>
  );
}

export default function PrivacyPolicyPage() {
  return (
    <Card className="p-6 sm:p-8">
      <h1 className="font-display text-2xl font-bold tracking-tight text-on-surface">
        Privacy policy
      </h1>
      <p className="mt-1.5 font-body text-sm text-muted-foreground">
        Last updated {formatPolicyDate(PRIVACY_POLICY.updated)}
      </p>

      {PRIVACY_POLICY.sections.map((section) => (
        <section key={section.id} id={section.id} className="mt-6">
          <h2 className="font-body text-base font-semibold text-on-surface">
            {section.heading}
          </h2>
          <SectionBody section={section} />
        </section>
      ))}
    </Card>
  );
}
