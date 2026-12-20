import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useAuth } from '@/components/auth/AuthProvider';
import { CoupleConnectSheet } from '@/components/home/CoupleConnectSheet';
import { CoupleSummary } from '@/components/home/CoupleSummary';
import { CoverPhoto } from '@/components/home/CoverPhoto';
import { SoloSummary } from '@/components/home/SoloSummary';
import { TodoChecklist } from '@/components/home/TodoChecklist';
import { UpcomingDays } from '@/components/home/UpcomingDays';
import { useDays } from '@/components/home/DaysProvider';
import { useTodos } from '@/components/memo/TodosProvider';
import { couple } from '@/constants/sample-data';
import { palette, profileThemeColor, spacing } from '@/constants/theme';
import { COVER_OVERLAP } from '@/constants/cover';
import { signedCoverUrl } from '@/lib/cover';
import { supabase } from '@/lib/supabase';

const SHEET_RADIUS = COVER_OVERLAP;

type HomeProfile = {
  nickname: string;
  themeColor: string;
  photo: string | null;
  cover: string | null;
  inviteCode: string;
  paired: boolean;
};

export default function HomeScreen() {
  const { days } = useDays();
  const { session } = useAuth();
  const { reload: reloadTodos } = useTodos();
  const [profile, setProfile] = useState<HomeProfile | null>(null);
  const [connectOpen, setConnectOpen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useFocusEffect(
    useCallback(() => {
      const userId = session?.user.id;
      if (!userId) return;
      void reloadTodos();
      const reloadToken = reloadKey;

      let cancelled = false;
      void (async () => {
        if (reloadToken < 0) return;
        const [{ data: row }, { data: membership }] = await Promise.all([
          supabase
            .from('profiles')
            .select('nickname, theme, avatar_path, cover_path, invite_code')
            .eq('user_id', userId)
            .maybeSingle(),
          supabase.from('couple_members').select('couple_id').eq('user_id', userId).maybeSingle(),
        ]);
        if (cancelled) return;

        let photo: string | null = null;
        if (row?.avatar_path) {
          const signed = await supabase.storage.from('avatars').createSignedUrl(row.avatar_path, 60 * 60);
          photo = signed.data?.signedUrl ?? null;
        }
        const cover = row?.cover_path ? await signedCoverUrl(row.cover_path) : null;
        if (cancelled) return;

        setProfile({
          nickname: row?.nickname?.trim() || '나',
          themeColor: profileThemeColor(row?.theme),
          photo,
          cover,
          inviteCode: row?.invite_code ?? '',
          paired: Boolean(membership?.couple_id),
        });
      })();

      return () => {
        cancelled = true;
      };
    }, [reloadTodos, session?.user.id, reloadKey]),
  );

  const openConnect = () => {
    setConnectOpen(true);
  };

  return (
    <View style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="never"
        showsVerticalScrollIndicator={false}>
        <CoverPhoto uri={profile?.cover} />
        <View style={styles.sheet}>
          {profile?.paired ? (
            <CoupleSummary
              leftName={couple.leftName}
              rightName={couple.rightName}
              startDate={couple.startDate}
            />
          ) : profile ? (
            <SoloSummary
              nickname={profile.nickname}
              photo={profile.photo}
              themeColor={profile.themeColor}
              onConnect={openConnect}
            />
          ) : (
            <View style={styles.summaryPlaceholder} />
          )}
          <UpcomingDays days={days} />
          <TodoChecklist />
        </View>
      </ScrollView>
      <CoupleConnectSheet
        visible={connectOpen}
        inviteCode={profile?.inviteCode ?? ''}
        onClose={() => setConnectOpen(false)}
        onConnected={() => {
          setConnectOpen(false);
          setReloadKey((key) => key + 1);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: palette.bg,
  },
  content: {
    flexGrow: 1,
  },
  sheet: {
    flexGrow: 1,
    marginTop: -SHEET_RADIUS,
    paddingTop: 22,
    paddingHorizontal: spacing.screen,
    paddingBottom: spacing.screen,
    gap: spacing.section,
    borderTopLeftRadius: SHEET_RADIUS,
    borderTopRightRadius: SHEET_RADIUS,
    backgroundColor: palette.bg,
  },
  summaryPlaceholder: {
    height: 42,
  },
});
