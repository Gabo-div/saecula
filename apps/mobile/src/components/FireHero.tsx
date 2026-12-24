import { Image } from 'expo-image';
import { useState, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { View } from 'tamagui';

import { Landing } from '@/components/Landing';

/* eslint-disable @typescript-eslint/no-require-imports -- no *.svg module typings in this project */
const FIRE = require('../../assets/phoenix/fire.svg');
const EMBERS = require('../../assets/phoenix/embers.svg');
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
  heat?: SharedValue<number>;
  children: (size: number) => ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const [{ width, height }, setBox] = useState({ width: 0, height: 0 });
  const size = Math.max(0, Math.min(width * 0.74, height - PANEL_RADIUS - insets.top - 24));

  const fire = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - (heat?.value ?? 1)) * width * FIRE_RATIO * 0.5 }],
  }));
  const embers = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - (heat?.value ?? 1)) * width * EMBERS_RATIO }],
  }));

  return (
    <View flex={1} bg={'#0e0f12' as never} overflow="hidden" onLayout={(e) => setBox(e.nativeEvent.layout)}>
      <Animated.View style={[styles.bottom, { height: width * FIRE_RATIO }, fire]}>
        <Image source={FIRE} style={StyleSheet.absoluteFill} />
      </Animated.View>
      <View position="absolute" t={0} b={PANEL_RADIUS} l={0} r={0} items="center" justify="flex-end" overflow="hidden">
        <Landing size={size} bird={{ x: 0, y: 0, size }}>
          <View position="absolute" b={0} width={size} height={size} rounded={size / 2} bg={'#fdeed0' as never} />
          {children(size)}
        </Landing>
      </View>
      <Animated.View style={[styles.bottom, { height: width * EMBERS_RATIO }, embers]}>
        <Image source={EMBERS} style={StyleSheet.absoluteFill} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0 },
});
