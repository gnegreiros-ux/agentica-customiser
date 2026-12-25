import { Pair } from './contrast';

export const capitalized = (text: string): string =>
  text[0].toUpperCase() + text.slice(1).replaceAll('-', ' ');

/** "color.text.on-action" to "Text on action". */
export const readable = (token: string): string =>
  token === 'transparent'
    ? 'Transparent'
    : capitalized(token.replace('color.', '').replaceAll('.', ' '));

/** Rounded down: 4.499 must not read as 4.50. */
export const ratioText = (ratio: number): string =>
  `${(Math.floor(ratio * 100) / 100).toFixed(2)}:1`;

/**
 * "1 of 128 checked color pairs is below WCAG AA.", or that they all pass.
 * "Checked", because some pairs are not, such as the copy button of a code block on hover.
 */
export const contrastStatus = (gaps: number, checked: number): string =>
  gaps
    ? `${gaps} of ${checked} checked color pairs ${gaps === 1 ? 'is' : 'are'} below WCAG AA.`
    : `All ${checked} checked color pairs meet WCAG AA, in light and dark modes.`;

export const pairText = ({ foreground, background }: Pair): string =>
  `${readable(foreground)} over ${readable(background).toLowerCase()}`;
