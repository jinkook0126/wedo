import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import 'react-native-reanimated';

import { AuthProvider, useAuthGate } from '@/components/auth/AuthProvider';
import { QueryProvider, QuerySessionSync } from '@/components/QueryProvider';
import { BucketsProvider } from '@/components/memo/BucketsProvider';
import { MemosProvider } from '@/components/memo/MemosProvider';
import { TodosProvider } from '@/components/memo/TodosProvider';
import { StoriesProvider } from '@/components/story/StoriesProvider';
import { useColorScheme } from '@/components/useColorScheme';
import { OverlayHost } from '@/components/ui/OverlayHost';
import { useCalendarPush } from '@/hooks/useCalendarPush';
import { palette } from '@/constants/theme';

export {
  // Catch any errors thrown by the Layout component.
  ErrorBoundary,
} from 'expo-router';

export const unstable_settings = {
  anchor: 'index',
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

  if (!loaded) {
    return null;
  }

  return <RootLayoutNav />;
}

function RootLayoutNav() {
  const colorScheme = useColorScheme();

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      {/* 밝은 화면에서 시계와 상태 아이콘이 보이도록 어두운 전경을 쓴다. */}
      <StatusBar style="dark" />
      <QueryProvider>
        <AuthProvider>
          <QuerySessionSync />
          <OverlayHost>
            <MemosProvider>
              <BucketsProvider>
                <TodosProvider>
                  <StoriesProvider>
                    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
                      <RootNavigator />
                    </ThemeProvider>
                  </StoriesProvider>
                </TodosProvider>
              </BucketsProvider>
            </MemosProvider>
          </OverlayHost>
        </AuthProvider>
      </QueryProvider>
    </GestureHandlerRootView>
  );
}

function RootNavigator() {
  const { settled, root } = useAuthGate();
  useCalendarPush(Boolean(settled && root !== 'login' && root !== 'setup'));

  return (
    <Stack>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="login" options={{ headerShown: false, gestureEnabled: false }} />
      <Stack.Screen
        name="couple-settings"
        options={{
          title: '커플 설정',
          headerTitleAlign: 'center',
          headerBackButtonDisplayMode: 'minimal',
          headerShadowVisible: false,
          headerTintColor: palette.ink,
          headerStyle: { backgroundColor: palette.bg },
          contentStyle: { backgroundColor: palette.bg },
        }}
      />
      <Stack.Screen name="setup" options={{ headerShown: false, gestureEnabled: false }} />
      <Stack.Screen name="auth/callback" options={{ headerShown: false }} />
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
        name="story/tag/[id]"
        options={{
          headerShown: false,
          presentation: 'fullScreenModal',
          animation: 'fade',
          gestureEnabled: false,
          contentStyle: { backgroundColor: '#000000' },
        }}
      />
      <Stack.Screen
        name="story/edit"
        options={{ headerShown: false, contentStyle: { backgroundColor: palette.bg } }}
      />
      <Stack.Screen
        name="story/place-search"
        options={{
          headerShown: false,
          presentation: 'modal',
          contentStyle: { backgroundColor: palette.bg },
        }}
      />
      <Stack.Screen name="modal" options={{ presentation: 'modal' }} />
    </Stack>
  );
}
