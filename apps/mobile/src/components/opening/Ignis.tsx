import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { bump, mix, overshoot, seg } from '@/lib/motion';

import { LEAP, SPREAD, type Motion } from './motion';

/* eslint-disable @typescript-eslint/no-require-imports -- no *.svg module typings in this project */
const ART = {
  feather: require('../../../assets/phoenix/parts/feather.svg'),
  featherDark: require('../../../assets/phoenix/parts/feather-dark.svg'),
  crest: require('../../../assets/phoenix/parts/crest.svg'),
  crestDark: require('../../../assets/phoenix/parts/crest-dark.svg'),
  trunk: require('../../../assets/phoenix/parts/trunk.svg'),
  head: require('../../../assets/phoenix/parts/head.svg'),
  eye: require('../../../assets/phoenix/parts/eye.svg'),
  joy: require('../../../assets/phoenix/parts/joy.svg'),
};
/* eslint-enable @typescript-eslint/no-require-imports */

// All the measures are those of the drawings in assets/phoenix, on a canvas that
// starts here and is this big.
const CANVAS = { x: -46, y: -14, size: 580 };

const place = (x: number, y: number, width: number, height: number, unit: number) => ({
  position: 'absolute' as const,
  left: (x - CANVAS.x) * unit,
  top: (y - CANVAS.y) * unit,
  width: width * unit,
  height: height * unit,
});

// [degrees away from upright, length], from the top of each wing to the bottom.
const DARK = [
  [-2, 250],
  [20, 292],
  [42, 304],
  [64, 290],
  [86, 250],
];
const LIGHT = [
  [9, 270],
  [31, 296],
  [53, 296],
  [75, 270],
  [98, 214],
];
const WINGS = [
  { side: -1, x: 176, y: 424 },
  { side: 1, x: 372, y: 416 },
];
const FEATHERS = [
  { image: ART.featherDark, feathers: DARK },
  { image: ART.feather, feathers: LIGHT },
].flatMap(({ image, feathers }) =>
  WINGS.flatMap((wing) => feathers.map(([angle, length], order) => ({ ...wing, image, angle, length, order }))),
);

const CREST = [
  { image: ART.crestDark, x: 300, y: 112, angle: -50, length: 98 },
  { image: ART.crest, x: 302, y: 114, angle: -35, length: 96 },
  { image: ART.crest, x: 342, y: 104, angle: 22, length: 84 },
  { image: ART.crest, x: 322, y: 106, angle: -6, length: 112 },
];

// Trunk, head and both eyes on top of the feathers.
export const IGNIS_PICTURES = FEATHERS.length + CREST.length + 4;

interface PartProps<T> {
  part: T;
  unit: number;
  motion: Motion;
  onLoadEnd: () => void;
}

// The wings hang behind him as he shoots up, open one feather after another, and
// beat with the tips always a little late.
function Feather({ part, unit, motion, onLoadEnd }: PartProps<(typeof FEATHERS)[number]>) {
  const { side, angle, length, order } = part;
  const style = useAnimatedStyle(() => {
    const at = SPREAD + order * 38;
    const open = overshoot(seg(motion.clock.value, at, at + 560), 1.9);
    const beating = seg(motion.flight.value, 0, 0.12) * (1 - seg(motion.flight.value, 0.6, 0.78));
    const flap = Math.sin(motion.beat.value - order * 0.32) * mix(3, 27, beating);
    const tuck = seg(motion.flight.value, 0.58, 0.8);
    return {
      transform: [
        { rotate: `${side * (mix(132 + angle * 0.3, angle, open) - flap)}deg` },
        { scale: (length / 300) * mix(0.6, 1, open) * (1 - 0.55 * tuck) },
      ],
    };
  });
  return (
    <Animated.View style={[place(part.x - 50, part.y - 310, 100, 320, unit), styles.feather, style]}>
      <Image source={part.image} style={StyleSheet.absoluteFill} onLoadEnd={onLoadEnd} />
    </Animated.View>
  );
}

