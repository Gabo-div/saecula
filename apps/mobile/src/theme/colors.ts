import { Platform } from 'react-native';

export * from '@saecula/shared/src/theme/colors';

// Scripture, prayers and the Catechism are set in the serif; everything else is
// Figtree, the default of components/ui's Text.
export const serif = '$serif';

// Our Text picks the font file from the weight; React Native's own Text and
// TextInput need the file's name.
export const FONT = {
  body: 'Figtree_500Medium',
  bold: 'Figtree_700Bold',
  serif: 'SourceSerif4_400Regular',
  serifBold: 'SourceSerif4_600SemiBold',
} as const;

// System monospace, for API keys: a secret is verified character by character,
// which a fixed-width face makes possible.
export const mono = Platform.select({ ios: 'Menlo', default: 'monospace' });
