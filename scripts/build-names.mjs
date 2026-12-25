// Generates src/app/names/tokens.json: the tokens that can have a second name, and the names already taken.
// Usage: npm run names, after updating @agentica-ds/tokens or @agentica-ds/components.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const out = process.argv[2] ?? 'src/app/names';
const read = (name) =>
  JSON.parse(readFileSync(`node_modules/@agentica-ds/tokens/tokens/${name}.json`, 'utf8'));
const leaves = (node, path = []) =>
  Object.entries(node).flatMap(([key, value]) => {
    if (/^[$_]/.test(key) || !value || typeof value !== 'object') return [];
    if (value.$value === undefined) return leaves(value, [...path, key]);
    return value.$deprecated ? [] : [{ path: [...path, key].join('.'), type: value.$type }];
  });
const tokens = Object.entries({
  semantic: read('semantic').semantic,
  component: read('component'),
}).flatMap(([level, node]) => leaves(node).map((token) => ({ level, ...token })));

// Names the components read that are not tokens, such as --agtc-icon-size.
const names = new Set(tokens.map(({ level, path }) => `${level}-${path.replaceAll('.', '-')}`));
const folder = 'node_modules/@agentica-ds/components';
const reserved = new Set();
for (const file of readdirSync(folder).filter((name) => name.endsWith('.js'))) {
  const text = readFileSync(join(folder, file), 'utf8');
  for (const [, name] of text.matchAll(/var\(\s*--agtc-([\w-]+)/g))
    if (!names.has(name)) reserved.add(name);
  for (const [, name] of text.matchAll(/--agtc-([\w-]+)\s*:/g))
    if (!names.has(name)) reserved.add(name);
}
mkdirSync(out, { recursive: true });
writeFileSync(
  join(out, 'tokens.json'),
  JSON.stringify({ tokens, reserved: [...reserved].sort() }, null, 1) + '\n',
);
console.log(`${tokens.length} tokens, ${reserved.size} other names`);
