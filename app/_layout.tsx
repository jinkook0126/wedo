import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import 'react-native-reanimated';

import { MemosProvider } from '@/components/memo/MemosProvider';
import { StoriesProvider } from '@/components/story/StoriesProvider';
import { useColorScheme } from '@/components/useColorScheme';
import { OverlayHost } from '@/components/ui/OverlayHost';
import { palette } from '@/constants/theme';

export {
  // Catch any errors thrown by the Layout component.
  ErrorBoundary,
} from 'expo-router';

export const unstable_settings = {
  // Ensure that reloading on `/modal` keeps a back button present.
  anchor: '(tabs)',
};

// Prevent the splash screen from auto-hiding before asset loading is complete.
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
  });

  // Expo Router uses Error Boundaries to catch errors in the navigation tree.
  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync();
    }
  }, [loaded]);

  if (!loaded) {
    return null;
  }

  return <RootLayoutNav />;
}

function RootLayoutNav() {
  const colorScheme = useColorScheme();

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <OverlayHost>
        <MemosProvider>
          <StoriesProvider>
            <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
              <Stack>
                <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
                <Stack.Screen
                  name="memo/[id]"
                  options={{ headerShown: false, contentStyle: { backgroundColor: palette.bg } }}
                />
                <Stack.Screen
                  name="story/new"
                  options={{ headerShown: false, contentStyle: { backgroundColor: palette.bg } }}
                />
                <Stack.Screen
                  name="story/[id]"
                  options={{ headerShown: false, contentStyle: { backgroundColor: palette.bg } }}
                />
                <Stack.Screen
                  name="story/edit"
                  options={{ headerShown: false, contentStyle: { backgroundColor: palette.bg } }}
                />
                <Stack.Screen name="modal" options={{ presentation: 'modal' }} />
              </Stack>
            </ThemeProvider>
          </StoriesProvider>
        </MemosProvider>
      </OverlayHost>
    </GestureHandlerRootView>
  );
}
