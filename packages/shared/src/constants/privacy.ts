/**
 * The privacy policy (SRS F5-10, spec 0034).
 *
 * Every word the public `/privacy` page shows lives here, so the page, the app
 * row that opens it and the store answers in `docs/store/privacy-answers.md`
 * all describe the same thing. The policy is a list of facts about the code:
 * a change that stores a new kind of personal data, adds an outside service or
 * changes who can see something must update this file and
 * `docs/store/privacy-answers.md` in the same pull request.
 */
import { ACCOUNT_DELETION_KEPT, ACCOUNT_DELETION_REMOVED } from './accountDeletion';
import { CHURCH_NAME } from './hospitality';

/** The portal path of the policy. Shared by the route, the middleware allowlist and the app. */
export const PRIVACY_POLICY_PATH = '/privacy';

/**
 * Who people write to about their data (AC-9). The church's reply address from
 * SRS §2 (Resend). When empty, the Contact section points to Help & Support.
 */
export const PRIVACY_CONTACT: { email: string } = {
  email: 'kingdomlifeug@gmail.com',
};

export type PrivacySectionId =
  | 'who'
  | 'collect'
  | 'never'
  | 'use'
  | 'see'
  | 'services'
  | 'keep'
  | 'choices'
  | 'contact';

export interface PrivacySection {
  id: PrivacySectionId;
  heading: string;
  paragraphs: string[];
  bullets?: string[];
  /** Optional closing paragraphs shown after the bullets. */
  after?: string[];
}

/** The fixed section order (AC-2). */
export const PRIVACY_SECTION_ORDER: readonly PrivacySectionId[] = [
  'who',
  'collect',
  'never',
  'use',
  'see',
  'services',
  'keep',
  'choices',
  'contact',
] as const;

/** The Contact section's words when no address is set (AC-9). */
export const PRIVACY_CONTACT_FALLBACK = 'Use Help & Support in the app.';

/** The Contact section, built from the current contact so an empty address can never print as a blank. */
export function privacyContactParagraphs(contact: { email: string } = PRIVACY_CONTACT): string[] {
  const email = contact.email.trim();
  return [
    `This policy is from ${CHURCH_NAME}. For any question about your data, or to ask us to correct or remove something, contact us.`,
    email ? `Email: ${email}` : PRIVACY_CONTACT_FALLBACK,
  ];
}

