import { Text, type ColorValue } from 'react-native';

import ICONS from './icons.json';

export type IconName = keyof typeof ICONS;

// scripts/icons.py writes the list and the font.
export function Icon({
  name,
  size,
  color,
  onPress,
}: {
  name: IconName;
  size: number;
  color: ColorValue;
  onPress?: () => void;
}) {
  return (
    <Text allowFontScaling={false} onPress={onPress} style={{ fontFamily: 'icons', fontSize: size, color }}>
      {String.fromCodePoint(ICONS[name])}
    </Text>
  );
}
