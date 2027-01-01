import { agenticaScale, Palette, ROLES, Selection } from '../color/palette';
import { familyOf, FontChoice } from '../font/font-choice';
import { StepId } from './steps';

/** What a design system looks like in a few words: one line, or eight colors, for each step. */
export interface Outcome {
  readonly text: string;
  readonly colors?: readonly string[];
}

export interface Chosen {
  readonly name: string;
  readonly font: FontChoice | null;
  readonly selection: Selection;
  readonly palette: Palette;
  readonly prefix: string;
  /** Decisions that differ from Agentica. */
  readonly decisions: number;
}

/** The shade of a family that is easiest to recognize, whatever the number of shades. */
export const keyShade = (scale: Readonly<Record<string, string>>): string =>
  scale['9'] ?? scale['600'] ?? Object.values(scale)[Math.floor(Object.keys(scale).length / 2)];

export const keyColors = (selection: Selection): readonly string[] =>
  ROLES.map((role) => keyShade((selection[role.id] ?? agenticaScale(role)).light));

export function outcomes(chosen: Chosen): Readonly<Record<StepId, Outcome>> {
  const { name, font, selection, palette, prefix, decisions } = chosen;
  const { gaps } = palette;
  return {
    organization: { text: name || 'No name yet' },
    typography: { text: font ? familyOf(font) : 'No font yet' },
    palette: { text: 'Eight color families', colors: keyColors(selection) },
    roles: {
      text: gaps.length
        ? `${gaps.length} ${gaps.length === 1 ? 'pair' : 'pairs'} below AA`
        : 'All pairs pass AA',
    },
    names: { text: `--${prefix}-` },
    review: { text: `${decisions} ${decisions === 1 ? 'decision' : 'decisions'}` },
  };
}
