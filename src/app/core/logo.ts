import { sha256 } from './local-file';

export interface Logo {
  readonly name: string;
  readonly size: number;
  readonly sha256: string;
  /** Shown in the preview and kept in the draft. The exported file only says how to recognize it. */
  readonly dataUrl: string;
}

export interface Logos {
  readonly logo?: Logo;
  readonly logoDark?: Logo;
}

/** Larger files would fill the storage that keeps the draft. */
const MAX_BYTES = 500_000;
const DATA_URL = /^data:image\/(png|jpeg|svg\+xml);base64,[A-Za-z0-9+/=]+$/;
/** First bytes of each format. Anything else is read as an SVG. */
const SIGNATURES = { png: [0x89, 0x50, 0x4e, 0x47], jpeg: [0xff, 0xd8, 0xff] };

/** Reads and checks a picked file. The reason is written for the person who picked it. */
export async function readLogo(file: File): Promise<Logo | { readonly reason: string }> {
  if (file.size > MAX_BYTES)
    return { reason: `${file.name} is over 500 KB. Choose a lighter file.` };
  // The script that copies the logo goes by its extension.
  if (!/\.(svg|SVG|png|PNG|jpg|JPG|jpeg|JPEG)$/.test(file.name)) {
    return { reason: `${file.name} is not an SVG, PNG or JPG file.` };
  }
  const data = await file.arrayBuffer();
  const bytes = new Uint8Array(data);
  const type =
    Object.entries(SIGNATURES).find(([, start]) =>
      start.every((byte, index) => bytes[index] === byte),
    )?.[0] ?? 'svg+xml';
  const binary = Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');
  const dataUrl = `data:image/${type};base64,${btoa(binary)}`;
  // An image element runs no script and loads nothing from an SVG.
  const readable = await new Promise<boolean>((resolve) => {
    const image = new Image();
    image.onload = () => resolve(true);
    image.onerror = () => resolve(false);
    image.src = dataUrl;
  });
  if (!readable)
    return { reason: `${file.name} is not a readable image. Choose an SVG, PNG or JPG file.` };
  return { name: file.name, size: file.size, sha256: await sha256(data), dataUrl };
}

/** Logos from a stored draft. */
export function storedLogos(logos: Partial<Logos> | null | undefined): Logos {
  const logo = storedLogo(logos?.logo);
  const logoDark = logo && storedLogo(logos?.logoDark);
  return { ...(logo && { logo }), ...(logoDark && { logoDark }) };
}

/** Size of the file in a data URL: a draft saved by an older version does not give it. */
function sizeOf(dataUrl: string): number {
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  return (base64.length * 3) / 4 - (base64.match(/=+$/)?.[0].length ?? 0);
}

/** A logo from a stored draft, which may have been edited. */
function storedLogo(logo: Partial<Logo> | null | undefined): Logo | null {
  const { name, sha256: hash, dataUrl } = logo ?? {};
  return typeof name === 'string' &&
    /^[0-9a-f]{64}$/.test(`${hash}`) &&
    typeof dataUrl === 'string' &&
    DATA_URL.test(dataUrl)
    ? { name, size: sizeOf(dataUrl), sha256: hash!, dataUrl }
    : null;
}
