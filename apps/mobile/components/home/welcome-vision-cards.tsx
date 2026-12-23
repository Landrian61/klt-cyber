import { View, Text, Pressable, Image, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from 'convex/react';
import Animated, { FadeInUp } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';

import { welcomePreview } from '@klt-cyber/shared';

import { FontFamily, Spacing, Radius, ShadowE2 } from '@/constants/theme';
import { useThemeColors } from '@/hooks/use-theme-colors';
import { api } from '@/lib/api';

/**
 * The Team Leader's welcome and the church's vision on Home (spec 0029,
 * AC-11). Pastoral keeps both on the portal; they reach the phone through a
 * live query, so an edit shows without an app release. Each card renders
 * only when its content exists, so a church that hasn't filled them in sees
 * nothing empty.
 */
export function WelcomeAndVisionCards() {
  const content = useQuery(api.homeContent.getHomeContent);
  if (!content) return null;
  return (
    <>
      {content.welcome && <WelcomeCard welcome={content.welcome} />}
      {content.vision && <VisionCard vision={content.vision} />}
    </>
  );
}

type Welcome = { teamLeaderName: string; message: string; photoUrl: string | null };
type Vision = { statement: string; coreValues: { title: string; line?: string }[] };

function WelcomeCard({ welcome }: { welcome: Welcome }) {
  const Colors = useThemeColors();
  const router = useRouter();
  const preview = welcomePreview(welcome.message);

  return (
    <Animated.View entering={FadeInUp.duration(400).delay(160)} style={styles.section}>
      <Text style={[styles.sectionTitle, { color: Colors.onSurface }]}>Welcome</Text>
      <Pressable
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          router.push('/welcome');
        }}
        style={[styles.card, { backgroundColor: Colors.surfaceLowest }, ShadowE2]}
        accessibilityRole="button"
        accessibilityLabel={`Welcome from ${welcome.teamLeaderName}. Read the whole message`}
      >
        <View style={styles.leaderRow}>
          {welcome.photoUrl ? (
            <Image source={{ uri: welcome.photoUrl }} style={styles.photo} accessibilityIgnoresInvertColors />
          ) : null}
          <Text style={[styles.leaderName, { color: Colors.onSurface }]}>{welcome.teamLeaderName}</Text>
        </View>
        <Text style={[styles.body, { color: Colors.onSurfaceVariant }]}>{preview.text}</Text>
        {preview.truncated && (
          <Text style={[styles.more, { color: Colors.primary }]}>Read more</Text>
        )}
      </Pressable>
    </Animated.View>
  );
}

function VisionCard({ vision }: { vision: Vision }) {
  const Colors = useThemeColors();
  return (
    <Animated.View entering={FadeInUp.duration(400).delay(180)} style={styles.section}>
      <Text style={[styles.sectionTitle, { color: Colors.onSurface }]}>Our vision</Text>
      <View style={[styles.card, { backgroundColor: Colors.surfaceLowest }, ShadowE2]}>
        <Text style={[styles.vision, { color: Colors.onSurface }]}>{vision.statement}</Text>
        {vision.coreValues.length > 0 && (
          <View style={styles.values}>
            {vision.coreValues.map((value, index) => (
              <View key={`${index}-${value.title}`} style={styles.valueRow}>
                <Text style={[styles.valueIndex, { color: Colors.primary }]}>{index + 1}</Text>
                <View style={styles.valueText}>
                  <Text style={[styles.valueTitle, { color: Colors.onSurface }]}>{value.title}</Text>
                  {value.line ? (
                    <Text style={[styles.body, { color: Colors.onSurfaceVariant }]}>{value.line}</Text>
                  ) : null}
                </View>
              </View>
            ))}
          </View>
        )}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  section: { paddingHorizontal: Spacing[5], marginTop: Spacing[5], gap: Spacing[3] },
  sectionTitle: { fontFamily: FontFamily.displaySemi, fontSize: 18, lineHeight: 24 },
  card: { borderRadius: Radius.lg, padding: Spacing[4], gap: Spacing[3] },
  leaderRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing[3] },
  photo: { width: 48, height: 48, borderRadius: 24 },
  leaderName: { fontFamily: FontFamily.bodySemiBold, fontSize: 16, lineHeight: 22, flexShrink: 1 },
  body: { fontFamily: FontFamily.body, fontSize: 14, lineHeight: 22.4 },
  more: { fontFamily: FontFamily.bodySemiBold, fontSize: 14, lineHeight: 20 },
  vision: { fontFamily: FontFamily.displaySemi, fontSize: 16, lineHeight: 24 },
  values: { gap: Spacing[3] },
  valueRow: { flexDirection: 'row', gap: Spacing[3] },
  valueIndex: { fontFamily: FontFamily.bodySemiBold, fontSize: 14, lineHeight: 22, width: 18 },
  valueText: { flex: 1, gap: 2 },
  valueTitle: { fontFamily: FontFamily.bodySemiBold, fontSize: 14, lineHeight: 22 },
});
