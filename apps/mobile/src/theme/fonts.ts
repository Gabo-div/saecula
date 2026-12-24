import { Platform } from 'react-native';

/* eslint-disable @typescript-eslint/no-require-imports -- no *.ttf module typings in this project */
// Loaded when the app starts, except in the Android release, which carries them
// inside: see expo-font in app.json.
export const FONT_FILES: Record<string, number> =
  Platform.OS === 'android' && !__DEV__
    ? {}
    : {
        icons: require('../../assets/icons.ttf'),
        Figtree_500Medium: require('@expo-google-fonts/figtree/500Medium/Figtree_500Medium.ttf'),
        Figtree_500Medium_Italic: require('@expo-google-fonts/figtree/500Medium_Italic/Figtree_500Medium_Italic.ttf'),
        Figtree_600SemiBold: require('@expo-google-fonts/figtree/600SemiBold/Figtree_600SemiBold.ttf'),
        Figtree_700Bold: require('@expo-google-fonts/figtree/700Bold/Figtree_700Bold.ttf'),
        Figtree_800ExtraBold: require('@expo-google-fonts/figtree/800ExtraBold/Figtree_800ExtraBold.ttf'),
        SourceSerif4_400Regular: require('@expo-google-fonts/source-serif-4/400Regular/SourceSerif4_400Regular.ttf'),
        SourceSerif4_400Regular_Italic: require('@expo-google-fonts/source-serif-4/400Regular_Italic/SourceSerif4_400Regular_Italic.ttf'),
        SourceSerif4_600SemiBold: require('@expo-google-fonts/source-serif-4/600SemiBold/SourceSerif4_600SemiBold.ttf'),
      };