export const PRIVACY_POLICY: { updated: string; sections: PrivacySection[] } = {
  // ISO date; the page shows it as "23 December 2026".
  updated: '2026-12-23',
  sections: [
    {
      id: 'who',
      heading: 'Who we are',
      paragraphs: [
        `The KLT Cyber Church app and its web portal are run by ${CHURCH_NAME} (KLT), a church in Uganda, for its members and visitors.`,
        'This policy explains what the app keeps about you, why, who can see it, and how to remove it.',
      ],
    },
    {
      id: 'collect',
      heading: 'What we collect',
      paragraphs: ['We keep only what you give us, or what the church records while caring for you:'],
      bullets: [
        'Your account: your name, email address and, if you add one, your photo.',
        'Your member profile, if you fill it in: phone number, sex, date of birth, marital status, address, spouse, wedding anniversary, next of kin, clan, occupation, employer, industry, skills, a short bio, the date you joined the church and your mentorship status.',
        "Your children's names, dates of birth and sex, if you add them to your profile, and your leadership progress.",
        'Your roles in departments and clans.',
        'Your devices: the type of phone, the app version, when it was last used, and the token that lets us send you notifications.',
        'When you last used the app.',
        'How long you listened to each Reign Radio broadcast.',
        'Prayer requests and messages you send to the radio team.',
        'If you visit the church, the Hospitality team may record your name, phone number, sex, age range, who invited you, your visits, whether you agreed to be contacted, and notes about following up with you, including texts and calls made to you.',
      ],
    },
    {
      id: 'never',
      heading: 'What we never collect',
      paragraphs: [],
      bullets: [
        'Payments. You give at your bank or on mobile money, outside the app. The app shows the church\u2019s payment details and never records an amount, a payment or who gave.',
        'Your precise location. Radio listening is counted by city only, worked out from your internet connection, and the city is not kept against your name once you stop listening.',
        'Anything else on your phone, such as contacts, messages, photos or files, except a photo you choose to upload.',
        'Advertising or tracking. There are no adverts in the app, we do not track you across other apps or websites, and we never sell your data or share it for advertising.',
      ],
    },
    {
      id: 'use',
      heading: 'How we use it',
      paragraphs: ['We use your information only to run the church\u2019s life together:'],
      bullets: [
        'to let you sign in and keep your profile;',
        'to place you in a clan and in the departments you serve in;',
        'to send you the notifications you choose, and the few account emails (such as a password reset);',
        'to pray for you and follow up after a visit;',
        'to count how the church is doing, for example how many people listened to a broadcast;',
        'to find and fix errors in the app.',
      ],
    },
    {
      id: 'see',
      heading: 'Who can see it',
      paragraphs: [],
      bullets: [
        'Church leaders see only what their role needs, for example your clan elder sees their clan and a department head sees their department.',
        'Other members find you in the member directory only if you switch on directory sharing. You can switch it off at any time.',
        'Only your clan elder sees your name against radio listening. Everyone else sees totals.',
        'The radio team sees prayer requests without the name of the person who sent them.',
        'Error reports contain no names, email addresses or other personal details.',
      ],
    },
    {
      id: 'services',
      heading: 'Services that help us run the app',
      paragraphs: [
        'These companies store or send information for the church and may use it only to provide their service to us:',
      ],
      bullets: [
        'Convex: the database and the app\u2019s backend.',
        'Cloudflare: the web portal, and storage for photos, recordings and Library files.',
        'Expo, Apple and Google: app updates and push notifications.',
        'Sentry: error reports, without personal details.',
        'Resend: account emails, such as a password reset.',
        'Africa\u2019s Talking: text messages to church visitors who agreed to be contacted.',
        'Google: only if you choose Sign in with Google.',
      ],
    },
    {
      id: 'keep',
      heading: 'How long we keep it',
      paragraphs: [
        'We keep your account and profile while you have an account. When you delete your account, this is removed at once:',
      ],
      bullets: [...ACCOUNT_DELETION_REMOVED],
      after: [
        `What the church keeps after a deletion, with your name removed: ${ACCOUNT_DELETION_KEPT.map((item) => item.charAt(0).toLowerCase() + item.slice(1)).join('; ')}.`,
        'Radio listening totals are kept so past broadcast figures stay true, but they no longer point to you. Prayer requests and messages you sent are deleted.',
        'Visitor records are kept until the Hospitality team removes them, or until you ask us to remove yours.',
        'Recordings stay until the Media team removes them. The record of changes to the church\u2019s giving details is kept permanently.',
      ],
    },
    {
      id: 'choices',
      heading: 'Your choices',
      paragraphs: [],
      bullets: [
        'See and correct your details in My Profile.',
        'Switch directory sharing on or off in Settings.',
        'Choose which notifications you get in Settings.',
        'Delete your account in the app, in Settings under Delete account, or on the web without the app.',
      ],
    },
    {
      id: 'contact',
      heading: 'Contact',
      paragraphs: privacyContactParagraphs(),
    },
  ],
};

/** "2026-12-23" as "23 December 2026" (Kampala dates are plain calendar dates here). */
export function formatPolicyDate(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number);
  const months = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ];
  if (!year || !month || !day || month < 1 || month > 12) return iso;
  return `${day} ${months[month - 1]} ${year}`;
}

/**
 * The full policy address for a portal base URL (AC-12), or null when the
 * build has no portal address, so the app can hide the row instead of opening
 * a broken link.
 */
export function buildPrivacyPolicyUrl(portalUrl?: string | null): string | null {
  const base = (portalUrl ?? '').trim().replace(/\/+$/, '');
  if (!base) return null;
  return `${base}${PRIVACY_POLICY_PATH}`;
}
