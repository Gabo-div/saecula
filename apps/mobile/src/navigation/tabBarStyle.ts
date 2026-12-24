import { useMemo } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppTheme } from '@/store/themeStore';

// A screen that hides the bar has to hand this back to show it again: an
// `undefined` style would replace it with the library's default.
export function useTabBarStyle() {
  const c = useAppTheme();
  const { bottom } = useSafeAreaInsets();
  return useMemo(
    () => ({
      height: 62 + bottom,
      paddingTop: 6,
      backgroundColor: c.bg,
      borderTopColor: c.border,
      borderTopWidth: 1,
    }),
    [bottom, c.bg, c.border],
  );
}
