import {
  ScrollView, View, Text, Pressable, Image, StyleSheet,
} from 'react-native';
import { Component, useMemo, useState, type ReactNode } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter, type Href } from 'expo-router';
import type { FunctionReturnType } from 'convex/server';
import { useQuery } from 'convex/react';
import { useTodayKey } from '@/hooks/use-today-key';
import Animated, { FadeInUp, useSharedValue, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';

import { FontFamily, Spacing, Radius, Duration, ShadowE2 } from '@/constants/theme';
import { useThemeColors } from '@/hooks/use-theme-colors';
import { Button } from '@/components/ui/button';
import { Cover } from '@/components/ui/cover';
import { Badge } from '@/components/ui/badge';
import { ErrorState } from '@/components/ui/error-state';
import { OfflineBanner } from '@/components/ui/offline-banner';
import { LiveNowCard } from '@/components/radio/live-now-card';
import { WelcomeAndVisionCards } from '@/components/home/welcome-vision-cards';
import { SuperTGateCard } from '@/components/super-t/super-t-gate-card';
import { ProfileCompletionBanner } from '@/components/profile-completion-banner';
import { MentorshipBanner } from '@/components/mentorship-banner';
import { NotificationPermissionBanner } from '@/components/notification-permission-banner';
import { useMyAccount } from '@/hooks/use-my-account';
import { useIsOffline } from '@/hooks/use-is-offline';
import { getGreetingName } from '@/lib/user-display';
import { Sentry } from '@/lib/sentry';
import { api, type Doc } from '@/lib/api';
import {
  formatEventDate, formatClockTime, formatTime, dayName,
} from '@/lib/content-format';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

function getFormattedDate(): string {
  return new Date().toLocaleDateString('en-GB', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

// ── Section 1: Theme banner (annual + monthly, scripture, cover) ──────────────

function ThemeBanner({ themes }: { themes: { annual: Doc<'themes'> | null; monthly: Doc<'themes'> | null } }) {
  const Colors = useThemeColors();
  const { annual, monthly } = themes;
  if (!annual && !monthly) return null;

  const annualYear = annual ? new Date(annual.periodStart).getFullYear() : null;

  return (
    <Animated.View entering={FadeInUp.duration(400).delay(160)} style={styles.section}>
      {annual && (
        <View style={[styles.themeCardContainer, ShadowE2]}>
          {/* Photo fills the whole card; content below defines its height. */}
          <Image
            source={require('@/assets/images/Church_Theme.jpg')}
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
          />
          {/* Heaven-blue scrim so the scripture stays legible over the photo */}
          <LinearGradient
            colors={['rgba(12,33,84,0.80)', 'rgba(12,33,84,0.62)']}
            start={{ x: 0.1, y: 0 }}
            end={{ x: 0.9, y: 1.3 }}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
          {/* Dawn gold-glow rising from the corner */}
          <LinearGradient
            colors={['transparent', 'rgba(247,198,75,0.4)']}
            start={{ x: 0.35, y: 0.4 }}
            end={{ x: 1.1, y: 1.15 }}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
          <View style={styles.themeCardContent}>
            <View style={styles.themePill}>
              <Text style={styles.themePillText}>{annualYear} CHURCH THEME</Text>
            </View>
            <Text style={styles.themeTitle}>{annual.title}</Text>
            <Text style={styles.themeScripture} numberOfLines={5}>
              “{annual.scriptureText}”
            </Text>
            <Text style={styles.themeScriptureRef}>
              {annual.scriptureReference?.toUpperCase()} · KJV
            </Text>
          </View>
        </View>
      )}

      {monthly && (
        <View style={[styles.monthlyCard, { backgroundColor: Colors.surfaceLowest }]}>
          <Text style={[styles.monthlyLabel, { color: Colors.primary }]}>THIS MONTH</Text>
          <Text style={[styles.monthlyTitle, { color: Colors.onSurface }]}>{monthly.title}</Text>
          <Text style={[styles.monthlyScripture, { color: Colors.onSurfaceVariant }]} numberOfLines={2}>
            “{monthly.scriptureText}”
          </Text>
          <Text style={[styles.monthlyRef, { color: Colors.outline }]}>{monthly.scriptureReference}</Text>
        </View>
      )}
    </Animated.View>
  );
}

// ── Section 2: Weekly programs ("This week") ──────────────────────────────────

/** One expanded occurrence from api.calendar.getCalendarRange, narrowed to
 * type "program" — a recurring/one-time program landing on a specific day
 * within the queried range. */
interface ProgramOccurrence {
  type: 'program';
  start: number;
  occurrenceKey: string;
  programId: string;
  title: string;
  description?: string;
  location?: string;
  coverImageUrl?: string;
  startTime: string;
  endTime?: string;
  dayOfWeek: number;
  date: string;
  /** Spec 0009: this one dated occurrence has been called off (M2-05). */
  cancelled: boolean;
  cancellationReason?: string;
}

function ProgramCard({ program, index }: { program: ProgramOccurrence; index: number }) {
  const Colors = useThemeColors();
  const router = useRouter();
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const schedule = `${dayName(program.dayOfWeek)}, ${formatTime(program.startTime)}`;
  return (
    <Animated.View entering={FadeInUp.duration(300).delay(200 + index * 60)}>
      <AnimatedPressable
        onPressIn={() => { scale.value = withTiming(0.97, { duration: Duration.fast }); }}
        onPressOut={() => { scale.value = withTiming(1, { duration: 150 }); }}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          router.push(`/program-detail?id=${program.programId}`);
        }}
        style={[styles.programCard, animatedStyle]}
        accessibilityRole="button"
        accessibilityLabel={
          program.cancelled
            ? `${program.title}, ${schedule}, cancelled${program.cancellationReason ? `. ${program.cancellationReason}` : ''}`
            : `${program.title}, ${schedule}`
        }
      >
        <Cover uri={program.coverImageUrl} index={index} imageRadius={Radius.lg} style={styles.programCardImage}>
          {/* A called-off occurrence keeps its place in the week and stays
              tappable through to the program (M2-05) — it is information, not
              an error, and hiding it is how somebody ends up travelling to a
              service that is not happening. The badge is crimson, the design
              system's secondary role, the same colour the portal marks it in. */}
          {program.cancelled && (
            <View style={[styles.programCancelledPill, { backgroundColor: Colors.secondary }]}>
              <Text style={styles.programCancelledText}>CANCELLED</Text>
            </View>
          )}
          <View style={styles.programCardScrim}>
            <Text
              style={[styles.programCardName, program.cancelled && styles.programCardNameCancelled]}
              numberOfLines={1}
            >
              {program.title}
            </Text>
            {/* The schedule line stays even when the occurrence is off: it is
                how you tell which night of the week this card is. The badge
                already says it is cancelled, and the reason is one tap away on
                program detail. */}
            <Text style={styles.programCardTime} numberOfLines={1}>{schedule}</Text>
          </View>
        </Cover>
      </AnimatedPressable>
    </Animated.View>
  );
}

// ── Section 3 & 4: Events ─────────────────────────────────────────────────────

/** What one card on Home shows, from either a church event (Featured) or a
 * row of the merged upcoming list (Coming up, spec 0035). */
interface HomeCardItem {
  key: string;
  title: string;
  startDateTime: number;
  location?: string;
  coverImageUrl?: string;
  cancelled: boolean;
  cancellationReason?: string;
  /** Who it belongs to (`Church`, or the department's or clan's name). */
  tag?: string;
  href: Href;
}

/** One row of api.upcoming.listUpcomingForMember (spec 0010), derived from the
 * query so the shape cannot drift from it. */
type UpcomingItem = NonNullable<
  FunctionReturnType<typeof api.upcoming.listUpcomingForMember>
>[number];

function cardFromEvent(event: Doc<'events'>): HomeCardItem {
  return {
    key: event._id,
    title: event.title,
    startDateTime: event.startDateTime,
    location: event.location ?? undefined,
    coverImageUrl: event.coverImageUrl ?? undefined,
    cancelled: event.cancelledAt !== undefined,
    cancellationReason: event.cancellationReason ?? undefined,
    href: `/event-detail?id=${event._id}` as Href,
  };
}

// The same detail screen the Events screen opens for that row (AC-10).
function cardFromUpcoming(item: UpcomingItem): HomeCardItem {
  return {
    key: `${item.kind}:${item.id}`,
    title: item.title,
    startDateTime: item.startDateTime,
    location: item.location ?? undefined,
    coverImageUrl: item.coverImageUrl ?? undefined,
    cancelled: item.cancelled,
    cancellationReason: item.cancellationReason ?? undefined,
    tag: item.tag,
    href: `/item-detail?kind=${item.kind}&id=${item.id}` as Href,
  };
}

/** Event card (remote cover, tonal-gradient fallback). Used for both the
 * "Coming up" row and the "Featured" slider; `size` only changes the card's
 * footprint, and a tag shows where the item has one. */
function EventCard({
  item, index, size = 'default',
}: { item: HomeCardItem; index: number; size?: 'default' | 'featured' }) {
  const Colors = useThemeColors();
  const router = useRouter();
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const cardStyle = size === 'featured' ? styles.featuredCard : styles.eventCard;
  // A cancelled item stays listed until it ends, marked, with its reason
  // where one was given (spec 0021, AC-19), the same as the Events screen.
  const cancelled = item.cancelled;
  const cancelledNote = cancelled
    ? `Cancelled${item.cancellationReason ? `. ${item.cancellationReason}` : ''}`
    : '';
  return (
    <Animated.View entering={FadeInUp.duration(300).delay(200 + index * 60)}>
      <AnimatedPressable
        onPressIn={() => { scale.value = withTiming(0.97, { duration: Duration.fast }); }}
        onPressOut={() => { scale.value = withTiming(1, { duration: 150 }); }}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          router.push(item.href);
        }}
        style={[cardStyle, animatedStyle]}
        accessibilityRole="button"
        accessibilityLabel={[
          item.title,
          item.tag,
          formatEventDate(item.startDateTime),
          cancelledNote,
        ].filter(Boolean).join(', ')}
      >
        <Cover uri={item.coverImageUrl} index={index + 1} imageRadius={Radius.lg} style={styles.eventCardImage}>
          <View style={styles.eventCardScrim}>
            <View style={styles.eventCardBadges}>
              <View style={[styles.eventDatePill, { backgroundColor: Colors.primaryLight }]}>
                <Text style={[styles.eventDateText, { color: Colors.primary }]} numberOfLines={1}>
                  {formatEventDate(item.startDateTime)}
                </Text>
              </View>
              {item.tag && <Badge label={item.tag} variant="group" />}
              {cancelled && <Badge label="Cancelled" variant="cancelled" />}
            </View>
            <View>
              <Text
                style={[styles.eventCardName, cancelled && styles.eventCardNameCancelled]}
                numberOfLines={2}
              >
                {item.title}
              </Text>
              <Text style={styles.eventCardMeta} numberOfLines={1}>
                {cancelled && item.cancellationReason
                  ? item.cancellationReason
                  : `${formatClockTime(item.startDateTime)}${item.location ? ` · ${item.location}` : ''}`}
              </Text>
            </View>
          </View>
        </Cover>
      </AnimatedPressable>
    </Animated.View>
  );
}

