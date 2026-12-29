import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useAuth } from '@/components/auth/AuthProvider';
import { CoupleConnectSheet } from '@/components/home/CoupleConnectSheet';
import { CoupleSummary } from '@/components/home/CoupleSummary';
import { CoverPhoto } from '@/components/home/CoverPhoto';
import { SoloSummary } from '@/components/home/SoloSummary';
import { TodoChecklist } from '@/components/home/TodoChecklist';
import { UpcomingDays } from '@/components/home/UpcomingDays';
import { useDays } from '@/components/home/DaysProvider';
import { fromDateKey } from '@/lib/date';
import { palette, profileThemeColor, spacing } from '@/constants/theme';
import { COVER_OVERLAP } from '@/constants/cover';
import { useHomePushPermission } from '@/hooks/useCalendarPush';
import { useCoupleDate } from '@/hooks/useCoupleDate';
import { useProfile } from '@/hooks/useProfile';
import { useRefreshOnFocus } from '@/hooks/useRefreshOnFocus';
import { coupleQueryKeys, queryKeys } from '@/lib/query-keys';

const SHEET_RADIUS = COVER_OVERLAP;

export default function HomeScreen() {
  useHomePushPermission();
  const { days } = useDays();
  const { session } = useAuth();
  const userId = session?.user.id ?? '';
  const queryClient = useQueryClient();
  const profileQuery = useProfile();
  const { data: startedOn } = useCoupleDate(profileQuery.data?.coupleId);
  const [connectOpen, setConnectOpen] = useState(false);
  const profile = profileQuery.data
    ? {
        nickname: profileQuery.data.nickname || '나',
        themeColor: profileThemeColor(profileQuery.data.theme),
        photo: profileQuery.data.photoUrl,
        cover: profileQuery.data.coverUrl,
        paired: profileQuery.data.paired,
        partnerName: profileQuery.data.partner?.nickname.trim() || '상대',
        partnerPhoto: profileQuery.data.partner?.photoUrl ?? null,
        partnerThemeColor: profileThemeColor(profileQuery.data.partner?.theme),
      }
    : null;

  useRefreshOnFocus([queryKeys.profile(userId), queryKeys.todos(userId), queryKeys.ddays(userId)]);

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
              leftName={profile.nickname}
              rightName={profile.partnerName}
              leftPhoto={profile.photo}
              rightPhoto={profile.partnerPhoto}
              leftColor={profile.themeColor}
              rightColor={profile.partnerThemeColor}
              startDate={startedOn ? fromDateKey(startedOn) : null}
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
        onClose={() => setConnectOpen(false)}
        onConnected={() => {
          setConnectOpen(false);
          if (!userId) return;
          for (const queryKey of coupleQueryKeys(userId)) {
            void queryClient.invalidateQueries({ queryKey });
          }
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
