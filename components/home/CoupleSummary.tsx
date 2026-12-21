import { StyleSheet, Text, View } from 'react-native';

import { PersonAvatar } from '@/components/story/PersonAvatar';
import { AppIcon } from '@/components/ui/AppIcon';
import { palette } from '@/constants/theme';
import { daysBetween } from '@/lib/date';

const AVATAR_SIZE = 36;

type Props = {
  leftName: string;
  rightName: string;
  startDate: Date;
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

export function CoupleSummary({ leftName, rightName, startDate, today = new Date() }: Props) {
  const since = formatSince(startDate);
  const together = formatTogether(startDate, today);

  return (
    <View
      style={styles.row}
      accessible
      accessibilityLabel={`${leftName}, ${rightName}, ${since}, ${together}`}>
      <View style={styles.avatars}>
        <PersonAvatar name={leftName} size={AVATAR_SIZE} />
        <View style={styles.avatarOverlap}>
          <PersonAvatar name={rightName} size={AVATAR_SIZE} />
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
      <Text style={styles.count}>{together}</Text>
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
    marginLeft: -12,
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
