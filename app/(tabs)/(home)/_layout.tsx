import { Stack } from 'expo-router';

import { palette } from '@/constants/theme';

export const unstable_settings = {
  initialRouteName: 'index',
};

export default function HomeStack() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: palette.bg },
      }}
    />
  );
}
