import type { Href } from 'expo-router';

/**
 * The in-app route for a notification's `deepLink`, or `null` for a type
 * with no drill-down screen (yet) — tapping those just marks it read (or,
 * for an OS-tap, just opens the app to Home).
 *
 * Single source of truth for both the in-app notification list
 * (apps/mobile/app/notifications.tsx) and the OS-notification-tap listener
 * (apps/mobile/app/_layout.tsx) — every `dispatch` call site's `deepLink.type`
 * string (convex/notifications.ts) must have a case here or it silently falls
 * through to Home. Currently: "announcement", "event", "program", "profile"
 * are routed.
 *
 * Spec 0010 adds "activity" (a department's or clan's dated activity, which
 * shares one detail screen with a church event) and "groupMessage" (a message
 * sent to a group, which has no detail screen of its own and so lands on the
 * Updates tab, where My groups holds it).
 *
 * Spec 0013 adds "role_assignment" (the appointee's own notice) and
 * "new_leader" (the group's notice), which share the role screen. The
 * notification id rides along because the member view is authorized by it:
 * the server only shows a new leader notice to someone that notice was sent
 * to. Pass it whenever you have it. It also adds "profile_review",
 * "department_claim" and "hod_notice", which open /portal-work: the work they
 * announce is done on the web portal, so the screen says what is waiting and
 * links there rather than leaving the tap on Home.
 */
export function resolveDeepLinkHref(
  deepLink: { type: string; id: string },
  notificationId?: string
): Href | null {
  switch (deepLink.type) {
    case 'announcement':
      return `/announcement-detail?id=${deepLink.id}` as Href;
    case 'event':
      // One screen serves both kinds, so the type decides which query it
      // calls. The older `/event-detail?id=` route still redirects here, for
      // notifications sent before that change.
      return `/item-detail?kind=event&id=${deepLink.id}` as Href;
    case 'activity':
      return `/item-detail?kind=activity&id=${deepLink.id}` as Href;
    case 'groupMessage':
      // No per-message screen exists: a message is read in place, under its
      // group's heading on the Updates tab. The id is carried for
      // completeness and unused, the same way 'profile' carries one.
      return '/(tabs)/updates' as Href;
    case 'super_t_gate':
      // Spec 0031's N30 and N31: your Super T gate. Home shows it on a card.
      return '/(tabs)' as Href;
    case 'radio_broadcast':
    // Spec 0029's N35: someone prayed for the sender's prayer request. The
    // Radio tab is where it was sent from; the item id is carried and unused.
    case 'radio_prayed_for':
      // Spec 0019's N33, a followed program going live: the Radio tab, where
      // the player is. The broadcast id is carried and unused.
      return '/(tabs)/radio' as Href;
    case 'program':
      return `/program-detail?id=${deepLink.id}` as Href;
    case 'role_assignment':
    case 'new_leader':
      return (
        notificationId
          ? `/role-notice?id=${deepLink.id}&n=${notificationId}`
          : `/role-notice?id=${deepLink.id}`
      ) as Href;
    case 'profile_review':
    case 'department_claim':
    case 'hod_notice':
    // Spec 0015's N43. Restocking is portal work like the three above: the
    // notice says what is low, the Stock page is where the movement is
    // recorded.
    case 'library_low_stock':
    // Spec 0019's N34, the hourly inbox count: read on the portal.
    case 'radio_inbox':
    // Spec 0024's N36, a visitor follow up assigned to you: the calling and
    // logging happen on the portal's Follow ups page.
    case 'hospitality_follow_up':
    // Spec 0033's N38, Hospitality's SMS credit is low: read on the portal's
    // SMS page.
    case 'hospitality_sms_credit':
    // Spec 0028's N42, a giving detail changed: the full change is read on
    // the portal's /giving-changes page.
    case 'giving_change':
    // Spec 0030's N07: a mentorship completion waits on the portal's
    // Mentorship page.
    case 'mentorship_request':
    // Spec 0031's N29 and N32, to a clan elder: the clan's Super T page on
    // the portal.
    case 'super_t_elder':
      // Work done on the web portal. The screen explains what is waiting and
      // links there; the id is not needed to say that.
      return `/portal-work?type=${deepLink.type}` as Href;
    case 'profile':
      // Always the caller's own profile — the screen takes no id param, so
      // `deepLink.id` (the affected user's id, for role-appointment/
      // verification notifications) is carried for completeness but unused.
      return '/profile' as Href;
    default:
      // No mobile screen owns this type yet. Home is a safe, always-valid
      // landing spot rather than doing nothing on tap.
      return null;
  }
}
