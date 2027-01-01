import AGENTICA from './agentica-colors.json';
import { contrast, CONTRAST_PAIRS, luminance, Mode, MODES, Pair } from './contrast';
import { Family, libraryName, Scale, SourceId, versionOf } from './families';

export type RoleId =
  'action' | 'neutral' | 'danger' | 'success' | 'warning' | 'info' | 'accent' | 'secondary';

export interface Role {
  readonly id: RoleId;
  readonly label: string;
  readonly use: string;
  /** Agentica's families behind this role. The first one is its main family. */
  readonly families: readonly string[];
  /** Closest families in the libraries, and names to look for in an imported file. */
  readonly match: Readonly<Record<SourceId, readonly string[]>>;
}

const role = (
  id: RoleId,
  label: string,
  use: string,
  families: string[],
  tailwind: string,
  material: string | null,
  file: string[],
): Role => ({
  id,
  label,
  use,
  families,
  match: {
    radix: [families[0]],
    tailwind: [tailwind],
    material: material ? [material] : [],
    file: [...file, ...families],
  },
});

export const ROLES: readonly Role[] = [
  role('action', 'Action', 'Buttons, links, focus', ['teal'], 'teal', 'teal', [
    'action',
    'primary',
    'brand',
  ]),
  role(
    'neutral',
    'Neutral',
    'Text, backgrounds, borders',
    ['slate', 'mauve'],
    'slate',
    'blue-grey',
    ['neutral', 'gray', 'grey'],
  ),
  role('danger', 'Danger', 'Errors, destructive actions', ['red'], 'red', 'red', [
    'danger',
    'error',
    'negative',
    'critical',
  ]),
  role('success', 'Success', 'Confirmations', ['grass'], 'green', 'green', [
    'success',
    'positive',
    'green',
  ]),
  role('warning', 'Warning', 'Risks to check', ['amber'], 'amber', null, [
    'warning',
    'caution',
    'yellow',
  ]),
  role('info', 'Information', 'Neutral messages', ['blue'], 'blue', 'blue', [
    'info',
    'information',
    'blue',
  ]),
  role('accent', 'Accent', 'Brand highlights', ['crimson'], 'rose', 'pink', [
    'accent',
    'highlight',
    'tertiary',
  ]),
  role('secondary', 'Secondary', 'Second brand color', ['bronze'], 'stone', 'brown', ['secondary']),
];

/** Roles left out keep Agentica's family. */
export type Selection = Readonly<Partial<Record<RoleId, Family>>>;

/** Where a color is: scope "color" or "color-dark", family and step. */
interface Reference {
  readonly scope: 'color' | 'color-dark';
  readonly family: string;
  readonly step: string;
}

type Primitives = Record<Reference['scope'], Record<string, Scale>>;
type References = Record<string, Record<Mode, Reference>>;

export interface Gap extends Pair {
  readonly mode: Mode;
  readonly ratio: number;
  /** Agentica's own colors: the organization did not cause it. */
  readonly fromAgentica: boolean;
}

/** Shades set by hand: "{primitive.color.teal.10}" for a semantic color, in one or both modes. */
export type Shades = Readonly<Record<string, Readonly<Partial<Record<Mode, string>>>>>;

/** A shade a semantic color can take. */
export interface Shade {
  readonly reference: string;
  readonly label: string;
  readonly value: string;
}

/** What the exported file says about colors: customisation/agentica-custom.schema.json. */
export interface ColorsExport {
  readonly palettes?: Record<string, { source: object; light: Scale; dark?: Scale }>;
  readonly semantic: Record<string, Record<Mode, string>>;
  readonly retired: readonly string[];
  readonly themeRoles: Record<string, string>;
}

export interface Check extends Pair {
  readonly ratio: number;
  readonly passes: boolean;
}

export interface Palette {
  /** Every semantic color, as a CSS value. */
  readonly values: Record<Mode, Record<string, string>>;
  /** Only the semantic colors that differ from Agentica. */
  readonly changed: readonly string[];
  readonly gaps: readonly Gap[];
  readonly checked: number;
  /** Colors with a shade set by hand that is still possible with these families. */
  readonly custom: readonly string[];
  readonly export: ColorsExport;
  readonly shadeOf: (name: string, mode: Mode) => Shade;
  /** Shades of the family behind this color. Empty when Agentica fixes the color, as for overlays. */
  readonly shadesFor: (name: string, mode: Mode) => readonly Shade[];
  /** The pairs this color is part of, as they would be with another shade. */
  readonly checksOf: (name: string, mode: Mode, reference?: string) => readonly Check[];
  /** The smallest move that satisfies a pair without breaking another one. */
  readonly fixFor: (gap: Gap) => { readonly name: string; readonly shade: Shade } | null;
}

