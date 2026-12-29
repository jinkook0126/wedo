import type { TextStyle } from 'react-native';

export const palette = {
  bg: '#FAF9F7',
  surface: '#FFFFFF',
  ink: '#293236',
  muted: '#939998',
  line: '#EFEFEA',
  track: '#ECECE6',
  accent: '#E78372',
  soft: '#FCEDE8',
  green: '#618B79',
  greenSoft: '#EDF4EE',
  blue: '#779BAE',
  blueSoft: '#EEF3F7',
} as const;

function textStyle(fontSize: number, fontWeight: TextStyle['fontWeight']): TextStyle {
  return {
    fontSize,
    fontWeight,
    lineHeight: Math.round(fontSize * 1.35),
    letterSpacing: fontSize * -0.02,
    color: palette.ink,
  };
}

export const typography = {
  display: textStyle(36, '800'),
  title: textStyle(28, '800'),
  heading: textStyle(19, '800'),
  body: textStyle(14, '600'),
  caption: textStyle(12, '600'),
  micro: textStyle(10, '700'),
} as const;

export const radius = {
  sm: 7,
  md: 14,
  lg: 22,
  xl: 24,
  pill: 999,
} as const;

export const spacing = {
  screen: 24,
  section: 22,
} as const;

export const shadow = {
  card: '0px 3px 16px 0px rgba(35, 45, 40, 0.04)',
} as const;

export const profileThemes = [
  { id: 'green', label: '초록', color: '#6E917C' },
  { id: 'blue', label: '하늘', color: '#7B8CC0' },
  { id: 'purple', label: '보라', color: '#8B78B4' },
  { id: 'gold', label: '노랑', color: '#C9A04A' },
  { id: 'teal', label: '청록', color: '#4A9A96' },
  { id: 'rose', label: '장미', color: '#C45178' },
  { id: 'orange', label: '주황', color: '#BF6828' },
  { id: 'brown', label: '밤색', color: '#94644F' },
  { id: 'navy', label: '남색', color: '#405E86' },
  { id: 'plum', label: '자두', color: '#893E74' },
] as const;

export type ProfileThemeId = (typeof profileThemes)[number]['id'];

export function profileThemeColor(theme: string | null | undefined) {
  return profileThemes.find((item) => item.id === theme)?.color ?? profileThemes[0].color;
}

export const ddayThemes = [{ id: 'accent', label: '코랄' }, ...profileThemes] as const;
export type Tone = (typeof ddayThemes)[number]['id'];

const personalColors = Object.fromEntries(
  profileThemes.map(({ id, color }) => [id, { fg: color, bg: `${color}20` }]),
) as Record<ProfileThemeId, { fg: string; bg: string }>;

export const toneColors: Record<Tone, { fg: string; bg: string }> = {
  ...personalColors,
  // 기존 디데이 세 색상은 저장 당시의 색조를 유지한다.
  accent: { fg: palette.accent, bg: palette.soft },
  green: { fg: palette.green, bg: palette.greenSoft },
  blue: { fg: palette.blue, bg: palette.blueSoft },
};
