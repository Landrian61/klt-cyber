import { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Animated, { FadeInUp } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from 'convex/react';
import { superTWeekLabel } from '@klt-cyber/shared';

import { FontFamily, Spacing, Radius } from '@/constants/theme';
import { useThemeColors } from '@/hooks/use-theme-colors';
import { api } from '@/lib/api';

/** The time, rounded to the minute, so the query's args move once a minute. */
function useMinuteClock(): number {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 60_000) * 60_000);
  useEffect(() => {
    const id = setInterval(() => setNow(Math.floor(Date.now() / 60_000) * 60_000), 30_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

/**
 * "Your Super T gate" on Home (spec 0031, AC-19): the day and hour the clan
 * elder gave this member, from the moment they are assigned until the gate
 * ends. Renders nothing for anyone without a gate this week.
 */
export function SuperTGateCard({ delay = 140 }: { delay?: number }) {
  const Colors = useThemeColors();
  const now = useMinuteClock();
  const gate = useQuery(api.superT.getMyGate, { now });

  if (!gate) return null;
  const happening = now >= gate.startsAt;

  return (
    <Animated.View entering={FadeInUp.duration(400).delay(delay)} style={styles.section}>
      <View
        style={[styles.card, { backgroundColor: Colors.surfaceLowest }]}
        accessible
        accessibilityLabel={`Your Super T gate: ${gate.label}${happening ? ', happening now' : ''}`}
      >
        <View style={[styles.icon, { backgroundColor: Colors.primaryLight }]}>
          <Ionicons name="flame-outline" size={20} color={Colors.primary} />
        </View>
        <View style={styles.text}>
          <Text style={[styles.title, { color: Colors.onSurface }]}>Your Super T gate</Text>
          <Text style={[styles.when, { color: Colors.onSurface }]}>{gate.label}</Text>
          <Text style={[styles.body, { color: Colors.onSurfaceVariant }]}>
            {happening
              ? 'Your hour of prayer is happening now.'
              : `Super T of ${superTWeekLabel(gate.weekKey)}. We'll remind you an hour before.`}
          </Text>
        </View>
      </View>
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
  when: {
    fontFamily: FontFamily.bodySemiBold,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 2,
  },
  body: {
    fontFamily: FontFamily.body,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 2,
  },
});
