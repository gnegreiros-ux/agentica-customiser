// Generates src/app/export/apply.txt: customisation/apply.mjs as one file, for the exported zip.
// Schema, contrast pairs and packages are inside, so that it runs with Node alone.
// Usage: npm run bundle, after changing customisation/ or updating ajv.
import { build } from 'esbuild';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const out = process.argv[2] ?? 'src/app/export';
const { outputFiles, metafile } = await build({
  entryPoints: ['customisation/apply.mjs'],
  bundle: true,
  write: false,
  metafile: true,
  platform: 'node',
  target: 'node20',
  format: 'esm',
  legalComments: 'none',
});

// The licenses of the bundled packages ask to be distributed with them.
const packages = new Set(
  Object.keys(metafile.inputs).flatMap(
    (path) => path.match(/^node_modules\/((?:@[^/]+\/)?[^/]+)/)?.[1] ?? [],
  ),
);
const licenses = [...packages].sort().map((name) => {
  const file = ['LICENSE', 'LICENSE.md', 'license']
    .map((license) => join('node_modules', name, license))
    .find(existsSync);
  if (!file) throw new Error(`No license file for ${name}`);
  return `${name}\n\n${readFileSync(file, 'utf8').trim()}`;
});

mkdirSync(out, { recursive: true });
writeFileSync(
  join(out, 'apply.txt'),
  `// Generated from agentica-customiser. Do not edit.
${outputFiles[0].text}
/* Licenses of the packages included above

${licenses.join('\n\n---\n\n').replaceAll('*/', '* /')}
*/
`,
);
console.log(`apply.txt: ${[...packages].join(', ')}`);
