import { Family, Scale } from './families';

/** A scale needs enough shades to give both pale backgrounds and readable text. */
const MIN_SHADES = 5;
const MAX_BYTES = 2_000_000;

export interface ImportedColors {
  readonly families: readonly Family[];
  /** Colors that belong to no scale, or that cannot be read. */
  readonly ignored: readonly { readonly name: string; readonly reason: string }[];
}

export type ImportResult =
  ({ readonly ok: true } & ImportedColors) | { readonly ok: false; readonly reason: string };

type FileType = NonNullable<Family['file']>['type'];
interface Found {
  readonly path: readonly string[];
  readonly value: unknown;
  readonly dark: boolean;
}

/** Reads a DTCG token file or a file of CSS variables. The file never leaves the browser. */
export async function importColors(file: File): Promise<ImportResult> {
  if (file.size > MAX_BYTES) return { ok: false, reason: `${file.name} is larger than 2 MB.` };
  const text = await file.text();
  const type: FileType = /\.css$/i.test(file.name) ? 'css-file' : 'dtcg-file';
  let found: Found[];
  try {
    found = type === 'css-file' ? readCss(text) : readTokens(JSON.parse(text));
  } catch {
    return {
      ok: false,
      reason: `${file.name} is not valid JSON. Check the file, then choose it again.`,
    };
  }
  const colors = groupScales(found, { name: file.name, type });
  if (colors.families.length) return { ok: true, ...colors };
  return {
    ok: false,
    reason: `${file.name} has no color scale. A scale needs at least ${MIN_SHADES} shades, for example blue-100 to blue-500.`,
  };
}

// ── Reading ─────────────────────────────────────────────────────────────────

function readTokens(root: unknown): Found[] {
  const found: Found[] = [];
  const visit = (node: unknown, path: string[], type: unknown): void => {
    if (!node || typeof node !== 'object' || Array.isArray(node)) return;
    const group = node as Record<string, unknown>;
    const own = group['$type'] ?? type;
    if ('$value' in group) {
      if (own === 'color') found.push({ path, value: follow(root, group['$value']), dark: false });
      return;
    }
    for (const [key, child] of Object.entries(group))
      if (!key.startsWith('$')) visit(child, [...path, key], own);
  };
  visit(root, [], undefined);
  return found.map(markDark);
}

/** Follows "{color.blue.500}" to its value. */
function follow(root: unknown, value: unknown, depth = 0): unknown {
  const alias = typeof value === 'string' ? value.match(/^\{(.+)\}$/)?.[1] : undefined;
  if (!alias || depth > 10) return value;
  const token = alias
    .split('.')
    .reduce<unknown>((node, key) => (node as Record<string, unknown> | undefined)?.[key], root);
  return follow(root, (token as Record<string, unknown> | undefined)?.['$value'], depth + 1);
}

