import { Pressable, StyleSheet, View } from 'react-native';

import { AppIcon } from '@/components/ui/AppIcon';
import { ddayThemes, toneColors, type Tone } from '@/constants/theme';

type Props = { value: Tone; onChange: (value: Tone) => void };

export function DdayColorPicker({ value, onChange }: Props) {
  return (
    <View style={styles.colors} accessibilityRole="radiogroup" accessibilityLabel="디데이 색상">
      {ddayThemes.map(({ id, label }) => (
        <Pressable
          key={id}
          onPress={() => onChange(id)}
          accessibilityRole="radio"
          accessibilityLabel={label}
          accessibilityState={{ checked: id === value }}
          style={styles.target}>
          <View style={[styles.dot, { backgroundColor: toneColors[id].fg }]}>
            {value === id && <AppIcon name="check" color="#FFFFFF" size={14} />}
          </View>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  colors: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    flexShrink: 1,
    justifyContent: 'flex-end',
    maxWidth: 240,
  },
  target: {
    width: 40,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
