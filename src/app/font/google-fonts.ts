import { FontChoice, WEIGHTS } from './font-choice';

const ENDPOINT = 'https://fonts.googleapis.com/css2';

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

/** Google's names are case-sensitive: "work sans" is also tried as "Work Sans". */
const spellings = (name: string): string[] => {
  const family = name.trim().replace(/\s+/g, ' ');
  return [...new Set([family, family.replace(/(^| )[a-z]/g, (start) => start.toUpperCase())])];
};

export async function findGoogleFont(name: string): Promise<GoogleResult> {
  for (const family of spellings(name)) {
    const stylesheet = stylesheetUrl(family);
    const css = await fetch(stylesheet).then((r) => (r.ok ? r.text() : ''), () => '');
    const weights = weightsIn(css);
    if (weights.length) return { ok: true, choice: { kind: 'google', family, weights, stylesheet } };
  }
  // Google answers an unknown family without CORS headers, so fetch() rejects exactly as it
  // does offline. A family that is known to exist tells the two apart.
  const reachable = await fetch(stylesheetUrl('Inter')).then((r) => r.ok, () => false);
  return { ok: false, reason: reachable ? 'not-found' : 'network' };
}