// ── Section: Today's devotional ──────────────────────────────────────────────

const BODY_PREVIEW_LENGTH = 140;

function DevotionalCard() {
  const Colors = useThemeColors();
  const router = useRouter();
  const todayKey = useTodayKey();
  const devotional = useQuery(api.devotionals.getToday, { dateKey: todayKey });

  if (devotional === undefined || devotional === null) return null;

  const bodyPreview =
    devotional.body.length > BODY_PREVIEW_LENGTH
      ? `${devotional.body.slice(0, BODY_PREVIEW_LENGTH).trimEnd()}…`
      : devotional.body;

  return (
    <Animated.View entering={FadeInUp.duration(400).delay(200)} style={styles.section}>
      <View style={styles.devotionalHeader}>
        <Text style={[styles.sectionTitle, { color: Colors.onSurface }]}>Today&apos;s devotional</Text>
        <Button label="See all" variant="textLink" onPress={() => router.push('/devotionals')} />
      </View>
      <Pressable
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          router.push('/devotionals');
        }}
        style={[styles.devotionalCard, { backgroundColor: Colors.surfaceLowest }, ShadowE2]}
        accessibilityRole="button"
        accessibilityLabel={`Today's devotional: ${devotional.title}`}
      >
        <Text style={[styles.devotionalTitle, { color: Colors.onSurface }]} numberOfLines={2}>
          {devotional.title}
        </Text>
        <Text style={[styles.devotionalScripture, { color: Colors.primary }]}>
          {devotional.scriptureReference}
        </Text>
        <Text style={[styles.devotionalBody, { color: Colors.onSurfaceVariant }]} numberOfLines={4}>
          {bodyPreview}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

