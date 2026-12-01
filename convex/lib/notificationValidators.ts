import { v } from "convex/values";
import {
  MUTE_CATEGORIES,
  NOTIFICATION_CHANNELS,
  NOTIFICATION_KINDS,
  type MuteCategory,
  type NotificationChannel,
  type NotificationKind,
} from "@klt-cyber/shared";

// The SRS §5 catalogue code a notification row carries (spec 0013), derived
// from the shared list rather than retyped as a literal union here, for the
// same reason convex/lib/costValidators.ts derives its sets: a code added in
// one place and not the other is a row the schema rejects.
export const vNotificationKind = v.union(
  ...NOTIFICATION_KINDS.map((kind) => v.literal<NotificationKind>(kind))
);

/** Where a row shows: push, the phone's in app centre, the web bell (spec 0027). */
export const vNotificationChannel = v.union(
  ...NOTIFICATION_CHANNELS.map((c) => v.literal<NotificationChannel>(c))
);

/**
 * The seven mutable categories (spec 0027, AC-7). The setter's validator is
 * this union and nothing wider, so no path can mute a category the SRS keeps
 * always on.
 */
export const vMuteCategory = v.union(
  ...MUTE_CATEGORIES.map((c) => v.literal<MuteCategory>(c))
);
