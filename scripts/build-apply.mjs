// Generates customisation/apply.txt: apply.mjs as one file, for the exported Markdown.
// Schema and contrast pairs are inside, so that it runs with Node alone.
// Usage: npm run bundle, after changing customisation/.
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const out = process.argv[2] ?? 'customisation';
const { outputFiles } = await build({
  entryPoints: ['customisation/apply.mjs'],
  bundle: true,
  write: false,
  platform: 'node',
  target: 'node20',
  format: 'esm',
  charset: 'utf8',
  plugins: [
    {
      // On one line: the schema is long, and nobody reads it there.
      name: 'compact-json',
      setup: ({ onLoad }) =>
        onLoad({ filter: /\.json$/ }, ({ path }) => ({
          contents: `export default JSON.parse(${JSON.stringify(JSON.stringify(JSON.parse(readFileSync(path, 'utf8'))))})`,
        })),
    },
  ],
});

writeFileSync(join(out, 'apply.txt'), outputFiles[0].text);
console.log(`apply.txt: ${Math.round(outputFiles[0].contents.length / 1024)} KB`);
