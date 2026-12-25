export async function sha256(data: ArrayBuffer): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** A path as typed or pasted: Windows puts quotes around the ones it copies. */
export const cleanPath = (typed: string): string =>
  typed
    .trim()
    .replace(/^(["'])(.*)\1$/, '$2')
    .trim();

/** Shown under a location field. A browser gives the name of a file, never its folder. */
export const pathHint = (fileName: string): string =>
  `Full path, for example /Users/ana/brand/${fileName} or C:\\brand\\${fileName}`;

/** What is wrong with the location typed for a chosen file, or an empty string. */
export function pathProblem(typed: string, fileName: string): string {
  const path = cleanPath(typed);
  if (!path) return `Enter the location of ${fileName} on your computer.`;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(path)) return 'Remove the line breaks from this path.';
  const parts = path.split(/[\\/]/);
  // macOS and the web do not always write an accent the same way.
  if (parts.at(-1)!.normalize() !== fileName.normalize())
    return `The path must end with ${fileName}.`;
  if (parts.length === 1) return `Add the folder that holds ${fileName}.`;
  return '';
}
