import { Image } from 'expo-image';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { curve, type Move } from '@/lib/flight';
import { mix, seg, smooth } from '@/lib/motion';

// eslint-disable-next-line @typescript-eslint/no-require-imports -- no *.svg module typings in this project
const SPARK = require('../../../assets/phoenix/parts/spark.svg');

const SPARKS = Array.from({ length: 10 }, (_, i) => i);

interface Props {
  way: Move;
  // Where the flight starts.
  x: number;
  y: number;
  width: number;
  flight: SharedValue<number>;
}

// Left behind at one point of the way, it falls and goes out.
function TrailSpark({ i, way, x, y, width, flight }: Props & { i: number }) {
  const born = mix(0.16, 0.7, i / SPARKS.length);
  const side = i % 2 ? 1 : -1;
  const style = useAnimatedStyle(() => {
    const age = seg(flight.value, born, born + 0.28);
    if (age === 0 || age === 1) return { opacity: 0 };
    const u = smooth(seg(born, 0.09, 0.8));
    const at = curve(way, u, width);
    const size = mix(1, Math.min(1, way.scale * 1.6), smooth(u));
    return {
      opacity: 1 - age * age,
      transform: [
        { translateX: at.x + side * size * (22 + 26 * age) },
        { translateY: at.y + size * (40 + 80 * age * age) },
        { rotate: `${side * 40 * age}deg` },
        { scale: mix(0.5, 1.2, size) * (1 - 0.7 * age) },
      ],
    };
  });
  return (
    <Animated.View style={[styles.spark, { left: x - 6, top: y - 10 }, style]}>
      <Image source={SPARK} style={StyleSheet.absoluteFill} />
    </Animated.View>
  );
}

export function Trail(props: Props) {
  return SPARKS.map((i) => <TrailSpark key={i} i={i} {...props} />);
}

const styles = StyleSheet.create({ spark: { position: 'absolute', width: 12, height: 21 } });
