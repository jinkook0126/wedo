import * as Linking from 'expo-linking';
import * as SplashScreen from 'expo-splash-screen';
import * as WebBrowser from 'expo-web-browser';
import { router, useSegments } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';

import { supabase } from '@/lib/supabase';

WebBrowser.maybeCompleteAuthSession();

export type LoginProvider = 'kakao' | 'apple' | 'google';

const OAUTH_PROVIDER = {
  kakao: 'kakao',
  apple: 'apple',
  google: 'google',
} as const;

export type ProfileDraft = {
  nickname: string;
  theme: string;
  birthday: string | null;
  avatarPath: string | null;
};

type AuthContextValue = {
  session: Session | null;
  ready: boolean;
  /** 로그인 사용자의 회원 행 여부. 세션이 없거나 아직 확인 전이면 null. */
  member: boolean | null;
  memberReady: boolean;
  signingIn: LoginProvider | null;
  signIn: (provider: LoginProvider) => Promise<void>;
  signOut: () => Promise<void>;
  createProfile: (draft: ProfileDraft) => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

/** 이번 실행에서 로그인 버튼이나 콜백으로 만들어진 세션. 저장소에서 복원된 세션은 포함하지 않는다. */
let signedInThisRun = false;

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [member, setMember] = useState<boolean | null>(null);
  const [memberReady, setMemberReady] = useState(false);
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
    const userId = session?.user.id;
    if (!ready) return;
    if (!userId) {
      setMember(null);
      setMemberReady(true);
      return;
    }

    let cancelled = false;
    setMember(null);
    setMemberReady(false);
    void supabase
      .from('profiles')
      .select('user_id')
      .eq('user_id', userId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        setMember(error ? null : Boolean(data));
        setMemberReady(true);
      });

    return () => {
      cancelled = true;
    };
  }, [ready, session?.user.id]);

  useEffect(() => {
    const accept = (url: string | null) => {
      if (!url || !isAuthCallback(url)) return;
      signedInThisRun = true;
      void createSessionFromUrl(url).catch(() => {
        signedInThisRun = false;
      });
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
      signedInThisRun = true;
      try {
        await createSessionFromUrl(result.url);
      } catch (error) {
        signedInThisRun = false;
        throw error;
      }
    } finally {
      setSigningIn(null);
    }
  }, []);

  const signOut = useCallback(async () => {
    signedInThisRun = false;
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  }, []);

  const createProfile = useCallback(async (draft: ProfileDraft) => {
    const userId = session?.user.id;
    if (!userId) throw new Error('signed out');
    const row = {
      user_id: userId,
      nickname: draft.nickname,
      theme: draft.theme,
      birthday: draft.birthday,
      avatar_path: draft.avatarPath,
    };

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const { error } = await supabase.from('profiles').insert(row);
      if (!error || (error.code === '23505' && `${error.message} ${error.details ?? ''}`.includes('user_id'))) {
        setMember(true);
        setMemberReady(true);
        return;
      }
      const detail = `${error.message} ${error.details ?? ''}`;
      if (error.code === '23505' && detail.includes('invite_code') && attempt < 4) continue;
      throw error;
    }
  }, [session?.user.id]);

  return (
    <AuthContext.Provider
      value={{ session, ready, member, memberReady, signingIn, signIn, signOut, createProfile }}>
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
  const { session, ready, member, memberReady, signOut } = useAuth();
  const root = useSegments()[0];
  const atHome = root !== 'login' && root !== 'auth' && root !== 'setup' && root !== undefined;
  const settled =
    ready &&
    memberReady &&
    ((!session && root === 'login') ||
      (session && member === null && root === 'login') ||
      (session && member === true && atHome) ||
      (session && member === false && signedInThisRun && root === 'setup'));

  useEffect(() => {
    if (!ready || !memberReady) return;
    if (!session || member === null) {
      if (root !== 'login') router.dismissTo('/login');
      return;
    }
    if (member) {
      if (!atHome) router.replace('/home');
      return;
    }
    if (signedInThisRun) {
      if (root !== 'setup') router.replace('/setup');
      return;
    }
    void signOut().catch(() => undefined);
  }, [ready, memberReady, session, member, root, atHome, signOut]);

  useEffect(() => {
    if (settled) SplashScreen.hideAsync();
  }, [settled]);

  return { root, settled };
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
