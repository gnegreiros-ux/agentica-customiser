import { matchRoles, RoleId, Selection } from '../color/palette';
import { LIBRARY_FAMILIES } from '../color/families';
import { FontChoice, FontFile } from '../font/font-choice';
import { typeScale, TypeScale } from '../scale/type-scale';

/** Made-up organizations, to show what the app does before anyone fills in a field. */
export interface Example {
  readonly id: string;
  readonly name: string;
  readonly about: string;
  readonly prefix: string;
  readonly font: { readonly family: string; readonly file: string } | null;
  readonly scale: TypeScale;
  readonly selection: Selection;
  readonly decisions: number;
}

const TAILWIND = LIBRARY_FAMILIES.filter(({ source }) => source === 'tailwind');

function tailwind(roles: Partial<Record<RoleId, string>>): Selection {
  const named = Object.entries(roles).map(([role, name]) => [role, `tailwind:${name}`]);
  const ids = { ...matchRoles(TAILWIND), ...Object.fromEntries(named) };
  return Object.fromEntries(
    Object.entries(ids).map(([role, id]) => [role, TAILWIND.find((family) => family.id === id)!]),
  );
}

export const EXAMPLES: readonly Example[] = [
  {
    id: 'agentica',
    name: 'Agentica',
    about: 'Where you start',
    prefix: 'agtc',
    font: null,
    scale: typeScale(16, 1.2),
    selection: {},
    decisions: 0,
  },
  {
    id: 'harbor',
    name: 'Harbor Credit Union',
    about: 'Made up. Lexend, blue and orange',
    prefix: 'harbor',
    font: { family: 'Lexend', file: 'lexend-latin-wght-normal.woff2' },
    scale: typeScale(16, 1.25),
    selection: tailwind({ action: 'blue', accent: 'orange', secondary: 'slate', info: 'sky' }),
    decisions: 4,
  },
  {
    id: 'kiln',
    name: 'Kiln Street Pottery',
    about: 'Made up. Bitter, rust and lime',
    prefix: 'kiln',
    font: { family: 'Bitter', file: 'bitter-latin-wght-normal.woff2' },
    scale: typeScale(16, 1.333),
    selection: tailwind({ action: 'orange', neutral: 'stone', accent: 'lime', secondary: 'stone' }),
    decisions: 4,
  },
];

/** Agentica's typeface when the file cannot be read: the rest of the example still shows. */
export async function fontOf({ font }: Example): Promise<FontChoice> {
  if (!font) return { kind: 'default' };
  try {
    const response = await fetch(`fonts/${font.file}`);
    if (!response.ok) return { kind: 'default' };
    const data = await response.arrayBuffer();
    const regular: FontFile = {
      name: font.file,
      format: 'woff2',
      variable: true,
      size: data.byteLength,
      sha256: '', // only the exported file needs it
      data,
    };
    return { kind: 'file', family: font.family, regular, bold: null };
  } catch {
    return { kind: 'default' };
  }
}
