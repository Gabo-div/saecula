export interface Spot {
  x: number;
  y: number;
  size: number;
}

// How to move and scale a square around its centre so that it covers another one.
export const flightTo = (from: Spot, to: Spot) => ({
  x: to.x + to.size / 2 - (from.x + from.size / 2),
  y: to.y + to.size / 2 - (from.y + from.size / 2),
  scale: to.size / from.size,
});

export type Move = ReturnType<typeof flightTo>;

const bezier = (p1: number, p2: number, p3: number, u: number) => {
  'worklet';
  const v = 1 - u;
  return 3 * v * v * u * p1 + 3 * v * u * u * p2 + u * u * u * p3;
};

const slope = (p1: number, p2: number, p3: number, u: number) => {
  'worklet';
  const v = 1 - u;
  return 3 * v * v * p1 + 6 * v * u * (p2 - p1) + 3 * u * u * (p3 - p2);
};

// Where he is at `u`, from 0 to 1, of a flight that dips, swings to the right and
// comes back over the top. `turn` and `climb` are his speed to the right and upwards.
export const curve = (move: Move, u: number, width: number) => {
  'worklet';
  // A picture as big as he is stands close by, so the way there is short.
  const reach = width * (0.48 - 0.28 * Math.min(1, move.scale));
  const dip = -move.y * 0.08;
  return {
    x: bezier(reach, reach, move.x, u),
    y: bezier(dip, move.y * 1.08, move.y, u),
    turn: slope(reach, reach, move.x, u),
    climb: -slope(dip, move.y * 1.08, move.y, u),
  };
};
