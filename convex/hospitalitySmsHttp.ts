import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { deliveryReportToken } from "./lib/africasTalking";
import { reportFromFields } from "./hospitalitySms";

// Africa's Talking's delivery reports (spec 0033, AC-10).
//
// Africa's Talking does not sign its reports, so the callback address carries
// a long random token (AT_DELIVERY_TOKEN) that only Africa's Talking is given.
// A request without it gets 403 and changes nothing. Even a forged report
// could only move the status of a message the church sent, never send one.

/** Constant time string comparison, so the token cannot be guessed by timing. */
function sameToken(given: string, expected: string): boolean {
  if (given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < given.length; i++) diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

/** The posted fields, from a form (what Africa's Talking sends) or JSON. */
async function readFields(request: Request): Promise<Record<string, unknown>> {
  const type = request.headers.get("Content-Type") ?? "";
  const text = await request.text();
  if (type.includes("application/json")) {
    try {
      const parsed: unknown = JSON.parse(text);
      return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  return Object.fromEntries(new URLSearchParams(text));
}

export const smsDeliveryReport = httpAction(async (ctx, request) => {
  const expected = deliveryReportToken();
  const given = new URL(request.url).searchParams.get("token") ?? "";
  if (!expected || !sameToken(given, expected)) {
    return new Response("Forbidden", { status: 403 });
  }
  const report = reportFromFields(await readFields(request));
  if (report) {
    await ctx.runMutation(internal.hospitalitySms.applyDeliveryReport, report);
  }
  // Always 200 to a genuine caller, so Africa's Talking does not retry a
  // report for a message this deployment does not know.
  return new Response("OK", { status: 200 });
});
