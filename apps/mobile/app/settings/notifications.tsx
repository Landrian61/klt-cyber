import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMutation, useQuery } from 'convex/react';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import Animated, { FadeInDown, FadeOut, useReducedMotion } from 'react-native-reanimated';
import {
  MUTE_CATEGORIES,
  MUTE_CATEGORY_COPY,
  SETTINGS_COPY,
  type MuteCategory,
} from '@klt-cyber/shared';

import { FontFamily, Radius, Spacing } from '@/constants/theme';
import { useThemeColors } from '@/hooks/use-theme-colors';
import { usePushPermission } from '@/hooks/use-push-permission';
import { api } from '@/lib/api';
import { NotificationPermissionRow } from '@/components/notification-permission-row';
import {
  SettingsDivider,
  SettingsGroup,
  SettingsHeader,
  SettingsRow,
} from '@/components/settings/settings-ui';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

const CATEGORY_ICON: Record<MuteCategory, IconName> = {
  church_events: 'calendar-outline',
  announcements: 'megaphone-outline',
  reminders: 'alarm-outline',
  radio_live: 'radio-outline',
  group_messages: 'people-outline',
  mentorship: 'school-outline',
  prayer: 'heart-outline',
};

/**
 * Notification choices in one place (spec 0023 AC-19, spec 0027 AC-6 to
 * AC-9): the push permission row, one switch per mutable category, and the
 * followed radio programs beneath the radio master switch.
 *
 * A switch is on when its category is not muted. A flip shows at once and is
 * saved to the server, so it applies on every device; if the save fails the
 * switch goes back and a short message says so.
 */
