import { useState } from 'react';
import { ScrollView, View, Text, Pressable, StyleSheet } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeInUp, useSharedValue, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { MOBILE_MONEY_LABELS } from '@klt-cyber/shared';

import { FontFamily, Spacing, Radius, Duration, ShadowE1 } from '@/constants/theme';
import { useThemeColors } from '@/hooks/use-theme-colors';
import { Button } from '@/components/ui/button';
import {
  GiveBeingUpdated,
  GiveBoundary,
  GiveLoadError,
  GiveSkeleton,
  giveStyles,
  isBeingUpdated,
  useGiveScreen,
  type GiveMethod,
} from '@/components/giving/give-shared';

/**
 * The Give tab (spec 0028, AC-1 to AC-3, AC-11, AC-12).
 *
 * The member picks one category and one payment method from what Finance has
 * switched on, live from Convex, then continues to that method's screen.
 * Nothing is recorded: the app never sees an amount, a giver or a payment.
 */
export default function GiveTabScreen() {
  return <GiveBoundary>{(retry) => <GiveTabContent onRetry={retry} />}</GiveBoundary>;
}

function GiveTabContent({ onRetry }: { onRetry: () => void }) {
  const Colors = useThemeColors();
  const router = useRouter();
  const screen = useGiveScreen();
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [methodId, setMethodId] = useState<string | null>(null);

  if (screen.state === 'loading') return <GiveSkeleton />;
  if (screen.state === 'offline') return <GiveLoadError onRetry={onRetry} />;
  const { data } = screen;
  if (isBeingUpdated(data)) return <GiveBeingUpdated />;

  // A selection Finance has since switched off simply isn't there any more
  // (AC-2): derived from the live lists, so nothing stale stays selected.
  const category = data.categories.find((c) => c.id === categoryId) ?? null;
  const method = data.methods.find((m) => m.id === methodId) ?? null;

  function next() {
    if (!category || !method) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const screen = method.kind === 'bank' ? '/give/bank' : '/give/mobile-money';
    router.push(`${screen}?methodId=${method.id}&categoryId=${category.id}` as Href);
  }

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <Animated.View entering={FadeInUp.duration(300)} style={giveStyles.screenPad}>
        <Text style={[styles.lead, { color: Colors.onSurfaceVariant }]}>
          Choose what you are giving towards and how. You complete the payment with your bank or on
          your phone, outside the app.
        </Text>
      </Animated.View>

      <Animated.View entering={FadeInUp.duration(300).delay(60)} style={[giveStyles.screenPad, styles.section]}>
        <Text style={[giveStyles.sectionTitle, { color: Colors.onSurface }]} accessibilityRole="header">
          What are you giving towards?
        </Text>
        <View style={styles.list} accessibilityRole="radiogroup">
          {data.categories.map((c) => (
            <ChoiceCard
              key={c.id}
              title={c.name}
              subtitle={c.description}
              selected={c.id === category?.id}
              onPress={() => setCategoryId(c.id)}
            />
          ))}
        </View>
      </Animated.View>

      <Animated.View entering={FadeInUp.duration(300).delay(120)} style={[giveStyles.screenPad, styles.section]}>
        <Text style={[giveStyles.sectionTitle, { color: Colors.onSurface }]} accessibilityRole="header">
          How would you like to give?
        </Text>
        <View style={styles.list} accessibilityRole="radiogroup">
          {data.methods.map((m) => (
            <ChoiceCard
              key={m.id}
              icon={m.kind === 'bank' ? 'business-outline' : 'phone-portrait-outline'}
              title={methodTitle(m)}
              subtitle={methodSubtitle(m)}
              selected={m.id === method?.id}
              onPress={() => setMethodId(m.id)}
            />
          ))}
        </View>
      </Animated.View>

      <View style={[giveStyles.screenPad, styles.section]}>
        <Button label="Continue" variant="primary" disabled={!category || !method} onPress={next} />
      </View>
    </ScrollView>
  );
}

function methodTitle(method: GiveMethod): string {
  return method.details.kind === 'bank' ? method.details.bankName : `${MOBILE_MONEY_LABELS[method.details.kind]} Mobile Money`;
}

function methodSubtitle(method: GiveMethod): string {
  return method.details.kind === 'bank'
    ? `Bank transfer to ${method.details.accountName}`
    : `Pay ${method.details.recipientName} from your phone`;
}

function ChoiceCard({
  title,
  subtitle,
  selected,
  onPress,
  icon,
}: {
  title: string;
  subtitle?: string;
  selected: boolean;
  onPress: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  const Colors = useThemeColors();
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <Animated.View style={animated}>
      <Pressable
        onPressIn={() => { scale.value = withTiming(0.98, { duration: Duration.fast }); }}
        onPressOut={() => { scale.value = withTiming(1, { duration: 150 }); }}
        onPress={() => {
          Haptics.selectionAsync();
          onPress();
        }}
        style={[
          styles.card,
          { backgroundColor: selected ? Colors.primaryFixedDim : Colors.surfaceLowest },
          !selected && ShadowE1,
        ]}
        accessibilityRole="radio"
        accessibilityState={{ selected, checked: selected }}
        accessibilityLabel={subtitle ? `${title}. ${subtitle}` : title}
      >
        {icon && (
          <View style={[styles.cardIcon, { backgroundColor: selected ? Colors.surfaceLowest : Colors.primaryLight }]}>
            <Ionicons name={icon} size={20} color={Colors.primary} />
          </View>
        )}
        <View style={{ flex: 1 }}>
          <Text style={[styles.cardTitle, { color: selected ? Colors.primaryDeep : Colors.onSurface }]}>{title}</Text>
          {subtitle ? (
            <Text style={[styles.cardSubtitle, { color: Colors.onSurfaceVariant }]}>{subtitle}</Text>
          ) : null}
        </View>
        <Ionicons
          name={selected ? 'radio-button-on' : 'radio-button-off'}
          size={22}
          color={selected ? Colors.primary : Colors.faint}
        />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { paddingTop: Spacing[5], paddingBottom: Spacing[8] },
  lead: {
    fontFamily: FontFamily.body,
    fontSize: 14,
    lineHeight: 21,
  },
  section: { marginTop: Spacing[6] },
  list: { gap: Spacing[3] },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[3],
    minHeight: 56,
    borderRadius: Radius.lg,
    paddingVertical: Spacing[3],
    paddingHorizontal: Spacing[4],
  },
  cardIcon: {
    width: 40,
    height: 40,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    fontFamily: FontFamily.bodySemiBold,
    fontSize: 15,
    lineHeight: 22,
  },
  cardSubtitle: {
    fontFamily: FontFamily.body,
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 2,
  },
});
