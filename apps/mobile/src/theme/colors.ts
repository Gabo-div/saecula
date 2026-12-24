import { Platform } from 'react-native';

// ---------------------------------------------------------------------------
// Theme system: neutral surfaces in three modes (dark, AMOLED, light) × five
// accent colours. Components never import fixed colours: they call
// useAppTheme() (src/store/themeStore.ts), which builds an AppTheme from the
// persisted mode + accent.
// ---------------------------------------------------------------------------

export type ThemeMode = 'dark' | 'amoled' | 'light';
export type AccentKey = 'gold' | 'crimson' | 'marian' | 'olive' | 'violet';

// Gold is the inner flame of the phoenix, the mascot; the rest follow the liturgy: red of
// the martyrs, Marian blue, ordinary-time green, Advent/Lent violet. `bright`
// fills buttons in every mode and colours text on dark surfaces; `deep` is the
// same hue dark enough for text on light ones.
export const ACCENTS: Record<AccentKey, { bright: string; deep: string }> = {
  gold: { bright: '#f0b445', deep: '#855600' },
  crimson: { bright: '#e87a68', deep: '#a02e1f' },
  marian: { bright: '#86ade6', deep: '#2e5288' },
  olive: { bright: '#9db866', deep: '#4f6420' },
  violet: { bright: '#b38fd6', deep: '#63417f' },
};

// Fire, whatever the accent. Only the phoenix and the streak wear it.
export const EMBER: ThemeColor = '#ec6324';

export const ACCENT_KEYS = Object.keys(ACCENTS) as AccentKey[];

// Tamagui color props are typed against theme tokens; raw hex/rgba values
// need a loose type to pass through (same trick as `serif` below).
export type ThemeColor = any;

export interface AppTheme {
  mode: ThemeMode;
  bg: ThemeColor;
  bgElevated: ThemeColor; // cards, chips, fields
  raised: ThemeColor; // buttons and marks on top of a card or a sheet
  sheet: ThemeColor; // bottom sheets
  border: ThemeColor;
  text: ThemeColor;
  muted: ThemeColor; // secondary text
  accent: ThemeColor; // text and icons
  fill: ThemeColor; // main buttons and the celebration card
  onFill: ThemeColor;
  segment: ThemeColor; // chosen option of a segmented control
  onSegment: ThemeColor;
  glass: ThemeColor; // translucent button over a picture
  onGlass: ThemeColor;
  scrim: ThemeColor; // dims the screen behind a sheet
  error: ThemeColor;
}

type Surfaces = Omit<AppTheme, 'mode' | 'accent' | 'fill' | 'onFill'>;

const DARK: Surfaces = {
  bg: '#0e0f12',
  bgElevated: '#1b1d22',
  raised: '#2a2d34',
  sheet: '#141619',
  border: '#2b2e35',
  text: '#f6f6f4',
  muted: '#a7aab2',
  segment: '#34373f',
  onSegment: '#f6f6f4',
  glass: 'rgba(24,26,31,0.66)',
  onGlass: '#ffffff',
  scrim: 'rgba(0,0,0,0.62)',
  error: '#f2847a',
};

const SURFACES: Record<ThemeMode, Surfaces> = {
  dark: DARK,
  // Pure black: those pixels stay off.
  amoled: {
    ...DARK,
    bg: '#000000',
    bgElevated: '#15161a',
    raised: '#24262c',
    sheet: '#0c0d0f',
    border: '#212329',
  },
  light: {
    bg: '#f7f7f6',
    bgElevated: '#ffffff',
    raised: '#ebebea',
    sheet: '#f7f7f6',
    border: '#e0e0de',
    text: '#17181c',
    muted: '#5d6069',
    segment: '#17181c',
    onSegment: '#ffffff',
    glass: 'rgba(255,255,255,0.92)',
    onGlass: '#17181c',
    scrim: 'rgba(16,18,24,0.5)',
    error: '#b3261e',
  },
};

const themes = new Map<string, AppTheme>();

// The same choice gives the same object, so memoized components can depend on it.
export function buildTheme(mode: ThemeMode, accentKey: AccentKey): AppTheme {
  const key = `${mode}.${accentKey}`;
  let theme = themes.get(key);
  if (!theme) {
    const { bright, deep } = ACCENTS[accentKey];
    theme = {
      ...SURFACES[mode],
      mode,
      accent: mode === 'light' ? deep : bright,
      fill: bright,
      onFill: '#17181c',
    };
    themes.set(key, theme);
  }
  return theme;
}

// The font families of tamagui.config.ts. Scripture, prayers and the Catechism
// are set in the serif; everything else is Figtree, the default of
// components/ui's Text. Loosely typed because Tamagui only accepts its tokens.
export const serif: any = '$serif';

// Tamagui picks the font file from the weight; React Native's own Text and
// TextInput need the file's name.
export const FONT = {
  body: 'Figtree_500Medium',
  bold: 'Figtree_700Bold',
  serif: 'SourceSerif4_400Regular',
  serifBold: 'SourceSerif4_600SemiBold',
} as const;

// System monospace, for API keys: a secret is verified character by character,
// which a fixed-width face makes possible. Loosely typed for the same reason
// as `serif` above.
export const mono: any = Platform.select({ ios: 'Menlo', default: 'monospace' });