export default function NotificationSettingsScreen() {
  const Colors = useThemeColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const copy = SETTINGS_COPY.notifications;

  const prefs = useQuery(api.notificationPreferences.getMine);
  const setMuted = useMutation(api.notificationPreferences.setCategoryMuted);
  const { state: permission } = usePushPermission();

  // Optimistic flips, keyed by category, cleared once the server agrees.
  const [pending, setPending] = useState<Partial<Record<MuteCategory, boolean>>>({});
  const [error, setError] = useState<string | null>(null);
  // The latest request per category. Only the latest one to settle clears
  // the optimistic value, so a quick off then on never flickers back.
  const latest = useRef<Partial<Record<MuteCategory, number>>>({});

  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => setError(null), 4000);
    return () => clearTimeout(timer);
  }, [error]);

  const muted = new Set(prefs?.mutedCategories ?? []);
  const isOn = (category: MuteCategory) => pending[category] ?? !muted.has(category);

  const toggle = (category: MuteCategory, on: boolean) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const request = (latest.current[category] ?? 0) + 1;
    latest.current[category] = request;
    setPending((p) => ({ ...p, [category]: on }));
    setMuted({ category, muted: !on })
      .catch(() => {
        if (latest.current[category] === request) setError(copy.saveFailed);
      })
      .finally(() => {
        if (latest.current[category] !== request) return;
        setPending((p) => {
          const next = { ...p };
          delete next[category];
          return next;
        });
      });
  };

  // The switches stay usable without permission (AC-9); the note says why
  // nothing will buzz yet.
  // Anything but active delivery: denied, never asked, or paused in the app.
  const pushOff = permission !== undefined && permission !== 'granted-active';
  const loaded = prefs !== undefined && prefs !== null;

  return (
    <View style={[styles.container, { backgroundColor: Colors.surface }]}>
      <SettingsHeader title="Notifications" />
      <ScrollView
        contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + Spacing[8] }]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.intro, { color: Colors.onSurfaceVariant }]}>
          Choose how KLT reaches you on this phone.
        </Text>

        {error ? (
          <Animated.View
            entering={reduceMotion ? undefined : FadeInDown.duration(240)}
            exiting={reduceMotion ? undefined : FadeOut.duration(200)}
            style={[styles.banner, { backgroundColor: Colors.secondaryLight }]}
            accessibilityLiveRegion="polite"
            accessibilityRole="alert"
          >
            <Ionicons name="alert-circle" size={20} color={Colors.secondary} />
            <Text style={[styles.bannerText, { color: Colors.onSurface }]}>{error}</Text>
          </Animated.View>
        ) : null}

        <SettingsGroup title="This device">
          {/* Self contained: renders nothing until its permission state is
              known, so the card keeps a short placeholder line meanwhile. */}
          <View style={styles.permission}>
            <NotificationPermissionRow />
          </View>
        </SettingsGroup>

        <SettingsGroup title={copy.mutesGroup} delay={40}>
          <Text style={[styles.groupIntro, { color: Colors.onSurfaceVariant }]}>
            {copy.mutesIntro}
          </Text>
          {pushOff ? (
            <View style={[styles.note, { backgroundColor: Colors.surfaceLow }]}>
              <Ionicons name="notifications-off-outline" size={16} color={Colors.onSurfaceVariant} />
              <Text style={[styles.noteText, { color: Colors.onSurfaceVariant }]}>
                {copy.pushOffNote}
              </Text>
            </View>
          ) : null}
          {MUTE_CATEGORIES.map((category, index) => {
            const on = isOn(category);
            const { title, body } = MUTE_CATEGORY_COPY[category];
            return (
              <View key={category}>
                {index > 0 ? <SettingsDivider /> : null}
                <SettingsRow
                  icon={CATEGORY_ICON[category]}
                  title={title}
                  body={body}
                  accessory={
                    <Switch
                      value={on}
                      disabled={!loaded}
                      onValueChange={(next) => toggle(category, next)}
                      trackColor={{ false: Colors.surfaceHigh, true: Colors.primary }}
                      thumbColor={Colors.surfaceLowest}
                      ios_backgroundColor={Colors.surfaceHigh}
                      accessibilityLabel={title}
                      accessibilityHint={body}
                    />
                  }
                />
                {category === 'radio_live' ? (
                  <View style={!on && styles.dimmed}>
                    <SettingsRow
                      icon="list-outline"
                      title={copy.radioTitle}
                      body={copy.radioBody}
                      onPress={() => router.push('/radio-follows' as any)}
                    />
                  </View>
                ) : null}
              </View>
            );
          })}
          <Text style={[styles.alwaysOn, { color: Colors.onSurfaceVariant }]}>{copy.alwaysOn}</Text>
        </SettingsGroup>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  body: { paddingHorizontal: Spacing[5], paddingTop: Spacing[2] },
  intro: {
    fontFamily: FontFamily.body,
    fontSize: 14,
    lineHeight: 21,
    marginBottom: Spacing[5],
  },
  permission: {
    paddingHorizontal: Spacing[4],
    paddingVertical: Spacing[2],
    minHeight: 64,
    justifyContent: 'center',
    borderRadius: Radius.lg,
  },
  groupIntro: {
    fontFamily: FontFamily.body,
    fontSize: 13,
    lineHeight: 20,
    paddingHorizontal: Spacing[4],
    paddingTop: Spacing[4],
    paddingBottom: Spacing[2],
  },
  note: {
    flexDirection: 'row',
    gap: Spacing[2],
    alignItems: 'flex-start',
    marginHorizontal: Spacing[4],
    marginBottom: Spacing[2],
    padding: Spacing[3],
    borderRadius: Radius.md,
  },
  noteText: {
    flex: 1,
    fontFamily: FontFamily.body,
    fontSize: 12,
    lineHeight: 18,
  },
  alwaysOn: {
    fontFamily: FontFamily.body,
    fontSize: 12,
    lineHeight: 18,
    paddingHorizontal: Spacing[4],
    paddingTop: Spacing[3],
    paddingBottom: Spacing[4],
  },
  dimmed: { opacity: 0.5 },
  banner: {
    flexDirection: 'row',
    gap: Spacing[3],
    alignItems: 'flex-start',
    borderRadius: Radius.lg,
    padding: Spacing[4],
    marginBottom: Spacing[4],
  },
  bannerText: {
    flex: 1,
    fontFamily: FontFamily.body,
    fontSize: 13,
    lineHeight: 20,
  },
});
