export type FontFormat = 'woff2' | 'ttf' | 'otf';

export interface FontFile {
  readonly name: string;
  readonly format: FontFormat;
  readonly variable: boolean;
  readonly size: number;
  readonly sha256: string;
  readonly data: ArrayBuffer;
}

export type FontChoice =
  | { readonly kind: 'default' }
  | {
      readonly kind: 'google';
      readonly family: string;
      readonly weights: readonly number[];
      readonly stylesheet: string;
    }
  | {
      readonly kind: 'file';
      readonly family: string;
      readonly regular: FontFile;
      readonly bold: FontFile | null;
    };

export const DEFAULT_FAMILY = 'Atkinson Hyperlegible';

/** Weights Agentica uses: primitive.fontWeight regular, medium, bold and extrabold. */
export const WEIGHTS = [400, 500, 700, 800] as const;

// The name ends up in a CSS value and in a file an agent applies: no quotes, no punctuation
// that could close the string.
const FAMILY_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} ._+-]{0,79}$/u;

export const isValidFamily = (name: string): boolean => FAMILY_PATTERN.test(name.trim());

/** Same shape as the current value of primitive.fontFamily.base. */
export const fontStack = (family: string): string => `'${family}', system-ui, sans-serif`;

export const familyOf = (choice: FontChoice): string =>
  choice.kind === 'default' ? DEFAULT_FAMILY : choice.family;

/** The weights a choice really provides, among the ones Agentica uses. */
export function weightsOf(choice: FontChoice): readonly number[] {
  switch (choice.kind) {
    case 'default':
      return [400, 700];
    case 'google':
      return choice.weights;
    case 'file':
      if (choice.regular.variable) return choice.bold ? [400, 500, 700] : WEIGHTS;
      return choice.bold ? [400, 700] : [400];
  }
}

/** "MyFont-Regular.woff2" → "MyFont". */
export function familyFromFileName(fileName: string): string {
  const base = fileName.replace(/\.[^.]+$/, '');
  const family = base
    .replace(/[-_ ]?(regular|variable(font)?|vf|normal|400)$/i, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  return family || 'My font';
}

const FVAR_TAG = 0x66766172;
const WOFF2_FVAR_INDEX = 47;

/** Reads the header only. Returns null when the bytes are not a WOFF2, TTF or OTF font. */
export function inspectFont(data: ArrayBuffer): { format: FontFormat; variable: boolean } | null {
  try {
    const view = new DataView(data);
    const signature = view.getUint32(0);
    if (signature === 0x774f4632) return { format: 'woff2', variable: woff2HasFvar(view) };
    if (signature === 0x00010000 || signature === 0x74727565) {
      return { format: 'ttf', variable: sfntHasFvar(view) };
    }
    if (signature === 0x4f54544f) return { format: 'otf', variable: sfntHasFvar(view) };
  } catch (error) {
    if (!(error instanceof RangeError)) throw error; // truncated file
  }
  return null;
}

function sfntHasFvar(view: DataView): boolean {
  const tables = view.getUint16(4);
  for (let i = 0; i < tables; i++) {
    if (view.getUint32(12 + i * 16) === FVAR_TAG) return true;
  }
  return false;
}

// WOFF2 table directory: https://www.w3.org/TR/WOFF2/#table_dir_format
function woff2HasFvar(view: DataView): boolean {
  const tables = view.getUint16(12);
  let offset = 48;
  const skipBase128 = (): void => {
    while (view.getUint8(offset++) & 0x80);
  };
  for (let i = 0; i < tables; i++) {
    const flags = view.getUint8(offset++);
    const index = flags & 0x3f;
    const version = flags >> 6;
    if (index === WOFF2_FVAR_INDEX) return true;
    if (index === 0x3f) {
      if (view.getUint32(offset) === FVAR_TAG) return true;
      offset += 4;
    }
    skipBase128();
    // glyf (10) and loca (11) are transformed in version 0, other tables in any other version.
    const transformed = index === 10 || index === 11 ? version !== 3 : version !== 0;
    if (transformed) skipBase128();
  }
  return false;
}

/** Reads and checks a picked file. Returns null when it is not a usable font. */
export async function readFontFile(file: File): Promise<FontFile | null> {
  const data = await file.arrayBuffer();
  const info = inspectFont(data);
  if (!info) return null;
  try {
    await new FontFace('agentica-check', data.slice(0)).load();
  } catch {
    return null;
  }
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  const sha256 = Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return { name: file.name, ...info, size: file.size, sha256, data };
}
