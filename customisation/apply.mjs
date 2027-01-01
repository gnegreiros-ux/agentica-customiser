// Applies a customisation file to a local copy of Agentica. Never run it on Agentica itself.
// Usage: node apply.mjs agentica-custom.md <path-to-the-copy> [--check]   (or the choices alone, in JSON)
// The exported file holds this script as a single file: see scripts/build-apply.mjs.
// Nothing is written if the file is invalid. Low contrast does not block: it is reported and
// the person decides. What the script cannot settle goes to customisation-report.json, for the agent.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import os from 'node:os';
import { withAliases } from './naming.mjs';
import { tokensHash } from './tokens-hash.mjs';
import { CONFIG, SITE_IMAGES, SITE_ONLY, STORIES, SYSTEM_NAME } from './copy-files.mjs';
import { findFiles } from './find-files.mjs';
import { FILE_NAME, readMarkdown } from './markdown.mjs';
import { validate } from './validate.mjs';
import schema from './agentica-custom.schema.json' with { type: 'json' };
import pairs from './contrast-pairs.json' with { type: 'json' };

const [file, root] = process.argv.slice(2).filter(arg => arg !== '--check');
if (!file || !root) {
  console.error('Usage: node apply.mjs agentica-custom.md <path-to-the-copy> [--check]');
  process.exit(1);
}
const checkOnly = process.argv.includes('--check');
const json = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const inRoot = f => path.join(root, f);
const custom = file.endsWith('.md') ? readMarkdown(fs.readFileSync(file, 'utf8')) : json(file);
const errors = [];
const warnings = [];

function stopOnErrors(stage) {
  if (!errors.length) return;
  console.error(`✗ ${stage}: ${errors.length} error(s), no file changed`);
  errors.forEach(e => console.error(`  - ${e}`));
  process.exit(1);
}

// 1. Shape of the file
errors.push(...validate(schema, custom));
stopOnErrors('Schema');

const hash = tokensHash(inRoot('tokens'));
if (hash !== custom.agentica.tokensHash) errors.push(`The tokens of this copy (${hash}) are not those the file was made for (${custom.agentica.tokensHash}): they changed, or a file was already applied`);
stopOnErrors('Version');

// Files that stayed on the person's computer, and where they go in the copy.
const wanted = [];
function localFile({ name, size, sha256, path: given }, target) {
  wanted.push({ name, size, sha256, given, target });
  return target;
}
const copies = [];
function findLocalFiles() {
  // A path is only there when the agent added it, for a file that the search did not find.
  const search = wanted.filter(({ given }) => !given);
  const { found, others, denied, stopped } = search.length
    ? findFiles(search, [path.dirname(file), root])
    : { found: new Map() };
  for (const { name, size, sha256, given, target } of wanted) {
    let from = found.get(sha256);
    if (given) {
      const place = given.replace(/^~(?=[\\/])/, () => os.homedir());
      from = [path.resolve(path.dirname(file), place), path.resolve(root, place)].find(p => fs.existsSync(p) && fs.statSync(p).isFile());
      if (!from) { errors.push(`File not found: ${given}`); continue; }
      if (createHash('sha256').update(fs.readFileSync(from)).digest('hex') !== sha256) { errors.push(`${given} is not the file chosen in the app: its content differs`); continue; }
    }
    if (from) {
      console.log(`✓ ${name}: ${from}`);
      copies.push({ from, target });
    } else {
      errors.push(`File not found on this computer: ${name} (${size} bytes)${others.has(sha256) ? `. ${others.get(sha256)} has this name, but its content differs from the file chosen in the app` : ''}`);
    }
  }
  if (errors.length && denied?.length) errors.push(`These folders could not be read: ${denied.join(', ')}`);
  if (errors.length && stopped) errors.push('The search stopped before the end: this computer holds many folders');
}
const extension = p => path.extname(p).toLowerCase();

// 2. New tokens, in memory
const t = Object.fromEntries(['primitives', 'primitives.dark', 'semantic', 'semantic.dark', 'component']
  .map(n => [n, json(inRoot(`tokens/${n}.json`))]));
const at = (node, dotted) => dotted.split('.').reduce((n, k) => n?.[k], node);
const allPrimitives = { primitive: { ...t.primitives.primitive, ...t['primitives.dark'].primitive } };

const { palettes = {}, semantic = {}, retired = [], themeRoles = {} } = custom.colors ?? {};
// Former step → new step, for the files that name a primitive directly, such as the site gradients.
const replacedSteps = {};
for (const [name, modes] of Object.entries(semantic)) {
  const light = at(t.semantic.semantic, name).$value;
  const former = { light, dark: at(t['semantic.dark'].semantic, name)?.$value ?? light };
  for (const mode of ['light', 'dark']) {
    const [from, to] = [former[mode], modes[mode]].map(ref => ref.slice('{primitive.'.length, -1));
    if (from !== to && !replacedSteps[from]?.includes(to)) (replacedSteps[from] ??= []).push(to);
  }
}
for (const [name, p] of Object.entries(palettes)) {
  const origin = [p.source.name, p.source.version, p.source.scale].filter(Boolean).join(' ');
  const scale = values => Object.fromEntries(Object.entries(values).map(([step, hex]) =>
    [step, { $value: hex, $type: 'color', $description: `${origin}, step ${step}` }]));
  t.primitives.primitive.color[name] = scale(p.light);
  if (p.dark) t['primitives.dark'].primitive['color-dark'][name] = scale(p.dark);
}
allPrimitives.primitive.color = t.primitives.primitive.color;
allPrimitives.primitive['color-dark'] = t['primitives.dark'].primitive['color-dark'];

