import type { ConfigContext } from 'expo/config';

export default ({ config }: ConfigContext) => ({
  ...config,
  plugins: [
    ...(config.plugins ?? []),
    [
      'react-native-maps',
      {
        androidGoogleMapsApiKey: process.env.EXPO_PUBLIC_GOOGLE_PLACES_API_KEY,
      },
    ],
    // react-native-maps pulls in WorkManager 2.9.1, whose keep rules don't retain
    // the no-arg constructors it calls by reflection. Without these, R8 strips them
    // and Android release builds crash on launch.
    // https://github.com/react-native-maps/react-native-maps/issues/6044
    [
      'expo-build-properties',
      {
        android: {
          extraProguardRules: [
            '-keep class * extends androidx.room.RoomDatabase { <init>(); }',
            '-keep class * extends androidx.work.InputMerger { <init>(); }',
          ].join('\n'),
        },
      },
    ],
  ],
});
