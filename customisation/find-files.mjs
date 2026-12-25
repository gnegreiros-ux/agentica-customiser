// Finds the fonts and the logo on the computer of the person. A browser never tells where a chosen file is,
// so the exported file gives its name, its size and its checksum: only the same content counts.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';

/** Folders of tools and applications: large, and nobody keeps a brand there. */
const SKIPPED = new Set(['node_modules', 'Library', 'AppData', 'Applications']);
/** Places inside the ones above where people do keep fonts and synchronized files. */
const LIKELY = ['Downloads', 'Desktop', 'Documents', 'Pictures', 'Library/Fonts', 'Library/CloudStorage',
  'Library/Mobile Documents', 'AppData/Local/Microsoft/Windows/Fonts'];
const extension = name => path.extname(name).toLowerCase();
const checksum = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
// macOS and the web do not always write an accent the same way.
const sameName = (a, b) => a.normalize() === b.normalize();

/**
 * `wanted`: { name, size, sha256 } of each file. Looks in `first`, then in the home folder, closest folders first.
 * Gives the place of each file found, by checksum. `others` holds the files with the right name and another
 * content, `denied` the folders that could not be read, and `stopped` says that time ran out.
 */
export function findFiles(wanted, first, { home = os.homedir(), seconds = 40 } = {}) {
  const found = new Map();
  const others = new Map();
  const denied = [];
  const seen = new Set();
  const end = Date.now() + seconds * 1000;
  const missing = () => wanted.filter(({ sha256 }) => !found.has(sha256));

  const compare = (file, name) => {
    const candidates = missing().filter(w => extension(w.name) === extension(name));
    if (!candidates.length) return;
    try {
      const { size } = fs.statSync(file);
      const hash = candidates.some(w => w.size === size) && checksum(file);
      const match = candidates.find(w => w.sha256 === hash);
      if (match) found.set(match.sha256, file);
      else for (const w of candidates) if (sameName(w.name, name) && !others.has(w.sha256)) others.set(w.sha256, file);
    } catch { /* Unreadable or gone: as if it were not there. */ }
  };
  const look = (folders, deep) => {
    const queue = folders.map(folder => path.resolve(folder));
    for (let i = 0; i < queue.length && missing().length; i++) {
      if (Date.now() > end) return true;
      const folder = queue[i];
      if (seen.has(folder)) continue;
      seen.add(folder);
      let entries;
      try {
        entries = fs.readdirSync(folder, { withFileTypes: true });
      } catch (error) {
        if (error.code === 'EPERM' || error.code === 'EACCES') denied.push(folder);
        continue;
      }
      for (const entry of entries) {
        const place = path.join(folder, entry.name);
        if (entry.isFile()) compare(place, entry.name);
        else if (deep && entry.isDirectory() && !entry.name.startsWith('.') && !SKIPPED.has(entry.name)) queue.push(place);
      }
    }
    return false;
  };
  look(first, false);
  const stopped = look([...LIKELY.map(folder => path.join(home, folder)), home], true);
  return { found, others, denied, stopped };
}
