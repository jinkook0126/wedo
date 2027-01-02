import { useQueryClient } from '@tanstack/react-query';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { clearCoupleData } from '@/components/QueryProvider';
import { useAuth } from '@/components/auth/AuthProvider';
import { InviteShareSheet } from '@/components/home/InviteShareSheet';
import { AppIcon } from '@/components/ui/AppIcon';
import { FormSheet } from '@/components/ui/FormSheet';
import { Avatar, DateEditor, Group, Row, settingsStyles } from '@/components/ui/Settings';
import { palette, profileThemeColor, spacing } from '@/constants/theme';
import { useCoupleDate } from '@/hooks/useCoupleDate';
import { useProfile } from '@/hooks/useProfile';
import { fromDateKey, toDateKey } from '@/lib/date';
import { disconnectCouple, type InviteShareSettings } from '@/lib/invite';
import { coupleQueryKeys, queryKeys } from '@/lib/query-keys';
import { fetchMyShareSettings, updateMyShareSettings } from '@/lib/share';
import { supabase } from '@/lib/supabase';

export default function CoupleSettings() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const { data: profile } = useProfile();
  const partner = profile?.partner;
  const [editing, setEditing] = useState(false);
  const [settingsShares, setSettingsShares] = useState<InviteShareSettings | null>(null);
  const coupleId = profile?.coupleId;
  const coupleDate = useCoupleDate(coupleId);
  const since = coupleDate.data ? fromDateKey(coupleDate.data) : null;
  const [disconnecting, setDisconnecting] = useState(false);
  const [savingSince, setSavingSince] = useState(false);

  const formattedDate = coupleDate.data?.replaceAll('-', '.');
  useFocusEffect(useCallback(() => {
    if (profile && !coupleId) {
      if (router.canGoBack()) router.back();
      else router.replace('/mypage');
    }
  }, [profile, coupleId]));

  const saveSince = async (value: Date) => {
    if (!coupleId || savingSince) return;
    setSavingSince(true);
    setEditing(false);
    try {
      const { data, error } = await supabase
        .from('couples')
        .update({ started_on: toDateKey(value) })
        .eq('id', coupleId)
        .select('started_on')
        .single();
      if (error) throw error;
      const queryKey = queryKeys.coupleDate(coupleId);
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData(queryKey, data.started_on);
    } catch {
      Alert.alert('사귄 날짜를 저장하지 못했어요', '잠시 후 다시 시도해 주세요.');
    } finally {
      setSavingSince(false);
    }
  };

  const openShareSettings = async () => {
    if (!session) return;
    try {
      setSettingsShares(await fetchMyShareSettings(session.user.id));
    } catch {
      Alert.alert('공유 설정을 불러오지 못했어요', '잠시 후 다시 시도해 주세요.');
    }
  };

  const confirmDisconnect = () => {
    const userId = session?.user.id;
    if (!userId || !coupleId || disconnecting) return;
    Alert.alert(
      '커플 연결을 끊을까요?',
      '각자 작성한 기록은 남고, 함께하거나 상대가 맡은 할 일과 일정은 작성자에게 돌아가요. 상대의 앨범·버킷리스트 연결은 해제돼요. 다시 연결해도 이전 기록은 자동으로 공유되지 않아요.',
      [
        { text: '취소', style: 'cancel' },
        {
          text: '연결 끊기',
          style: 'destructive',
          onPress: async () => {
            setDisconnecting(true);
            try {
              await disconnectCouple(coupleId);
              clearCoupleData(queryClient, userId, coupleId);
              void queryClient.invalidateQueries({ queryKey: queryKeys.activeCouple(userId) });
              await queryClient.resetQueries({ queryKey: queryKeys.invite(userId) });
              Alert.alert('커플 연결을 끊었어요');
            } catch {
              void queryClient.invalidateQueries({ queryKey: queryKeys.profile(userId) });
              Alert.alert('연결을 끊지 못했어요', '현재 연결 상태를 확인한 후 다시 시도해 주세요.');
            } finally {
              setDisconnecting(false);
            }
          },
        },
      ],
    );
  };

  if (!coupleId) return null;

  return (
    <SafeAreaView edges={['bottom']} style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <View style={styles.photos}>
            <Avatar size={58} color={profileThemeColor(profile.theme)} uri={profile.photoUrl} />
            <AppIcon name="heart" size={20} color={palette.accent} />
            <Avatar size={58} color={profileThemeColor(partner?.theme)} uri={partner?.photoUrl} />
          </View>
          <Text style={styles.names}>{profile.nickname || '나'} &amp; {partner?.nickname || '상대'}</Text>
          {formattedDate && <Text style={styles.date}>{formattedDate}부터 함께</Text>}
        </View>
        <Group label="커플 정보">
          <Row
            label="사귄 날짜"
            value={
              savingSince ? '저장 중'
                : coupleDate.isPending ? '불러오는 중'
                : coupleDate.isError ? '다시 불러오기'
                : formattedDate ?? '선택 안 함'
            }
            onPress={() => {
              if (coupleDate.isError) void coupleDate.refetch();
              else if (!savingSince && !coupleDate.isPending) setEditing(true);
            }}
          />
          <Row label="데이터 공유" onPress={openShareSettings} last />
        </Group>
        <View style={[settingsStyles.card, styles.disconnect]}>
          <Pressable
            disabled={disconnecting}
            accessibilityRole="button"
            onPress={confirmDisconnect}
            style={({ pressed }) => [settingsStyles.row, pressed && settingsStyles.pressed]}>
            <Text style={[settingsStyles.rowLabel, styles.danger]}>
              {disconnecting ? '연결 해제 중…' : '커플 연결 해제'}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
      <FormSheet visible={editing} onClose={() => setEditing(false)}>
        {editing && (
          <DateEditor
            title="사귄 날짜"
            initial={since ?? new Date()}
            onClose={() => setEditing(false)}
            onSave={saveSince}
          />
        )}
      </FormSheet>
      <InviteShareSheet
        visible={!!settingsShares}
        onClose={() => setSettingsShares(null)}
        confirmLabel="저장"
        pendingLabel="저장 중"
        errorTitle="공유 설정을 저장하지 못했어요"
        errorMessage="잠시 후 다시 시도해 주세요."
        initialShares={settingsShares ?? undefined}
        onConfirm={async (shares) => {
          const userId = session?.user.id;
          if (!userId) throw new Error('signed out');
          await updateMyShareSettings(userId, shares);
          for (const queryKey of coupleQueryKeys(userId)) {
            void queryClient.invalidateQueries({ queryKey });
          }
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: palette.bg },
  content: { flexGrow: 1, paddingHorizontal: spacing.screen, paddingBottom: 16, gap: 32 },
  hero: { alignItems: 'center', paddingTop: 28, gap: 12 },
  photos: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  names: { fontSize: 19, fontWeight: '700', color: palette.ink, textAlign: 'center' },
  date: { fontSize: 15, color: palette.muted },
  disconnect: { marginTop: 'auto' },
  danger: { color: '#CE3939' },
});
