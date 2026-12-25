// Generates src/app/color/*.json: Agentica's colors, and the families of Radix, Tailwind and Material.
// Usage: npm run colors, after updating @agentica-ds/tokens or one of the three libraries.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const out = process.argv[2] ?? 'src/app/color';
const TOKENS = 'node_modules/@agentica-ds/tokens/tokens';
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const versionOf = (name) => readJson(`node_modules/${name}/package.json`).version;
const mapValues = (object, change) => Object.fromEntries(Object.entries(object).map(([key, value]) => [key, change(value)]));

/** [['action.primary', token], …] */
const tokensOf = (node, path = []) =>
  Object.entries(node).flatMap(([key, value]) => {
    if (/^[$_]/.test(key) || !value || typeof value !== 'object') return [];
    return value.$value !== undefined ? [[[...path, key].join('.'), value]] : tokensOf(value, [...path, key]);
  });

// ── Agentica ────────────────────────────────────────────────────────────────
const scales = (node) =>
  mapValues(Object.fromEntries(Object.entries(node).filter(([key]) => !key.startsWith('_'))), (family) =>
    Object.fromEntries(tokensOf(family).map(([step, token]) => [step, token.$value])),
  );
const primitives = {
  color: scales(readJson(join(TOKENS, 'primitives.json')).primitive.color),
  'color-dark': scales(readJson(join(TOKENS, 'primitives.dark.json')).primitive['color-dark']),
};
const dark = Object.fromEntries(tokensOf(readJson(join(TOKENS, 'semantic.dark.json')).semantic));
const semantic = Object.fromEntries(
  tokensOf(readJson(join(TOKENS, 'semantic.json')).semantic)
    .filter(([, token]) => token.$type === 'color')
    .map(([name, token]) => [name, { light: token.$value, dark: dark[name]?.$value ?? token.$value }]),
);

const component = Object.fromEntries(
  tokensOf(readJson(join(TOKENS, 'component.json')))
    .filter(([, token]) => token.$type === 'color')
    // "color.action.primary", or "transparent".
    .map(([name, token]) => [name, token.$value.replace(/^\{semantic\.(.+)\}$/, '$1')]),
);

// ── Libraries ───────────────────────────────────────────────────────────────
/** Tailwind writes oklch(). The browser clips a color outside sRGB the same way. */
function toHex(oklch) {
  const [l, c, h] = oklch.match(/[\d.]+/g).map(Number);
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const [x, y, z] = [
    l / 100 + 0.3963377774 * a + 0.2158037573 * b,
    l / 100 - 0.1055613458 * a - 0.0638541728 * b,
    l / 100 - 0.0894841775 * a - 1.291485548 * b,
  ].map((value) => value ** 3);
  const linear = [
    4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z,
    -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z,
    -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z,
  ];
  return '#' + linear
    .map((v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055))
    .map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0'))
    .join('');
}

const radix = require('@radix-ui/colors');
const radixScale = (name) => Object.fromEntries(Object.values(radix[name]).map((hex, index) => [index + 1, hex]));
const { default: tailwind } = await import('tailwindcss/colors');
const material = require('material-colors');
const isScale = (value) => value && typeof value === 'object' && '500' in value;
const kebab = (name) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

const libraries = {
  radix: {
    name: 'Radix Colors',
    version: versionOf('@radix-ui/colors'),
    families: Object.fromEntries(
      Object.keys(radix)
        .filter((name) => `${name}Dark` in radix)
        .map((name) => [name, { light: radixScale(name), dark: radixScale(`${name}Dark`) }]),
    ),
  },
  tailwind: {
    name: 'Tailwind CSS',
    version: versionOf('tailwindcss'),
    families: mapValues(
      Object.fromEntries(Object.entries(tailwind).filter(([, value]) => isScale(value))),
      (scale) => ({ light: mapValues(scale, toHex) }),
    ),
  },
  material: {
    name: 'Material Design',
    version: versionOf('material-colors'),
    families: Object.fromEntries(
      Object.entries(material)
        .filter(([, value]) => isScale(value))
        // The four accents (a100 to a700) are not part of the scale.
        .map(([name, scale]) => [kebab(name), { light: Object.fromEntries(Object.entries(scale).filter(([step]) => /^\d/.test(step))) }]),
    ),
  },
};

mkdirSync(out, { recursive: true });
const write = (name, data) => writeFileSync(join(out, name), JSON.stringify(data, null, 1) + '\n');
write('agentica-colors.json', { primitives, semantic, component });
write('libraries.json', libraries);
console.log(`${Object.keys(semantic).length} semantic colors, ${Object.values(libraries).map((l) => `${Object.keys(l.families).length} ${l.name}`).join(', ')}`);
