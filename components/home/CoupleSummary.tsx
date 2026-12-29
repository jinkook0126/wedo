import { StyleSheet, Text, View } from 'react-native';

import { ThemedAvatar } from '@/components/home/ThemedAvatar';
import { AppIcon } from '@/components/ui/AppIcon';
import { palette } from '@/constants/theme';
import { daysBetween } from '@/lib/date';

type Props = {
  leftName: string;
  rightName: string;
  leftPhoto?: string | null;
  rightPhoto?: string | null;
  leftColor: string;
  rightColor: string;
  startDate: Date | null;
  today?: Date;
};

function formatSince(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}.${month}.${day}부터`;
}

function formatTogether(start: Date, today: Date) {
  const days = daysBetween(start, today);
  if (days === 0) return 'D-Day';
  const count = Math.abs(days).toLocaleString('ko-KR');
  return days > 0 ? `D+${count}` : `D-${count}`;
}

export function CoupleSummary({
  leftName,
  rightName,
  leftPhoto,
  rightPhoto,
  leftColor,
  rightColor,
  startDate,
  today = new Date(),
}: Props) {
  const since = startDate ? formatSince(startDate) : '설정에서 사귄 날짜를 선택해 주세요';
  const together = startDate ? formatTogether(startDate, today) : '';

  return (
    <View
      style={styles.row}
      accessible
      accessibilityLabel={`${leftName}, ${rightName}, ${since}, ${together}`}>
      <View style={styles.avatars}>
        <ThemedAvatar uri={leftPhoto} color={leftColor} />
        <View style={styles.avatarOverlap}>
          <ThemedAvatar uri={rightPhoto} color={rightColor} />
        </View>
      </View>
      <View style={styles.text}>
        <View style={styles.names}>
          <Text style={styles.name}>{leftName}</Text>
          <AppIcon name="heartFill" color={palette.accent} size={11} />
          <Text style={styles.name}>{rightName}</Text>
        </View>
        <Text style={styles.since}>{since}</Text>
      </View>
      {together ? <Text style={styles.count}>{together}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatars: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarOverlap: {
    marginLeft: -14,
    zIndex: 1,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  names: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  name: {
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 22,
    letterSpacing: -0.32,
    color: palette.ink,
  },
  since: {
    fontSize: 12,
    fontWeight: '400',
    lineHeight: 16,
    letterSpacing: -0.24,
    color: palette.muted,
  },
  count: {
    fontSize: 22,
    fontWeight: '800',
    lineHeight: 28,
    letterSpacing: -0.44,
    color: palette.accent,
  },
});
