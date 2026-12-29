import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Constants from 'expo-constants';
import * as notifications from 'expo-notifications';
import type { DevicePushToken, NotificationResponse } from 'expo-notifications';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect } from 'react';
import { Alert, AppState, Linking, Platform } from 'react-native';

import { useAuth } from '@/components/auth/AuthProvider';
import { queryKeys } from '@/lib/query-keys';
import { supabase } from '@/lib/supabase';

const native = Platform.OS === 'ios' || Platform.OS === 'android';
const denied = new Error('Permission denied');

function usePreference() {
  const { session, member } = useAuth();
  const userId = session?.user.id;
  const queryKey = ['calendar-push', userId] as const;
  const query = useQuery({
    queryKey,
    enabled: native && !!userId && member === true,
    queryFn: async () => {
      const { data, error } = await supabase.from('calendar_push_preferences')
        .select('enabled').eq('user_id', userId!).maybeSingle();
      if (error) throw error;
      // null은 아직 수신 여부를 선택하지 않은 계정이다.
      return (data?.enabled ?? null) as boolean | null;
    },
  });
  return { query, queryKey, userId };
}

async function getPermission() {
  if (Platform.OS === 'android') {
    await notifications.setNotificationChannelAsync('calendar', {
      name: '일정 알림',
      importance: notifications.AndroidImportance.HIGH,
    });
  }
  return notifications.getPermissionsAsync();
}

function allowed(permission: notifications.NotificationPermissionsStatus) {
  return permission.granted || permission.ios?.status === notifications.IosAuthorizationStatus.PROVISIONAL;
}

async function register(userId: string, prompt: boolean, devicePushToken?: DevicePushToken) {
  let permission = await getPermission();
  if (prompt && !allowed(permission) && permission.canAskAgain) {
    permission = await notifications.requestPermissionsAsync();
  }
  let token: string | null = null;
  if (allowed(permission)) {
    const projectId = Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId;
    token = (await notifications.getExpoPushTokenAsync({ projectId, devicePushToken })).data;
  }
  const { data } = await supabase.auth.getSession();
  if (data.session?.user.id !== userId) throw new Error('Session changed');
  const { error } = await supabase.rpc('register_calendar_device', { device_token: token });
  if (error) throw error;
  if (!token && prompt) throw denied;
}

export function useHomePushPermission() {
  const { query, userId } = usePreference();
  const client = useQueryClient();
  const enabled = query.data;

  useFocusEffect(useCallback(() => {
    if (!native || !userId || enabled === undefined || enabled === false) return;
    let focused = true;
    async function initialize(id: string) {
      let permission = await getPermission();
      if (!focused) return;
      const ask = permission.status === 'undetermined' && permission.canAskAgain && !allowed(permission);
      if (ask) permission = await notifications.requestPermissionsAsync();
      if (!allowed(permission)) return;

      if (enabled === true) {
        // 다른 기기에서 이미 켠 계정도 이 기기의 최초 허용 직후 등록한다.
        if (ask) await register(id, false);
        return;
      }

      // 권한 요청 중 다른 기기에서 변경한 수신 설정은 덮어쓰지 않는다.
      const { error } = await supabase.from('calendar_push_preferences')
        .upsert({ user_id: id, enabled: true }, { ignoreDuplicates: true });
      if (error) throw error;
      // 설정을 다시 읽은 뒤 useCalendarPush에서 토큰을 등록하고 실패 시 앱 복귀 때 재시도한다.
      await client.invalidateQueries({ queryKey: ['calendar-push', id] });
    }
    void initialize(userId).catch(() => console.warn('일정 알림 초기 설정 실패'));
    return () => { focused = false; };
  }, [client, enabled, userId]));
}

export function useCalendarPushSetting() {
  const { query, queryKey, userId } = usePreference();
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: async (enabled: boolean) => {
      if (!userId) throw new Error('Signed out');
      if (enabled) await register(userId, true);
      const { error } = await supabase.from('calendar_push_preferences')
        .upsert({ user_id: userId, enabled });
      if (error) throw error;
      return enabled;
    },
    onSuccess: (enabled) => client.setQueryData(queryKey, enabled),
    onError: (error) => {
      if (error === denied) {
        Alert.alert('알림 권한이 필요해요', '기기 설정에서 위두의 알림을 허용해 주세요.', [
          { text: '취소', style: 'cancel' },
          { text: '설정 열기', onPress: () => void Linking.openSettings() },
        ]);
      } else {
        Alert.alert('일정 알림을 설정하지 못했어요', '기기 연결 상태를 확인하고 다시 시도해 주세요.');
      }
    },
  });
  return {
    supported: native,
    enabled: query.data ?? false,
    busy: query.isPending || save.isPending,
    toggle: save.mutate,
    failed: query.isError,
    reload: query.refetch,
  };
}

export function useCalendarPush(ready: boolean) {
  const { query, userId } = usePreference();
  const client = useQueryClient();

  useEffect(() => {
    if (!native || !ready || !userId) return;
    const handle = (response: NotificationResponse | null) => {
      const request = response?.notification.request;
      const data = request?.content.data;
      if (!request || data?.type !== 'calendar' || typeof data.date !== 'string' ||
          !/^\d{4}-\d{2}-\d{2}$/.test(data.date)) return;
      void client.invalidateQueries({ queryKey: queryKeys.calendar(userId) });
      router.navigate({ pathname: '/calendar', params: { reminderDate: data.date, reminderId: request.identifier } });
    };
    notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false,
      }),
    });
    const open = (response: NotificationResponse | null) => {
      if (!response) return;
      notifications.clearLastNotificationResponse();
      handle(response);
    };
    const subscription = notifications.addNotificationResponseReceivedListener(open);
    open(notifications.getLastNotificationResponse());
    return () => {
      subscription.remove();
      notifications.setNotificationHandler(null);
    };
  }, [ready, userId, client]);

  useEffect(() => {
    if (!native || !query.data || !userId) return;
    const sync = (token?: DevicePushToken) => {
      void register(userId, false, token).catch(() => console.warn('일정 알림 기기 등록 실패'));
    };
    sync();
    const subscription = notifications.addPushTokenListener(sync);
    const app = AppState.addEventListener('change', (state) => {
      if (state === 'active') sync();
    });
    return () => {
      subscription.remove();
      app.remove();
    };
  }, [query.data, userId]);
}
