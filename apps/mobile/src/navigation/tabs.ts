import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { RootTabParamList } from '@/navigation/RootTabs';

type Route = keyof RootTabParamList;

export const TABS = ['Home', 'Bible', 'Catechism', 'Explore', 'Calendar'] as const satisfies Route[];
export type TabName = (typeof TABS)[number];

export const TAB_BAR_HEIGHT = 60;
// Between the floating bar and the bottom safe area.
export const TAB_BAR_GAP = 8;

const isTab = (route: Route): route is TabName => (TABS as readonly Route[]).includes(route);

// Prayers, chat, profile and streak have no tab: they open from Home, so Home
// stays lit in them. Sharing opens from a reader and lights none.
export function litTab(route: Route): TabName | null {
  if (isTab(route)) return route;
  return route === 'Share' ? null : 'Home';
}

// The bar floats over the screens. Whatever scrolls under it ends with this much
// room, so its last line can be read.
export function useTabBarSpace(): number {
  return useSafeAreaInsets().bottom + TAB_BAR_GAP + TAB_BAR_HEIGHT + 16;
}
