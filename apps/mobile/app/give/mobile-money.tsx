import { useState } from 'react';
import { ScrollView, View, Text, TextInput, Platform, Linking, StyleSheet } from 'react-native';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import Animated, { FadeInUp } from 'react-native-reanimated';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import {
  MOBILE_MONEY_LABELS,
  buildDialCode,
  buildDialUri,
  formatGivingAmount,
  isValidGivingAmount,
} from '@klt-cyber/shared';

import { FontFamily, Spacing, Radius, ShadowE1 } from '@/constants/theme';
import { useThemeColors } from '@/hooks/use-theme-colors';
import { Button } from '@/components/ui/button';
import {
  GiveBoundary,
  GiveFrame,
  GiveLoadError,
  GiveSkeleton,
  SwitchedOffNotice,
  useGiveSelection,
} from '@/components/giving/give-shared';

/**
 * Mobile money (spec 0028, AC-6 to AC-9). The recipient name the network will
 * show comes first, then the amount. On Android the dialer opens with the full
 * code ready; on iPhone the code is copied, because iOS won't prefill `*` or
 * `#`. The app never places the call, and the amount goes nowhere but the
 * member's own dialer or clipboard.
 */
export default function MobileMoneyGiveScreen() {
  return <GiveBoundary>{(retry) => <MobileMoneyContent onRetry={retry} />}</GiveBoundary>;
}

function MobileMoneyContent({ onRetry }: { onRetry: () => void }) {
  const Colors = useThemeColors();
  const router = useRouter();
  const { methodId, categoryId } = useLocalSearchParams<{ methodId: string; categoryId: string }>();
  const { screen, data, method, category, gone } = useGiveSelection(methodId, categoryId);
  const [amount, setAmount] = useState('');
  const [focused, setFocused] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  let body;
  if (screen.state === 'offline') body = <GiveLoadError onRetry={onRetry} />;
  else if (!data) body = <GiveSkeleton />;
  else if (gone || !method || !category || method.details.kind === 'bank') {
    body = <SwitchedOffNotice message="This payment option was just switched off" />;
  } else {
    const details = method.details;
    const network = MOBILE_MONEY_LABELS[details.kind];
    const valid = isValidGivingAmount(amount);
    const code = valid ? buildDialCode(details.dialPattern, details.payNumber, amount) : '';

    async function copyCode(via: 'copy' | 'copy_fallback') {
      await Clipboard.setStringAsync(code);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.push(`/give/guidance?via=${via}&network=${encodeURIComponent(network)}` as Href);
    }

    async function openDialer() {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      try {
        await Linking.openURL(buildDialUri(code));
        router.push(`/give/guidance?via=dialer&network=${encodeURIComponent(network)}` as Href);
      } catch {
        // AC-8: the dialer didn't open, so copy the code instead and say so.
        setNotice("Your phone didn't open the dialer, so the code is copied instead.");
        await copyCode('copy_fallback');
      }
    }

    body = (
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Animated.View entering={FadeInUp.duration(300)} style={[styles.recipient, { backgroundColor: Colors.surfaceLowest }, ShadowE1]}>
          <Text style={[styles.recipientLabel, { color: Colors.onSurfaceVariant }]}>{network} will show:</Text>
          <Text style={[styles.recipientName, { color: Colors.onSurface }]} accessibilityRole="header">
            {details.recipientName}
          </Text>
          <Text style={[styles.recipientNote, { color: Colors.outline }]}>
            The network doesn&apos;t pass your giving category on to the church.
          </Text>
        </Animated.View>

        <Animated.View entering={FadeInUp.duration(300).delay(60)} style={styles.amountBlock}>
          <Text style={[styles.fieldLabel, { color: Colors.onSurfaceVariant }]} nativeID="amount-label">
            Amount for {category.name}
          </Text>
          <View
            style={[
              styles.amountField,
              { backgroundColor: Colors.surfaceLow, borderBottomColor: focused ? Colors.primary : 'transparent' },
            ]}
          >
            <Text style={[styles.currency, { color: Colors.outline }]}>UGX</Text>
            <TextInput
              value={amount ? formatGivingAmount(amount) : ''}
              onChangeText={(text) => {
                // Whole shillings only: digits, no leading zero, at most nine digits.
                setAmount(text.replace(/\D/g, '').replace(/^0+/, '').slice(0, 9));
                setNotice(null);
              }}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              keyboardType="number-pad"
              placeholder="0"
              placeholderTextColor={Colors.faint}
              accessibilityLabelledBy="amount-label"
              accessibilityLabel={`Amount in Uganda shillings for ${category.name}`}
              style={[styles.amountInput, { color: Colors.primaryDeep }]}
            />
          </View>
          <Text style={[styles.hint, { color: Colors.outline }]}>
            Whole shillings. {network} applies its own limits and charges.
          </Text>
        </Animated.View>

        {notice && (
          <Text style={[styles.notice, { color: Colors.onSurface, backgroundColor: Colors.warningLight }]} accessibilityLiveRegion="polite">
            {notice}
          </Text>
        )}

        <View style={styles.actions}>
          {Platform.OS === 'android' ? (
            <>
              <Button label="Open dialer" variant="primary" disabled={!valid} onPress={() => void openDialer()} />
              {/* Some Android dialers open without the full code (AC-8). */}
              <Button label="Copy code" variant="secondary" disabled={!valid} onPress={() => void copyCode('copy')} />
            </>
          ) : (
            <Button label="Copy code" variant="primary" disabled={!valid} onPress={() => void copyCode('copy')} />
          )}
          <Text style={[styles.hint, styles.centred, { color: Colors.outline }]}>
            You press call and enter your PIN yourself. The app never makes the payment.
          </Text>
        </View>
      </ScrollView>
    );
  }

  return <GiveFrame title="Mobile money">{body}</GiveFrame>;
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: Spacing[5],
    paddingTop: Spacing[3],
    paddingBottom: Spacing[8],
  },
  recipient: {
    borderRadius: Radius.xl,
    padding: Spacing[5],
  },
  recipientLabel: {
    fontFamily: FontFamily.bodyMedium,
    fontSize: 13,
    lineHeight: 18,
  },
  recipientName: {
    fontFamily: FontFamily.display,
    fontSize: 26,
    lineHeight: 32,
    marginTop: Spacing[1],
  },
  recipientNote: {
    fontFamily: FontFamily.body,
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: Spacing[3],
  },
  amountBlock: { marginTop: Spacing[6] },
  fieldLabel: {
    fontFamily: FontFamily.bodyMedium,
    fontSize: 13,
    lineHeight: 18,
    marginBottom: Spacing[2],
  },
  amountField: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[3],
    borderRadius: Radius.md,
    paddingHorizontal: Spacing[4],
    height: 64,
    borderBottomWidth: 2,
  },
  currency: {
    fontFamily: FontFamily.mono,
    fontSize: 16,
  },
  amountInput: {
    flex: 1,
    fontFamily: FontFamily.monoBold,
    fontSize: 28,
  },
  hint: {
    fontFamily: FontFamily.body,
    fontSize: 12,
    lineHeight: 17,
    marginTop: Spacing[2],
  },
  centred: { textAlign: 'center' },
  notice: {
    fontFamily: FontFamily.bodyMedium,
    fontSize: 13,
    lineHeight: 19,
    borderRadius: Radius.md,
    padding: Spacing[3],
    marginTop: Spacing[4],
    overflow: 'hidden',
  },
  actions: { marginTop: Spacing[8], gap: Spacing[3] },
});
