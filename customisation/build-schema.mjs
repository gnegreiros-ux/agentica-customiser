// Generates the customisation JSON schema from the installed version of @agentica-ds/tokens.
// Usage: npm run schema
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { STRUCTURES } from './naming.mjs';
import { tokensHash } from './tokens-hash.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const pkg = path.join(HERE, '..', 'node_modules', '@agentica-ds', 'tokens');
const out = process.argv[2] ?? HERE;
const read = f => JSON.parse(fs.readFileSync(path.join(pkg, 'tokens', f), 'utf8'));
const leaves = (node, p = []) => Object.entries(node).flatMap(([k, v]) =>
  k.startsWith('$') || k.startsWith('_') || !v || typeof v !== 'object' ? []
    : v.$value !== undefined ? [{ key: [...p, k].join('.'), type: v.$type }] : leaves(v, [...p, k]));

const prim = read('primitives.json').primitive;
const semantic = leaves(read('semantic.json').semantic);
const component = leaves(read('component.json'));
const semColors = semantic.filter(t => t.type === 'color').map(t => t.key);
const hash = tokensHash(path.join(pkg, 'tokens'));
const tokensVersion = JSON.parse(fs.readFileSync(path.join(pkg, 'package.json'), 'utf8')).version;

const obj = (properties, required = [], extra = {}) =>
  ({ type: 'object', additionalProperties: false, properties, ...(required.length ? { required } : {}), ...extra });
const ref = name => ({ $ref: `#/$defs/${name}` });
const steps = (group, valueRef) => obj(Object.fromEntries(
  Object.keys(prim[group]).filter(k => !/^[$_]/.test(k)).map(k => [k, ref(valueRef)])));

// Files stay on the person's computer, and a browser does not tell where: the script finds them by their content.
const localFile = extensions => ({
  name: { type: 'string', pattern: `^[^\\n\\r\\\\/]+\\.(${extensions})$` },
  size: { type: 'number' },
  sha256: { type: 'string', pattern: '^[0-9a-f]{64}$' },
  path: { type: 'string', pattern: `^[^\\n\\r]+\\.(${extensions})$`, description: 'Added by the agent when the script does not find the file: absolute, from ~, or relative to the exported file or to the copy.' },
});
const FOUND_BY = ['name', 'size', 'sha256'];
const picture = localFile('svg|SVG|png|PNG|jpg|JPG|jpeg|JPEG');

