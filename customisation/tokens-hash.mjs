// Fingerprint of Agentica's token files. A customisation file is only valid for the tokens it was
// made for. The npm package and the repository hold the same files, so the hash is the same.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const FILES = ['primitives.json', 'primitives.dark.json', 'semantic.json', 'semantic.dark.json', 'component.json'];

export function tokensHash(tokensDir) {
  const hash = createHash('sha256');
  for (const file of FILES) hash.update(readFileSync(join(tokensDir, file)));
  return hash.digest('hex').slice(0, 12);
}
