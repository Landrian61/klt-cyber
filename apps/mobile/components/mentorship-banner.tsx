import { View, Text, Pressable, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import Animated, { FadeInUp } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';

import { MENTORSHIP_COPY, needsMentorshipNudge } from '@klt-cyber/shared';

import { FontFamily, Spacing, Radius } from '@/constants/theme';
import { useThemeColors } from '@/hooks/use-theme-colors';
import { useMyAccount } from '@/hooks/use-my-account';

/**
 * The Home card that asks a verified member to complete mentorship (spec
 * 0030, AC-11). Shown while they are verified, not confirmed and have no
 * request waiting, by the same rule the monthly reminder uses, so the card and
 * the push never disagree (AC-13). It has no close button: it goes away by
 * itself once they ask for confirmation.
 */
export function MentorshipBanner({ delay = 140 }: { delay?: number }) {
  const Colors = useThemeColors();
  const router = useRouter();
  const { isMember, profile } = useMyAccount();

  if (!isMember || !profile || !needsMentorshipNudge(profile)) return null;

  return (
    <Animated.View entering={FadeInUp.duration(400).delay(delay)} style={styles.section}>
      <Pressable
        onPress={() => router.push('/edit-profile')}
        style={[styles.card, { backgroundColor: Colors.surfaceLowest }]}
        accessibilityRole="button"
        accessibilityLabel={`${MENTORSHIP_COPY.homeCard.title}. Opens Edit profile.`}
      >
        <View style={[styles.icon, { backgroundColor: Colors.primaryLight }]}>
          <Ionicons name="school-outline" size={20} color={Colors.primary} />
        </View>
        <View style={styles.text}>
          <Text style={[styles.title, { color: Colors.onSurface }]}>
            {MENTORSHIP_COPY.homeCard.title}
          </Text>
          <Text style={[styles.body, { color: Colors.onSurfaceVariant }]}>
            {MENTORSHIP_COPY.homeCard.body}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={Colors.outline} />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  section: {
    paddingHorizontal: Spacing[5],
    marginTop: Spacing[5],
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[3],
    borderRadius: Radius.lg,
    padding: Spacing[4],
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1 },
  title: {
    fontFamily: FontFamily.bodySemiBold,
    fontSize: 15,
    lineHeight: 22,
  },
  body: {
    fontFamily: FontFamily.body,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 2,
  },
});
