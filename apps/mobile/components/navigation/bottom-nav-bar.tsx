import { useEffect, useRef, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
} from 'react-native-reanimated';

import { APP_TABS, type AppTab, type AppTabKey } from '@klt-cyber/shared';

import { FontFamily } from '@/constants/theme';
import { useThemeColors } from '@/hooks/use-theme-colors';

export type TabName = AppTabKey;

type TabIcon = { icon: keyof typeof Ionicons.glyphMap; iconActive: keyof typeof Ionicons.glyphMap };

// The five tabs and their order come from the shared list (SRS §4.6.1, spec
// 0035, AC-1); only the icons are the app's own.
const TAB_ICONS: Record<TabName, TabIcon> = {
  home: { icon: 'home-outline', iconActive: 'home' },
  radio: { icon: 'radio-outline', iconActive: 'radio' },
  giving: { icon: 'heart-outline', iconActive: 'heart' },
  updates: { icon: 'megaphone-outline', iconActive: 'megaphone' },
  community: { icon: 'people-outline', iconActive: 'people' },
};

type TabItem = AppTab & TabIcon;

const TABS: TabItem[] = APP_TABS.map((tab) => ({ ...tab, ...TAB_ICONS[tab.key] }));

/** Underline width — matches the icon glyph size. */
const INDICATOR_WIDTH = 22;

export interface BottomNavBarProps {
  activeTab: TabName;
  onTabPress: (tab: TabName) => void;
}

function TabButton({
  tab,
  isActive,
  onPress,
}: {
  tab: TabItem;
  isActive: boolean;
  onPress: () => void;
}) {
  const Colors = useThemeColors();
  const isHighlighted = isActive;

  return (
    <Pressable
      onPress={onPress}
      style={styles.tabItem}
      accessibilityRole="tab"
      accessibilityState={{ selected: isHighlighted }}
      accessibilityLabel={tab.label}
    >
      <Ionicons
        name={isHighlighted ? tab.iconActive : tab.icon}
        size={22}
        color={isHighlighted ? Colors.secondary : Colors.outline}
      />

      <Text style={[
        styles.label,
        { color: isHighlighted ? Colors.secondary : Colors.outline },
      ]}>
        {tab.label}
      </Text>

      {/* Transparent slot so the flex `gap` spaces icon, label and the (bar-level)
          sliding underline evenly. The visible line is rendered by BottomNavBar. */}
      <View style={styles.indicatorSlot} />
    </Pressable>
  );
}

export function BottomNavBar({ activeTab, onTabPress }: BottomNavBarProps) {
  const Colors = useThemeColors();
  const [barWidth, setBarWidth] = useState(0);

  // A single underline that travels to the active tab — the movement between
  // tabs is the indicator, giving a clear sense of direction.
  const translateX = useSharedValue(0);
  const isFirstPlacement = useRef(true);

  const activeIndex = Math.max(0, TABS.findIndex((t) => t.key === activeTab));
  const slotWidth = barWidth / TABS.length;

  useEffect(() => {
    if (!barWidth) return;
    const target = activeIndex * slotWidth + (slotWidth - INDICATOR_WIDTH) / 2;
    if (isFirstPlacement.current) {
      // Land under the active tab on first mount without sliding in from the edge.
      translateX.value = target;
      isFirstPlacement.current = false;
    } else {
      translateX.value = withSpring(target, { damping: 20, stiffness: 200, mass: 0.8 });
    }
  }, [activeIndex, slotWidth, barWidth, translateX]);

  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  return (
    <View
      style={[styles.bar, { backgroundColor: Colors.surfaceLowest }]}
      onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
    >
      {barWidth > 0 && (
        <Animated.View
          style={[styles.indicator, { width: INDICATOR_WIDTH, backgroundColor: Colors.secondary }, indicatorStyle]}
          pointerEvents="none"
        />
      )}

      {TABS.map((tab) => (
        <TabButton
          key={tab.key}
          tab={tab}
          isActive={activeTab === tab.key}
          onPress={() => onTabPress(tab.key)}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
    gap: 4,
  },
  label: {
    fontSize: 10,
    lineHeight: 14,
    fontFamily: FontFamily.bodySemiBold,
  },
  // Reserves the line's row in the flex flow (kept in sync with `indicator`).
  indicatorSlot: {
    width: INDICATOR_WIDTH,
    height: 3,
  },
  indicator: {
    position: 'absolute',
    left: 0,
    bottom: 4.5,
    height: 3,
    borderRadius: 2,
  },
});
