import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { useConvexConnectionState, useQuery } from 'convex/react';
import { useRouter } from 'expo-router';
import { useIsFocused } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { FunctionReturnType } from 'convex/server';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { FontFamily, Spacing, Radius, ShadowE1 } from '@/constants/theme';
import { useThemeColors } from '@/hooks/use-theme-colors';
import { Button } from '@/components/ui/button';
import { Sentry } from '@/lib/sentry';
import { api } from '@/lib/api';

/**
 * The pieces every Give screen shares (spec 0028).
 *
 * Members give outside the app. These screens only show the church's live
 * giving details and help start a payment; nothing a member types here is
 * sent anywhere (AC-11).
 */

export type GiveScreenData = NonNullable<FunctionReturnType<typeof api.giving.getGiveScreen>>;
export type GiveMethod = GiveScreenData['methods'][number];
export type GiveCategory = GiveScreenData['categories'][number];

/**
 * The Give data, or why it isn't showable (AC-12). While the Convex
 * connection is down the client still holds an older result, and it is
 * deliberately NOT shown: a stale account or pay number is how money goes to
 * the wrong place, so a dropped connection reads as an error, never as data.
 */
export function useGiveScreen():
  | { state: 'loading' }
  | { state: 'offline' }
  | { state: 'ready'; data: GiveScreenData } {
  const data = useQuery(api.giving.getGiveScreen);
  const connection = useConvexConnectionState();
  if (!connection.isWebSocketConnected && (connection.hasEverConnected || data !== undefined)) {
    return { state: 'offline' };
  }
  // `null` is a signed out caller: the root layout's auth guard is already
  // routing them to sign in, so this is only the moment before it lands.
  if (data === undefined || data === null) return { state: 'loading' };
  return { state: 'ready', data };
}

/** True when the screen has nothing to give through (AC-3). */
export function isBeingUpdated(data: GiveScreenData): boolean {
  return data.methods.length === 0 || data.categories.length === 0;
}

const LOAD_ERROR = "Can't load giving details. Check your connection.";

/** The load error with Retry (AC-12), for a dropped connection or a server error. */
export function GiveLoadError({ onRetry }: { onRetry: () => void }) {
  const Colors = useThemeColors();
  return (
    <View style={styles.centre} accessible accessibilityRole="alert" accessibilityLiveRegion="assertive">
      <View style={[styles.iconCircle, { backgroundColor: Colors.surfaceLow }]}>
        <Ionicons name="cloud-offline-outline" size={28} color={Colors.outline} />
      </View>
      <Text style={[styles.centreTitle, { color: Colors.onSurface }]}>{LOAD_ERROR}</Text>
      <View style={{ marginTop: Spacing[4] }}>
        <Button
          label="Retry"
          variant="secondary"
          fullWidth={false}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            onRetry();
          }}
        />
      </View>
    </View>
  );
}

/** "Giving details are being updated" (AC-3, M9-08): no flow at all. */
export function GiveBeingUpdated() {
  const Colors = useThemeColors();
  return (
    <View style={styles.centre} accessible accessibilityRole="text">
      <View style={[styles.iconCircle, { backgroundColor: Colors.primaryLight }]}>
        <Ionicons name="time-outline" size={28} color={Colors.primary} />
      </View>
      <Text style={[styles.centreTitle, { color: Colors.onSurface }]}>
        Giving details are being updated. Please check back soon.
      </Text>
    </View>
  );
}

/** A skeleton in the shape of the Give tab, never an empty state (AC-12). */
export function GiveSkeleton() {
  const Colors = useThemeColors();
  return (
    <View style={styles.skeletonWrap} accessibilityLabel="Loading giving details" accessible>
      <View style={[styles.skeletonTitle, { backgroundColor: Colors.surfaceLow }]} />
      {[0, 1, 2].map((i) => (
        <View key={i} style={[styles.skeletonRow, { backgroundColor: Colors.surfaceLow }]} />
      ))}
      <View style={[styles.skeletonTitle, { backgroundColor: Colors.surfaceLow, marginTop: Spacing[6] }]} />
      {[0, 1].map((i) => (
        <View key={i} style={[styles.skeletonRow, { backgroundColor: Colors.surfaceLow }]} />
      ))}
    </View>
  );
}

// Dependency free last resort, the same as Home's: if the Sentry boundary's
// own fallback throws, this still renders.
class FinalFallback extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          <Text>{LOAD_ERROR}</Text>
        </View>
      );
    }
    return this.props.children;
  }
}

/**
 * Wraps a Give screen so a server error shows the load error with Retry
 * (AC-12). Retry remounts the screen, which subscribes afresh.
 */
export function GiveBoundary({ children }: { children: (retry: () => void) => ReactNode }) {
  const [attempt, setAttempt] = useState(0);
  const retry = () => setAttempt((a) => a + 1);
  return (
    <FinalFallback>
      <Sentry.ErrorBoundary key={attempt} fallback={() => <GiveLoadError onRetry={retry} />}>
        {children(retry)}
      </Sentry.ErrorBoundary>
    </FinalFallback>
  );
}

/**
 * One copyable line (AC-4): label, value, its own copy button with a haptic
 * tap and a short "Copied". `mono` for numbers and references.
 */
