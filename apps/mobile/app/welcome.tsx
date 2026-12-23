import { View, Text, Pressable, ScrollView, Image, StyleSheet, ActivityIndicator } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from 'convex/react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { FontFamily, Spacing } from '@/constants/theme';
import { useThemeColors } from '@/hooks/use-theme-colors';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';

/**
 * The Team Leader's whole welcome message, opened from Home's Welcome card
 * (spec 0029, AC-11).
 */
export default function WelcomeScreen() {
  const Colors = useThemeColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const content = useQuery(api.homeContent.getHomeContent);

  const header = (
    <View style={styles.header}>
      <Pressable onPress={() => router.back()} hitSlop={12} style={styles.backButton} accessibilityLabel="Go back">
        <Ionicons name="arrow-back" size={24} color={Colors.onSurface} />
      </Pressable>
    </View>
  );

  if (content === undefined) {
    return (
      <View style={[styles.container, { backgroundColor: Colors.surface, paddingTop: insets.top }]}>
        <View style={styles.fallback}>
          <ActivityIndicator color={Colors.primary} />
        </View>
      </View>
    );
  }

  const welcome = content?.welcome ?? null;
  if (!welcome) {
    return (
      <View style={[styles.container, { backgroundColor: Colors.surface, paddingTop: insets.top }]}>
        {header}
        <View style={styles.fallback}>
          <Text style={[styles.fallbackText, { color: Colors.onSurfaceVariant }]}>
            There is no welcome message right now
          </Text>
          <Button label="Go back" variant="ghost" fullWidth={false} onPress={() => router.back()} />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: Colors.surface, paddingTop: insets.top }]}>
      {header}
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing[8] }]}>
        {welcome.photoUrl ? (
          <Image source={{ uri: welcome.photoUrl }} style={styles.photo} accessibilityIgnoresInvertColors />
        ) : null}
        <Text style={[styles.title, { color: Colors.onSurface }]}>Welcome</Text>
        <Text style={[styles.leader, { color: Colors.primary }]}>{welcome.teamLeaderName}</Text>
        <Text style={[styles.body, { color: Colors.onSurface }]}>{welcome.message}</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  fallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing[4],
    paddingHorizontal: Spacing[5],
  },
  fallbackText: { fontFamily: FontFamily.bodySemiBold, fontSize: 16, lineHeight: 24, textAlign: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing[5], paddingVertical: Spacing[2] },
  backButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: Spacing[5], gap: Spacing[3] },
  photo: { width: 96, height: 96, borderRadius: 48 },
  title: { fontFamily: FontFamily.display, fontSize: 24, lineHeight: 30 },
  leader: { fontFamily: FontFamily.bodySemiBold, fontSize: 15, lineHeight: 22 },
  body: { fontFamily: FontFamily.body, fontSize: 16, lineHeight: 26 },
});
