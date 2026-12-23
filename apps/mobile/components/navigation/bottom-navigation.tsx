import { View, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useThemeColors } from '@/hooks/use-theme-colors';
import { BottomNavBar, type TabName } from '@/components/navigation/bottom-nav-bar';

export interface BottomNavigationProps {
  activeTab: TabName;
  onTabPress: (tab: TabName) => void;
}

// The five tabs on a solid bar over the bottom safe area. There is no More
// panel any more: everything that is not a tab sits in the top-bar menu
// (SRS §4.6.1, spec 0035).
export function BottomNavigation({ activeTab, onTabPress }: BottomNavigationProps) {
  const Colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const barAndSafeAreaHeight = 56 + insets.bottom;

  return (
    <View style={[styles.barContainer, { height: barAndSafeAreaHeight, paddingBottom: insets.bottom, backgroundColor: Colors.surfaceLowest }]}>
      <BottomNavBar activeTab={activeTab} onTabPress={onTabPress} />
    </View>
  );
}

const styles = StyleSheet.create({
  barContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 101,
  },
});
