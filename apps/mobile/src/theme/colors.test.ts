import { ACCENT_KEYS, buildTheme, type ThemeMode } from './colors';

const MODES: ThemeMode[] = ['dark', 'amoled', 'light'];

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// WCAG AA for normal text.
const AA = 4.5;

describe.each(MODES.flatMap((mode) => ACCENT_KEYS.map((key) => [mode, key] as const)))(
  '%s with %s',
  (mode, key) => {
    const c = buildTheme(mode, key);

    it.each(['text', 'muted', 'accent'] as const)('%s reads on every surface', (ink) => {
      for (const surface of [c.bg, c.bgElevated, c.raised, c.sheet]) {
        expect(contrast(c[ink], surface)).toBeGreaterThanOrEqual(AA);
      }
    });

    it('labels read on filled controls', () => {
      expect(contrast(c.onFill, c.fill)).toBeGreaterThanOrEqual(AA);
      expect(contrast(c.onSegment, c.segment)).toBeGreaterThanOrEqual(AA);
      expect(contrast(c.bg, c.text)).toBeGreaterThanOrEqual(AA);
      expect(contrast(c.error, c.bgElevated)).toBeGreaterThanOrEqual(AA);
    });
  },
);

it.each(MODES)('the accent colour leaves the %s surfaces alone', (mode) => {
  const gold = buildTheme(mode, 'gold');
  for (const key of ACCENT_KEYS) {
    const other = buildTheme(mode, key);
    expect({ ...other, accent: gold.accent, fill: gold.fill }).toEqual(gold);
  }
});

it('hands out the same theme for the same choice, so memoized rows stay still', () => {
  expect(buildTheme('dark', 'gold')).toBe(buildTheme('dark', 'gold'));
  expect(buildTheme('dark', 'gold')).not.toBe(buildTheme('light', 'gold'));
  expect(buildTheme('dark', 'gold')).not.toBe(buildTheme('dark', 'olive'));
});
