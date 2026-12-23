import { Text, Pressable, StyleSheet, Modal } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { APP_MENU_ITEMS, type AppMenuKey } from '@klt-cyber/shared';

import { FontFamily, Spacing } from '@/constants/theme';
import { useThemeColors } from '@/hooks/use-theme-colors';

// The items and their routes come from the shared list (SRS §4.6.1, spec
// 0035, AC-5 to AC-7); only the icons are the app's own.
const MENU_ICONS: Record<AppMenuKey, keyof typeof Ionicons.glyphMap> = {
  events: 'calendar-outline',
  tower: 'business-outline',
  library: 'book-outline',
  help: 'help-circle-outline',
};

export interface AppMenuProps {
  isOpen: boolean;
  onClose: () => void;
}

/**
 * The top-bar menu: a panel that drops from under the top bar, over a scrim.
 * A Modal, so Android back closes it (AC-8) and it sits above every screen.
 */
export function AppMenu({ isOpen, onClose }: AppMenuProps) {
  const Colors = useThemeColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const topBarHeight = insets.top + 56;

  const open = (route: string) => {
    onClose();
    router.push(route as never);
  };

  return (
    <Modal visible={isOpen} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      {/* The top bar's own area stays tappable through the modal's top strip:
          a tap there closes the menu, which is what tapping the menu button
          again does (AC-8). */}
      <Pressable style={{ height: topBarHeight }} onPress={onClose} accessibilityLabel="Close menu" />
      <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel="Close menu">
        <Pressable
          style={[styles.panel, { backgroundColor: Colors.surfaceLowest }]}
          onPress={() => undefined}
          accessibilityRole="menu"
        >
          {APP_MENU_ITEMS.map((item, index) => (
            <Pressable
              key={item.key}
              onPress={() => open(item.route)}
              accessibilityRole="menuitem"
              accessibilityLabel={item.label}
              style={({ pressed }) => [
                styles.row,
                index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: Colors.surfaceHigh },
                pressed && { backgroundColor: Colors.surfaceLow },
              ]}
            >
              <Ionicons name={MENU_ICONS[item.key]} size={22} color={Colors.secondary} />
              <Text style={[styles.label, { color: Colors.onSurface }]}>{item.label}</Text>
              <Ionicons name="chevron-forward" size={18} color={Colors.outline} />
            </Pressable>
          ))}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: {
    flex: 1,
    backgroundColor: 'rgba(28, 28, 24, 0.15)',
    paddingHorizontal: Spacing[4],
  },
  panel: {
    marginTop: Spacing[1],
    borderRadius: 16,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing[3],
    paddingHorizontal: Spacing[4],
    minHeight: 52,
  },
  label: {
    flex: 1,
    fontFamily: FontFamily.bodySemiBold,
    fontSize: 15,
    lineHeight: 20,
  },
});