export function CopyRow({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  const Colors = useThemeColors();
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  async function copy() {
    await Clipboard.setStringAsync(value);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1600);
  }

  return (
    <View style={[styles.copyRow, { backgroundColor: Colors.surfaceLowest }, ShadowE1]}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.copyLabel, { color: Colors.onSurfaceVariant }]}>{label}</Text>
        <Text selectable style={[mono ? styles.copyValueMono : styles.copyValue, { color: Colors.onSurface }]}>
          {value}
        </Text>
      </View>
      <Pressable
        onPress={() => void copy()}
        style={({ pressed }) => [
          styles.copyButton,
          { backgroundColor: copied ? Colors.successLight : pressed ? Colors.surfaceHigh : Colors.primaryLight },
        ]}
        accessibilityRole="button"
        accessibilityLabel={`Copy ${label.toLowerCase()}`}
        hitSlop={8}
      >
        {copied ? (
          <Animated.View entering={FadeIn.duration(120)} exiting={FadeOut.duration(120)} style={styles.copiedInner}>
            <Ionicons name="checkmark" size={16} color={Colors.success} />
            <Text style={[styles.copyButtonText, { color: Colors.success }]} accessibilityLiveRegion="polite">
              Copied
            </Text>
          </Animated.View>
        ) : (
          <View style={styles.copiedInner}>
            <Ionicons name="copy-outline" size={16} color={Colors.primary} />
            <Text style={[styles.copyButtonText, { color: Colors.primary }]}>Copy</Text>
          </View>
        )}
      </Pressable>
    </View>
  );
}

/** A short notice when what the member picked was just switched off (AC-2). */
export function SwitchedOffNotice({ message }: { message: string }) {
  const Colors = useThemeColors();
  return (
    <View style={styles.centre} accessible accessibilityRole="alert" accessibilityLiveRegion="assertive">
      <View style={[styles.iconCircle, { backgroundColor: Colors.secondaryLight }]}>
        <Ionicons name="close-circle-outline" size={28} color={Colors.secondary} />
      </View>
      <Text style={[styles.centreTitle, { color: Colors.onSurface }]}>{message}</Text>
      <Text style={[styles.centreBody, { color: Colors.onSurfaceVariant }]}>Taking you back to Give…</Text>
    </View>
  );
}

/** A Give drill down screen: back button, title, safe areas. */
export function GiveFrame({ title, children }: { title: string; children: ReactNode }) {
  const Colors = useThemeColors();
  const router = useRouter();
  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: Colors.surface }]} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            router.back();
          }}
          hitSlop={12}
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={24} color={Colors.onSurface} />
        </Pressable>
        <Text style={[styles.headerTitle, { color: Colors.onSurface }]} accessibilityRole="header">
          {title}
        </Text>
        <View style={styles.backButton} />
      </View>
      {children}
    </SafeAreaView>
  );
}

const SWITCHED_OFF_DELAY_MS = 1800;

/**
 * The method and category a method screen was opened for, read live (AC-2).
 * When Finance switches either off, `gone` turns true and the member is taken
 * back to Give after a moment, so the screen never keeps showing details that
 * are no longer in use. Only while this screen is focused: a member who has
 * moved on to the guidance screen is mid payment and must not be pulled away.
 * If they come back to this screen, the redirect runs then.
 */
export function useGiveSelection(methodId: string | undefined, categoryId: string | undefined) {
  const router = useRouter();
  const focused = useIsFocused();
  const screen = useGiveScreen();
  const data = screen.state === 'ready' ? screen.data : null;
  const method = data?.methods.find((m) => m.id === methodId) ?? null;
  const category = data?.categories.find((c) => c.id === categoryId) ?? null;
  const gone = data !== null && (method === null || category === null);

  useEffect(() => {
    if (!gone || !focused) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    const timer = setTimeout(() => router.navigate('/(tabs)/giving'), SWITCHED_OFF_DELAY_MS);
    return () => clearTimeout(timer);
  }, [gone, focused, router]);

  return { screen, data, method, category, gone };
}

export const giveStyles = StyleSheet.create({
  screenPad: {
    paddingHorizontal: Spacing[5],
  },
  sectionTitle: {
    fontFamily: FontFamily.displaySemi,
    fontSize: 18,
    lineHeight: 24,
    marginBottom: Spacing[3],
  },
});

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing[5],
    paddingVertical: Spacing[2],
  },
  backButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontFamily: FontFamily.bodySemiBold,
    fontSize: 16,
    lineHeight: 24,
  },
  centre: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing[8],
    paddingVertical: Spacing[12],
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing[4],
  },
  centreTitle: {
    fontFamily: FontFamily.bodySemiBold,
    fontSize: 16,
    lineHeight: 24,
    textAlign: 'center',
  },
  centreBody: {
    fontFamily: FontFamily.body,
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
    marginTop: Spacing[2],
  },
  skeletonWrap: {
    paddingHorizontal: Spacing[5],
    paddingTop: Spacing[5],
    gap: Spacing[3],
  },
  skeletonTitle: {
    width: '45%',
    height: 20,
    borderRadius: Radius.sm,
  },
  skeletonRow: {
    height: 64,
    borderRadius: Radius.lg,
  },
  copyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[3],
    borderRadius: Radius.lg,
    paddingVertical: Spacing[3],
    paddingHorizontal: Spacing[4],
  },
  copyLabel: {
    fontFamily: FontFamily.bodyMedium,
    fontSize: 12,
    lineHeight: 16,
  },
  copyValue: {
    fontFamily: FontFamily.bodySemiBold,
    fontSize: 15,
    lineHeight: 22,
    marginTop: 2,
  },
  copyValueMono: {
    fontFamily: FontFamily.monoBold,
    fontSize: 16,
    lineHeight: 22,
    marginTop: 2,
  },
  copyButton: {
    minWidth: 88,
    minHeight: 44,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing[3],
    alignItems: 'center',
    justifyContent: 'center',
  },
  copiedInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[1],
  },
  copyButtonText: {
    fontFamily: FontFamily.bodySemiBold,
    fontSize: 13,
    lineHeight: 18,
  },
});
