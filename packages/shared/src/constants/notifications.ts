import type { RoleType } from '../enums/roles';

/**
 * The notification catalogue codes from SRS §5 (spec 0013).
 *
 * Shared because three readers have to agree on the same strings: the Convex
 * mutations that stamp `notifications.kind`, the schema validator that accepts
 * it, and (from feature 28) the settings screen that maps a code to the mute
 * category it belongs to. A code typed by hand in any one of them would show up
 * as a notice that silently ignores the member's mute choice.
 *
 * The full N01 to N46 range is listed even though only some are sent today, so
 * a feature that adds a notice picks its code from here rather than inventing
 * one.
 */
export const NOTIFICATION_KINDS = [
  'N01', 'N02', 'N03', 'N04', 'N05', 'N06', 'N07', 'N08', 'N09', 'N10',
  'N11', 'N12', 'N13', 'N14', 'N15', 'N16', 'N17', 'N18', 'N19', 'N20',
  'N21', 'N22', 'N23', 'N24', 'N25', 'N26', 'N27', 'N28', 'N29', 'N30',
  'N31', 'N32', 'N33', 'N34', 'N35', 'N36', 'N37', 'N38', 'N39', 'N40',
  'N41', 'N42', 'N43', 'N44', 'N45', 'N46',
] as const;

export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

/**
 * Where a notification row shows (spec 0027): `push` to the phone, `inApp` in
 * the phone's notification centre, `bell` in the web portal's bell. Email and
 * SMS are sent by their own features and never become a `notifications` row.
 */
export const NOTIFICATION_CHANNELS = ['push', 'inApp', 'bell'] as const;

export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];

/**
 * The seven categories a user can mute in Settings (SRS §4.5, spec 0027). A
 * mute stops the push only; the item still appears in the in app centre.
 * Ordered as the SRS table lists them, which is the order Settings shows.
 */
export const MUTE_CATEGORIES = [
  'church_events',
  'announcements',
  'reminders',
  'radio_live',
  'group_messages',
  'mentorship',
  'prayer',
] as const;

export type MuteCategory = (typeof MUTE_CATEGORIES)[number];

/** The Settings switch copy for each mutable category (spec 0027, *Settings copy*). */
export const MUTE_CATEGORY_COPY: Record<MuteCategory, { title: string; body: string }> = {
  church_events: {
    title: 'New church events',
    body: 'When a church event is added, changed or cancelled.',
  },
  announcements: {
    title: 'Announcements',
    body: 'New announcements from the church, and messages to visitors.',
  },
  reminders: {
    title: 'Program, event and activity reminders',
    body: 'Reminders before services, events and your activities, and notice when a program is cancelled or restored.',
  },
  radio_live: {
    title: 'Radio: live now',
    body: 'A push when a program you follow goes live. Your followed programs stay saved while this is off.',
  },
  group_messages: {
    title: 'Department and clan messages and activities',
    body: 'Messages, activities and new leaders in your departments and clan.',
  },
  mentorship: {
    title: 'Mentorship reminders',
    body: 'A monthly nudge until your mentorship is confirmed.',
  },
  prayer: {
    title: 'Prayer request prayed for',
    body: 'When someone prays for a request you sent.',
  },
};

export type NotificationCatalogueEntry = {
  /** Empty for a code that is never a `notifications` row (email, SMS, dashboard). */
  channels: readonly NotificationChannel[];
  /** The mute category, or null when the code cannot be muted. */
  category: MuteCategory | null;
};

const PB = ['push', 'bell'] as const;
const PI = ['push', 'inApp'] as const;
const PIB = ['push', 'inApp', 'bell'] as const;
const P = ['push'] as const;
const NONE = [] as const;

/**
 * Every SRS §5 code with its channels and mute category (spec 0027, AC-19).
 * `dispatch` stamps `channels` onto each row from here, and filters push
 * recipients by `category`. A new notice picks its code and inherits both.
 */
export const NOTIFICATION_CATALOGUE: Record<NotificationKind, NotificationCatalogueEntry> = {
  N01: { channels: NONE, category: null },
  N02: { channels: NONE, category: null },
  N03: { channels: NONE, category: null },
  N04: { channels: PB, category: null },
  N05: { channels: PI, category: null },
  N06: { channels: PI, category: null },
  N07: { channels: PB, category: null },
  N08: { channels: PI, category: null },
  N09: { channels: PI, category: 'mentorship' },
  N10: { channels: PB, category: null },
  N11: { channels: PI, category: null },
  N12: { channels: PI, category: null },
  N13: { channels: PIB, category: null },
  N14: { channels: PI, category: 'group_messages' },
  N15: { channels: PI, category: null },
  N16: { channels: PI, category: 'church_events' },
  N17: { channels: PI, category: 'church_events' },
  N18: { channels: P, category: 'reminders' },
  N19: { channels: P, category: 'reminders' },
  N20: { channels: PI, category: 'reminders' },
  N21: { channels: PI, category: 'announcements' },
  N22: { channels: PIB, category: 'group_messages' },
  N23: { channels: P, category: 'reminders' },
  N24: { channels: PI, category: 'group_messages' },
  N25: { channels: PB, category: null },
  N26: { channels: PB, category: null },
  N27: { channels: PI, category: 'group_messages' },
  N28: { channels: PI, category: 'group_messages' },
  N29: { channels: PB, category: null },
  N30: { channels: PI, category: null },
  N31: { channels: P, category: null },
  N32: { channels: PB, category: null },
  N33: { channels: P, category: 'radio_live' },
  N34: { channels: PB, category: null },
  N35: { channels: PI, category: 'prayer' },
  N36: { channels: PB, category: null },
  // The member's notice. The elder's copy passes a `channels` override that
  // adds the bell (SRS §5: "elder also B").
  N37: { channels: PI, category: null },
  N38: { channels: PB, category: null },
  N39: { channels: NONE, category: null },
  N40: { channels: NONE, category: null },
  N41: { channels: PI, category: 'announcements' },
  N42: { channels: PB, category: null },
  N43: { channels: PB, category: null },
  N44: { channels: PB, category: null },
  N45: { channels: NONE, category: null },
  N46: { channels: PI, category: 'reminders' },
};

