import { SymbolView } from 'expo-symbols';
import { ActivityIndicator, Alert, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth, type LoginProvider } from '@/components/auth/AuthProvider';
import { AppIcon } from '@/components/ui/AppIcon';
import { palette } from '@/constants/theme';

const PROVIDERS: {
  id: LoginProvider;
  label: string;
  background: string;
  color: string;
  border?: string;
  mark: string;
  markBackground: string;
  markColor: string;
}[] = [
  {
    id: 'kakao',
    label: '카카오로 계속하기',
    background: '#FEE500',
    color: '#191919',
    mark: 'K',
    markBackground: '#191919',
    markColor: '#FFFFFF',
  },
  {
    id: 'apple',
    label: 'Apple로 계속하기',
    background: '#111111',
    color: '#FFFFFF',
    mark: 'A',
    markBackground: '#FFFFFF',
    markColor: '#111111',
  },
  {
    id: 'google',
    label: 'Google로 계속하기',
    background: '#FFFFFF',
    color: '#191919',
    border: '#E6E6E6',
    mark: 'G',
    markBackground: '#F2F2F2',
    markColor: '#191919',
  },
  {
    id: 'naver',
    label: '네이버로 계속하기',
    background: '#03C75A',
    color: '#FFFFFF',
    mark: 'N',
    markBackground: '#FFFFFF',
    markColor: '#03C75A',
  },
];

export default function LoginScreen() {
  const { signIn, signingIn, ready, memberReady, session, member } = useAuth();
  const checking = !ready || !memberReady || (Boolean(session) && member !== null);

  const start = async (provider: LoginProvider) => {
    if (signingIn) return;
    try {
      await signIn(provider);
    } catch {
      Alert.alert('로그인하지 못했어요', '잠시 후 다시 시도해 주세요.');
    }
  };

  if (checking) {
    return (
      <SafeAreaView edges={['top', 'bottom']} style={styles.safe}>
        <View style={styles.checking}>
          <ActivityIndicator size="large" color={palette.accent} accessibilityLabel="로그인 확인 중" />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.safe}>
      <View style={styles.hero}>
        <View style={styles.logo}>
          <AppIcon name="heartFill" color="#FFFFFF" size={36} />
        </View>
        <Text style={styles.title}>우리의 소소한 일상</Text>
      </View>

      <View style={styles.footer}>
        {PROVIDERS.map((provider) => {
          const busy = signingIn === provider.id;
          return (
            <Pressable
              key={provider.id}
              onPress={() => start(provider.id)}
              disabled={signingIn !== null}
              accessibilityRole="button"
              accessibilityLabel={provider.label}
              accessibilityState={{ disabled: signingIn !== null, busy }}
              style={({ pressed }) => [
                styles.button,
                { backgroundColor: provider.background },
                provider.border ? { borderWidth: 1, borderColor: provider.border } : null,
                (pressed || busy) && styles.pressed,
              ]}>
              <View style={[styles.mark, { backgroundColor: provider.markBackground }]}>
                {provider.id === 'apple' && Platform.OS === 'ios' ? (
                  <SymbolView
                    name={{ ios: 'apple.logo', android: 'phone_iphone', web: 'phone_iphone' }}
                    tintColor={provider.markColor}
                    size={13}
                  />
                ) : (
                  <Text style={[styles.markLabel, { color: provider.markColor }]}>{provider.mark}</Text>
                )}
              </View>
              <Text style={[styles.buttonLabel, { color: provider.color }]}>{provider.label}</Text>
            </Pressable>
          );
        })}
        <Text style={styles.notice}>계속하면 이용약관과 개인정보처리방침에{'\n'}동의하는 것으로 간주돼요</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  checking: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hero: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 22,
    paddingBottom: 48,
  },
  logo: {
    width: 92,
    height: 92,
    borderRadius: 28,
    backgroundColor: palette.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    lineHeight: 28,
    letterSpacing: -0.4,
    color: palette.ink,
  },
  footer: {
    paddingHorizontal: 24,
    paddingBottom: 12,
    gap: 12,
  },
  button: {
    height: 54,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mark: {
    position: 'absolute',
    left: 18,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markLabel: {
    fontSize: 13,
    fontWeight: '800',
    lineHeight: 16,
  },
  buttonLabel: {
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 22,
    letterSpacing: -0.2,
  },
  notice: {
    marginTop: 4,
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 18,
    textAlign: 'center',
    color: palette.muted,
  },
  pressed: {
    opacity: 0.72,
  },
});