// ── Screen ────────────────────────────────────────────────────────────────────

// Dependency-free final fallback (AC-4): if `ErrorState` itself (or Sentry's
// own fallback machinery) throws while rendering, this still renders —
// plain React Native primitives only, nothing that could itself fail.
class FinalFallbackBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          <Text>Something went wrong. Please restart the app.</Text>
        </View>
      );
    }
    return this.props.children;
  }
}

export default function HomeScreen() {
  const [attempt, setAttempt] = useState(0);

  return (
    <FinalFallbackBoundary>
      <Sentry.ErrorBoundary
        key={attempt}
        fallback={() => <ErrorState cause="generic" retry={() => setAttempt((a) => a + 1)} />}
      >
        <HomeScreenContent />
      </Sentry.ErrorBoundary>
    </FinalFallbackBoundary>
  );
}

function HomeScreenContent() {
  const Colors = useThemeColors();
  const router = useRouter();
  const { user } = useMyAccount();
  const greetingName = getGreetingName(user);
  const isOffline = useIsOffline();

  const themes = useQuery(api.themes.getCurrentThemes);
  const featured = useQuery(api.events.listFeaturedEvents);

  // "This week" — weekly-program occurrences (each recurring program expanded
  // per its own pattern) over the next 7 days. The range is memoized so the
  // query args stay referentially stable across re-renders — otherwise a new
  // Date.now() on every render would resubscribe the query each time.
  const weekRange = useMemo(() => ({ startDate: Date.now(), endDate: Date.now() + WEEK_MS }), []);
  const calendar = useQuery(api.calendar.getCalendarRange, weekRange);
  const weekPrograms = (
    calendar?.filter((item): item is ProgramOccurrence => item.type === 'program') ?? []
  ).slice(0, 8);

  // Church events and the member's own department and clan activities,
  // merged, tagged and audience filtered on the server (M2-06, spec 0035).
  const comingUp = useQuery(api.upcoming.listUpcomingForMember, { limit: 8 });

  // AC-2: Convex's useQuery keeps serving its last known value while
  // offline, so once anything has loaded, offline only needs a banner — the
  // full offline ErrorState is reserved for the no-data-yet case.
  const hasAnyData = [themes, featured, calendar, comingUp].some((v) => v !== undefined);
  if (isOffline && !hasAnyData) {
    return <ErrorState cause="offline" />;
  }

  return (
    <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
      {isOffline && (
        <View style={styles.offlineBannerWrap}>
          <OfflineBanner />
        </View>
      )}

      {/* Greeting */}
      <Animated.View entering={FadeInUp.duration(400).delay(80)} style={styles.greeting}>
        <Text style={[styles.name, { color: Colors.onSurface }]}>
          {greetingName ? `Shalom ${greetingName}` : 'Shalom'}
        </Text>
        <Text style={[styles.date, { color: Colors.outline }]}>{getFormattedDate()}</Text>
      </Animated.View>

      {/* Live now (spec 0019, AC-35) — only while the radio is Live */}
      <LiveNowCard />

      {/* The member's Super T gate (spec 0031, AC-19), only while they hold one */}
      <SuperTGateCard />

      {/* Section 1 — Theme banner (annual + monthly, scripture, cover) */}
      {themes && <ThemeBanner themes={themes} />}

      {/* The Team Leader's welcome and the vision (spec 0029, AC-11), kept by
          Pastoral. Each renders only once it has content. */}
      <WelcomeAndVisionCards />

      {/* Join-the-family invitation — sits just below the monthly theme. Shown
          to visitors (and a review-status card to pending users); renders
          nothing once verified. */}
      <ProfileCompletionBanner />

      {/* Verified but mentorship not confirmed and not asked (spec 0030,
          AC-11). Renders nothing otherwise. */}
      <MentorshipBanner />

      {/* Dismissible invitation to turn on push notifications — shown only in
          the "never-asked" permission state, outside the dismiss cooldown. */}
      <NotificationPermissionBanner />

      {/* Today's devotional — hidden while loading or when none exists */}
      <DevotionalCard />

      {/* Section 2 — This week's programs (Convex: calendar.getCalendarRange) */}
      {weekPrograms.length > 0 && (
        <>
          <Animated.View entering={FadeInUp.duration(400).delay(240)} style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionTitle, { color: Colors.onSurface }]}>This week</Text>
            <Button label="See all" variant="textLink" onPress={() => router.push('/programs')} />
          </Animated.View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cardsRow}>
            {weekPrograms.map((program, index) => (
              <ProgramCard key={program.occurrenceKey} program={program} index={index} />
            ))}
          </ScrollView>
        </>
      )}

      {/* Section 3: Coming up (Convex: upcoming.listUpcomingForMember, spec 0035) */}
      {comingUp && comingUp.length > 0 && (
        <>
          <Animated.View entering={FadeInUp.duration(400).delay(320)} style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionTitle, { color: Colors.onSurface }]}>Coming up</Text>
            <Button label="See all" variant="textLink" onPress={() => router.push('/events')} />
          </Animated.View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cardsRow}>
            {comingUp.map((item, index) => {
              const card = cardFromUpcoming(item);
              return <EventCard key={card.key} item={card} index={index} />;
            })}
          </ScrollView>
        </>
      )}

      {/* Section 4 — Featured events slider */}
      {featured && featured.length > 0 && (
        <>
          <Animated.View entering={FadeInUp.duration(400).delay(360)} style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionTitle, { color: Colors.onSurface }]}>Featured</Text>
          </Animated.View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cardsRow}>
            {featured.map((event, index) => (
              <EventCard key={event._id} item={cardFromEvent(event)} index={index} size="featured" />
            ))}
          </ScrollView>
        </>
      )}

      <View style={{ height: Spacing[8] }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  offlineBannerWrap: {
    paddingHorizontal: Spacing[5],
    paddingTop: Spacing[3],
  },
  greeting: {
    paddingTop: Spacing[5],
    paddingLeft: Spacing[8],
    paddingRight: Spacing[12],
  },
  name: { fontFamily: FontFamily.display, fontSize: 24, lineHeight: 28.8 },
  date: { fontFamily: FontFamily.body, fontSize: 12, lineHeight: 18, marginTop: Spacing[1] },
  section: { paddingHorizontal: Spacing[5], marginTop: Spacing[5] },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing[5],
    marginTop: Spacing[6],
  },
  sectionTitle: { fontFamily: FontFamily.displaySemi, fontSize: 18, lineHeight: 24 },
  sectionLabel: {
    fontFamily: FontFamily.bodySemiBold,
    fontSize: 11,
    lineHeight: 15.4,
    letterSpacing: 0.6,
    marginBottom: Spacing[3],
  },
  cardsRow: {
    paddingLeft: Spacing[5],
    paddingRight: Spacing[3],
    gap: Spacing[3],
    marginTop: Spacing[3],
  },
  // Theme card — heaven gradient (dawn over a worship night)
  themeCardContainer: { borderRadius: Radius.xl, overflow: 'hidden' },
  themeCardContent: { padding: Spacing[5], paddingVertical: Spacing[6] },
  themePill: {
    alignSelf: 'flex-start',
    backgroundColor: '#EDB63C',
    borderRadius: Radius.full,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  themePillText: {
    fontFamily: FontFamily.bodyExtraBold,
    fontSize: 10.5,
    lineHeight: 14,
    letterSpacing: 1.6,
    color: '#0C2154',
  },
  themeTitle: { fontFamily: FontFamily.display, fontSize: 24, lineHeight: 29, color: '#FFFFFF', marginTop: Spacing[3] },
  themeScripture: {
    fontFamily: FontFamily.italic,
    fontSize: 13.5,
    lineHeight: 22,
    color: 'rgba(255,255,255,0.9)',
    marginTop: Spacing[3],
  },
  themeScriptureRef: {
    fontFamily: FontFamily.mono,
    fontSize: 11,
    lineHeight: 15,
    letterSpacing: 1.2,
    color: '#EDB63C',
    marginTop: Spacing[2],
  },
  monthlyCard: { borderRadius: Radius.lg, padding: Spacing[4], marginTop: Spacing[3], ...ShadowE2 },
  monthlyLabel: { fontFamily: FontFamily.bodyExtraBold, fontSize: 10.5, letterSpacing: 1.6, lineHeight: 14 },
  monthlyTitle: { fontFamily: FontFamily.displaySemi, fontSize: 18, lineHeight: 24, marginTop: 6 },
  monthlyScripture: { fontFamily: FontFamily.italic, fontSize: 13, lineHeight: 21, marginTop: Spacing[2] },
  monthlyRef: { fontFamily: FontFamily.body, fontSize: 11, lineHeight: 15.4, marginTop: Spacing[1] },
  // Program cards
  programCard: { width: 200, height: 160, borderRadius: Radius.lg, overflow: 'hidden' },
  programCardImage: { flex: 1, justifyContent: 'flex-end' },
  programCardScrim: {
    backgroundColor: 'rgba(28, 28, 24, 0.7)',
    paddingHorizontal: Spacing[3],
    paddingVertical: Spacing[2],
    borderBottomLeftRadius: Radius.lg,
    borderBottomRightRadius: Radius.lg,
  },
  programCancelledPill: {
    position: 'absolute',
    top: Spacing[2],
    left: Spacing[2],
    borderRadius: Radius.full,
    paddingHorizontal: Spacing[2],
    paddingVertical: 3,
  },
  programCancelledText: {
    fontFamily: FontFamily.bodyExtraBold,
    fontSize: 9,
    letterSpacing: 0.8,
    lineHeight: 12,
    color: '#FFFFFF',
  },
  programCardName: { fontFamily: FontFamily.bodySemiBold, fontSize: 14, lineHeight: 20, color: '#FFFFFF' },
  programCardNameCancelled: { textDecorationLine: 'line-through' },
  programCardTime: { fontFamily: FontFamily.body, fontSize: 11, lineHeight: 15.4, color: 'rgba(255,255,255,0.80)', marginTop: 2 },
  // Event cards
  eventCard: { width: 260, height: 155, borderRadius: Radius.lg, overflow: 'hidden' },
  featuredCard: { width: 300, height: 180, borderRadius: Radius.lg, overflow: 'hidden' },
  eventCardImage: { flex: 1, justifyContent: 'flex-end' },
  eventCardScrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(28, 28, 24, 0.55)',
    borderRadius: Radius.lg,
    padding: Spacing[3],
    justifyContent: 'space-between',
  },
  eventDatePill: { alignSelf: 'flex-start', borderRadius: Radius.full, paddingHorizontal: Spacing[2], paddingVertical: 3 },
  eventDateText: { fontFamily: FontFamily.bodySemiBold, fontSize: 10, lineHeight: 14 },
  eventCardName: { fontFamily: FontFamily.bodySemiBold, fontSize: 15, lineHeight: 20, color: '#FFFFFF' },
  eventCardNameCancelled: { textDecorationLine: 'line-through' },
  eventCardBadges: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing[2] },
  eventCardMeta: { fontFamily: FontFamily.body, fontSize: 11, lineHeight: 16, color: 'rgba(255,255,255,0.80)', marginTop: 2 },
  // Devotional card
  devotionalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing[3],
  },
  devotionalCard: {
    borderRadius: Radius.lg,
    padding: Spacing[4],
  },
  devotionalTitle: {
    fontFamily: FontFamily.displaySemi,
    fontSize: 18,
    lineHeight: 24,
  },
  devotionalScripture: {
    fontFamily: FontFamily.bodySemiBold,
    fontSize: 12,
    lineHeight: 18,
    marginTop: Spacing[1],
  },
  devotionalBody: {
    fontFamily: FontFamily.body,
    fontSize: 14,
    lineHeight: 22.4,
    marginTop: Spacing[2],
  },
});