const schema = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  $id: 'https://agentica.design/schemas/customisation/3.0.0.json',
  title: 'Agentica customisation file',
  description: `Choices made by an organisation to customise a local copy of Agentica. Generated from @agentica-ds/tokens ${tokensVersion}. Whatever is absent keeps the Agentica value.`,
  ...obj({
    $schema: { type: 'string' },
    schemaVersion: { const: '3.0.0' },
    agentica: obj({
      tokensHash: { const: hash, description: 'Fingerprint of the token files this schema was generated from. Other tokens need a regenerated schema.' },
      tokensVersion: { const: tokensVersion },
    }, ['tokensHash', 'tokensVersion']),
    organisation: obj({
      name: { type: 'string', minLength: 1 },
      systemName: { type: 'string', minLength: 1, not: { pattern: '[Aa]gentica' }, description: 'Name of the customised system. TRADEMARK.md: a distributed modified fork must be renamed.' },
      lead: obj({ name: { type: 'string', minLength: 1 }, title: { type: 'string', minLength: 1 } }, ['name', 'title'],
        { description: 'Person responsible for the design system, who approves the choices. When absent, the agent asks.' }),
      logo: obj({
        ...picture,
        dark: obj(picture, FOUND_BY, { description: 'For the dark theme. When absent, the same logo serves both.' }),
      }, FOUND_BY, { description: "When absent, the agent asks: a distributed copy cannot keep Agentica's." }),
    }, ['name', 'systemName']),
    naming: obj({
      prefix: { type: 'string', pattern: '^[a-z][a-z0-9]{1,11}$', description: 'Replaces "agtc" in --agtc-*. Custom element tags (<agtc-button>) do not change.' },
      aliases: obj({
        structure: { enum: STRUCTURES, description: 'Orders given by Nathan Curtis, rules in naming.mjs. property-first: --acme-color-background-page, --acme-button-color-background-primary-hover. concept-first: --acme-color-page-background, --acme-button-color-background-primary-hover. readable: --acme-page-background-color, --acme-button-background-color-primary-hover.' },
        custom: {
          type: 'object', propertyNames: { pattern: '^[a-z][a-zA-Z0-9]*(-[a-zA-Z0-9]+)*$' },
          additionalProperties: { enum: [...semantic.map(x => `semantic.${x.key}`), ...component.map(x => `component.${x.key}`)] },
          description: 'Extra names written by hand, without the prefix: "cta" gives --acme-cta.',
        },
      }, [], { minProperties: 1, description: 'Extra names next to the original ones. Read-only: components keep reading the original names, so overriding an alias changes nothing.' }),
    }, ['prefix'], { if: { required: ['aliases'] }, then: { properties: { prefix: { not: { const: 'agtc' } } } } }),
    fonts: obj({ base: ref('font'), mono: ref('font') }),
    typeScale: obj({
      method: obj({
        basePx: { type: 'number' }, ratio: { type: 'number' }, roundToPx: { type: 'number' },
      }, [], { description: 'How the sizes were computed. Information for the ADR; "fontSize" is what is applied.' }),
      fontSize: { ...steps('fontSize', 'rem'), minProperties: 1 },
      fontWeight: steps('fontWeight', 'weight'),
      lineHeight: steps('lineHeight', 'ratio'),
    }),
    icons: obj({
      library: { enum: ['lucide', 'undecided'], description: 'undecided: Lucide stays in place, and the agent talks about it with the organisation after the customisation.' },
    }, ['library'], { description: 'Icon library. When absent, Lucide stays (ADR-022).' }),
    colors: obj({
      palettes: {
        type: 'object', minProperties: 1, additionalProperties: ref('palette'),
        propertyNames: { pattern: '^[a-z][a-z0-9]*$', not: { enum: Object.keys(prim.color) } },
        description: 'Palettes added next to the Radix ones. A name already used by Agentica is refused.',
      },
      semantic: {
        type: 'object', additionalProperties: ref('modes'), propertyNames: { enum: semColors },
        description: 'Complete list of the semantic colours of this version. A colour given here needs its light and dark value.',
      },
      retired: {
        type: 'array', uniqueItems: true, items: { enum: Object.keys(prim.color).filter(k => !/^[$_]/.test(k)) },
        description: 'Agentica families no semantic colour may cite any more. Catches a forgotten token.',
      },
      themeRoles: obj(Object.fromEntries(['primary', 'error', 'neutral', 'secondary'].map(r => [r, { type: 'string' }])), [],
        { description: 'Palette behind each Angular Material role (style-dictionary/build.cjs).' }),
    }),
    components: {
      type: 'object', propertyNames: { enum: component.map(t => t.key) },
      additionalProperties: { type: 'string', pattern: '^(\\{semantic\\.[A-Za-z0-9.-]+\\}|transparent)$' },
      description: 'Component tokens pointed at another semantic token. Never a primitive nor a raw value (ADR-098).',
    },
    decisions: {
      type: 'array', minItems: 1,
      items: obj({
        topic: { enum: ['fonts', 'typeScale', 'colors', 'components', 'naming', 'other'] },
        choice: { type: 'string', minLength: 1 },
        reason: { type: ['string', 'null'], minLength: 1, description: 'null: the agent must ask before writing the ADR, never invent one.' },
        decidedBy: { type: 'string', minLength: 1 },
      }, ['topic', 'choice', 'reason', 'decidedBy']),
      description: 'What the agent needs to write the ADRs without inventing a reason.',
    },
  }, ['schemaVersion', 'agentica', 'organisation', 'decisions']),
  $defs: {
    rem: { type: 'string', pattern: '^\\d+(\\.\\d+)?rem$' },
    weight: { type: 'string', pattern: '^[1-9]00$' },
    ratio: { type: 'string', pattern: '^\\d(\\.\\d+)?$' },
    colour: { type: 'string', pattern: '^#[0-9a-f]{6}([0-9a-f]{2})?$' },
    colourRef: { type: 'string', pattern: '^\\{primitive\\.color(-dark)?\\.[a-z][a-z0-9]*\\.[a-z0-9]+\\}$' },
    modes: obj({ light: ref('colourRef'), dark: ref('colourRef') }, ['light', 'dark']),
    scale: { type: 'object', minProperties: 1, propertyNames: { pattern: '^[a-z0-9]+$' }, additionalProperties: ref('colour') },
    palette: obj({
      source: obj({
        type: { enum: ['library', 'dtcg-file', 'css-file', 'manual'] },
        name: { type: 'string' }, version: { type: 'string' }, scale: { type: 'string' },
      }, ['type', 'name']),
      light: ref('scale'),
      dark: { ...ref('scale'), description: 'Omit when the library has one scale for both modes (Tailwind).' },
    }, ['source', 'light']),
    font: obj({
      family: { type: 'string', minLength: 1, pattern: "^[^'\"{};]+$" },
      fallback: { type: 'array', items: { type: 'string', pattern: "^[^'\"{};]+$" }, minItems: 1 },
      source: { enum: ['google', 'file', 'system'] },
      weights: { type: 'array', items: ref('weight'), minItems: 1, uniqueItems: true },
      license: { type: 'string' },
      files: {
        type: 'array', minItems: 1,
        items: obj({
          ...localFile('woff2|woff|ttf|otf|WOFF2|WOFF|TTF|OTF'),
          weight: { type: 'string', pattern: '^[1-9]00( [1-9]00)?$', description: 'One weight, or a range for a variable font: "400 800".' }, style: { enum: ['normal', 'italic'] },
        }, [...FOUND_BY, 'weight', 'style']),
      },
    }, ['family', 'fallback', 'source', 'weights'], {
      if: { properties: { source: { const: 'file' } } }, then: { required: ['files', 'license'] },
    }),
  },
};
const write = (name, data) => fs.writeFileSync(path.join(out, name), JSON.stringify(data, null, 2) + '\n');
write('agentica-custom.schema.json', schema);
// Read by the app, so that an export always names the tokens of this schema.
write('agentica-version.json', { tokensHash: hash, tokensVersion });
console.log(`${semColors.length} semantic colors, ${component.length} component tokens, tokens ${hash}`);
