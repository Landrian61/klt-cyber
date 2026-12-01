import { Stack } from 'expo-router';

import { useThemeColors } from '@/hooks/use-theme-colors';

/**
 * The Give drill down screens (spec 0028). No flow state lives here: each
 * screen reads the live giving details by id, and nothing a member types is
 * kept between screens or sent anywhere.
 */
export default function GiveLayout() {
  const Colors = useThemeColors();

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: Colors.surface },
        animation: 'slide_from_right',
      }}
    >
      <Stack.Screen name="bank" />
      <Stack.Screen name="mobile-money" />
      <Stack.Screen name="guidance" options={{ gestureEnabled: false }} />
    </Stack>
  );
}
