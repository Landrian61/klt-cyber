import { useState, useCallback } from 'react';
import { View, StyleSheet } from 'react-native';
import { Tabs, useRouter, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useQuery } from 'convex/react';

import { appTabLabel } from '@klt-cyber/shared';

import { useThemeColors } from '@/hooks/use-theme-colors';
import { Spacing } from '@/constants/theme';
import { TopBar } from '@/components/navigation/top-bar';
import { BottomNavigation } from '@/components/navigation/bottom-navigation';
import { AppMenu } from '@/components/navigation/app-menu';
import type { TabName } from '@/components/navigation/bottom-nav-bar';
import { useMyAccount } from '@/hooks/use-my-account';
import { getInitials } from '@/lib/user-display';
import { api } from '@/lib/api';
import { MiniPlayer, MINI_PLAYER_HEIGHT, useMiniPlayerVisible } from '@/components/radio/mini-player';

// The five tabs of SRS §4.6.1 (spec 0035). Their order and labels come from
// `APP_TABS` in packages/shared; everything else lives in the top-bar menu.
const TAB_ROUTES: Record<TabName, string> = {
  home: '/(tabs)',
  radio: '/(tabs)/radio',
  giving: '/(tabs)/giving',
  updates: '/(tabs)/updates',
  community: '/(tabs)/community',
};

function pathnameToTab(pathname: string): TabName {
  if (pathname.includes('radio')) return 'radio';
  if (pathname.includes('giving')) return 'giving';
  if (pathname.includes('updates')) return 'updates';
  if (pathname.includes('community')) return 'community';
  return 'home';
}

export default function TabLayout() {
  const Colors = useThemeColors();
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const [menuOpen, setMenuOpen] = useState(false);
  const { user } = useMyAccount();
  // Resolves to 0 (not undefined) once loaded, including when signed out —
  // see convex/notifications.ts's own doc comment on this query.
  const unreadCount = useQuery(api.notifications.getMyUnreadNotificationCount) ?? 0;

  const activeTab: TabName = pathnameToTab(pathname);

  const handleTabPress = useCallback((tab: TabName) => {
    setMenuOpen(false);
    router.navigate(TAB_ROUTES[tab] as any);
  }, [router]);

  const topBarHeight = insets.top + 56;
  const bottomNavHeight = 56 + insets.bottom;

  // The mini player (spec 0020, AC-5) sits just above the bottom navigation
  // on every tab but Radio, whose hero is the full player. Screens are padded
  // by its height while it shows, so it never covers the end of a list.
  const miniActive = useMiniPlayerVisible();
  const showMini = miniActive && activeTab !== 'radio';
  const sceneBottom = bottomNavHeight + (showMini ? MINI_PLAYER_HEIGHT + Spacing[2] : 0);

  return (
    <View style={[styles.container, { backgroundColor: Colors.surface }]}>
      <TopBar
        title={appTabLabel(activeTab)}
        unreadCount={unreadCount}
        userInitials={getInitials(user)}
        isMenuOpen={menuOpen}
        onMenuPress={() => setMenuOpen((open) => !open)}
      />

      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarStyle: { display: 'none' },
          sceneStyle: {
            backgroundColor: Colors.surface,
            paddingTop: topBarHeight,
            paddingBottom: sceneBottom,
          },
        }}
      >
        <Tabs.Screen name="index" options={{ title: 'Home' }} />
        <Tabs.Screen name="radio" options={{ title: 'Radio' }} />
        <Tabs.Screen name="giving" options={{ title: 'Give' }} />
        <Tabs.Screen name="updates" options={{ title: 'Updates' }} />
        <Tabs.Screen name="community" options={{ title: 'Community' }} />
      </Tabs>

      {showMini && <MiniPlayer bottom={bottomNavHeight + Spacing[2]} />}

      <BottomNavigation activeTab={activeTab} onTabPress={handleTabPress} />

      <AppMenu isOpen={menuOpen} onClose={() => setMenuOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