function CrestFlame({ part, unit, motion, onLoadEnd }: PartProps<(typeof CREST)[number]>) {
  const { angle, length } = part;
  const style = useAnimatedStyle(() => {
    const t = motion.clock.value;
    const up = overshoot(seg(t, SPREAD - 80, SPREAD + 420), 2.4);
    const wind = 22 * bump(seg(motion.flight.value, 0.05, 0.75));
    return {
      transform: [
        { rotate: `${angle * mix(1.5, 1, up) + 5 * Math.sin(t / 120 + angle) - wind}deg` },
        { scaleX: length / 100 },
        { scaleY: (length / 100) * (mix(0.55, 1, up) + 0.07 * Math.sin(t / 90 + angle)) },
      ],
    };
  });
  return (
    <Animated.View style={[place(part.x - 30, part.y - 105, 60, 110, unit), styles.crest, style]}>
      <Image source={part.image} style={StyleSheet.absoluteFill} onLoadEnd={onLoadEnd} />
    </Animated.View>
  );
}

// Ignis with every part on its own joint.
export function Ignis({ size, motion, onLoadEnd }: { size: number; motion: Motion; onLoadEnd: () => void }) {
  const unit = size / CANVAS.size;

  // He looks up as he leaps, and nods once he is there.
  const head = useAnimatedStyle(() => {
    const t = motion.clock.value;
    const look = -15 * bump(seg(t, LEAP, SPREAD + 260)) + 7 * bump(seg(t, SPREAD + 200, SPREAD + 620));
    const settled = 1 - seg(motion.flight.value, 0.6, 0.8);
    return { transform: [{ rotate: `${(look + 2 * Math.sin(motion.beat.value * 0.5)) * settled}deg` }] };
  });
  const smile = (t: number, flight: number) => {
    'worklet';
    return seg(t, SPREAD + 120, SPREAD + 190) * (1 - seg(flight, 0.02, 0.08));
  };
  const eye = useAnimatedStyle(() => ({
    transform: [{ scaleY: 1 - smile(motion.clock.value, motion.flight.value) }],
  }));
  const joy = useAnimatedStyle(() => ({
    transform: [{ scaleY: smile(motion.clock.value, motion.flight.value) }],
  }));

  return (
    <View style={{ width: size, height: size }}>
      {FEATHERS.map((part) => (
        <Feather
          key={`${part.side}${part.length}${part.angle}`}
          part={part}
          unit={unit}
          motion={motion}
          onLoadEnd={onLoadEnd}
        />
      ))}
      <Animated.View style={[StyleSheet.absoluteFill, styles.neck, head]}>
        {CREST.map((part) => (
          <CrestFlame key={part.angle} part={part} unit={unit} motion={motion} onLoadEnd={onLoadEnd} />
        ))}
      </Animated.View>
      <Image source={ART.trunk} style={place(130, 60, 320, 500, unit)} onLoadEnd={onLoadEnd} />
      <Animated.View style={[StyleSheet.absoluteFill, styles.neck, head]}>
        <Image source={ART.head} style={place(250, 78, 196, 144, unit)} onLoadEnd={onLoadEnd} />
        <Animated.View style={[place(312, 122, 60, 60, unit), eye]}>
          <Image source={ART.eye} style={StyleSheet.absoluteFill} onLoadEnd={onLoadEnd} />
        </Animated.View>
        <Animated.View style={[place(312, 122, 60, 60, unit), joy]}>
          <Image source={ART.joy} style={StyleSheet.absoluteFill} onLoadEnd={onLoadEnd} />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

// The joint of each part: the root of the feathers, and the neck under the head.
const styles = StyleSheet.create({
  feather: { transformOrigin: ['50%', '96.875%', 0] },
  crest: { transformOrigin: ['50%', '95.45%', 0] },
  neck: { transformOrigin: ['60%', '35%', 0] },
});
