/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as accountDeletion from "../accountDeletion.js";
import type * as activity from "../activity.js";
import type * as admin from "../admin.js";
import type * as analytics from "../analytics.js";
import type * as announcements from "../announcements.js";
import type * as auth from "../auth.js";
import type * as calendar from "../calendar.js";
import type * as children from "../children.js";
import type * as churchAdminSeed from "../churchAdminSeed.js";
import type * as clanPortal from "../clanPortal.js";
import type * as clans from "../clans.js";
import type * as content from "../content.js";
import type * as contentSeed from "../contentSeed.js";
import type * as costs from "../costs.js";
import type * as crons from "../crons.js";
import type * as departmentActivities from "../departmentActivities.js";
import type * as departmentMemberships from "../departmentMemberships.js";
import type * as departmentMigration from "../departmentMigration.js";
import type * as departmentShell from "../departmentShell.js";
import type * as departments from "../departments.js";
import type * as devotionals from "../devotionals.js";
import type * as directory from "../directory.js";
import type * as emails from "../emails.js";
import type * as eventAudienceMigration from "../eventAudienceMigration.js";
import type * as events from "../events.js";
import type * as exchangeRates from "../exchangeRates.js";
import type * as facilities from "../facilities.js";
import type * as giving from "../giving.js";
import type * as groups from "../groups.js";
import type * as hodNotices from "../hodNotices.js";
import type * as homeContent from "../homeContent.js";
import type * as hospitality from "../hospitality.js";
import type * as hospitalityMigration from "../hospitalityMigration.js";
import type * as hospitalitySms from "../hospitalitySms.js";
import type * as hospitalitySmsHttp from "../hospitalitySmsHttp.js";
import type * as http from "../http.js";
import type * as identityMigration from "../identityMigration.js";
import type * as leadershipMigration from "../leadershipMigration.js";
import type * as leadershipProgress from "../leadershipProgress.js";
import type * as lib_activitySchedule from "../lib/activitySchedule.js";
import type * as lib_africasTalking from "../lib/africasTalking.js";
import type * as lib_authz from "../lib/authz.js";
import type * as lib_clanAccess from "../lib/clanAccess.js";
import type * as lib_costValidators from "../lib/costValidators.js";
import type * as lib_departmentMembership from "../lib/departmentMembership.js";
import type * as lib_directory from "../lib/directory.js";
import type * as lib_emails_layout from "../lib/emails/layout.js";
import type * as lib_emails_templates from "../lib/emails/templates.js";
import type * as lib_environment from "../lib/environment.js";
import type * as lib_eventAudience from "../lib/eventAudience.js";
import type * as lib_giving from "../lib/giving.js";
import type * as lib_groupMembership from "../lib/groupMembership.js";
import type * as lib_hospitality from "../lib/hospitality.js";
import type * as lib_hospitalityStats from "../lib/hospitalityStats.js";
import type * as lib_hospitalityValidators from "../lib/hospitalityValidators.js";
import type * as lib_identity from "../lib/identity.js";
import type * as lib_libraryValidators from "../lib/libraryValidators.js";
import type * as lib_media from "../lib/media.js";
import type * as lib_mediaCleanup from "../lib/mediaCleanup.js";
import type * as lib_notificationPreferences from "../lib/notificationPreferences.js";
import type * as lib_notificationValidators from "../lib/notificationValidators.js";
import type * as lib_occurrences from "../lib/occurrences.js";
import type * as lib_plannerRange from "../lib/plannerRange.js";
import type * as lib_profileLifecycle from "../lib/profileLifecycle.js";
import type * as lib_radioListening from "../lib/radioListening.js";
import type * as lib_radioLivePush from "../lib/radioLivePush.js";
import type * as lib_radioSchedule from "../lib/radioSchedule.js";
import type * as lib_radioValidators from "../lib/radioValidators.js";
import type * as lib_realEstateShared from "../lib/realEstateShared.js";
import type * as lib_recurrence from "../lib/recurrence.js";
import type * as lib_reminders from "../lib/reminders.js";
import type * as lib_reviewerNotices from "../lib/reviewerNotices.js";
import type * as lib_roleNotices from "../lib/roleNotices.js";
import type * as lib_sentry from "../lib/sentry.js";
import type * as lib_visitorAccount from "../lib/visitorAccount.js";
import type * as lib_websiteApi from "../lib/websiteApi.js";
import type * as library from "../library.js";
import type * as memberProfiles from "../memberProfiles.js";
import type * as mentorship from "../mentorship.js";
import type * as notificationChannelsMigration from "../notificationChannelsMigration.js";
import type * as notificationPreferences from "../notificationPreferences.js";
import type * as notificationTargetingMigration from "../notificationTargetingMigration.js";
import type * as notifications from "../notifications.js";
import type * as pastEvents from "../pastEvents.js";
import type * as pastoral from "../pastoral.js";
import type * as plannedActivities from "../plannedActivities.js";
import type * as profile from "../profile.js";
import type * as radio from "../radio.js";
import type * as radioBroadcasts from "../radioBroadcasts.js";
import type * as radioFollows from "../radioFollows.js";
import type * as radioInbox from "../radioInbox.js";
import type * as radioInsights from "../radioInsights.js";
import type * as radioPrograms from "../radioPrograms.js";
import type * as radioRecordings from "../radioRecordings.js";
import type * as realEstate from "../realEstate.js";
import type * as realEstateMigration from "../realEstateMigration.js";
import type * as recordings from "../recordings.js";
import type * as roles from "../roles.js";
import type * as seed from "../seed.js";
import type * as superT from "../superT.js";
import type * as themes from "../themes.js";
import type * as upcoming from "../upcoming.js";
import type * as uploads from "../uploads.js";
import type * as userStatusMigration from "../userStatusMigration.js";
import type * as users from "../users.js";
import type * as websiteApi from "../websiteApi.js";
import type * as weeklyPrograms from "../weeklyPrograms.js";
import type * as weeklyProgramsMigration from "../weeklyProgramsMigration.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  accountDeletion: typeof accountDeletion;
  activity: typeof activity;
  admin: typeof admin;
  analytics: typeof analytics;
  announcements: typeof announcements;
  auth: typeof auth;
  calendar: typeof calendar;
  children: typeof children;
  churchAdminSeed: typeof churchAdminSeed;
  clanPortal: typeof clanPortal;
  clans: typeof clans;
  content: typeof content;
  contentSeed: typeof contentSeed;
  costs: typeof costs;
  crons: typeof crons;
  departmentActivities: typeof departmentActivities;
  departmentMemberships: typeof departmentMemberships;
  departmentMigration: typeof departmentMigration;
  departmentShell: typeof departmentShell;
  departments: typeof departments;
  devotionals: typeof devotionals;
  directory: typeof directory;
  emails: typeof emails;
  eventAudienceMigration: typeof eventAudienceMigration;
  events: typeof events;
  exchangeRates: typeof exchangeRates;
  facilities: typeof facilities;
  giving: typeof giving;
  groups: typeof groups;
  hodNotices: typeof hodNotices;
  homeContent: typeof homeContent;
  hospitality: typeof hospitality;
  hospitalityMigration: typeof hospitalityMigration;
  hospitalitySms: typeof hospitalitySms;
  hospitalitySmsHttp: typeof hospitalitySmsHttp;
  http: typeof http;
  identityMigration: typeof identityMigration;
  leadershipMigration: typeof leadershipMigration;
  leadershipProgress: typeof leadershipProgress;
  "lib/activitySchedule": typeof lib_activitySchedule;
  "lib/africasTalking": typeof lib_africasTalking;
  "lib/authz": typeof lib_authz;
  "lib/clanAccess": typeof lib_clanAccess;
  "lib/costValidators": typeof lib_costValidators;
  "lib/departmentMembership": typeof lib_departmentMembership;
  "lib/directory": typeof lib_directory;
  "lib/emails/layout": typeof lib_emails_layout;
  "lib/emails/templates": typeof lib_emails_templates;
  "lib/environment": typeof lib_environment;
  "lib/eventAudience": typeof lib_eventAudience;
  "lib/giving": typeof lib_giving;
  "lib/groupMembership": typeof lib_groupMembership;
  "lib/hospitality": typeof lib_hospitality;
  "lib/hospitalityStats": typeof lib_hospitalityStats;
  "lib/hospitalityValidators": typeof lib_hospitalityValidators;
  "lib/identity": typeof lib_identity;
  "lib/libraryValidators": typeof lib_libraryValidators;
  "lib/media": typeof lib_media;
  "lib/mediaCleanup": typeof lib_mediaCleanup;
  "lib/notificationPreferences": typeof lib_notificationPreferences;
  "lib/notificationValidators": typeof lib_notificationValidators;
  "lib/occurrences": typeof lib_occurrences;
  "lib/plannerRange": typeof lib_plannerRange;
  "lib/profileLifecycle": typeof lib_profileLifecycle;
  "lib/radioListening": typeof lib_radioListening;
  "lib/radioLivePush": typeof lib_radioLivePush;
  "lib/radioSchedule": typeof lib_radioSchedule;
  "lib/radioValidators": typeof lib_radioValidators;
  "lib/realEstateShared": typeof lib_realEstateShared;
  "lib/recurrence": typeof lib_recurrence;
  "lib/reminders": typeof lib_reminders;
  "lib/reviewerNotices": typeof lib_reviewerNotices;
  "lib/roleNotices": typeof lib_roleNotices;
  "lib/sentry": typeof lib_sentry;
  "lib/visitorAccount": typeof lib_visitorAccount;
  "lib/websiteApi": typeof lib_websiteApi;
  library: typeof library;
  memberProfiles: typeof memberProfiles;
  mentorship: typeof mentorship;
  notificationChannelsMigration: typeof notificationChannelsMigration;
  notificationPreferences: typeof notificationPreferences;
  notificationTargetingMigration: typeof notificationTargetingMigration;
  notifications: typeof notifications;
  pastEvents: typeof pastEvents;
  pastoral: typeof pastoral;
  plannedActivities: typeof plannedActivities;
  profile: typeof profile;
  radio: typeof radio;
  radioBroadcasts: typeof radioBroadcasts;
  radioFollows: typeof radioFollows;
  radioInbox: typeof radioInbox;
  radioInsights: typeof radioInsights;
  radioPrograms: typeof radioPrograms;
  radioRecordings: typeof radioRecordings;
  realEstate: typeof realEstate;
  realEstateMigration: typeof realEstateMigration;
  recordings: typeof recordings;
  roles: typeof roles;
  seed: typeof seed;
  superT: typeof superT;
  themes: typeof themes;
  upcoming: typeof upcoming;
  uploads: typeof uploads;
  userStatusMigration: typeof userStatusMigration;
  users: typeof users;
  websiteApi: typeof websiteApi;
  weeklyPrograms: typeof weeklyPrograms;
  weeklyProgramsMigration: typeof weeklyProgramsMigration;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  betterAuth: import("@convex-dev/better-auth/_generated/component.js").ComponentApi<"betterAuth">;
  r2: import("@convex-dev/r2/_generated/component.js").ComponentApi<"r2">;
  pushNotifications: import("@convex-dev/expo-push-notifications/_generated/component.js").ComponentApi<"pushNotifications">;
  resend: import("@convex-dev/resend/_generated/component.js").ComponentApi<"resend">;
};
