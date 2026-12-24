import { useIsFocused } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState, type ReactElement, type ReactNode } from 'react';
import { Image, ScrollView, StyleSheet, useWindowDimensions, type RefreshControlProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { View } from '@/components/box';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Text } from '@/components/ui';
import { useTabBarSpace } from '@/navigation/tabs';
import { dayImage, useDayStore } from '@/store/dayStore';
import { useOpeningStore } from '@/store/openingStore';
import { useAppTheme } from '@/store/themeStore';

// Bundled picture, shown when neither the day's curated art nor the fetched
// background loads.
// eslint-disable-next-line @typescript-eslint/no-require-imports -- no *.jpg module typings in this project
export const DEFAULT_PICTURE = require('../../assets/default-hero.jpg');

// Keeps the status bar and the header readable over any picture.
export function HeaderShade() {
  return (
    <LinearGradient
      colors={['rgba(14,15,18,0.6)', 'rgba(14,15,18,0.45)', 'rgba(14,15,18,0)']}
      locations={[0, 0.55, 1]}
      style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 170 }}
      pointerEvents="none"
    />
  );
}

function DayPicture({ height, attribution }: { height: number; attribution?: string }) {
  const c = useAppTheme();
  const light = c.mode === 'light';
  const url = useDayStore((s) => dayImage(s).url);
  const [failed, setFailed] = useState(false);

  // Retry a new day's image instead of staying stuck on the fallback.
  useEffect(() => setFailed(false), [url]);

  return (
    <View
      position="absolute"
      t={0}
      l={0}
      r={0}
      height={height}
      overflow="hidden"
      borderBottomLeftRadius={light ? 28 : 0}
      borderBottomRightRadius={light ? 28 : 0}
    >
      <Image
        source={url && !failed ? { uri: url } : DEFAULT_PICTURE}
        style={StyleSheet.absoluteFill}
        resizeMode="cover"
        // Decoded no bigger than the screen, and with its usual fade (-1) except under the opening.
        resizeMethod="resize"
        fadeDuration={useOpeningStore.getState().done ? -1 : 0}
        onError={() => setFailed(true)}
      />
      <HeaderShade />
      {/* On dark surfaces the picture melts into the page, so the text below
          can start on it. */}
      {!light && (
        <LinearGradient
          colors={[`${c.bg}00`, `${c.bg}e0`, c.bg]}
          locations={[0.62, 0.86, 1]}
          style={StyleSheet.absoluteFill}
        />
      )}
      {attribution && (
        <Text position="absolute" b={light ? 10 : 92} r={16} color="#ffffff" fontSize={10} opacity={0.75}>
          {attribution}
        </Text>
      )}
    </View>
  );
}

// A screen that opens on the picture of the day. `pinned` pushes the content to
// the bottom, leaving the picture all the room that is left over.
export function DayScreen({
  title,
  right,
  pinned = false,
  refreshControl,
  children,
}: {
  title: string;
  right?: ReactNode;
  pinned?: boolean;
  refreshControl?: ReactElement<RefreshControlProps>;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const space = useTabBarSpace();
  const c = useAppTheme();
  const focused = useIsFocused();
  const { height } = useWindowDimensions();
  const attribution = useDayStore((s) => dayImage(s).attribution);
  const [contentY, setContentY] = useState(height * 0.45);

  return (
    <View flex={1} bg={c.bg}>
      {focused && <StatusBar style="light" />}
      <ScrollView
        refreshControl={refreshControl}
        contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 8, paddingBottom: space }}
      >
        <DayPicture height={contentY + (c.mode === 'light' ? -14 : 84)} attribution={attribution} />
        <ScreenHeader title={title} right={right} glass />
        <View flex={pinned ? 1 : undefined} minH={height * (pinned ? 0.22 : 0.28)} />
        <View onLayout={(e) => setContentY(e.nativeEvent.layout.y)}>{children}</View>
      </ScrollView>
    </View>
  );
}
