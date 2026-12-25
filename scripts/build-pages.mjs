// Prepares the production build for GitHub Pages, which only serves files: one HTML file per address of
// the app, and 404.html for the others. The browser then loads the app, which reads the address.
// Usage: node scripts/build-pages.mjs [folder of the build]
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { TOPICS } from '../src/app/guide/topics.ts';
import { STEP_LIST } from '../src/app/steps/steps.ts';

const folder = process.argv[2] ?? 'dist/agentica-customiser/browser';

const files = [
  '404.html',
  'preview.html',
  ...STEP_LIST.filter((step) => step.available).map((step) => `${step.id}.html`),
  ...TOPICS.map((topic) => `guide/${topic.path || 'index'}.html`),
];

for (const file of files) {
  const target = join(folder, file);
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(join(folder, 'index.html'), target);
}
console.log(`${files.length} pages written in ${folder}`);
