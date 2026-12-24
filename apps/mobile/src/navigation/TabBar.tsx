import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { CommonActions } from '@react-navigation/native';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BottomFade } from '@/components/ui';
import type { RootTabParamList } from '@/navigation/RootTabs';
import { litTab, TAB_BAR_GAP, TAB_BAR_HEIGHT, TABS, useTabBarSpace, type TabName } from '@/navigation/tabs';
import { useAppTheme } from '@/store/themeStore';

type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

const ICONS: Record<TabName, { idle: IconName; lit: IconName }> = {
  Home: { idle: 'home-variant-outline', lit: 'home-variant' },
  Bible: { idle: 'book-cross', lit: 'book-cross' },
  Catechism: { idle: 'book-open-outline', lit: 'book-open' },
  Explore: { idle: 'compass-outline', lit: 'compass' },
  Calendar: { idle: 'calendar-blank-outline', lit: 'calendar-blank' },
};

const SIDE = 16;
const PAD = 5;
const TIMING = { duration: 260, easing: Easing.out(Easing.cubic) };

// A capsule floating over the screens; a mark slides to the tab that is open. A
// screen sends it away with `tabBarStyle: { display: 'none' }`.
export function TabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const c = useAppTheme();
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const { bottom } = useSafeAreaInsets();
  const space = useTabBarSpace();

  const focused = state.routes[state.index];
  const { display } = StyleSheet.flatten(descriptors[focused.key].options.tabBarStyle as ViewStyle) ?? {};
  const hidden = display === 'none';
  const lit = litTab(focused.name as keyof RootTabParamList);

  const barWidth = Math.min(width - SIDE * 2, 480);
  const itemWidth = (barWidth - (PAD + 1) * 2) / TABS.length;
  const index = lit ? TABS.indexOf(lit) : -1;

  const barStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: withTiming(hidden ? space + 40 : 0, TIMING) }],
  }));
  const markStyle = useAnimatedStyle(() => ({
    opacity: withTiming(index < 0 ? 0 : 1, TIMING),
    transform: [{ translateX: withTiming(Math.max(index, 0) * itemWidth, TIMING) }],
  }));

  return (
    <Animated.View style={[styles.overlay, barStyle]} pointerEvents={hidden ? 'none' : 'box-none'}>
      <BottomFade height={space} />
      <View
        style={[
          styles.bar,
          {
            width: barWidth,
            marginBottom: bottom + TAB_BAR_GAP,
            backgroundColor: c.bgElevated,
            borderColor: c.border,
          },
        ]}
      >
        <Animated.View style={[styles.mark, { width: itemWidth, backgroundColor: c.raised }, markStyle]} />
        {TABS.map((name) => {
          const route = state.routes.find((r) => r.name === name)!;
          const on = name === lit;
          return (
            <Pressable
              key={name}
              testID={`tab-${name.toLowerCase()}`}
              accessibilityRole="tab"
              accessibilityLabel={t(`tabs.${name.toLowerCase() as Lowercase<TabName>}`)}
              accessibilityState={{ selected: on }}
              style={({ pressed }) => [styles.item, pressed && { opacity: 0.6 }]}
              onPress={() => {
                // The stacks inside the tabs listen to it to go back to their start.
                const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (route !== focused && !event.defaultPrevented) {
                  navigation.dispatch({ ...CommonActions.navigate(route), target: state.key });
                }
              }}
            >
              <MaterialCommunityIcons
                name={ICONS[name][on ? 'lit' : 'idle']}
                size={26}
                color={on ? c.accent : c.muted}
              />
            </Pressable>
          );
        })}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' },
  bar: {
    height: TAB_BAR_HEIGHT,
    flexDirection: 'row',
    padding: PAD,
    borderRadius: TAB_BAR_HEIGHT / 2,
    borderWidth: 1,
    boxShadow: '0 8px 24px rgba(0, 0, 0, 0.28)',
  },
  mark: { position: 'absolute', left: PAD, top: PAD, bottom: PAD, borderRadius: TAB_BAR_HEIGHT / 2 },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