/** What a row with no `channels` field means: what the phone showed before spec 0027. */
export const LEGACY_NOTIFICATION_CHANNELS: readonly NotificationChannel[] = PI;

/**
 * How each administrative role is named and explained to the people it
 * concerns (spec 0013): in the appointment, new leader and role ended notices,
 * and on the mobile role screen a tap on one of them opens.
 *
 * The labels are the SRS's own words (§1.3, §2.2), not the stored role type, so
 * `department_admin` reads as "delegate" everywhere a member sees it.
 */
export const ROLE_COPY: Record<RoleType, { label: string; description: string }> = {
  system_admin: {
    label: 'System Admin',
    description:
      'You look after the platform itself and can open every part of the web portal.',
  },
  clan_elder: {
    label: 'clan elder',
    description:
      'You lead your clan: you see its members, message them and plan its activities from the web portal.',
  },
  hod: {
    label: 'HOD',
    description:
      'You head your department: you confirm who serves on its roster, appoint delegates, message the roster and plan its activities from the web portal.',
  },
  department_admin: {
    label: 'delegate',
    description:
      'You help your HOD run the department: you message the roster and plan its activities from the web portal.',
  },
};

/** The deep link types that open the mobile "waiting on the web portal" screen. */
export const PORTAL_WORK_TYPES = [
  'profile_review',
  'department_claim',
  'hod_notice',
  // Spec 0015. N43's notice: the Library is running low on something, and
  // recording what came in is done on the portal's Stock page.
  'library_low_stock',
  // Spec 0019. N34's hourly count of new prayer requests and testimonies,
  // read in the Radio inbox on the portal.
  'radio_inbox',
  // Spec 0024. N36's notice: a visitor's follow up was given to you, and the
  // calling and logging happen on the portal's Follow ups page.
  'hospitality_follow_up',
  // Spec 0033. N38's notice: Hospitality's SMS credit is low, and the credit
  // is read (and the next send planned) on the portal's SMS page.
  'hospitality_sms_credit',
  // Spec 0028. N42's alert: a giving detail changed. The full, unmasked change
  // is read on the portal's /giving-changes page.
  'giving_change',
  // Spec 0030. N07's notice: a member says they completed mentorship, and
  // Administration confirms it on the portal's Mentorship page.
  'mentorship_request',
  // Spec 0031. N29 (a clan's Super T gates are still empty) and N32 (a gate
  // was marked not observed) go to the clan's elder, whose Super T page is on
  // the portal.
  'super_t_elder',
] as const;

export type PortalWorkType = (typeof PORTAL_WORK_TYPES)[number];

/**
 * What the mobile portal work screen says is waiting, keyed by the deep link
 * type of the notice that opened it (spec 0013, AC-16). The work itself is done
 * on the web portal; this copy only says what it is and where to go.
 */
export const PORTAL_WORK_COPY: Record<PortalWorkType, { title: string; body: string }> = {
  profile_review: {
    title: 'A profile is waiting for review',
    body: 'Someone has submitted their member profile. Review it on the web portal to verify it or send it back.',
  },
  department_claim: {
    title: 'Someone asked to serve in your department',
    body: 'A member wants to join your roster. Confirm or decline the request on the web portal.',
  },
  hod_notice: {
    title: 'You have a notice from another HOD',
    body: 'Read the full notice on the web portal.',
  },
  library_low_stock: {
    title: 'Something in the Library is running low',
    body: 'Open the Library’s Stock page on the web portal to see what it is and record what comes in.',
  },
  radio_inbox: {
    title: 'New prayer requests and testimonies',
    body: 'They came in during a broadcast. Read them in the Radio inbox on the web portal.',
  },
  hospitality_follow_up: {
    title: 'A visitor follow up is yours',
    body: 'A teammate gave you a visitor to follow up. Open Follow ups on the web portal to call, message and record how it went.',
  },
  mentorship_request: {
    title: 'A mentorship completion is waiting',
    body: 'A member says they have completed mentorship. Confirm it, or say it is not confirmed yet, on the Mentorship page of the web portal.',
  },
  hospitality_sms_credit: {
    title: 'SMS credit is running low',
    body: 'Hospitality’s SMS credit is below the level the HOD set. Open SMS on the web portal to see what is left before the next send.',
  },
  giving_change: {
    title: 'Giving details changed',
    body: 'Someone changed how members give: a payment detail, a method switched on or off, or the bank reference format. Open the alert in the web portal bell to see exactly what changed and who did it.',
  },
  super_t_elder: {
    title: 'Your clan\'s Super T needs you',
    body: "Your clan's Super T gates are given out, and their record kept, on the clan portal's Super T page. Open the web portal to see who is praying when.",
  },
};
