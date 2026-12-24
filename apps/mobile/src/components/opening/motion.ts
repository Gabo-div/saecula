import type { SharedValue } from 'react-native-reanimated';

export interface Motion {
  // Milliseconds since the fire started.
  clock: SharedValue<number>;
  // The beat of the wings, in radians.
  beat: SharedValue<number>;
  // The way to the picture on the first screen, from 0 to 1.
  flight: SharedValue<number>;
}

// Moments of the clock.
export const LEAP = 200;
export const SPREAD = 720;
export const BORN = 1500;

// By then the app opens anyway: a picture that never loads must not keep it shut.
export const PATIENCE_MS = 7000;
