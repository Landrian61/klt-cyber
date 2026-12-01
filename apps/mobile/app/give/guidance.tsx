import { ScrollView, View, Text, StyleSheet } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeInUp } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';

import { FontFamily, Spacing, Radius, ShadowE1 } from '@/constants/theme';
import { useThemeColors } from '@/hooks/use-theme-colors';
import { Button } from '@/components/ui/button';
import { GiveFrame } from '@/components/giving/give-shared';

type Via = 'dialer' | 'copy' | 'copy_fallback' | 'bank';

/**
 * What happens next (spec 0028, AC-9, AC-10, M9-07). Honest by design: the
 * app never learns whether a payment went through, so it never says "gift
 * received", never shows an amount as given, and calls no server function.
 * The confirmation comes from MTN, Airtel or the member's bank.
 */
export default function GiveGuidanceScreen() {
  const Colors = useThemeColors();
  const router = useRouter();
  const { via = 'bank', network } = useLocalSearchParams<{ via?: Via; network?: string }>();
  const from = via === 'bank' ? 'your bank' : (network ?? 'your network');

  const steps =
    via === 'dialer'
      ? ['Check the code in your dialer, then press call.', 'Pick your SIM if your phone asks.', 'Enter your PIN to approve the payment.']
      : via === 'bank'
        ? ['Make the transfer in your bank app, or at the counter.', 'Use the reference you copied, so Finance knows what it is for.']
        : ['Open your Phone app.', 'Paste the code into the keypad.', 'Press call, then enter your PIN.'];

  return (
    <GiveFrame title="Finish on your phone">
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Animated.View entering={FadeInUp.duration(300)} style={styles.hero}>
          <View style={[styles.iconCircle, { backgroundColor: Colors.primaryLight }]}>
            <Ionicons name={via === 'bank' ? 'business-outline' : 'call-outline'} size={30} color={Colors.primary} />
          </View>
          <Text style={[styles.title, { color: Colors.onSurface }]} accessibilityRole="header">
            Complete the payment on your phone
          </Text>
          <Text style={[styles.body, { color: Colors.onSurfaceVariant }]}>
            {via === 'copy_fallback'
              ? 'The dialer did not open, so the code is copied. '
              : via === 'copy'
                ? 'The code is copied. '
                : ''}
            Expect a confirmation message from {from} once it goes through.
          </Text>
        </Animated.View>

        <Animated.View entering={FadeInUp.duration(300).delay(80)} style={[styles.steps, { backgroundColor: Colors.surfaceLowest }, ShadowE1]}>
          {steps.map((step, index) => (
            <View key={step} style={styles.step}>
              <View style={[styles.stepNumber, { backgroundColor: Colors.primaryFixedDim }]}>
                <Text style={[styles.stepNumberText, { color: Colors.primaryDeep }]}>{index + 1}</Text>
              </View>
              <Text style={[styles.stepText, { color: Colors.onSurface }]}>{step}</Text>
            </View>
          ))}
        </Animated.View>

        <View style={styles.action}>
          <Button
            label="Done"
            variant="primary"
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.dismissTo('/(tabs)/giving');
            }}
          />
        </View>
      </ScrollView>
    </GiveFrame>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: Spacing[5], paddingTop: Spacing[4], paddingBottom: Spacing[8] },
  hero: { alignItems: 'center', paddingHorizontal: Spacing[4] },
  iconCircle: {
    width: 72,
    height: 72,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing[4],
  },
  title: {
    fontFamily: FontFamily.display,
    fontSize: 24,
    lineHeight: 30,
    textAlign: 'center',
  },
  body: {
    fontFamily: FontFamily.body,
    fontSize: 15,
    lineHeight: 23,
    textAlign: 'center',
    marginTop: Spacing[3],
  },
  steps: { borderRadius: Radius.xl, padding: Spacing[5], marginTop: Spacing[8], gap: Spacing[4] },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing[3] },
  stepNumber: {
    width: 28,
    height: 28,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumberText: { fontFamily: FontFamily.monoBold, fontSize: 13 },
  stepText: { flex: 1, fontFamily: FontFamily.bodyMedium, fontSize: 15, lineHeight: 22, paddingTop: 3 },
  action: { marginTop: Spacing[8] },
});
