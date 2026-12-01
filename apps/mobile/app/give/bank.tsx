import { useEffect, useState } from 'react';
import { ScrollView, View, Text, TextInput, StyleSheet } from 'react-native';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import Animated, { FadeInUp } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { buildBankReference } from '@klt-cyber/shared';

import { FontFamily, Spacing, Radius } from '@/constants/theme';
import { useThemeColors } from '@/hooks/use-theme-colors';
import { Button } from '@/components/ui/button';
import {
  CopyRow,
  GiveBoundary,
  GiveFrame,
  GiveLoadError,
  GiveSkeleton,
  SwitchedOffNotice,
  useGiveSelection,
} from '@/components/giving/give-shared';

/**
 * Bank transfer details (spec 0028, AC-4, AC-5): every field with its own
 * copy button, and a ready made reference built by the same shared function
 * the portal previews with. The surname field is prefilled on every visit and
 * never saved or sent anywhere.
 */
export default function BankGiveScreen() {
  return <GiveBoundary>{(retry) => <BankContent onRetry={retry} />}</GiveBoundary>;
}

function BankContent({ onRetry }: { onRetry: () => void }) {
  const Colors = useThemeColors();
  const router = useRouter();
  const { methodId, categoryId } = useLocalSearchParams<{ methodId: string; categoryId: string }>();
  const { screen, data, method, category, gone } = useGiveSelection(methodId, categoryId);
  const [surname, setSurname] = useState('');
  const [prefilled, setPrefilled] = useState(false);
  const [focused, setFocused] = useState(false);

  // Prefilled once per visit from the member's own surname, then theirs to edit.
  useEffect(() => {
    if (data && !prefilled) {
      setSurname(data.defaultSurname);
      setPrefilled(true);
    }
  }, [data, prefilled]);

  let body;
  if (screen.state === 'offline') body = <GiveLoadError onRetry={onRetry} />;
  else if (!data) body = <GiveSkeleton />;
  else if (gone || !method || !category || method.details.kind !== 'bank') {
    body = <SwitchedOffNotice message="This payment option was just switched off" />;
  } else {
    const details = method.details;
    const reference = buildBankReference(data.referenceFormat, category.referenceCode, surname);
    body = (
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <Animated.View entering={FadeInUp.duration(300)}>
          <Text style={[styles.giving, { color: Colors.onSurfaceVariant }]}>
            Giving towards <Text style={{ color: Colors.onSurface, fontFamily: FontFamily.bodySemiBold }}>{category.name}</Text>.
            Copy each detail into your bank app or give it at the counter.
          </Text>
        </Animated.View>

        <Animated.View entering={FadeInUp.duration(300).delay(60)} style={styles.rows}>
          <CopyRow label="Bank" value={details.bankName} />
          <CopyRow label="Account name" value={details.accountName} />
          <CopyRow label="Account number" value={details.accountNumber} mono />
          <CopyRow label="Branch" value={details.branch} />
        </Animated.View>

        {details.note ? (
          <Animated.View entering={FadeInUp.duration(300).delay(100)} style={[styles.note, { backgroundColor: Colors.surfaceLow }]}>
            <Text style={[styles.noteText, { color: Colors.onSurfaceVariant }]}>{details.note}</Text>
          </Animated.View>
        ) : null}

        <Animated.View entering={FadeInUp.duration(300).delay(140)} style={styles.referenceBlock}>
          <Text style={[styles.sectionTitle, { color: Colors.onSurface }]} accessibilityRole="header">
            Reference
          </Text>
          <Text style={[styles.fieldLabel, { color: Colors.onSurfaceVariant }]} nativeID="surname-label">
            Surname for the reference
          </Text>
          <TextInput
            value={surname}
            onChangeText={setSurname}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            autoCapitalize="characters"
            autoCorrect={false}
            autoComplete="off"
            placeholder="Optional"
            placeholderTextColor={Colors.faint}
            accessibilityLabelledBy="surname-label"
            accessibilityLabel="Surname for the reference"
            style={[
              styles.input,
              {
                color: Colors.onSurface,
                backgroundColor: Colors.surfaceLow,
                borderBottomColor: focused ? Colors.primary : 'transparent',
              },
            ]}
          />
          <Text style={[styles.hint, { color: Colors.outline }]}>
            Helps Finance tell whose gift it is. It stays on your phone.
          </Text>
          <View style={styles.rows}>
            <CopyRow label="Reference" value={reference} mono />
          </View>
        </Animated.View>

        <View style={styles.action}>
          <Button
            label="I've copied the details"
            variant="primary"
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              router.push('/give/guidance?via=bank' as Href);
            }}
          />
        </View>
      </ScrollView>
    );
  }

  return <GiveFrame title="Bank transfer">{body}</GiveFrame>;
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: Spacing[5],
    paddingTop: Spacing[3],
    paddingBottom: Spacing[8],
  },
  giving: {
    fontFamily: FontFamily.body,
    fontSize: 14,
    lineHeight: 21,
  },
  rows: { gap: Spacing[3], marginTop: Spacing[4] },
  note: {
    borderRadius: Radius.lg,
    padding: Spacing[4],
    marginTop: Spacing[4],
  },
  noteText: {
    fontFamily: FontFamily.body,
    fontSize: 13,
    lineHeight: 19,
  },
  referenceBlock: { marginTop: Spacing[8] },
  sectionTitle: {
    fontFamily: FontFamily.displaySemi,
    fontSize: 18,
    lineHeight: 24,
    marginBottom: Spacing[3],
  },
  fieldLabel: {
    fontFamily: FontFamily.bodyMedium,
    fontSize: 13,
    lineHeight: 18,
    marginBottom: Spacing[2],
  },
  input: {
    height: 52,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing[4],
    fontFamily: FontFamily.bodySemiBold,
    fontSize: 16,
    borderBottomWidth: 2,
  },
  hint: {
    fontFamily: FontFamily.body,
    fontSize: 12,
    lineHeight: 17,
    marginTop: Spacing[2],
  },
  action: { marginTop: Spacing[8] },
});