function setDark(dotted, value) {
  const keys = dotted.split('.');
  const last = keys.pop();
  const parent = keys.reduce((n, k) => (n[k] ??= {}), t['semantic.dark'].semantic);
  if (parent[last]) parent[last].$value = value;
  else parent[last] = { $value: value, $type: 'color' };
}
for (const [name, { light, dark }] of Object.entries(semantic)) {
  for (const [mode, ref] of [['light', light], ['dark', dark]]) {
    if (!at(allPrimitives, ref.slice(1, -1))) errors.push(`${name} (${mode}) cites ${ref}, which does not exist`);
  }
  at(t.semantic.semantic, name).$value = light;
  setDark(name, dark);
}
for (const [name, ref] of Object.entries(custom.components ?? {})) {
  const target = at(t.component, name);
  if (ref !== 'transparent') {
    const cited = at(t.semantic, ref.slice(1, -1));
    if (!cited) errors.push(`${name} cites ${ref}, which does not exist`);
    else if (cited.$type !== target.$type) errors.push(`${name} has type ${target.$type}, ${ref} has type ${cited.$type}`);
  }
  target.$value = ref;
}
const px = step => Math.round(parseFloat(t.primitives.primitive.fontSize[step].$value) * 16);
const newPx = {}; // former size → new size, in pixels
const formerPx = Object.fromEntries(Object.keys(custom.typeScale?.fontSize ?? {}).map(step => [step, px(step)]));
for (const group of ['fontSize', 'fontWeight', 'lineHeight']) {
  for (const [step, value] of Object.entries(custom.typeScale?.[group] ?? {})) t.primitives.primitive[group][step].$value = value;
}
for (const [step, former] of Object.entries(formerPx)) newPx[former] = px(step);
const sizes = Object.entries(t.primitives.primitive.fontSize).filter(([k]) => !/^[$_]/.test(k)).map(([k, v]) => [k, parseFloat(v.$value)]);
sizes.forEach(([k, v], i) => { if (i && v <= sizes[i - 1][1]) errors.push(`Type scale is not increasing: ${sizes[i - 1][0]} = ${sizes[i - 1][1]}rem, ${k} = ${v}rem`); });
const needed = new Set(['regular', 'medium', 'bold', 'extrabold'].map(k => t.primitives.primitive.fontWeight[k].$value));
for (const [role, font] of Object.entries(custom.fonts ?? {})) {
  const generic = new Set(['system-ui', 'sans-serif', 'serif', 'monospace', 'ui-monospace', 'ui-sans-serif', 'ui-serif']);
  t.primitives.primitive.fontFamily[role].$value = [font.family, ...font.fallback].map(f => generic.has(f) ? f : `'${f}'`).join(', ');
  const missing = [...needed].filter(w => !font.weights.includes(w));
  if (missing.length && role === 'base') warnings.push(`${font.family} has no weight ${missing.join(', ')}: the browser will use the closest one`);
  for (const f of font.files ?? []) {
    // From here on, and in the file kept in the copy, the path is the one inside the copy.
    const slug = font.family.normalize('NFD').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || role;
    f.path = localFile(f, `fonts/${slug}-${f.weight.replace(' ', '-')}${f.style === 'italic' ? '-italic' : ''}${extension(f.name)}`);
  }
}
const { logo, lead } = custom.organisation;
for (const [picture, name] of [[logo, 'logo'], [logo?.dark, 'logo-dark']]) {
  if (picture) picture.path = localFile(picture, `Brand/logo/${name}${extension(picture.name)}`);
}
findLocalFiles();
const prefix = custom.naming?.prefix ?? 'agtc';
const aliases = new Map(); // alias → original variable
if (custom.naming?.aliases) {
  const names = (node, p = []) => Object.entries(node).flatMap(([k, v]) => /^[$_]/.test(k) || !v || typeof v !== 'object' ? []
    : v.$value !== undefined ? (v.$deprecated ? [] : [{ path: [...p, k].join('.'), type: v.$type }]) : names(v, [...p, k]));
  const tokens = Object.entries({ semantic: t.semantic.semantic, component: t.component })
    .flatMap(([level, node]) => names(node).map(token => ({ level, ...token })));
  const cssName = ({ level, path: name }) => `${level}-${name.replaceAll('.', '-')}`;
  const { structure, custom: byHand = {} } = custom.naming.aliases;
  const taken = new Set([...tokens.map(token => `--${prefix}-${cssName(token)}`),
    // Only names read or declared in CSS: a name quoted in sample text does not count.
    ...execFileSync('git', ['-C', root, 'grep', '-h', '-E', 'agtc-', '--', 'components', 'site/build.js'], { encoding: 'utf8', maxBuffer: 1e8 })
      .matchAll(/var\(\s*(--agtc-[\w-]+)|(--agtc-[\w-]+)\s*:/g).map(m => (m[1] ?? m[2]).replace('--agtc-', `--${prefix}-`))]);
  const add = (alias, target) => {
    const name = `--${prefix}-${alias}`;
    if (taken.has(name) || aliases.has(name)) errors.push(`Alias ${name}: this name is already taken`);
    else aliases.set(name, `--${prefix}-${target}`);
  };
  if (structure) withAliases(structure, tokens).forEach(token => add(token.alias, cssName(token)));
  Object.entries(byHand).forEach(([alias, token]) => add(alias, token.replaceAll('.', '-')));
}
const adrs = (fs.existsSync(inRoot('decisions')) ? fs.readdirSync(inRoot('decisions')) : [])
  .flatMap(f => f.match(/^ADR-(\d+)-.*\.md$/)?.[1] ?? []).map(Number);
if (!adrs.length) errors.push('No ADR in decisions/: the new ones could not be numbered after the last');
stopOnErrors('References');

// 3. Resolution, retired families, contrast
const colorNames = Object.keys(schema.properties.colors.properties.semantic.propertyNames.enum
  .reduce((o, k) => ({ ...o, [k]: 1 }), {}));
const refFor = (name, mode) => (mode === 'dark' && at(t['semantic.dark'].semantic, name)?.$value) || at(t.semantic.semantic, name).$value;
for (const name of colorNames) for (const mode of ['light', 'dark']) {
  const family = refFor(name, mode).split('.')[2];
  if (retired.includes(family)) errors.push(`${name} (${mode}) still cites ${family}, declared retired`);
}
function rgba(value) {
  if (value.startsWith('#')) {
    const n = value.slice(1).match(/../g).map(h => parseInt(h, 16));
    return [n[0], n[1], n[2], n.length > 3 ? n[3] / 255 : 1];
  }
  const n = value.match(/[\d.]+/g).map(Number);
  return [n[0], n[1], n[2], n[3] ?? 1];
}
const over = (fg, bg) => [0, 1, 2].map(i => fg[i] * fg[3] + bg[i] * (1 - fg[3])).concat(1);
const lum = c => c.slice(0, 3).map(v => v / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
const colorOf = (name, mode) => rgba(at(allPrimitives, refFor(name, mode).slice(1, -1)).$value);
const contrasts = [];
for (const [kind, min] of [['text', 4.5], ['ui', 3]]) for (const [fg, bgs] of pairs[kind]) for (const bg of bgs) for (const mode of ['light', 'dark']) {
  const b = colorOf(bg, mode);
  const f = over(colorOf(fg, mode), b);
  const [hi, lo] = [lum(f), lum(b)].sort((x, y) => y - x);
  const ratio = (hi + 0.05) / (lo + 0.05);
  contrasts.push({ mode, fg, bg, min, ratio: Math.floor(ratio * 100) / 100, pass: ratio >= min });
}
stopOnErrors('Colors');
// Steps no token uses, but that the code can name: the closest lightness in the family that replaces theirs.
const closestSteps = {};
for (const [mode, group] of [['light', 'color'], ['dark', 'color-dark']]) for (const family of retired) {
  const scale = at(allPrimitives, `primitive.${group}.${family}`) ?? {};
  const [, successors] = Object.entries(replacedSteps).find(([from]) => from.startsWith(`${group}.${family}.`)) ?? [];
  if (!successors) continue;
  const [newGroup, newFamily] = successors[0].split('.');
  const lightness = ({ $value }) => lum(over(rgba($value), mode === 'dark' ? [0, 0, 0, 1] : [255, 255, 255, 1]));
  const steps = node => Object.entries(node).filter(([step]) => !step.startsWith('$'));
  for (const [step, token] of steps(scale)) {
    const from = `${group}.${family}.${step}`;
    if (replacedSteps[from] || !token.$value) continue;
    const [closest] = steps(at(allPrimitives, `primitive.${newGroup}.${newFamily}`))
      .sort(([, a], [, b]) => Math.abs(lightness(a) - lightness(token)) - Math.abs(lightness(b) - lightness(token)))[0];
    closestSteps[from] = `${newGroup}.${newFamily}.${closest}`;
  }
}
const lowContrast = contrasts.filter(c => !c.pass);
lowContrast.forEach(c => warnings.push(`Low contrast, ${c.mode}: ${c.fg} on ${c.bg} = ${c.ratio}:1, WCAG AA asks for ${c.min}:1`));
const tight = [...contrasts].sort((a, b) => a.ratio / a.min - b.ratio / b.min).slice(0, 5);
console.log(`✓ Valid file · ${contrasts.length} contrasts checked (light and dark), ${lowContrast.length} below WCAG AA`);
tight.forEach(c => console.log(`  ${c.mode.padEnd(5)} ${c.fg} / ${c.bg}: ${c.ratio}:1 (min ${c.min})`));
warnings.forEach(w => console.log(`  ⚠ ${w}`));
if (checkOnly) process.exit(0);

// 4. Write
for (const [n, data] of Object.entries(t)) fs.writeFileSync(inRoot(`tokens/${n}.json`), JSON.stringify(data, null, 2) + '\n');
const hasSite = fs.existsSync(inRoot('site/build.js'));
// The site is optional: a copy may have removed it.
const edit = (f, fn) => { if (f === 'site/build.js' && !hasSite) return false; const before = fs.readFileSync(inRoot(f), 'utf8'); const after = fn(before); if (after !== before) fs.writeFileSync(inRoot(f), after); return after !== before; };

const fonts = custom.fonts ?? {};
const escapeHtml = text => text.replace(/[&<>"'`$\\]/g, c => `&#${c.charCodeAt(0)};`);
const google = Object.values(fonts).filter(f => f.source === 'google');
// No italic axis: Google refuses the whole address when a font has none. The code font shares this address.
const googleCode = fonts.base?.source === 'google' && !fonts.mono ? '&family=Atkinson+Hyperlegible+Mono:ital,wght@0,400;0,700;1,400;1,700' : '';
const googleUrl = google.length && `https://fonts.googleapis.com/css2?${google.map(f =>
  `family=${f.family.replace(/ /g, '+')}:wght@${[...f.weights].sort().join(';')}`).join('&')}${googleCode}&display=swap`;
if (googleUrl) edit('.storybook/preview-head.html', s => s.replace(/https:\/\/fonts\.googleapis\.com\/css2\?[^"]+/, googleUrl));
if (googleUrl) edit('site/build.js', s => s.replace(/(<link rel="stylesheet" href=")https:\/\/fonts\.googleapis\.com\/css2\?[^"]+/, (_, start) => start + googleUrl));
for (const { from, target } of copies) {
  fs.mkdirSync(path.dirname(inRoot(target)), { recursive: true });
  fs.copyFileSync(from, inRoot(target));
}
// The site and Storybook hardcode the font and sizes: connect them to the tokens.
if (fonts.base) {
  edit('site/build.js', s => s.replace("  font-family:'Atkinson Hyperlegible',system-ui,sans-serif;", '  font-family:var(--agtc-semantic-typography-fontFamily);'));
  edit('.storybook/global.css', s => s.replace(/font-family: var\([^;]+;/, 'font-family: var(--agtc-semantic-typography-fontFamily);'));
}
if (custom.typeScale?.fontSize) {
  const siteSizes = { detail: 'detail', label: 'label', body: 'body', h5: 'heading-5', h4: 'heading-4', h3: 'heading-3', h2: 'heading-2', h1: 'heading-1' };
  edit('site/build.js', s => Object.entries(siteSizes).reduce((acc, [site, token]) =>
    acc.replace(new RegExp(`(--agtc-font-size-${site}:)[\\d.]+rem`), `$1var(--agtc-semantic-typography-${token}-size)`), s));
}
const ownFonts = Object.values(fonts).flatMap(f => (f.files ?? []).map(x => ({ family: f.family, ...x })));
if (ownFonts.length) {
  const format = { '.woff2': 'woff2', '.woff': 'woff', '.ttf': 'truetype', '.otf': 'opentype' };
  fs.writeFileSync(inRoot('fonts/fonts.css'), ownFonts.map(f => `@font-face {
  font-family: '${f.family}';
  font-weight: ${f.weight};
  font-style: ${f.style};
  font-display: swap;
  src: url('./${path.basename(f.path)}') format('${format[path.extname(f.path)]}');
}
`).join('\n'));
}
if (fonts.base) edit('tokens/figma-text-styles.json', s => s.replaceAll('"Atkinson Hyperlegible"', JSON.stringify(fonts.base.family)));
edit('tokens/figma-text-styles.json', s => s.replace(/("fontSize": ")(\d+)"/g, (_, start, px) => `${start}${newPx[px] ?? px}"`)
  .replace(/("\$description": ")(\d+)px/g, (_, start, px) => `${start}${newPx[px] ?? px}px`));

if (logo) {
  const [light, dark] = [logo, logo.dark ?? logo].map(p => path.basename(p.path));
  const ending = { light: path.extname(light), dark: path.extname(dark) };
  edit('site/build.js', s => s
    .replaceAll("'Logo Agentica - color white.svg'", `'${dark}'`)
    .replaceAll("'Logo Agentica - color.svg'", `'${light}'`)
    .replaceAll("'Logo Agentica - teal.svg'", `'${light}'`)
    .replaceAll('logo-color-white.svg', `logo-color-white${ending.dark}`)
    .replaceAll('logo-color.svg', `logo-color${ending.light}`)
    .replace(/(?<![\w-])logo\.svg/g, `logo${ending.light}`)
    // The fixed width was that of Agentica's logo.
    .replace(/<img [^>]*class="logo-(?:dark|light)"[^>]*>/g, tag => tag.replace(/ width="\d+"/, '').replace('alt="Agentica"', () => `alt="${escapeHtml(custom.organisation.systemName)}"`)));
}
// This button of the site adds a white veil by hand: its contrast would escape every check.
if (custom.colors) edit('site/build.js', s => s.replace(/(\.brief-copy-btn\{[^}]*?background:)rgba\(255,255,255,\.06\)/, '$1var(--agtc-component-code-block-default-copy-background)'));

const usedRoles = Object.entries(themeRoles);
if (usedRoles.length) edit('style-dictionary/build.cjs', s => usedRoles.reduce((acc, [role, palette]) =>
  acc.replace(new RegExp(`(\\['${role}',\\s*)'[a-z0-9]+'`), `$1'${palette}'`), s));

let renamed = 0;
if (prefix !== 'agtc') {
  const files = execFileSync('git', ['-C', root, 'ls-files', '--', 'components', 'packages', 'scripts', 'tests', 'site/build.js', '.storybook',
    'guidelines', // not framework-examples: they install the packages published by Agentica
    'governance', '.claude', '.agents', 'style-dictionary', 'tokens', 'VERSIONING.md'], { encoding: 'utf8' })
    .split('\n').filter(f => /\.(js|cjs|mjs|ts|json|css|scss|html|md)$/.test(f) && !/CHANGELOG/.test(f));
  // A line that also names --ds-, an even older prefix, tells the history of Agentica: it stays.
  for (const f of files) if (edit(f, s => s.replace(/^.*--agtc-.*$/gm, line => /--ds-/.test(line) && / → /.test(line) ? line : line.replaceAll('--agtc-', `--${prefix}-`)))) renamed++;
  // The Sass variables and the Tailwind names carry the prefix too.
  edit('style-dictionary/build.cjs', s => s.replaceAll("prefix: 'agtc'", `prefix: '${prefix}'`)
    .replaceAll('$agtc-', () => `$${prefix}-`).replace("'agtc-' + t.path", `'${prefix}-' + t.path`));
  edit('site/build.js', s => s.replaceAll('$agtc-', () => `$${prefix}-`));
  edit('style-dictionary/config.json', s => s.replaceAll('"prefix": "agtc"', `"prefix": "${prefix}"`));
}

if (aliases.size) {
  // [data-theme] is needed: declared on :root only, an alias keeps its light value in a dark area.
  fs.writeFileSync(inRoot('style-dictionary/aliases.css'), `/* Aliases generated by apply.mjs. Read-only: components read the original names. */
:root, [data-theme] {
${[...aliases].map(([a, n]) => `  ${a}: var(${n});`).join('\n')}
}
`);
  edit('style-dictionary/build.cjs', s => `${s}
// ─── ALIASES: extra token names (customisation file) ───────────────────────
fs.copyFileSync(\`\${__dirname}/aliases.css\`, 'dist/tokens/css/aliases.css');
`);
  edit('packages/tokens/package.json', s => s.replace('"./css/dark": "./css/dark.css",', '"./css/dark": "./css/dark.css",\n    "./css/aliases": "./css/aliases.css",'));
}

// Checks of the design system that need no documentation site, and the guards for the name of Agentica and its images.
for (const [name, text] of [['playwright.system.config.js', CONFIG], ['tests/stories/accessibility.spec.js', STORIES], ['scripts/check-site-images.js', SITE_IMAGES], ['scripts/check-system-name.js', SYSTEM_NAME]]) {
  fs.mkdirSync(path.dirname(inRoot(name)), { recursive: true });
  fs.writeFileSync(inRoot(name), text);
}

// A copy publishes nothing by itself: a first push to main would otherwise start all of these.
const byHand = "on:\n  # Turned off by the customisation: by hand only, until the organisation chooses to publish.\n  workflow_dispatch:\n";
const turnedOff = {};
for (const [name, what, change] of [
  ['deploy-site.yml', 'publishes the site and Storybook'],
  ['site-dist-autoheal.yml', 'rebuilds the site and commits it to main'],
  ['release.yml', 'publishes the npm packages'],
  ['playwright.yml', 'publishes a test report (job publish-report only)', s => s.replace("if: always() && github.event_name != 'pull_request' &&", "if: always() && github.event_name == 'workflow_dispatch' &&")],
]) {
  const file = `.github/workflows/${name}`;
  if (!fs.existsSync(inRoot(file))) continue;
  if (edit(file, change ?? (s => s.replace(/^on:\n(?: .*\n|\n(?= ))+/m, byHand)))) turnedOff[name] = what;
  else {
    warnings.push(`${file} was not turned off: it ${what} when main changes. Turn it off by hand`);
    console.log(`  ⚠ ${warnings.at(-1)}`);
  }
}

// Kept in the copy: its tests compare the palettes with this file.
fs.writeFileSync(inRoot('agentica-custom.json'), JSON.stringify(custom, null, 2) + '\n');

// 5. What is left to the agent. Phase 1 is the design system. Phase 2, the documentation site, waits for the person.
const grep = (pattern, ...paths) => { try { return execFileSync('git', ['-C', root, 'grep', '-l', '-I', '-i', '-E', pattern, '--', ...paths], { encoding: 'utf8' }).trim().split('\n'); } catch { return []; } };
const notHistory = [':!dist', ':!site/dist', ':!decisions', ':!**/CHANGELOG.md', ':!tests/visual/snapshots', ':!package-lock.json', ':!agentica-custom.json', ':!customisation-report.json'];
const siteOnly = file => SITE_ONLY.test(file);
const siteFiles = new Set();
/** Keeps the files of phase 1, and sets those of the site aside for phase 2. */
const phase1 = files => files.filter(file => { if (siteOnly(file)) siteFiles.add(file); return !siteOnly(file); });
const agentTasks = [];
const adrId = n => `ADR-${String(n).padStart(3, '0')}`;
const lastAdr = Math.max(...adrs);
// Agentica's ADRs behind each topic. The agent checks them: a choice may leave one in force.
const mayReplace = {
  colors: ['ADR-008', 'ADR-024', 'ADR-048', 'ADR-050', 'ADR-112', 'ADR-113', 'ADR-114'], typeScale: ['ADR-023'],
  fonts: [...(custom.fonts?.base ? ['ADR-021'] : []), ...(custom.fonts?.mono ? ['ADR-028'] : [])],
};
const unexplained = custom.decisions.filter(d => !d.reason).map(d => d.topic);
if (unexplained.length) agentTasks.push({ task: 'ask-reason', why: 'No reason given: ask for it. Until the answer, the ADR stays "Proposed": the choice is already applied.', topics: unexplained });
agentTasks.push({
  task: 'adr', why: 'One ADR per decision, numbered after the last one of this copy. Read that number again just before writing. Never invent a reason. mayReplace lists the main candidates only: search the other ADRs for the former values too. Leave those active, and name in the new ADR what is out of date in them.',
  instructions: `"How to write the ADRs", in ${FILE_NAME}`, lastAdr: adrId(lastAdr), nextAdr: adrId(lastAdr + 1),
  input: custom.decisions.map(d => ({ ...d, mayReplace: mayReplace[d.topic] ?? [] })),
});
if (Object.keys(palettes).length) {
  agentTasks.push({ task: 'replace-radix-rule', why: 'ADR-114 only accepts Radix: a local ADR replaces it. In the test, compare the new palettes with agentica-custom.json, at the root of the copy, and the families left with Radix.', files: ['decisions/ADR-114-all-colors-from-radix.md', 'governance/rules/tokens-system.md', 'tests/governance/tokens-radix-exact-values.spec.js'] });
}
const staleIn = file => Object.keys(semantic).filter(n => {
  const { $description, $intent, $extensions } = at(t[file].semantic, n) ?? {};
  return /teal|crimson|bronze|slate|grass|radix|\d:1/i.test(JSON.stringify([$description, $intent, $extensions]));
});
const stale = staleIn('semantic');
const staleDark = staleIn('semantic.dark');
if (stale.length || staleDark.length) agentTasks.push({ task: 'rewrite-token-descriptions', why: 'These descriptions still name the former color or contrast, and agents read them. Take the ratios from "contrasts" in this report, or measure them. The list is a start: read the other descriptions, "_readme" and "decision" fields of the token files too.', tokens: { 'tokens/semantic.json': stale, 'tokens/semantic.dark.json': staleDark } });
if (retired.length) agentTasks.push({ task: 'review-old-palette-mentions', why: 'Files that name a retired family. Some only use an ordinary word such as "red": skip them. replacedSteps gives the new step of each former one; the ones in closestSteps are not used by a token, but a file can name them: they give the closest lightness. Code comments that cite a replaced ADR need the new number too. Keep the retired families in the token files: deleting a token needs a person.', replacedSteps, closestSteps, files: phase1(grep(`\\b(${retired.join('|')})\\b`, '.', ':!tokens', ...notHistory)) });
if (fonts.base || fonts.mono) agentTasks.push({ task: 'review-old-font-mentions', why: `Files that still name the former font.${fonts.base && !fonts.mono ? ' Atkinson Hyperlegible Mono is still the code font: leave it.' : ''}`, files: phase1(grep('Atkinson', '.', ...notHistory)) });
if (fonts.base) agentTasks.push({ task: 'review-figma-weights', why: `These text styles use Regular for the weight 500, because Atkinson Hyperlegible has no 500 (ADR-021). If ${fonts.base.family} has one, write Medium and correct the descriptions.`, files: ['tokens/figma-text-styles.json'] });
if (custom.typeScale) agentTasks.push({ task: 'review-old-scale-mentions', why: 'Files that still give the former type scale. Compare every size and ratio with tokens/primitives.json. newSizesInPixels goes from the former size to the new one: a number can also be a spacing or an icon, so read around it. The first two steps follow the body size, the others are rounded.', newSizesInPixels: newPx, files: [...new Set([...phase1(grep('minor third|ADR-023', '.', ...notHistory)), ...(Object.keys(newPx).length ? grep(`\\b(${Object.keys(newPx).join('|')}) ?px\\b`, 'DESIGN.md', 'guidelines', 'governance', 'tokens') : [])])] });
if (ownFonts.length) agentTasks.push({ task: 'load-own-fonts', why: `fonts/fonts.css is written, but Storybook and the packages do not load it yet. Remove the former font from the Google Fonts link, and keep the code font there. The tokens package needs an export for fonts.css and its files. The fonts will be distributed with the copy: their license is "${Object.values(fonts).find(f => f.files).license}". Add its text next to them, and ask the person for it if you do not have it.`, files: ['fonts/fonts.css', '.storybook/preview.js', '.storybook/preview-head.html', 'packages/tokens/package.json', 'packages/tokens/build.js', '.gitignore'] });
if (lowContrast.length) agentTasks.push({ task: 'record-low-contrast', why: 'The organisation kept these colors knowingly. Do not change them: record the gap with WCAG 2.2 AA in the colors ADR, as an exception to the rule, which stays as it is. axe fails on the text pairs only: it does not measure graphics.', pairs: lowContrast });
const emptyThemes = usedRoles.filter(([, p]) => !Object.keys(t.primitives.primitive.color[p] ?? {}).some(k => /^([1-9]|1[0-2])$/.test(k)));
if (emptyThemes.length) agentTasks.push({ task: 'map-material-theme', why: 'The Angular Material theme expects steps 1 to 12: these palettes come out empty, with no build error. Map their steps from the lightest to the darkest; two stops may share a step.', files: ['style-dictionary/build.cjs'], roles: Object.fromEntries(emptyThemes) });
agentTasks.push({ task: 'rename-system', why: `TRADEMARK.md: a modified fork that is distributed keeps neither the name nor the logo. New name: ${custom.organisation.systemName}. Change the names people read: titles, texts, descriptions. Rewrite what is only true for Agentica, such as a promise of support, or mark it "to be defined". Leave its history, its changelogs and the names of authors. Rules can also describe the GitHub settings or the project board of Agentica: mark them "to be defined". Leave the technical ones, and list them for the person: packages and npm scope, agtc-* elements, storage keys, com.agentica.* keys, class names, addresses. Before the packages are published under a new name, npm install gives Agentica: say so next to these commands, and ask which names the packages will have. Say in the Figma guides that they describe the library of Agentica, and in the tokens brand.logo-black and brand.logo-gray that they are the colors of its logo, not to be used. The images in Brand/ and the logo in framework-examples/*/public/assets/ still belong to Agentica: they cannot be used or distributed. Ask before deleting them.${logo ? ' The logo of the organisation is in Brand/logo/: only the site uses it.' : ' No logo was given: ask the person for one.'} Keep LICENSE, TRADEMARK.md, the notice of Agentica in NOTICE and its attribution. Then run node scripts/check-system-name.js: it fails while a text still says Agentica, and lists the technical names for the person. A sentence that must keep the name goes in keptMentions, at the root of this report, as { file, text, why }: text is the exact sentence, at least three words, and why is "attribution", "history" or "belongs to Agentica" (its Figma library, its packages, the colors of its logo). Never use it to skip a text to rewrite, and never change the check.`, files: ['Brand/', ...phase1(grep('agentica|gnegreiros', '.', ':!LICENSE', ':!NOTICE', ':!TRADEMARK.md', ':!Brand', ':!framework-examples', ':!**/package-lock.json', ...notHistory))] });
if (aliases.size) agentTasks.push({ task: 'document-aliases', why: 'style-dictionary/aliases.css gives every token a second name, read-only. Say in DESIGN.md and in the token guide that it exists, that components read the original names, and that a new token needs its line there: no command generates this file.', files: ['style-dictionary/aliases.css', 'DESIGN.md', 'governance/rules/tokens-system.md'] });
if (lead) agentTasks.push({ task: 'record-lead', why: `Write in DESIGN.md that ${lead.name}, ${lead.title}, is responsible for the design system. Keep Agentica's author in the attribution.` });
else agentTasks.push({ task: 'ask-lead', why: 'The file does not name the person responsible for the design system. Ask who it is, with their title, and write it in DESIGN.md.' });
if (custom.icons?.library === 'undecided') agentTasks.push({ task: 'discuss-icons', why: 'The organisation has not chosen its icon library. Lucide stays in place: change nothing now, and do not wait for the answer. When you show the result, ask for the name of a library or a link to its repository. Then check its license, its 24 by 24 grid and its stroke, and find an equivalent for each icon name used by the components. A new library needs a new ADR that replaces ADR-022.', files: ['decisions/ADR-022-lucide-icons.md', 'components/agtc-icon.js', 'packages/components/package.json', 'package.json', 'NOTICE', 'guidelines/components/icon.md'] });
// lang-audit lists its files with git.
const untracked = 'lang-audit only reads the files that git tracks: it skips the new ones, and stops on a deleted one. Run it with a temporary index (GIT_INDEX_FILE, then git add -A), so that nothing is staged for the person.';
agentTasks.push({ task: 'record-workflows', why: 'The script turned off the workflows listed in publishing.turnedOff. Correct the rules that say they run by themselves, such as the exception for site-dist-autoheal.yml. Leave the ADRs as they are.', files: ['governance/rules/foundation.md', ...phase1(grep('autoheal|deploy-site|release\\.yml', 'governance', 'docs', '*.md', ':!decisions', ...notHistory))].filter((f, i, all) => all.indexOf(f) === i && fs.existsSync(inRoot(f))) });
agentTasks.push({
  task: 'verify', why: 'Last task of phase 1. Run these in the copy and report every failure to the person, without skipping or relaxing a check. Write the numbers in "result", in this task: another agent may need them. They need no documentation site: axe runs on every Storybook story, light and dark.',
  commands: [
    'npm install', 'npm run tokens', 'npm run lang-audit', 'npm run validate:contracts', 'npm run tool-parity', 'npm run tokens-audit -- --ci', 'node scripts/check-system-name.js',
    'npx playwright install chromium', 'npm run build-storybook', 'npx playwright test --config playwright.system.config.js',
  ],
  notMeasured: 'Colors on hover, except those of "contrasts". In Agentica, the copy button of agtc-code-block is already under 4.5:1 on hover (color.text.on-code-strong on color.background.code-raised-hover): measure it with the new colors, tell the person and propose a color that passes. Change it only if they say yes.',
  notes: `${untracked} If Playwright cannot download Chromium, use one that is already installed, through a temporary configuration outside the copy, and say it.`,
  notCovered: 'Keyboard and focus tests, and the smoke test, open pages of the site: they only run in phase 2. Say it to the person. npm test needs the site too.',
  expectedFailures: [
    ...(lowContrast.some(l => l.min === 4.5) ? ['axe, on the text pairs listed in record-low-contrast'] : []),
    'axe, scrollable-region-focusable on the "long-line" story of agtc-code-block: Agentica has the same defect',
    'npm install can update version numbers in package-lock.json: this is not a failure',
  ],
});

const agenticaImages = execFileSync('git', ['-C', root, 'ls-files', '-z', '--', 'Brand', 'site'], { encoding: 'utf8' }).split('\0')
  .filter(file => /\.(png|jpe?g|webp|gif|svg|ico)$/i.test(file) && !/\/(integrations|standards)\//.test(file) && fs.existsSync(inRoot(file)))
  .map(file => ({ path: file, sha256: createHash('sha256').update(fs.readFileSync(inRoot(file))).digest('hex') }));
const siteTasks = [
  { task: 'replace-images', why: 'It is forbidden to reuse the images of Agentica: logo, favicons, social image, illustrations. Use those of the organisation, or build the pages without images. Delete the old ones from site/dist, which the build does not empty. Remove every reference to a file that no longer exists, and look for drawings of Agentica written directly in site/build.js. The page of the Image component needs an example: draw a neutral SVG. Put new icons and pictures in a folder of site/, not in Brand/. Logos of other products, in Brand/integrations and Brand/standards, are allowed under the rules of their owners.', files: ['site/build.js', 'Brand/'] },
  { task: 'update-site', why: 'The script has already put the prefix, the fonts, the sizes and the logo in site/build.js. Do the rest with the tasks of phase 1, whose replacedSteps and closestSteps also serve here: name of the system, former colors (gradients, and those that site/audit-lib.js measures), retired families shown on the token pages, former sizes, texts about Agentica. site/contenu.md holds its texts too, but the build does not read it. Guides, pipelines and skills that describe the site must follow. While the packages have no name of their own, "Get started" must explain how to install from the copy.', files: [...new Set(['site/audit-lib.js', 'site/contenu.md', ...siteFiles])] },
  { task: 'set-address', why: 'CNAME, the canonical links, the sitemap and deploy-site.yml still point to agentica.design. Put the new address. Without one yet, remove them. playwright.yml names a former address of Agentica. deploy-site.yml also publishes Storybook, under /storybook/. robots.txt, written by site/build.js, allows search engines: refuse them until the person says otherwise. The workflows stay off: see publishing.', files: ['CNAME', 'site/build.js', '.github/workflows/deploy-site.yml', '.github/workflows/site-dist-autoheal.yml', '.github/workflows/playwright.yml'] },
  ...(ownFonts.length ? [{ task: 'load-own-fonts', why: `site/build.js does not load fonts/fonts.css yet.${fonts.mono ? '' : ' The code font still comes from Google Fonts: each visit sends a request there. Tell the person, and offer to host it with the site.'}`, files: ['fonts/fonts.css', 'site/build.js'] }] : []),
  { task: 'replace-analytics', why: 'The analytics identifiers belong to Agentica. They stay inactive on any host other than agentica.design. Put those of the organisation. If it wants no measurement, remove the tag, the cookie, the consent banner and site/analytics/, and make the test check that nothing is measured. Change the constants, the container and the test together: emptying the constants alone breaks the test.', files: ['site/build.js', 'site/analytics/', 'tests/functional/audience-measurement.spec.js', '.github/workflows/playwright.yml'] },
  { task: 'remove-dropped-pages', why: 'For each page or language the person does not keep: remove its code, its links, and the tests that only cover it. A test that also covers something kept must be adapted, not removed. Give the person the list. Look for links that lead nowhere: no command checks it. No other check may be relaxed. To remove a language is the longest part: scripts and components choose their text with data-lang and can fall back to French, so read the pages as they are displayed. In scripts/audit-language.js, remove the exemptions of files that hold one language only.', files: ['site/build.js', 'tests/functional/', 'scripts/smoke-test.js', 'scripts/audit-language.js'] },
  { task: 'site-adrs', why: 'The answers of the person can contradict ADRs of Agentica: ADR-070 (French and English), ADR-104 (Storybook published with the site). Write new ones as in phase 1, with the reason the person gives.', files: ['decisions/'] },
  {
    task: 'verify-site', why: 'Last task of phase 2. Do not show the site while the second or the third command fails. The third one reads the built pages too: a sentence such as "Based on Agentica" goes in keptMentions, with site/dist/ as its file when every page has it. Report every other failure to the person.',
    notes: 'No command detects text that is cut off: look at the component pages at 1024 px wide. In Agentica, .content does not shrink beside the menu, for lack of min-width:0. npm run axe:all opens each page three times: several minutes, much more when Google Fonts is blocked. Then run it with --dist on a copy of site/dist without the links to Google Fonts. ' + untracked + ' playwright-workflow-gate-coverage.spec.js reads the settings of the GitHub repository in REPO_SLUG, which is the one of Agentica: put the one of the organisation. Without one yet, run the tests without access to GitHub: this test is then skipped, say it.',
    commands: ['node site/build.js', 'node scripts/check-site-images.js', 'node scripts/check-system-name.js --site', 'npm run smoke', 'npm run lang-audit', 'npm run validate:contracts', 'npm run tokens-audit -- --ci', 'npm run axe:all', 'npx playwright test tests/governance tests/functional --project=chromium'],
    expectedFailures: [
      ...(lowContrast.some(l => l.min === 4.5) ? ['axe, on the text pairs listed in record-low-contrast'] : []),
      'axe, at random, when it measures a color while it fades: run the page again before you call it a failure',
      'tests/visual: the reference images show Agentica. Ask before replacing them',
    ],
  },
];
const PAGES = {
  'index.html': 'Home', 'get-started.html': 'Install the packages and use a first component', 'documentation.html': 'Entry page to all the others',
  'foundations/index.html': 'Colors, typography, spacing and other foundations', 'components/index.html': 'All the components', 'tokens/index.html': 'All the tokens',
  'decisions/index.html': 'The decision records (ADRs)', 'changelog.html': 'What changed in each version', 'audit.html': 'Results of the accessibility audit',
  'agents/index.html': 'For AI agents: roles and limits', 'ai-brief.html': 'Context to give to an AI agent', 'pipelines/index.html': 'The automatic checks',
  'continuite.html': 'How to work without AI agents', 'pourquoi.html': 'Why Agentica exists: its own story', 'architecture.html': 'How Agentica is built: mostly its own story',
  'qualite.html': 'How Agentica sees quality: mostly its own story', 'ia.html': 'How Agentica sees AI: mostly its own story',
  'privacy.html': 'Privacy and audience measurement, with the name of the contact of Agentica: rewrite it, or drop it when nothing is measured', 'resources.html': 'The Figma library of Agentica',
};
const phase2 = {
  name: 'The documentation site', when: 'Optional. Only after phase 1, and only if the person says yes.',
  firstQuestion: 'Do you want a documentation site: based on the one of Agentica, designed another way with your own agent, later, or not at all?',
  ifBasedOnAgentica: [
    'Who is it for, and in which languages? The site of Agentica is in French and English.',
    'Which pages do you keep? They are in "pages", with what they hold. Each component, foundation, decision and pipeline also has its own page.',
    'Do you publish the decision records that come from Agentica? They stay in the copy either way. By default: yours, and those of Agentica that are active and concern tokens, components or accessibility.',
    'Which images and illustrations do you want? Those of Agentica cannot be used.',
    `Which favicons and which image for social networks?${logo ? '' : ' And which logo?'}`,
    'Which tone, and which presentation text on the home page?',
    'Do you measure the audience? With which tool and which identifiers?',
    'Who can people contact, also about personal information?',
    'The site links to the GitHub, Figma and Storybook of Agentica, and to the LinkedIn page of its author. Which links replace them, or do you remove them? Links to outside references stay.',
  ],
  otherwise: 'Do nothing in site/. It still holds the site of Agentica, with its logo and images: it must not be published. If the answer is "not at all", offer to remove site/ and deploy-site.yml, with the checks that depend on them (scripts/audit-language.js also reads a file of site/), and wait for a yes.',
  ifAnsweredLater: 'A contact, an icon, a social image, links, illustrations or analytics can wait: leave them out. Whether and where to host the site is asked once it is built, in publishing. Without the languages, the pages or the home page text, do not build.',
  pages: Object.fromEntries(execFileSync('git', ['-C', root, 'ls-files', '--', 'site/dist'], { encoding: 'utf8' }).split('\n')
    .filter(file => /^site\/dist\/([a-z-]+|[a-z-]+\/index)\.html$/.test(file)).map(file => file.slice('site/dist/'.length))
    .map(page => [page, PAGES[page] ?? 'open it to describe it'])),
  tasks: siteTasks, agenticaImages,
};
// By default everything stays in the repository of the organisation. Each question waits until the work is done.
const publishing = {
  name: 'Where the system goes', when: 'After the customisation, and before any commit, push or connection to a service.',
  byDefault: 'Everything stays in the repository of the organisation: the system, the files of the packages and the site. Nothing is published. Many organisations need nothing more.',
  turnedOff: { why: 'The script made these workflows start by hand only. The tests still run. Turn one on again only when the person has chosen what it publishes, and the account is theirs.', workflows: turnedOff },
  questions: [
    'Do you want me to commit this work? Does it stay on this computer, or go to a repository of yours: which one, and is it private?',
    'Do you want npm packages? If not, your teams use the files of the repository. If so: on npm or on a private registry, under which names, from which first version, public or private? On npm, the scope must be theirs, and private packages need a paid plan.',
    ...(hasSite ? ['Only if there is a site: do you want to host it? If not, it stays in the repository and opens on a computer. If so: with GitHub Pages or another host, at which address, open to whom, and may search engines list it?'] : []),
    'Do you want to host Storybook, so that your teams can see the components without installing anything?',
  ],
  ifNo: 'Stop there: connect nothing. An answer such as "not now" is a no. Without packages, write in README.md how a team uses the files of the repository: git ignores the built ones, so give the commands that build them.',
  beforeFirstPush: [
    'Look at git remote: a clone of Agentica still points to its repository. Replace it with the one of the organisation.',
    'The images of Agentica are in Brand/, framework-examples/, site/ and the git history. Tell the person. They must not be distributed: for a public repository, remove them and send a new history. For a private one, the person decides.',
    'A host can refuse a shallow clone: check with git rev-parse --is-shallow-repository. If it is one, ask whether to fetch the whole history or to start a new one.',
    'The rules of Agentica ask to push after each commit, to rebuild site/dist, and forbid a push straight to main. For this first push, the answer of the person comes first. Do not rebuild a site that nobody adapted.',
    ...(hasSite ? ['While the site is not adapted, the checks that read it fail on GitHub: site-freshness.yml, full-audit.yml, and parts of playwright.yml. Say it, and offer to let them start by hand only. Change them only after a yes.'] : []),
  ],
  ifYes: [
    'Ask the person to connect their own account for that service: with a connector if you have one, or by signing in themselves. Never ask for a password, a token or a code in the conversation, and never use an account you find on the computer without asking.',
    'Check which account and which destination are active, and show them. Nothing may go to an account, a repository, a package name or an address of Agentica.',
    'Say exactly what will be sent, to whom it will be visible, and wait for a yes. A version published on npm cannot be replaced.',
    'Before packages: put the new names in packages/, in the scripts, tests and guides, and in site/package.json, which belongs to the same workspace. Replace the addresses of Agentica in package.json, set the access, and write an ADR that replaces ADR-073. Add the text of the font licenses. Change framework-examples/ only after the first publication: they install from the registry. Ask whether to publish by hand or with release.yml.',
    'Before a site or Storybook: do the task set-address.',
  ],
};
fs.writeFileSync(inRoot('customisation-report.json'), JSON.stringify({ source: path.basename(file), tokensHash: hash, renamedFiles: renamed, aliases: aliases.size, warnings, keptMentions: [], contrasts, phase1: { name: 'The design system', tasks: agentTasks }, ...(hasSite && { phase2 }), publishing }, null, 2) + '\n');
console.log(`✓ Applied · ${renamed} files renamed · ${aliases.size} aliases · ${agentTasks.length} tasks for the agent in phase 1 (customisation-report.json)`);
