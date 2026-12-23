import { NextRequest, NextResponse } from "next/server";
import { getSessionCookie } from "better-auth/cookies";
import {
  DELETE_ACCOUNT_PATH,
  FORGOT_PASSWORD_PATH,
  PRIVACY_POLICY_PATH,
  RESET_PASSWORD_PATH,
} from "@klt-cyber/shared";

/*
  Cheap, non-authoritative routing gate. It answers one question — "does this
  request carry a session cookie at all?" — and does it without a network
  call, so no protected navigation pays a round trip here.

  It deliberately does NOT check roles.

  The web portal authorization invariant — a portal
  session is valid only when the user holds >=1 active `roleAssignments`
  record — is still enforced, but at the points that can actually enforce it:

    /areas-of-service/admin/*   app/(admin)/areas-of-service/admin/layout.tsx
                                (and its (system) group for System Admin pages)
    /areas-of-service    the page itself, right after its account fetch
    /departments/[id]    convex getDepartmentAccess

  Those first three already made the same Convex call this file used to make,
  so the role check here was a second, serial round trip that produced an
  answer the layout was about to fetch anyway. Removing it halves the
  pre-HTML round trips (two to one) on every protected navigation — which
  matters most on the connections this portal is actually used over.

  `getSessionCookie` is an unvalidated presence check by design: it reads the
  cookie without verifying the signature. That is fine here precisely because
  this is not the security boundary. A forged or expired cookie gets past this
  file and is rejected by the real gates above, which do verify — and by every
  Convex function behind them, which re-checks identity and authority per
  operation regardless of how the request was routed.

  Trade-off worth knowing: middleware ran on every navigation, whereas a
  layout does not re-run when navigating within the segment it already
  rendered. So a user whose last role is revoked mid-session keeps the portal
  shell until they cross segments, hard-navigate, or refresh. They lose access
  to data immediately — every gated Convex query throws for an authenticated
  caller without authority — but the chrome lingers. Accepted deliberately.
*/

export default async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const sessionCookie = getSessionCookie(request);

  // Public landing page: the front door, open to everyone (signed in or out).
  // Its CTA hands off to /sign-in, which does its own routing. (/sign-up no
  // longer exists — a web admin portal user signs in with the account they
  // already created on mobile — next.config.ts redirects it to /sign-in.)
  if (pathname === "/") {
    return NextResponse.next();
  }

  // Public: users may land here signed in (post role-check) or signed out
  // (direct navigation). The page itself adapts to both.
  if (pathname === "/unauthorized") {
    return NextResponse.next();
  }

  if (pathname === "/sign-in") {
    if (sessionCookie) {
      return NextResponse.redirect(new URL("/areas-of-service", request.url));
    }
    return NextResponse.next();
  }

  // Public: the password reset pages (spec 0007, AC-10). Unlike /sign-in these
  // do NOT bounce a request that carries a session cookie — somebody already
  // signed in on this browser may still be following a reset link for a
  // forgotten password, and redirecting them away would strip the token out of
  // the URL and strand them.
  if (
    pathname === FORGOT_PASSWORD_PATH ||
    pathname === RESET_PASSWORD_PATH
  ) {
    return NextResponse.next();
  }

  // Public: the account deletion pages (spec 0008, AC-14). This door exists
  // for people who have already removed the app, so by definition the caller
  // has no session and must not be bounced to /sign-in. `startsWith` covers
  // both the request page and `/delete-account/confirm` beneath it, which is
  // why the two paths are nested rather than siblings.
  //
  // Like the reset pages, a request carrying a session cookie is NOT
  // redirected away: somebody signed in on this browser may still be
  // following a deletion link, and redirecting would strip the token out of
  // the URL and strand them.
  if (pathname.startsWith(DELETE_ACCOUNT_PATH)) {
    return NextResponse.next();
  }

  // Public: the privacy policy (spec 0034, AC-1). Store reviewers and members
  // open it from the listings and the app, signed in or not, so a request
  // with or without a session cookie passes straight through.
  if (pathname === PRIVACY_POLICY_PATH) {
    return NextResponse.next();
  }

  if (!sessionCookie) {
    return NextResponse.redirect(new URL("/sign-in", request.url));
  }

  return NextResponse.next();
}

export const config = {
  // Run on everything except static assets, Next internals, the auth proxy,
  // and the public city lookup the phone calls once per session (spec 0019).
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/auth|api/where|.*\\..*).*)"],
};
