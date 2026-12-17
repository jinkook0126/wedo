import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { router, useSegments } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';

import { supabase } from '@/lib/supabase';

WebBrowser.maybeCompleteAuthSession();

export type LoginProvider = 'kakao' | 'apple' | 'google' | 'naver';

const OAUTH_PROVIDER = {
  kakao: 'kakao',
  apple: 'apple',
  google: 'google',
  naver: 'custom:naver',
} as const;

type AuthContextValue = {
  session: Session | null;
  ready: boolean;
  signingIn: LoginProvider | null;
  signIn: (provider: LoginProvider) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [signingIn, setSigningIn] = useState<LoginProvider | null>(null);

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setReady(true);
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const accept = (url: string | null) => {
      if (!url || !isAuthCallback(url)) return;
      void createSessionFromUrl(url).catch(() => undefined);
    };
    void Linking.getInitialURL().then(accept);
    const subscription = Linking.addEventListener('url', ({ url }) => accept(url));
    return () => subscription.remove();
  }, []);

  const signIn = useCallback(async (provider: LoginProvider) => {
    setSigningIn(provider);
    try {
      const redirectTo = Linking.createURL('auth/callback');
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: OAUTH_PROVIDER[provider],
        options: { redirectTo, skipBrowserRedirect: true },
      });
      if (error) throw error;
      if (!data.url) throw new Error('missing oauth url');

      const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
      if (result.type !== 'success') return;
      await createSessionFromUrl(result.url);
    } finally {
      setSigningIn(null);
    }
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
  }, []);

  return (
    <AuthContext.Provider value={{ session, ready, signingIn, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used within AuthProvider');
  return value;
}

export function useAuthGate() {
  const { session, ready } = useAuth();
  const root = useSegments()[0];

  useEffect(() => {
    if (!ready) return;
    if (!session && root !== 'login') {
      router.replace('/login');
      return;
    }
    if (session && (root === 'login' || root === 'auth')) {
      router.replace('/');
    }
  }, [ready, session, root]);

  return root;
}

function isAuthCallback(url: string) {
  return url.includes('auth/callback') || url.includes('code=') || url.includes('access_token=');
}

async function createSessionFromUrl(url: string) {
  const parsed = new URL(url);
  const query = parsed.searchParams;
  const hash = new URLSearchParams(parsed.hash.replace(/^#/, ''));
  const code = query.get('code') ?? hash.get('code');
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) throw error;
    return;
  }

  const accessToken = hash.get('access_token') ?? query.get('access_token');
  const refreshToken = hash.get('refresh_token') ?? query.get('refresh_token');
  if (!accessToken || !refreshToken) throw new Error('missing session');
  const { error } = await supabase.auth.setSession({
    access_token: accessToken,
    refresh_token: refreshToken,
  });
  if (error) throw error;
}
