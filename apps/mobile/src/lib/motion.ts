// How far `t` is on its way from one moment to another, from 0 to 1.
export const seg = (t: number, from: number, to: number) => {
  'worklet';
  return Math.min(1, Math.max(0, (t - from) / (to - from)));
};

export const mix = (a: number, b: number, k: number) => {
  'worklet';
  return a + (b - a) * k;
};

export const smooth = (k: number) => {
  'worklet';
  return k * k * (3 - 2 * k);
};

export const slowDown = (k: number) => {
  'worklet';
  return 1 - (1 - k) ** 3;
};

// Goes a little too far and comes back.
export const overshoot = (k: number, by: number) => {
  'worklet';
  return 1 + (by + 1) * (k - 1) ** 3 + by * (k - 1) ** 2;
};

// Leaves from 0 and returns to it.
export const bump = (k: number) => {
  'worklet';
  return Math.sin(Math.PI * k);
};
