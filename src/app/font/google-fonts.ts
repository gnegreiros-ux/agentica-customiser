import { FontChoice, WEIGHTS } from './font-choice';

const ENDPOINT = 'https://fonts.googleapis.com/css2';

/**
 * Short list for a first choice, each with all four weights; any other family can be typed.
 * The app hosts their regular weight itself (angular.json), so that every name can be shown in
 * its own typeface before Google is contacted.
 */
export const SUGGESTED_FAMILIES = [
  'Lexend',
  'Figtree',
  'Source Sans 3',
  'Bricolage Grotesque',
  'Newsreader',
] as const;

export const stylesheetUrl = (family: string): string =>
  `${ENDPOINT}?family=${encodeURIComponent(family).replace(/%20/g, '+')}:wght@${WEIGHTS.join(';')}&display=swap`;

export type GoogleResult =
  | { readonly ok: true; readonly choice: Extract<FontChoice, { kind: 'google' }> }
  | { readonly ok: false; readonly reason: 'not-found' | 'network' };

/** Weights declared by a Google Fonts stylesheet; it leaves out the ones a family lacks. */
export function weightsIn(css: string): number[] {
  const found = new Set<number>();
  for (const [, from, to] of css.matchAll(/font-weight:\s*(\d+)(?:\s+(\d+))?/g)) {
    for (const weight of WEIGHTS) {
      if (weight >= Number(from) && weight <= Number(to ?? from)) found.add(weight);
    }
  }
  return [...found].sort((a, b) => a - b);
}

export async function findGoogleFont(name: string): Promise<GoogleResult> {
  const family = name.trim().replace(/\s+/g, ' ');
  const stylesheet = stylesheetUrl(family);
  try {
    const response = await fetch(stylesheet);
    if (!response.ok) return { ok: false, reason: 'not-found' };
    const weights = weightsIn(await response.text());
    if (!weights.length) return { ok: false, reason: 'not-found' };
    return { ok: true, choice: { kind: 'google', family, weights, stylesheet } };
  } catch {
    // Google answers an unknown family without CORS headers, so fetch() rejects exactly as it
    // does offline. A family that is known to exist tells the two apart.
    const reachable = await fetch(stylesheetUrl('Inter')).then((r) => r.ok, () => false);
    return { ok: false, reason: reachable ? 'not-found' : 'network' };
  }
}
