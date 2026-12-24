import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { curve, flightTo, type Spot } from '@/lib/flight';
import { bump, mix, overshoot, seg, smooth } from '@/lib/motion';
import { useOpeningStore, type LandingPlace } from '@/store/openingStore';

import { Burst, Fire } from './Fire';
import { Ignis, IGNIS_PICTURES } from './Ignis';
import { BORN, LEAP, SPREAD, type Motion } from './motion';
import { Trail } from './Trail';

const FLIGHT_MS = 1200;
// He has arrived by this part of the flight; the rest is the picture settling.
const ARRIVAL = 0.8;
// By then the app opens anyway: a picture that never loads must not keep it shut.
const PATIENCE_MS = 7000;

const finish = () => useOpeningStore.setState({ done: true });

// Takes over from the empty native splash: a fire rises, Ignis leaps out of it and
// flies to his picture on the first screen, which has been loading underneath.
export function Opening() {
  const done = useOpeningStore((s) => s.done);
  const still = useReducedMotion();

  useEffect(() => {
    if (still) {
      SplashScreen.hide();
      finish();
    }
  }, [still]);

  return done || still ? null : <Stage />;
}

function Stage() {
  const landing = useOpeningStore((s) => s.landing);
  const [{ width, height }, setBox] = useState({ width: 0, height: 0 });
  const [born, setBorn] = useState(false);
  const [target, setTarget] = useState<(Spot & { landing: LandingPlace }) | null>(null);
  const missing = useRef(IGNIS_PICTURES + 1);

  const size = Math.min(width * 0.68, height * 0.4);
  const spot = { x: (width - size) / 2, y: height * 0.43 - size / 2, size };

  const clock = useSharedValue(0);
  const beat = useSharedValue(0);
  const flight = useSharedValue(0);
  const flying = useSharedValue(false);
  const motion: Motion = { clock, beat, flight };

  // One clock moves everything, and it never skips: while the first screen is being
  // built underneath, a late frame makes the opening longer instead of jumpy.
  const frames = useFrameCallback(({ timeSincePreviousFrame }) => {
    const step = Math.min(timeSincePreviousFrame ?? 0, 32);
    const was = clock.value;
    clock.value = was + step;
    if (was < BORN && clock.value >= BORN) scheduleOnRN(setBorn, true);
    const hurry = seg(flight.value, 0, 0.15) * (1 - seg(flight.value, 0.6, ARRIVAL));
    beat.value += (step * 2 * Math.PI) / mix(1100, 270, hurry);
    if (!flying.value || flight.value === 1) return;
    flight.value = Math.min(1, flight.value + step / FLIGHT_MS);
    if (flight.value === 1) scheduleOnRN(finish);
  }, false);

  useEffect(() => {
    const timer = setTimeout(finish, PATIENCE_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!born || !landing) return;
    landing.node.measure((_x, _y, _width, _height, x, y) => setTarget({ x, y, size: landing.size, landing }));
  }, [born, landing]);

  useEffect(() => {
    if (target) flying.value = true;
  }, [target, flying]);

  const loaded = () => {
    missing.current -= 1;
    if (missing.current === 0) frames.setActive(true);
  };

  const way = target
    ? flightTo(spot, {
        x: target.x + target.landing.bird.x,
        y: target.y + target.landing.bird.y,
        size: target.landing.bird.size,
      })
    : { x: 0, y: 0, scale: 1 };
  // On the short way to a big picture he keeps facing us.
  const turns = way.scale < 0.5;

  const night = useAnimatedStyle(() => ({ opacity: 1 - seg(flight.value, 0.25, 0.7) }));

  const bird = useAnimatedStyle(() => {
    const t = clock.value;
    const u = smooth(seg(flight.value, 0.09, ARRIVAL));
    const at = curve(way, u, width);
    const leap = overshoot(seg(t, LEAP, LEAP + 760), 1.25);
    // Long as he shoots up, short as he stops and as he crouches to take off.
    const stretch =
      1 +
      0.24 * bump(seg(t, LEAP, LEAP + 480)) -
      0.08 * bump(seg(t, LEAP + 480, LEAP + 800)) -
      0.1 * bump(seg(flight.value, 0, 0.15));
    const turned = Math.max(-1, Math.min(1, at.turn / (width * 0.3)));
    const facing = u === 0 || !turns ? 1 : mix(turned, 1, seg(u, 0.88, 1));
    const nose = Math.max(-24, Math.min(14, (-at.climb / height) * 26)) * bump(u);
    const bob = 5 * Math.sin(beat.value) * (1 - u);
    const scale = mix(1, way.scale, smooth(u));
    return {
      opacity: t > 0 ? 1 - seg(flight.value, ARRIVAL - 0.03, ARRIVAL + 0.03) : 0,
      transform: [
        { translateX: at.x },
        { translateY: at.y + (1 - leap) * height * 0.78 + 14 * bump(seg(flight.value, 0, 0.15)) + bob },
        // Tilted before he is flattened: Android loses the skew that the other order gives.
        { rotate: `${nose * facing}deg` },
        { scaleX: (scale * facing) / stretch },
        { scaleY: scale * stretch },
      ],
    };
  });

  const ring = useAnimatedStyle(() => {
    const age = seg(clock.value, SPREAD + 40, SPREAD + 760);
    return { opacity: age > 0 ? 0.7 * (1 - age) : 0, transform: [{ scale: mix(0.4, 1.75, smooth(age)) }] };
  });

  const arrival = useAnimatedStyle(() => {
    const settle = seg(flight.value, ARRIVAL - 0.02, 1);
    const pop = target && target.size < size / 2 ? 0.3 : 0.03;
    return {
      opacity: seg(flight.value, ARRIVAL - 0.05, ARRIVAL + 0.01),
      transform: [{ scale: 1 + pop * bump(settle) * (1 - settle) }],
    };
  });
  const ripple = useAnimatedStyle(() => {
    const age = seg(flight.value, ARRIVAL, 1);
    return { opacity: age > 0 ? 0.8 * (1 - age) : 0, transform: [{ scale: mix(1, 1.9, age) }] };
  });

  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      onLayout={(e) => {
        setBox(e.nativeEvent.layout);
        SplashScreen.hide();
      }}
    >
      <Animated.View style={[StyleSheet.absoluteFill, styles.night, night]} />
      {width > 0 && (
        <>
          <Fire width={width} motion={motion} onLoadEnd={loaded} />
          <Animated.View style={[styles.ring, disc(spot), ring]} />
          <Burst x={width / 2} y={spot.y + size / 2} radius={size / 2} motion={motion} />
          {target && <Trail way={way} x={width / 2} y={spot.y + size / 2} width={width} flight={flight} />}
          <Animated.View style={[styles.free, { left: spot.x, top: spot.y }, bird]}>
            <Ignis size={size} motion={motion} onLoadEnd={loaded} />
          </Animated.View>
          {target && (
            <>
              <Animated.View style={[styles.ring, disc(target), ripple]} />
              <Animated.View
                style={[styles.picture, { left: target.x, top: target.y, width: target.size, height: target.size }, arrival]}
              >
                {target.landing.picture}
              </Animated.View>
            </>
          )}
        </>
      )}
    </View>
  );
}

const disc = ({ x, y, size }: Spot) => ({ left: x, top: y, width: size, height: size, borderRadius: size / 2 });

const styles = StyleSheet.create({
  night: { backgroundColor: '#0e0f12' },
  free: { position: 'absolute' },
  ring: { position: 'absolute', borderWidth: 2, borderColor: '#ffc94a' },
  // Clipped, because the onboarding keeps its other poses waiting right below.
  picture: { position: 'absolute', alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden' },
});
