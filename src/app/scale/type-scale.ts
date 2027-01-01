/** Agentica's eleven sizes, in pixels at the default browser setting. A test compares them to the tokens. */
export const AGENTICA_SIZES = {
  xs: 12,
  sm: 14,
  base: 16,
  lg: 20,
  xl: 24,
  '2xl': 28,
  '3xl': 32,
  '4xl': 40,
  '5xl': 48,
  '6xl': 60,
  '9xl': 104,
} as const;

export type Step = keyof typeof AGENTICA_SIZES;
export type Sizes = Readonly<Record<Step, number>>;

export const STEPS = Object.keys(AGENTICA_SIZES) as Step[];

export const AGENTICA_BASE = 16;
export const AGENTICA_RATIO = 1.2;
/** Outside these limits, sizes collide or no longer fit a screen. */
export const BASE_LIMITS = { min: 14, max: 20 } as const;
export const RATIO_LIMITS = { min: 1.125, max: 1.5 } as const;
/** Heading sizes are rounded to a multiple of this. */
export const ROUND_TO = 2;

export interface TypeScale {
  readonly base: number;
  readonly ratio: number;
  readonly sizes: Sizes;
}

/** Reads a number typed with a point or a comma; null when it is not one within the limits. */
function parseWithin(text: string, { min, max }: { min: number; max: number }): number | null {
  const typed = text.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(typed)) return null;
  const value = Number(typed);
  return value >= min && value <= max ? value : null;
}

/** Whole pixels only: a fraction would give every other size a fraction too. */
export function parseBase(text: string): number | null {
  const value = parseWithin(text, BASE_LIMITS);
  return Number.isInteger(value) ? value : null;
}

export const parseRatio = (text: string): number | null => parseWithin(text, RATIO_LIMITS);

/**
 * Sizes above the base grow by the ratio. The two below keep Agentica's proportions, because
 * dividing by a strong ratio would make them unreadable. So does the title of a marketing page,
 * next to its section titles: three more steps of a strong ratio would not fit a screen.
 * Agentica's own scale was adjusted by hand, so its base and ratio return its exact sizes.
 */
export function typeScale(base: number, ratio: number): TypeScale {
  if (base === AGENTICA_BASE && ratio === AGENTICA_RATIO)
    return { base, ratio, sizes: AGENTICA_SIZES };
  const smaller = (step: 'xs' | 'sm') => Math.round((base * AGENTICA_SIZES[step]) / AGENTICA_BASE);
  const round = (size: number) => ROUND_TO * Math.round(size / ROUND_TO);
  const larger = STEPS.slice(STEPS.indexOf('lg'), -1).map((step, index) => [
    step,
    round(base * ratio ** (index + 1)),
  ]);
  const title = round((Number(larger.at(-1)![1]) * AGENTICA_SIZES['9xl']) / AGENTICA_SIZES['6xl']);
  return {
    base,
    ratio,
    sizes: {
      xs: smaller('xs'),
      sm: smaller('sm'),
      base,
      ...Object.fromEntries(larger),
      '9xl': title,
    },
  };
}

export const isAgenticaScale = ({ base, ratio }: TypeScale): boolean =>
  base === AGENTICA_BASE && ratio === AGENTICA_RATIO;

export const toRem = (pixels: number): string => `${pixels / 16}rem`;
