import { useState, type ReactNode } from 'react';
import { Animated, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { View } from '@/components/box';
import { Landing } from '@/components/Landing';
import { Picture } from '@/components/Phoenix';

/* eslint-disable @typescript-eslint/no-require-imports -- no *.webp module typings in this project */
const FIRE = require('../../assets/phoenix/pictures/fire.webp');
const EMBERS = require('../../assets/phoenix/pictures/embers.webp');
/* eslint-enable @typescript-eslint/no-require-imports */

// Height over width of each drawing.
const FIRE_RATIO = 1100 / 860;
const EMBERS_RATIO = 190 / 860;

// The rounded panel below covers this much of the fire, and the phoenix stands on it.
export const PANEL_RADIUS = 28;

// The phoenix before a fire made of its own feathers. The halo keeps a red bird
// apart from red flames. `heat`, from 0 to 1, is how far the fire has risen.
export function FireHero({
  heat,
  children,
}: {
  heat?: Animated.AnimatedInterpolation<number>;
  children: (size: number) => ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const [{ width, height }, setBox] = useState({ width: 0, height: 0 });
  const size = Math.max(0, Math.min(width * 0.74, height - PANEL_RADIUS - insets.top - 24));

  // Without heat it sinks this far.
  const sink = (depth: number) => ({
    transform: [{ translateY: heat?.interpolate({ inputRange: [0, 1], outputRange: [depth, 0] }) ?? 0 }],
  });

  return (
    <View flex={1} bg="#0e0f12" overflow="hidden" onLayout={(e) => setBox(e.nativeEvent.layout)}>
      <Animated.View style={[styles.bottom, { height: width * FIRE_RATIO }, sink(width * FIRE_RATIO * 0.5)]}>
        <Picture source={FIRE} style={styles.whole} />
      </Animated.View>
      <View position="absolute" t={0} b={PANEL_RADIUS} l={0} r={0} items="center" justify="flex-end" overflow="hidden">
        <Landing size={size} bird={{ x: 0, y: 0, size }}>
          <View position="absolute" b={0} width={size} height={size} rounded={size / 2} bg="#fdeed0" />
          {children(size)}
        </Landing>
      </View>
      <Animated.View style={[styles.bottom, { height: width * EMBERS_RATIO }, sink(width * EMBERS_RATIO)]}>
        <Picture source={EMBERS} style={styles.whole} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  whole: { width: '100%', height: '100%' },
});