const AGENTICA_PRIMITIVES = AGENTICA.primitives as unknown as Primitives;
const parse = (reference: string): Reference => {
  const [, scope, family, step] = reference.slice(1, -1).split('.');
  return { scope: scope as Reference['scope'], family, step };
};
const write = ({ scope, family, step }: Reference): string =>
  `{primitive.${scope}.${family}.${step}}`;
const AGENTICA_REFERENCES: References = Object.fromEntries(
  Object.entries(AGENTICA.semantic).map(([name, { light, dark }]) => [
    name,
    { light: parse(light), dark: parse(dark) },
  ]),
);
export const SEMANTIC_NAMES: readonly string[] = Object.keys(AGENTICA_REFERENCES);

const valueOf = (primitives: Primitives, { scope, family, step }: Reference): string =>
  primitives[scope][family][step];

/** Colors that are white in one mode at least: the family their other shades come from. */
const WHITE = 'neutral';
const FAMILY_BEHIND_WHITE: Readonly<Record<string, RoleId>> = {
  'color.text.on-action': 'action',
  'color.text.on-danger': 'danger',
  'color.background.surface': 'neutral',
  'color.background.surface-raised': 'neutral',
};

const roleOf = (name: string): Role | undefined => {
  const id = FAMILY_BEHIND_WHITE[name];
  if (id) return ROLES.find((candidate) => candidate.id === id);
  const { family } = AGENTICA_REFERENCES[name].light;
  return ROLES.find(({ families }) => families.includes(family));
};

/** Semantic colors a person can adjust. The others are translucent, or belong to Agentica's logo. */
export const ADJUSTABLE_NAMES: readonly string[] = SEMANTIC_NAMES.filter(roleOf);

/** Agentica's component colors: "button.primary.background" to "color.action.primary". */
export const COMPONENT_COLORS: Readonly<Record<string, string>> = AGENTICA.component;

/** Agentica already ships this Radix family in both modes: it is used under its own name. */
const isBuiltIn = ({ source, name }: Family): boolean =>
  source === 'radix' && name in AGENTICA_PRIMITIVES['color-dark'];

/** Name of the family in the tokens. The prefix keeps it apart from the names Agentica uses. */
export const primitiveName = (family: Family): string =>
  isBuiltIn(family)
    ? family.name
    : `${family.source === 'file' ? 'own' : family.source}${family.name.toLowerCase().replace(/[^a-z0-9]/g, '')}`;

/** Colors that must stay apart: a hover from its color, a page from the surfaces on it. */
const APART: readonly (readonly [string, string])[] = [
  ...SEMANTIC_NAMES.filter((name) => name.endsWith('-hover')).map(
    (name) => [name, name.slice(0, -6)] as const,
  ),
  ['color.background.page', 'color.background.surface'],
];

/** Agentica's main family for a role, to show it next to the others. */
export function agenticaScale({ families: [name] }: Role): {
  name: string;
  light: Scale;
  dark: Scale;
} {
  return {
    name,
    light: AGENTICA_PRIMITIVES.color[name],
    dark: AGENTICA_PRIMITIVES['color-dark'][name],
  };
}

const distance = (a: string, b: string): number =>
  Math.abs(Math.log((luminance(a) + 0.05) / (luminance(b) + 0.05)));

function closest(scale: Scale, color: string): string {
  return Object.keys(scale).reduce((best, step) =>
    distance(scale[step], color) < distance(scale[best], color) ? step : best,
  );
}

/** The brand and the illustrations show the family at its most recognizable. */
const KEY_STEPS: Readonly<Record<string, string>> = { '9': '500', '10': '600' };
const isKeyColor = (name: string): boolean => /^color\.(brand|illustration)\./.test(name);

/** Same place in another family. Steps of other libraries do not line up: the lightness decides. */
function translate(name: string, from: Reference, family: Family): Reference {
  const to = { scope: from.scope, family: primitiveName(family) };
  if (family.source === 'radix') return { ...to, step: from.step };
  const scope = family.dark ? from.scope : 'color';
  const scale = scope === 'color-dark' && family.dark ? family.dark : family.light;
  const key = KEY_STEPS[from.step];
  const step =
    key && key in scale && isKeyColor(name)
      ? key
      : closest(scale, valueOf(AGENTICA_PRIMITIVES, from));
  return { scope, family: to.family, step };
}

