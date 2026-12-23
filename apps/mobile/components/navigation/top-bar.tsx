import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FontFamily, Spacing, GoldGradient } from '@/constants/theme';
import { useThemeColors } from '@/hooks/use-theme-colors';
import { Button } from '@/components/ui/button';
import { APP_MENU_LABEL } from '@klt-cyber/shared';

export interface TopBarProps {
  title?: string;
  unreadCount?: number;
  userInitials?: string;
  userPhoto?: string;
  /** Whether the top-bar menu is open (spec 0035, AC-5). */
  isMenuOpen?: boolean;
  /** Opens or closes the top-bar menu. Without it the menu button is hidden. */
  onMenuPress?: () => void;
}

export function TopBar({ title, unreadCount = 0, userInitials = 'U', isMenuOpen = false, onMenuPress }: TopBarProps) {
  const Colors = useThemeColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  return (
    <BlurView intensity={20} tint={Colors.glassTint as 'light'} style={[styles.container, { paddingTop: insets.top, backgroundColor: Colors.glassBackground }]}>
      <View style={styles.bar}>
        {/* Left — logo + page title */}
        <View style={styles.leftGroup}>
          <Image
            source={require('@/assets/images/logo-circle.png')}
            style={styles.logoImage}
            contentFit="contain"
          />
          {title && <Text style={[styles.pageTitle, { color: Colors.onSurface }]}>{title}</Text>}
        </View>

        {/* Right: menu, bell, avatar */}
        <View style={styles.rightGroup}>
          {onMenuPress && (
            <Button
              variant="icon"
              onPress={onMenuPress}
              accessibilityLabel={isMenuOpen ? `${APP_MENU_LABEL}, open` : APP_MENU_LABEL}
              icon={
                <Ionicons
                  name={isMenuOpen ? 'close' : 'menu'}
                  size={24}
                  color={isMenuOpen ? Colors.secondary : Colors.onSurfaceVariant}
                />
              }
            />
          )}

          {/* Notification bell */}
          <Button
            variant="icon"
            onPress={() => router.push('/notifications')}
            accessibilityLabel={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
            icon={
              <View>
                <Ionicons name="notifications-outline" size={22} color={Colors.onSurfaceVariant} />
                {unreadCount > 0 && (
                  <View style={[styles.badge, { backgroundColor: Colors.secondary }]}>
                    <Text style={styles.badgeText}>
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </Text>
                  </View>
                )}
              </View>
            }
          />

          {/* Profile avatar */}
          <Button
            variant="icon"
            onPress={() => router.push('/profile')}
            accessibilityLabel="My profile"
            icon={
              <LinearGradient
                colors={[...GoldGradient.colors]}
                start={GoldGradient.start}
                end={GoldGradient.end}
                style={styles.avatar}
              >
                <Text style={[styles.avatarText, { color: Colors.onPrimary }]}>{userInitials}</Text>
              </LinearGradient>
            }
          />
        </View>
      </View>
    </BlurView>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 100,
  },
  bar: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing[5],
  },
  leftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[3],
  },
  logoImage: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  pageTitle: {
    fontFamily: FontFamily.displaySemi,
    fontSize: 18,
    lineHeight: 24,
  },
  rightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[1],
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -6,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: {
    fontFamily: FontFamily.bodyBold,
    fontSize: 9,
    color: '#FFFFFF',
    lineHeight: 12,
  },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: FontFamily.bodyExtraBold,
    fontSize: 12,
    lineHeight: 16,
  },
});
