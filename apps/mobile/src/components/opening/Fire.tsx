import { Image } from 'expo-image';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { bump, seg, slowDown, smooth } from '@/lib/motion';

import { LEAP, SPREAD, type Motion } from './motion';

/* eslint-disable @typescript-eslint/no-require-imports -- no *.svg or *.webp module typings in this project */
// A loop of flames and sparks that never stop climbing.
const FLAMES = require('../../../assets/phoenix/parts/flames.webp');
const BURST = {
  gold: require('../../../assets/phoenix/parts/burst.svg'),
  orange: require('../../../assets/phoenix/parts/burst-orange.svg'),
};
/* eslint-enable @typescript-eslint/no-require-imports */

// Height over width of the flames.
const RATIO = 456 / 640;

export function Fire({ width, motion, onLoadEnd }: { width: number; motion: Motion; onLoadEnd: () => void }) {
  const height = width * RATIO;
  const style = useAnimatedStyle(() => {
    const t = motion.clock.value;
    const f = motion.flight.value;
    const up = slowDown(seg(t, 0, 800));
    const down = smooth(seg(f, 0.04, 0.5));
    // He draws the flames up as he leaps, and his first beat presses them down.
    const pull = 0.28 * bump(seg(t, LEAP, SPREAD + 300)) - 0.2 * bump(seg(f, 0, 0.3));
    return { transform: [{ translateY: (0.7 * (1 - up) + down) * height }, { scaleY: 1 + pull }] };
  });
  return (
    <Animated.View style={[styles.fire, { height }, style]}>
      <Image source={FLAMES} style={StyleSheet.absoluteFill} onLoadEnd={onLoadEnd} />
    </Animated.View>
  );
}

// Thrown out all around him by the wings as they open. A ring moves as one piece,
// because every piece that moves on its own costs frames.
function Ring({ image, delay, x, y, radius, motion }: { image: number; delay: number } & Around) {
  const style = useAnimatedStyle(() => {
    const age = seg(motion.clock.value, SPREAD + delay, SPREAD + delay + 860);
    if (age === 0 || age === 1) return { opacity: 0 };
    return {
      opacity: 1 - age,
      transform: [
        { translateY: 40 * age * age },
        { rotate: `${(delay - 90) * 0.3 * slowDown(age)}deg` },
        { scale: 0.3 + 0.7 * slowDown(age) },
      ],
    };
  });
  const size = radius * 3.7;
  return (
    <Animated.View style={[styles.ring, { left: x - size / 2, top: y - size / 2, width: size, height: size }, style]}>
      <Image source={image} style={StyleSheet.absoluteFill} />
    </Animated.View>
  );
}

interface Around {
  x: number;
  y: number;
  radius: number;
  motion: Motion;
}

export function Burst(around: Around) {
  return (
    <>
      <Ring image={BURST.gold} delay={50} {...around} />
      <Ring image={BURST.orange} delay={130} {...around} />
    </>
  );
}

const styles = StyleSheet.create({
  fire: { position: 'absolute', left: 0, right: 0, bottom: 0, transformOrigin: ['50%', '100%', 0] },
  ring: { position: 'absolute' },
});
