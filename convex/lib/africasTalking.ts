import {
  AT_DEFAULT_API_BASE,
  parseAtBalance,
  parseAtSendResponse,
  type AtBalance,
  type AtSendResult,
} from "@klt-cyber/shared";

// Africa's Talking, the church's SMS provider (spec 0033). Two plain HTTP
// calls, so no SDK: `POST /version1/messaging` sends one message, and
// `GET /version1/user` reads the credit. Everything here reads the Convex
// settings at call time, so a deployment without them does nothing at all.
//
// The API key is read only inside actions (the two functions below are only
// called from actions); queries and mutations only ask whether the account
// is set up.

/** Whether the church's account settings are present (spec 0033, AC-16). */
export function smsConfigured(): boolean {
  return Boolean(process.env.AT_USERNAME?.trim() && process.env.AT_API_KEY?.trim());
}

/** The app link `{appLink}` fills in, or undefined when not set (AC-8). */
export function appDownloadUrl(): string | undefined {
  const url = process.env.APP_DOWNLOAD_URL?.trim();
  return url ? url : undefined;
}

/** The token Africa's Talking's delivery reports must carry (AC-10). */
export function deliveryReportToken(): string | undefined {
  const token = process.env.AT_DELIVERY_TOKEN?.trim();
  return token ? token : undefined;
}

function apiBase(): string {
  const base = process.env.AT_API_BASE?.trim() || AT_DEFAULT_API_BASE;
  return base.replace(/\/+$/, "");
}

function credentials(): { username: string; apiKey: string } {
  const username = process.env.AT_USERNAME?.trim();
  const apiKey = process.env.AT_API_KEY?.trim();
  if (!username || !apiKey) throw new Error("Africa's Talking is not set up");
  return { username, apiKey };
}

/**
 * Send one message to one phone (AC-9). Any failure to reach Africa's
 * Talking, or an answer it cannot read, comes back as not accepted with a
 * plain reason rather than a throw, so one bad message never stops a batch.
 */
export async function sendOneSms(phone: string, message: string): Promise<AtSendResult> {
  const { username, apiKey } = credentials();
  const form = new URLSearchParams({ username, to: phone, message });
  const senderId = process.env.AT_SENDER_ID?.trim();
  if (senderId) form.set("from", senderId);
  try {
    const response = await fetch(`${apiBase()}/version1/messaging`, {
      method: "POST",
      headers: {
        apiKey,
        Accept: "application/json",
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: form.toString(),
    });
    const text = await response.text();
    let body: unknown = null;
    try {
      body = JSON.parse(text);
    } catch {
      // Africa's Talking answers some refusals (a bad key, a bad sender) in
      // plain text; keep a short piece of it as the reason.
      return {
        accepted: false,
        status: `HTTP ${response.status}`,
        reason: `Africa’s Talking said: ${text.trim().slice(0, 120) || `HTTP ${response.status}`}`,
      };
    }
    return parseAtSendResponse(body);
  } catch {
    return {
      accepted: false,
      status: "RequestFailed",
      reason: "Africa’s Talking could not be reached",
    };
  }
}

/** Read the credit (AC-15). Throws with a plain message when it cannot. */
export async function fetchSmsBalance(): Promise<AtBalance> {
  const { username, apiKey } = credentials();
  const response = await fetch(
    `${apiBase()}/version1/user?username=${encodeURIComponent(username)}`,
    { headers: { apiKey, Accept: "application/json" } }
  );
  if (!response.ok) {
    throw new Error(`Africa’s Talking answered ${response.status} when asked for the credit`);
  }
  const parsed = parseAtBalance(await response.json().catch(() => null));
  if (!parsed) throw new Error("Africa’s Talking’s credit answer could not be read");
  return parsed;
}
