import { curve, flightTo } from './flight';

const stage = { x: 53, y: 268, size: 305 };

// Where the centre of `from` ends up, and how big it gets, once the move is applied.
const land = (from: typeof stage, move: ReturnType<typeof flightTo>) => ({
  x: from.x + from.size / 2 + move.x,
  y: from.y + from.size / 2 + move.y,
  size: from.size * move.scale,
});

test('ends centred on a smaller picture, at its size', () => {
  const end = land(stage, flightTo(stage, { x: 16, y: 40, size: 44 }));
  expect(end.x).toBeCloseTo(38);
  expect(end.y).toBeCloseTo(62);
  expect(end.size).toBeCloseTo(44);
});

test('stays still when it is already there', () => {
  expect(flightTo(stage, stage)).toEqual({ x: 0, y: 0, scale: 1 });
});

describe('the curve of the flight', () => {
  const move = flightTo(stage, { x: 16, y: 40, size: 44 });

  test('leaves from where he is and ends on the picture', () => {
    expect(curve(move, 0, 411)).toMatchObject({ x: 0, y: 0 });
    const end = curve(move, 1, 411);
    expect(end.x).toBeCloseTo(move.x);
    expect(end.y).toBeCloseTo(move.y);
  });

  test('swings to the right first, and he turns around once on the way', () => {
    const steps = Array.from({ length: 101 }, (_, i) => curve(move, i / 100, 411));
    expect(Math.max(...steps.map((s) => s.x))).toBeGreaterThan(40);
    const facing = steps.map((s) => Math.sign(s.turn)).filter(Boolean);
    expect(facing[0]).toBe(1);
    expect(facing.filter((f, i) => i > 0 && f !== facing[i - 1])).toEqual([-1]);
  });
});