/** All the semantic colors, from one family for each role. */
export function buildPalette(selection: Selection, shades: Shades = {}): Palette {
  const primitives: Primitives = {
    color: { ...AGENTICA_PRIMITIVES.color },
    'color-dark': { ...AGENTICA_PRIMITIVES['color-dark'] },
  };
  const familyFor = new Map<string, Family>();
  const added = new Map<string, Family>();
  for (const { id, families } of ROLES) {
    const family = selection[id];
    if (!family || (isBuiltIn(family) && families.length === 1 && family.name === families[0]))
      continue;
    families.forEach((name) => familyFor.set(name, family));
    if (isBuiltIn(family)) continue;
    const name = primitiveName(family);
    added.set(name, family);
    primitives.color[name] = family.light;
    if (family.dark) primitives['color-dark'][name] = family.dark;
  }

  const references: References = Object.fromEntries(
    Object.entries(AGENTICA_REFERENCES).map(([name, modes]) => {
      const move = (from: Reference) => {
        const family = familyFor.get(from.family);
        return family ? translate(name, from, family) : from;
      };
      return [name, { light: move(modes.light), dark: move(modes.dark) }];
    }),
  );
  const isMoved = (name: string, mode: Mode) =>
    write(references[name][mode]) !== write(AGENTICA_REFERENCES[name][mode]);
  const color = (name: string, mode: Mode) => valueOf(primitives, references[name][mode]);
  const ratioOf = ({ foreground, background }: Pair, mode: Mode) =>
    contrast(color(foreground, mode), color(background, mode));

  /** Moves a color one shade away from another, in the direction Agentica moves it. */
  function separate(name: string, other: string, mode: Mode): void {
    if (!isMoved(name, mode) || color(name, mode) !== color(other, mode)) return;
    const agentica = (token: string) =>
      luminance(valueOf(AGENTICA_PRIMITIVES, AGENTICA_REFERENCES[token][mode]));
    const direction = Math.sign(agentica(name) - agentica(other));
    const current = references[name][mode];
    const scale = primitives[current.scope][current.family];
    const steps = Object.keys(scale).sort((a, b) => luminance(scale[a]) - luminance(scale[b]));
    const step = steps[steps.indexOf(current.step) + direction];
    if (step) references[name][mode] = { ...current, step };
  }

  /** Nearest shade of the same family that satisfies every pair the color is used in, or the best one. */
  function correct(name: string, mode: Mode): void {
    const current = references[name][mode];
    const pairs = CONTRAST_PAIRS.filter(
      (pair) => pair.foreground === name || pair.background === name,
    );
    /** 1 when every pair passes, less when the worst one is far from its minimum. */
    const score = (step: string) => {
      references[name][mode] = { ...current, step };
      return Math.min(1, ...pairs.map((pair) => ratioOf(pair, mode) / pair.minimum));
    };
    const scale = primitives[current.scope][current.family];
    const start = scale[current.step];
    const [best] = Object.keys(scale)
      .map((step) => ({ step, score: score(step), distance: distance(scale[step], start) }))
      .sort((a, b) => b.score - a.score || a.distance - b.distance);
    references[name][mode] = { ...current, step: best.step };
  }

  for (const mode of MODES) {
    for (const [name, other] of APART) separate(name, other, mode);
    for (const pair of CONTRAST_PAIRS) {
      if (ratioOf(pair, mode) >= pair.minimum) continue;
      // Text is shared by many backgrounds: the pale background of a message moves instead.
      const order = pair.background.endsWith('-subtle')
        ? [pair.background, pair.foreground]
        : [pair.foreground, pair.background];
      for (const name of order) {
        if (ratioOf(pair, mode) < pair.minimum && isMoved(name, mode)) correct(name, mode);
      }
    }
  }

  const toShade = (reference: Reference): Shade => ({
    reference: write(reference),
    label: reference.family === WHITE ? 'White' : reference.step,
    value: valueOf(primitives, reference),
  });
  const shadesFor = (name: string, mode: Mode): Shade[] => {
    const role = roleOf(name);
    if (!role) return [];
    const [main] = role.families;
    const current = AGENTICA_REFERENCES[name][mode];
    // White has a single shade, and no dark scale: the mode tells which scale to offer.
    const from =
      current.family === WHITE
        ? ({ scope: mode === 'dark' ? 'color-dark' : 'color', family: main } as const)
        : current;
    const chosen = familyFor.get(from.family);
    const family = chosen ? primitiveName(chosen) : from.family;
    const scope = chosen && !isBuiltIn(chosen) && !chosen.dark ? 'color' : from.scope;
    const scale = Object.keys(primitives[scope][family]).map((step) =>
      toShade({ scope, family, step }),
    );
    return name in FAMILY_BEHIND_WHITE
      ? [toShade({ scope: 'color', family: WHITE, step: '0' }), ...scale]
      : scale;
  };

  const custom: string[] = [];
  for (const name of ADJUSTABLE_NAMES) {
    for (const mode of MODES) {
      const wanted = shades[name]?.[mode];
      // A shade of a family that was replaced since is ignored.
      if (!wanted || !shadesFor(name, mode).some(({ reference }) => reference === wanted)) continue;
      references[name][mode] = parse(wanted);
      if (!custom.includes(name)) custom.push(name);
    }
  }

  const checksOf = (name: string, mode: Mode, reference?: string): Check[] => {
    const current = references[name][mode];
    if (reference) references[name][mode] = parse(reference);
    const checks = CONTRAST_PAIRS.filter(
      ({ foreground, background }) => foreground === name || background === name,
    ).map((pair) => {
      const ratio = ratioOf(pair, mode);
      return { ...pair, ratio, passes: ratio >= pair.minimum };
    });
    references[name][mode] = current;
    return checks;
  };
  const fixFor = ({ foreground, background, mode }: Gap) => {
    for (const name of [foreground, background]) {
      const start = color(name, mode);
      const failing = checksOf(name, mode).filter(({ passes }) => !passes).length;
      const [shade] = shadesFor(name, mode)
        .filter(({ reference }) => {
          const checks = checksOf(name, mode, reference);
          const fixed = checks.find(
            (pair) => pair.foreground === foreground && pair.background === background,
          );
          return fixed?.passes && checks.filter(({ passes }) => !passes).length < failing;
        })
        .sort((a, b) => distance(a.value, start) - distance(b.value, start));
      if (shade) return { name, shade };
    }
    return null;
  };

  const values = (mode: Mode) =>
    Object.fromEntries(SEMANTIC_NAMES.map((name) => [name, color(name, mode)]));
  const changed = SEMANTIC_NAMES.filter((name) => MODES.some((mode) => isMoved(name, mode)));
  const gaps = MODES.flatMap((mode) =>
    CONTRAST_PAIRS.filter((pair) => ratioOf(pair, mode) < pair.minimum).map((pair) => ({
      ...pair,
      mode,
      ratio: ratioOf(pair, mode),
      fromAgentica: !isMoved(pair.foreground, mode) && !isMoved(pair.background, mode),
    })),
  );
  const cited = (from: References) =>
    new Set(Object.values(from).flatMap(({ light, dark }) => [light.family, dark.family]));
  const stillCited = cited(references);
  const themeRoles = {
    primary: 'action',
    error: 'danger',
    neutral: 'neutral',
    secondary: 'accent',
  } as const;

  return {
    values: { light: values('light'), dark: values('dark') },
    changed,
    gaps,
    custom,
    shadeOf: (name, mode) => toShade(references[name][mode]),
    shadesFor,
    checksOf,
    fixFor,
    checked: CONTRAST_PAIRS.length * MODES.length,
    export: {
      ...(added.size && {
        palettes: Object.fromEntries(
          [...added].map(([name, family]) => [
            name,
            {
              source: sourceOf(family),
              light: family.light,
              ...(family.dark && { dark: family.dark }),
            },
          ]),
        ),
      }),
      semantic: Object.fromEntries(
        changed.map((name) => [
          name,
          { light: write(references[name].light), dark: write(references[name].dark) },
        ]),
      ),
      retired: [...cited(AGENTICA_REFERENCES)].filter((name) => !stillCited.has(name)),
      themeRoles: Object.fromEntries(
        Object.entries(themeRoles).flatMap(([theme, id]) => {
          const family = selection[id];
          return family && familyFor.has(ROLES.find((r) => r.id === id)!.families[0])
            ? [[theme, primitiveName(family)]]
            : [];
        }),
      ),
    },
  };
}

function sourceOf({ source, name, file }: Family) {
  return source === 'file'
    ? { type: file!.type, name: file!.name, scale: name }
    : { type: 'library', name: libraryName(source), version: versionOf(source), scale: name };
}

/** One family for each role, for the roles where the source has a good candidate. */
export function matchRoles(families: readonly Family[]): Partial<Record<RoleId, string>> {
  const matches: Partial<Record<RoleId, string>> = {};
  for (const { id, match } of ROLES) {
    const family = families
      .map((candidate) => ({
        candidate,
        rank: match[candidate.source].findIndex((word) =>
          candidate.source === 'file'
            ? candidate.name
                .toLowerCase()
                .split(/[^a-z]+/)
                .includes(word)
            : candidate.name === word,
        ),
      }))
      .filter(({ rank }) => rank >= 0)
      .sort((a, b) => a.rank - b.rank)[0]?.candidate;
    if (family) matches[id] = family.id;
  }
  return matches;
}
