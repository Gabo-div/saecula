import type { TextStyle, ViewStyle } from 'react-native';

// The spacing scale.
const SPACE = { $2: 7, $3: 13, $4: 18, $5: 24, $6: 32, $7: 39, $8: 46 } as const;

const SHORT = {
  bg: 'backgroundColor',
  rounded: 'borderRadius',
  items: 'alignItems',
  justify: 'justifyContent',
  self: 'alignSelf',
  shrink: 'flexShrink',
  text: 'textAlign',
  t: 'top',
  b: 'bottom',
  l: 'left',
  r: 'right',
  p: 'padding',
  px: 'paddingHorizontal',
  py: 'paddingVertical',
  pt: 'paddingTop',
  pb: 'paddingBottom',
  pl: 'paddingLeft',
  pr: 'paddingRight',
  mx: 'marginHorizontal',
  my: 'marginVertical',
  mt: 'marginTop',
  mb: 'marginBottom',
  ml: 'marginLeft',
  mr: 'marginRight',
  minH: 'minHeight',
  minW: 'minWidth',
  maxH: 'maxHeight',
  maxW: 'maxWidth',
} as const satisfies Record<string, keyof TextStyle>;

const LONG = [
  'flex',
  'flexDirection',
  'flexWrap',
  'gap',
  'width',
  'height',
  'position',
  'overflow',
  'opacity',
  'borderWidth',
  'borderColor',
  'borderTopWidth',
  'borderTopColor',
  'borderBottomWidth',
  'borderBottomColor',
  'borderTopLeftRadius',
  'borderTopRightRadius',
  'borderBottomLeftRadius',
  'borderBottomRightRadius',
] as const satisfies (keyof ViewStyle)[];

const TEXT = [
  'color',
  'fontFamily',
  'fontSize',
  'fontStyle',
  'fontWeight',
  'letterSpacing',
  'lineHeight',
  'textDecorationLine',
] as const satisfies (keyof TextStyle)[];

type Space = keyof typeof SPACE;
type Long = (typeof LONG)[number];
type Spaced<T> = { [K in keyof T]?: T[K] | (number extends T[K] ? Space : never) };

export type BoxStyleProps = Spaced<
  Pick<ViewStyle, Long> & { [K in Exclude<keyof typeof SHORT, 'text'>]: ViewStyle[(typeof SHORT)[K]] }
> & { rotate?: string };
export type TextStyleProps = BoxStyleProps & Pick<TextStyle, (typeof TEXT)[number]> & { text?: TextStyle['textAlign'] };

const STYLE = new Map<string, string>([...Object.entries(SHORT), ...[...LONG, ...TEXT].map((name) => [name, name] as const)]);

// Splits the props of a box into its style and the rest.
export function boxProps(props: object, base?: object) {
  const rest: Record<string, unknown> = {};
  const style: Record<string, unknown> = { ...base };
  for (const name in props) {
    const value = props[name as keyof typeof props] as unknown;
    const styleName = STYLE.get(name);
    if (styleName) {
      if (value !== undefined) style[styleName] = SPACE[value as Space] ?? value;
    } else if (name === 'rotate') {
      style.transform = [{ rotate: value }];
    } else {
      rest[name] = value;
    }
  }
  rest.style = rest.style ? [style, rest.style] : style;
  return rest;
}

// Each weight is a font file of its own. See theme/fonts.ts.
const BODY = {
  400: 'Figtree_500Medium',
  500: 'Figtree_500Medium',
  600: 'Figtree_600SemiBold',
  700: 'Figtree_700Bold',
  800: 'Figtree_800ExtraBold',
};
const FACES: Record<string, Record<string, string>> = {
  $body: BODY,
  $serif: {
    400: 'SourceSerif4_400Regular',
    500: 'SourceSerif4_400Regular',
    600: 'SourceSerif4_600SemiBold',
    700: 'SourceSerif4_600SemiBold',
  },
};

export function textProps(props: object) {
  return boxProps(face(props));
}

function face({ fontFamily = '$body', fontWeight = '500', fontStyle, ...props }: TextStyleProps) {
  const file = FACES[fontFamily]?.[fontWeight];
  if (!file) return { ...props, fontFamily, fontWeight, fontStyle };
  return { ...props, fontFamily: fontStyle === 'italic' ? `${file}_Italic` : file };
}
