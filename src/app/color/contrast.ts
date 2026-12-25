import PAIRS from '../../../customisation/contrast-pairs.json';

export type Mode = 'light' | 'dark';
export const MODES: readonly Mode[] = ['light', 'dark'];

/** Two semantic colors used one on the other, and the ratio WCAG 2.2 AA asks for. */
export interface Pair {
  readonly foreground: string;
  readonly background: string;
  readonly minimum: number;
}

const pairsOf = (entries: (string | string[])[][], minimum: number): Pair[] =>
  entries.flatMap(([foreground, backgrounds]) =>
    (backgrounds as string[]).map((background) => ({
      foreground: foreground as string,
      background,
      minimum,
    })),
  );

export const CONTRAST_PAIRS: readonly Pair[] = [
  ...pairsOf(PAIRS.text, 4.5),
  ...pairsOf(PAIRS.ui, 3),
];

type Rgba = readonly [number, number, number, number];

function channelsOf(color: string): Rgba {
  if (!color.startsWith('#')) {
    const [r, g, b, a = 1] = (color.match(/[\d.]+/g) ?? []).map(Number);
    return [r, g, b, a];
  }
  const [r, g, b, a = 255] = (color.slice(1).match(/../g) ?? []).map((part) => parseInt(part, 16));
  return [r, g, b, a / 255];
}

const luminanceOf = (channels: readonly number[]): number =>
  channels
    .slice(0, 3)
    .map((value) => value / 255)
    .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
    .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);

export const luminance = (color: string): number => luminanceOf(channelsOf(color));

/** Same calculation as customisation/apply.mjs. */
export function contrast(foreground: string, background: string): number {
  const front = channelsOf(foreground);
  const back = channelsOf(background);
  const mixed = [0, 1, 2].map((index) => front[index] * front[3] + back[index] * (1 - front[3]));
  const [high, low] = [luminanceOf(mixed), luminanceOf(back)].sort((a, b) => b - a);
  return (high + 0.05) / (low + 0.05);
}
