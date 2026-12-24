import { defaultConfig } from '@tamagui/config/v5';
import { animations } from '@tamagui/config/v5-rn';
import { createFont, createTamagui } from 'tamagui';

// On native each weight is its own font file. The names are the ones App.tsx
// loads; a weight that is missing here falls back to the system font.
const body = createFont({
  ...defaultConfig.fonts.body,
  family: 'Figtree_500Medium',
  face: {
    400: { normal: 'Figtree_500Medium', italic: 'Figtree_500Medium_Italic' },
    500: { normal: 'Figtree_500Medium', italic: 'Figtree_500Medium_Italic' },
    600: { normal: 'Figtree_600SemiBold' },
    700: { normal: 'Figtree_700Bold' },
    800: { normal: 'Figtree_800ExtraBold' },
  },
});

const serif = createFont({
  ...defaultConfig.fonts.body,
  family: 'SourceSerif4_400Regular',
  face: {
    400: { normal: 'SourceSerif4_400Regular', italic: 'SourceSerif4_400Regular_Italic' },
    500: { normal: 'SourceSerif4_400Regular', italic: 'SourceSerif4_400Regular_Italic' },
    600: { normal: 'SourceSerif4_600SemiBold' },
    700: { normal: 'SourceSerif4_600SemiBold' },
  },
});

// RN Animated driver (no reanimated); enables the Sheet's snap/animate helpers.
export const tamaguiConfig = createTamagui({
  ...defaultConfig,
  animations,
  fonts: { body, heading: body, serif },
  settings: {
    ...defaultConfig.settings,
  },
});

export type AppConfig = typeof tamaguiConfig;

declare module 'tamagui' {
  // Makes every tamagui import (themes, tokens, shorthands) fully typed.
  interface TamaguiCustomConfig extends AppConfig {}
}

export default tamaguiConfig;