function readCss(text: string): Found[] {
  const found: Found[] = [];
  const values = new Map<string, string>();
  const blocks = text.replace(/\/\*[\s\S]*?\*\//g, '');
  const stack: string[] = [];
  // Selector or at-rule before "{", declaration before ";" or "}".
  for (const [, content, end] of blocks.matchAll(/([^{};]*)([{};])/g)) {
    const variable = end === '{' ? null : content.match(/^\s*--([\w-]+)\s*:\s*([\s\S]+?)\s*$/);
    if (variable) {
      const [, name, value] = variable;
      const dark = stack.some(
        (selector) => /dark/i.test(selector) && !/not\([^)]*dark/i.test(selector),
      );
      if (!dark || !values.has(name)) values.set(name, value);
      found.push({ path: name.split('-'), value, dark });
    }
    if (end === '{') stack.push(content);
    if (end === '}') stack.pop();
  }
  const resolve = (value: string, depth = 0): string => {
    const name = value.match(/^var\(\s*--([\w-]+)\s*\)$/)?.[1];
    return name && values.has(name) && depth < 10 ? resolve(values.get(name)!, depth + 1) : value;
  };
  return found
    .map((entry) => ({ ...entry, value: resolve(entry.value as string) }))
    .filter(({ path, value }) => path.some((part) => /colou?r/i.test(part)) || isColor(value))
    .map((entry) => (entry.dark ? entry : markDark(entry)));
}

/** "color-dark.blue.500" or "dark.blue.500" is the dark version of "color.blue.500". */
function markDark(entry: Found): Found {
  const isMode = (part: string) => /^(colou?rs?[-_]?)?dark$/i.test(part);
  return entry.path.some(isMode)
    ? { ...entry, dark: true, path: entry.path.filter((part) => !isMode(part)) }
    : entry;
}

// ── Grouping ────────────────────────────────────────────────────────────────

/** Words that say nothing about the family: "ds-color-blue" is shown as "blue". */
const isNoise = (part: string): boolean =>
  /^(colou?rs?|primitives?|palettes?|base|core|global|light|tokens?|ref)$/i.test(part);

function groupScales(found: readonly Found[], file: NonNullable<Family['file']>): ImportedColors {
  const groups = new Map<string, { light: Record<string, string>; dark: Record<string, string> }>();
  const ignored: { name: string; reason: string }[] = [];
  const singles: string[] = [];
  for (const { path, value, dark } of found) {
    const name = path.join('-');
    const hex = toHex(value);
    if (!hex) {
      ignored.push({ name, reason: 'not a color this browser can read' });
      continue;
    }
    const step = path.at(-1)!;
    const family = path
      .slice(0, -1)
      .filter((part) => !isNoise(part))
      .join('-');
    if (!/^\d+$/.test(step) || !family) {
      singles.push(name);
      continue;
    }
    if (!groups.has(family)) groups.set(family, { light: {}, dark: {} });
    groups.get(family)![dark ? 'dark' : 'light'][step] = hex;
  }

  // "ds-blue" and "ds-red" share a prefix that is not part of their names.
  const prefix = commonPrefix([...groups.keys()]);
  const families: Family[] = [];
  const used = new Set<string>();
  for (const [key, { light, dark }] of groups) {
    const name = key.slice(prefix.length);
    // Becomes a token name: "Deep Blue" and "deep-blue" would be the same one.
    const token = name.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (Object.keys(light).length < MIN_SHADES) {
      ignored.push({ name: key, reason: `fewer than ${MIN_SHADES} shades` });
    } else if (!token || used.has(token)) {
      ignored.push({ name: key, reason: 'same name as another family' });
    } else {
      used.add(token);
      families.push({
        id: `file:${name}`,
        source: 'file',
        name,
        light,
        ...(Object.keys(dark).length >= MIN_SHADES && { dark }),
        file,
      });
    }
  }
  ignored.push(...singles.map((name) => ({ name, reason: 'not part of a numbered scale' })));
  return { families, ignored };
}

function commonPrefix(names: readonly string[]): string {
  if (names.length < 2) return '';
  const parts = names.map((name) => name.split('-'));
  let length = 0;
  while (parts.every((name) => name.length > length + 1 && name[length] === parts[0][length]))
    length++;
  return length ? parts[0].slice(0, length).join('-') + '-' : '';
}

// ── Values ──────────────────────────────────────────────────────────────────

/** A color as CSS writes it, or as an object of the DTCG format. */
function toCss(value: unknown): string {
  if (typeof value === 'string') return value;
  const { hex, colorSpace, components } = (value ?? {}) as Record<string, unknown>;
  if (typeof hex === 'string') return hex;
  if (typeof colorSpace !== 'string' || !Array.isArray(components)) return '';
  const [a, b, c] = components.map((part) => (part === 'none' ? 0 : Number(part)));
  if (/^(ok)?(lch|lab)$/.test(colorSpace)) return `${colorSpace}(${a} ${b} ${c})`;
  if (colorSpace === 'hsl' || colorSpace === 'hwb') return `${colorSpace}(${a} ${b}% ${c}%)`;
  return `color(${colorSpace} ${a} ${b} ${c})`;
}

const isColor = (value: unknown): boolean =>
  CSS.supports('color', toCss(value)) &&
  !/^(var\(|inherit|initial|unset|revert|currentcolor)/i.test(toCss(value));

const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;

/** The browser converts any CSS color to sRGB. null: unreadable, or partly transparent. */
export function toHex(value: unknown): string | null {
  if (!isColor(value)) return null;
  context.clearRect(0, 0, 1, 1);
  context.fillStyle = toCss(value);
  context.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
  if (a < 255) return null;
  return '#' + [r, g, b].map((channel) => channel.toString(16).padStart(2, '0')).join('');
}

/** A stored draft is not trusted: each part is checked again. */
export function readFamily(stored: unknown): Family | null {
  const { name, light, dark, file } = (stored ?? {}) as Partial<Family>;
  const isScale = (scale: unknown): scale is Scale =>
    !!scale &&
    Object.keys(scale).length >= MIN_SHADES &&
    Object.entries(scale).every(([step, hex]) => /^\d+$/.test(step) && /^#[0-9a-f]{6}$/.test(hex));
  if (
    typeof name !== 'string' ||
    !/[a-z0-9]/i.test(name) ||
    !isScale(light) ||
    (dark && !isScale(dark))
  )
    return null;
  if (typeof file?.name !== 'string' || !['dtcg-file', 'css-file'].includes(file.type)) return null;
  return {
    id: `file:${name}`,
    source: 'file',
    name,
    light,
    ...(dark && { dark }),
    file: { name: file.name, type: file.type },
  };
}
