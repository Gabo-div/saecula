import {
  ActivityIndicator,
  Pressable,
  Text as NativeText,
  View as NativeView,
  type ActivityIndicatorProps,
  type PressableProps,
  type TextProps as NativeTextProps,
  type ViewProps,
} from 'react-native';

import { boxProps, textProps, type BoxStyleProps, type TextStyleProps } from '@/lib/boxStyle';

export type BoxProps = ViewProps & BoxStyleProps & { onPress?: PressableProps['onPress']; pressStyle?: { opacity: number } };
export type TextProps = NativeTextProps & TextStyleProps;

const ROW = { flexDirection: 'row' } as const;

function box({ pressStyle, ...props }: BoxProps, base?: object) {
  const native = boxProps(props, base);
  if (!props.onPress) return <NativeView {...native} />;
  const style = native.style as ViewProps['style'];
  // Focusable, it would hide its children from VoiceOver and light up with a keyboard.
  return (
    <Pressable
      accessible={false}
      focusable={false}
      {...native}
      style={pressStyle ? ({ pressed }) => [style, pressed && pressStyle] : style}
    />
  );
}

export const View = (props: BoxProps) => box(props);
export const YStack = View;
export const XStack = (props: BoxProps) => box(props, ROW);

export const Text = (props: TextProps) => <NativeText {...textProps(props)} />;

export function Spinner({ size, color, ...props }: Pick<ActivityIndicatorProps, 'size' | 'color'> & BoxProps) {
  return (
    <View {...props}>
      <ActivityIndicator size={size} color={color} />
    </View>
  );
}
