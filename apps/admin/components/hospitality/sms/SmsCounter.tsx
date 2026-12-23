"use client";

import { countSmsParts, fillSmsFor, SMS_MAX_PARTS, SMS_SAMPLE_VALUES } from "@klt-cyber/shared";

/**
 * Characters and SMS parts for a wording, with the sample values filled in
 * (spec 0033, AC-12, AC-14). It says when the text is Unicode, because one
 * curly quote or emoji more than doubles the parts.
 */
export function SmsCounter({ body, id }: { body: string; id?: string }) {
  const filled = fillSmsFor(
    body,
    { firstName: SMS_SAMPLE_VALUES.firstName, visitDate: SMS_SAMPLE_VALUES.visitDate },
    { nextService: SMS_SAMPLE_VALUES.nextService, appLink: SMS_SAMPLE_VALUES.appLink },
  );
  const count = countSmsParts(filled.text);
  const over = count.parts > SMS_MAX_PARTS;
  return (
    <p id={id} className={`font-body text-xs ${over ? "text-error" : "text-on-surface-variant"}`} aria-live="polite">
      About <span className="font-mono">{count.characters}</span> characters,{" "}
      <span className="font-mono">{count.parts}</span> SMS {count.parts === 1 ? "part" : "parts"} with
      sample names filled in.
      {count.unicode && " It has a character outside the plain SMS set, so each part holds fewer characters."}
      {over && ` The most a message can be is ${SMS_MAX_PARTS} parts.`}
    </p>
  );
}
