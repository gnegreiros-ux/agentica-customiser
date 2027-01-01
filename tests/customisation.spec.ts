import { expect, test } from '@playwright/test';
import Ajv2020 from 'ajv/dist/2020.js';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { buildMarkdown, readMarkdown } from '../customisation/markdown.mjs';
import { validate } from '../customisation/validate.mjs';

// A copy of Agentica to read. Each test works on its own copy of it and never writes to it.
const AGENTICA = process.env['AGENTICA_PATH'];
const EXAMPLE = 'customisation/examples/kelp.json';

/** The script looks for files in the home folder: each test has its own. */
const env = () => ({ ...process.env, HOME: join(dir, 'home'), USERPROFILE: join(dir, 'home') });
const node = (...args: string[]) => spawnSync('node', args, { encoding: 'utf8', env: env() });
/** Writes a file in the home folder and gives what the app exports about it. */
function keep(place: string, content: string, name = basename(place)) {
  const file = join(dir, 'home', place);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
  return { name, size: Buffer.byteLength(content), sha256: createHash('sha256').update(content).digest('hex') };
}
const read = (...path: string[]) => readFileSync(join(...path), 'utf8');

let dir: string;
test.beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'customisation-'));
});
test.afterEach(() => rmSync(dir, { recursive: true, force: true }));

test('the schema matches the installed tokens', () => {
  expect(node('customisation/build-schema.mjs', dir).status).toBe(0);
  for (const name of ['agentica-custom.schema.json', 'agentica-version.json']) {
    expect(read('customisation', name), 'run: npm run schema').toBe(read(dir, name));
  }
});

test('the script of the exported file is up to date', () => {
  expect(node('scripts/build-apply.mjs', dir).status).toBe(0);
  expect(read('customisation/apply.txt'), 'run: npm run bundle').toBe(read(dir, 'apply.txt'));
});

test('the light validator agrees with ajv', () => {
  const schema = JSON.parse(read('customisation/agentica-custom.schema.json'));
  const ajv = new Ajv2020({ allErrors: true, strict: false }).compile(schema);
  const changes: ((file: any) => void)[] = [
    () => {},
    (d) => delete d.organisation,
    (d) => (d.schemaVersion = '1.0.0'),
    (d) => (d.extra = true),
    (d) => (d.organisation.lead = { name: 'Robin' }),
    (d) => (d.organisation.logo = { name: 'logo.gif', size: 9, sha256: 'a'.repeat(64) }),
    (d) => (d.organisation.logo = { name: 'logo.svg', sha256: 'a'.repeat(64) }),
    (d) => (d.organisation.logo = { name: 'My files/logo.svg', size: 9, sha256: 'a'.repeat(64) }),
    (d) => (d.organisation.logo = { name: 'logo.svg', size: 9, sha256: 'a'.repeat(64), path: 'C:\\My files\\logo.svg' }),
    (d) => (d.naming.prefix = 'Not a prefix'),
    (d) => (d.naming.aliases.structure = 'bem'),
    (d) => (d.fonts.base.weights = []),
    (d) => (d.fonts.base.source = 'file'),
    (d) => (d.colors.semantic['color.unknown'] = {}),
    (d) => (d.colors.palettes = { '1': {} }),
    (d) => (d.components['button.primary.text'] = '#fff'),
    (d) => (d.icons = { library: 'undecided' }),
    (d) => (d.icons = { library: 'phosphor' }),
    (d) => (d.decisions = []),
    (d) => (d.decisions[0].reason = 3),
  ];
  const verdicts = changes.map((change) => {
    const file = JSON.parse(read(EXAMPLE));
    change(file);
    return { change: String(change), light: validate(schema, file).length === 0, full: ajv(file) };
  });
  expect(verdicts.map(({ change, light }) => [change, light])).toEqual(verdicts.map(({ change, full }) => [change, full]));
  expect(verdicts.filter(({ full }) => full)).toHaveLength(3);
});

test('the Markdown file gives back the choices, even with backticks', () => {
  const custom = JSON.parse(read(EXAMPLE));
  custom.decisions[0].reason = 'Ends with ```\n```json\n{}\n``` and $& too';
  expect(readMarkdown(buildMarkdown(custom, 'script'))).toEqual(custom);
});

test('the sections and the keys the instructions name exist', () => {
  const markdown = buildMarkdown(JSON.parse(read(EXAMPLE)), 'script');
  for (const title of ['## Phase 2: the documentation site (optional)', '## Where the system goes']) expect(markdown).toContain(`\n${title}\n`);
  for (const key of ['otherwise', 'ifBasedOnAgentica', 'ifAnsweredLater', 'ifNo', 'beforeFirstPush', 'ifYes']) {
    expect(markdown, key).toContain(`\`${key}\``);
    expect(read('customisation/apply.mjs'), key).toContain(`${key}:`);
  }
  expect(markdown).toContain('It is forbidden to reuse the images of Agentica');
});

test.describe('applying a file', () => {
  test.skip(!AGENTICA, 'Set AGENTICA_PATH to a copy of Agentica');

  // What the script reads and writes, as a git repository: it lists files with git.
  function copyOfAgentica(): string {
    const copy = join(dir, 'copy');
    for (const path of ['decisions', 'tokens', 'components', 'style-dictionary', '.storybook', 'packages/tokens/package.json', 'site/build.js', 'site/docs', 'site/marketing', 'site/shared', 'Brand', '.github/workflows']) {
      cpSync(join(AGENTICA!, path), join(copy, path), { recursive: true });
    }
    spawnSync('git', ['init', '-q', copy]);
    spawnSync('git', ['-C', copy, 'add', '-A']);
    return copy;
  }

  function check(change: (file: any) => void) {
    const data = JSON.parse(read(EXAMPLE));
    change(data);
    const file = join(dir, 'custom.json');
    writeFileSync(file, JSON.stringify(data));
    return node('customisation/apply.mjs', file, copyOfAgentica(), '--check');
  }

  const refused: [string, (file: any) => void, string][] = [
    ['made for other tokens', (d) => (d.agentica.tokensHash = '000000000000'), '/agentica/tokensHash'],
    ['with a primitive in a component', (d) => (d.components['button.primary.text'] = '{primitive.color.teal.9}'), '/components/button.primary.text'],
    ['that forgets a color', (d) => delete d.colors.semantic['color.border.focus'], 'color.border.focus (light) still cites teal'],
    ['that keeps the Agentica name', (d) => (d.organisation.systemName = 'Agentica Plus'), '/organisation/systemName'],
    ['with an alias already taken', (d) => (d.naming.aliases.custom['page-background-color'] = 'semantic.color.text.primary'), 'already taken'],
  ];
  for (const [name, change, message] of refused) {
    test(`refuses a file ${name}`, () => {
      const { status, stderr } = check(change);
      expect(stderr).toContain(message);
      expect(status).toBe(1);
    });
  }

  // The same token in each structure, for a semantic and a component token.
  const structures: [string, string, string][] = [
    ['property-first', 'color-background-page', 'button-color-background-primary-hover'],
    ['concept-first', 'color-page-background', 'button-color-background-primary-hover'],
    ['readable', 'page-background-color', 'button-background-color-primary-hover'],
  ];
  for (const [structure, semantic, component] of structures) {
    test(`names every token in the ${structure} structure`, () => {
      const copy = copyOfAgentica();
      const data = JSON.parse(read(EXAMPLE));
      data.naming.aliases = { structure };
      const file = join(dir, 'custom.json');
      writeFileSync(file, JSON.stringify(data));
      const { status, stderr } = node('customisation/apply.mjs', file, copy);
      expect(stderr).toBe('');
      expect(status).toBe(0);
      const css = read(copy, 'style-dictionary/aliases.css');
      expect(css).toContain(`--kelp-${semantic}: var(--kelp-semantic-color-background-page);`);
      expect(css).toMatch(/--kelp-[\w-]+: var\(--kelp-semantic-color-illustration-volume-base-top\);/);
      expect(css).toContain(`--kelp-${component}: var(--kelp-component-button-primary-background-hover);`);
    });
  }

  test('numbers the ADRs after the last one of the copy', () => {
    const copy = copyOfAgentica();
    writeFileSync(join(copy, 'decisions/ADR-207-local.md'), '# ADR-207');
    expect(node('customisation/apply.mjs', EXAMPLE, copy).status).toBe(0);
    const { tasks: agentTasks } = JSON.parse(read(copy, 'customisation-report.json')).phase1;
    const adr = agentTasks.find((t: { task: string }) => t.task === 'adr');
    expect(adr).toMatchObject({ lastAdr: 'ADR-207', nextAdr: 'ADR-208' });
    expect(adr.input.find((d: { topic: string }) => d.topic === 'fonts').mayReplace).toEqual(['ADR-021', 'ADR-117', 'ADR-028']);
  });

  /** Runs the commands written in the Markdown file, as the agent does. */
  function followMarkdown(markdown: string, copy: string) {
    const folder = join(dir, 'export');
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, 'agentica-custom.md'), markdown);
    const commands = [...markdown.split('### Step 2')[0].matchAll(/^ +(node .*)$/gm)].map(([, c]) => c.replace('path/to/the/copy', copy));
    expect(commands).toHaveLength(3);
    return spawnSync('sh', ['-ec', commands.join('\n')], { cwd: folder, encoding: 'utf8', env: env() });
  }

  test('the commands of the Markdown file work, and find the files kept on the computer', () => {
    const copy = copyOfAgentica();
    const custom = JSON.parse(read(EXAMPLE));
    custom.organisation.logo = { ...keep('Work/My files/Our logo.PNG', 'light'), dark: keep('Desktop/white.JPG', 'dark') };
    custom.fonts.base = {
      family: 'Our Sans', fallback: ['sans-serif'], source: 'file', weights: ['400'], license: 'OFL-1.1',
      files: [{ ...keep('Library/Fonts/Our Sans.woff2', 'font'), weight: '400', style: 'normal' }],
    };
    const script = read('customisation/apply.txt');
    const { status, stderr } = followMarkdown(buildMarkdown(custom, script), copy);
    expect(stderr).toBe('');
    expect(status).toBe(0);
    expect(read(copy, 'fonts/our-sans-400.woff2')).toBe('font');
    expect(read(copy, 'Brand/logo/logo.png')).toBe('light');
    expect(read(copy, 'Brand/logo/logo-dark.jpg')).toBe('dark');
    // The copy is shared: it must not say where the files were on the computer.
    expect(read(copy, 'agentica-custom.json') + read(copy, 'customisation-report.json')).not.toContain('My files');
    const site = read(copy, 'site/build.js');
    expect(site).toContain("'logo-dark.jpg'");
    expect(site).not.toMatch(/class="logo-dark"[^>]* width=/);
    // One font was chosen: marketing pages use it too.
    expect(JSON.parse(read(copy, 'tokens/primitives.json')).primitive.fontFamily.marketing.$value).toContain('Our Sans');
    expect(site).not.toMatch(/Logo Agentica - (color|teal)( white)?\.svg/);
  });

  test('a script altered in the Markdown file is not extracted', () => {
    const markdown = buildMarkdown(JSON.parse(read(EXAMPLE)), read('customisation/apply.txt'));
    const { status, stderr } = followMarkdown(markdown.replace('File not found', 'File not there'), copyOfAgentica());
    expect(status).not.toBe(0);
    expect(stderr).toContain('The script was altered');
  });

  test('finds a file by its content, even renamed, and not by its name alone', () => {
    keep('Desktop/logo.svg', '<svg>old</svg>');
    keep('Downloads/other.svg', '<svg>two</svg>');
    const logo = keep('Documents/2026/logo (1).svg', '<svg>new</svg>', 'logo.svg');
    const { status, stdout } = check((d) => (d.organisation.logo = logo));
    expect(status).toBe(0);
    expect(stdout).toContain(`logo.svg: ${join(dir, 'home/Documents/2026/logo (1).svg')}`);
  });

  test('refuses a logo that is missing or was changed, and accepts the path the agent adds', () => {
    const logo = keep('.hidden/logo.svg', '<svg/>');
    const choose = (extra = {}) => (d: any) => (d.organisation.logo = { ...logo, ...extra });
    expect(check(choose()).stderr).toContain('File not found on this computer: logo.svg (6 bytes)');
    expect(check(choose({ path: '~/.hidden/logo.svg' })).status).toBe(0);
    expect(check(choose({ path: '/nowhere/logo.svg' })).stderr).toContain('File not found: /nowhere/logo.svg');
    keep('Desktop/logo.svg', '<svg>changed</svg>');
    expect(check(choose()).stderr).toContain(`${join(dir, 'home/Desktop/logo.svg')} has this name, but its content differs`);
    expect(check(choose({ path: '~/Desktop/logo.svg' })).stderr).toContain('its content differs');
  });

  test('the bundled script gives the same result as the source', () => {
    const copy = copyOfAgentica();
    cpSync('customisation/apply.txt', join(dir, 'zip/apply.mjs'));
    cpSync(EXAMPLE, join(dir, 'zip/agentica-custom.json'));
    const { status, stderr } = spawnSync('node', ['apply.mjs', 'agentica-custom.json', copy], {
      cwd: join(dir, 'zip'),
      encoding: 'utf8',
    });
    expect(stderr).toBe('');
    expect(status).toBe(0);
    expect(read(copy, 'customisation-report.json')).toContain('"task": "verify"');
  });

  test('keeps the documentation site for a second phase', () => {
    const copy = copyOfAgentica();
    cpSync(join(AGENTICA!, 'site/dist'), join(copy, 'site/dist'), { recursive: true, filter: (path) => !/\.\w+$/.test(path) || path.endsWith('.html') });
    spawnSync('git', ['-C', copy, 'add', '-A']);
    expect(node('customisation/apply.mjs', EXAMPLE, copy).status).toBe(0);
    const { phase1, phase2 } = JSON.parse(read(copy, 'customisation-report.json'));
    // Every page of the site is described: a new one in Agentica needs its line in apply.mjs.
    expect(Object.keys(phase2.pages)).toContain('get-started.html');
    expect(Object.values(phase2.pages)).not.toContain('open it to describe it');
    const siteInPhase1 = phase1.tasks.flatMap((t: { files?: string[]; commands?: string[] }) => [...(t.files ?? []), ...(t.commands ?? [])]);
    expect(siteInPhase1.filter((text: string) => text.includes('site/'))).toEqual([]);
    expect(phase1.tasks.map((t: { task: string }) => t.task)).not.toContain('replace-analytics');
    expect(phase2.tasks.at(-1).task).toBe('verify-site');
    expect(phase2.tasks.find((t: { task: string }) => t.task === 'set-address').files).toContain('CNAME');
    expect(phase2.agenticaImages.map((i: { path: string }) => i.path)).toContain('Brand/logo/Logo Agentica - color.svg');

    // An image of Agentica is refused, even under another name.
    const dist = join(copy, 'site/dist/img');
    mkdirSync(dist, { recursive: true });
    const checkImages = () => spawnSync('node', ['--input-type=module', '-e', read(copy, 'scripts/check-site-images.js')], { cwd: copy, encoding: 'utf8' });
    writeFileSync(join(dist, 'ours.svg'), '<svg/>');
    expect(checkImages().status).toBe(0);
    cpSync(join(copy, 'Brand/illustrations/IMG-SITE.png'), join(dist, 'home.png'));
    expect(checkImages()).toMatchObject({ status: 1, stderr: 'Image of Agentica: site/dist/img/home.png\n' });
  });

  test('refuses a copy whose texts still name Agentica', () => {
    const copy = copyOfAgentica();
    expect(node('customisation/apply.mjs', EXAMPLE, copy).status).toBe(0);
    const { phase1, phase2 } = JSON.parse(read(copy, 'customisation-report.json'));
    expect(phase1.tasks.at(-1).commands).toContain('node scripts/check-system-name.js');
    expect(phase2.tasks.at(-1).commands).toContain('node scripts/check-system-name.js --site');

    // A small copy from here on: what the texts of Agentica say can change.
    const small = join(dir, 'small');
    const put = (name: string, text: string) => {
      mkdirSync(dirname(join(small, name)), { recursive: true });
      writeFileSync(join(small, name), text);
    };
    const checkName = (keptMentions: object[] = [], ...args: string[]) => {
      put('customisation-report.json', JSON.stringify({ keptMentions }));
      return spawnSync('node', ['--input-type=module', '-e', read(copy, 'scripts/check-system-name.js'), '--', ...args], { cwd: small, encoding: 'utf8' });
    };
    put('.gitignore', 'ignored/');
    spawnSync('git', ['init', '-q', small]);
    for (const name of ['LICENSE', 'NOTICE', 'TRADEMARK.md', 'decisions/ADR-001.md', 'packages/tokens/CHANGELOG.md', 'ignored/a.md']) put(name, 'Agentica');
    put('package.json', '{ "keywords": ["agentica"], "dependencies": { "@agentica-ds/tokens": "1" }, "homepage": "https://agentica.design/a" }');
    put('tokens/semantic.json', '{ "com.agentica.usage": {} }');
    put('site/build.js', '<h1>Agentica</h1>');
    const clean = checkName();
    expect(clean).toMatchObject({ status: 0, stderr: '' });
    for (const name of ['@agentica-ds/tokens', 'https://agentica.design/a', 'com.agentica.usage', 'Not checked: 1 files']) expect(clean.stdout).toContain(name);
    expect(checkName([], '--site')).toMatchObject({ status: 1, stderr: 'site/build.js:1: <h1>Agentica</h1>\n' });

    // A new file counts before any commit, and so does a name beside a technical one.
    put('README.md', '# Kelp\nBased on Agentica, by its author.\nWelcome to agentica.\nInstall @agentica-ds/tokens from Agentica.');
    const sentence = { file: 'README.md', text: 'Based on Agentica, by its author.', why: 'attribution' };
    const { status, stdout, stderr } = checkName([sentence]);
    expect(status).toBe(1);
    expect(stderr.match(/README\.md:\d/g)).toEqual(['README.md:3', 'README.md:4']);
    expect(stdout).toContain('README.md: "Based on Agentica, by its author." (attribution)');

    // The exceptions cannot hide the name everywhere, go without a reason, or outlive their sentence.
    put('README.md', '# Kelp\nBased on Agentica, by its author.');
    expect(checkName([sentence]).status).toBe(0);
    expect(checkName([{ ...sentence, text: 'Agentica' }]).stderr).toContain('at least three words');
    expect(checkName([{ ...sentence, why: 'later' }]).stderr).toContain('"why" must be one of');
    expect(checkName([sentence, { ...sentence, text: 'A fork of Agentica' }]).stderr).toContain('not found, remove it');
  });

  test('publishes nothing by itself, and asks before', () => {
    const copy = copyOfAgentica();
    const triggers = (name: string) => read(copy, `.github/workflows/${name}`).match(/^on:\n(?: .*\n|\n(?= ))+/m)![0].match(/^ {2}\w+/gm)!.map((t) => t.trim());
    const tests = triggers('playwright.yml');
    expect(node('customisation/apply.mjs', EXAMPLE, copy).status).toBe(0);
    for (const name of ['deploy-site.yml', 'site-dist-autoheal.yml', 'release.yml']) expect(triggers(name), name).toEqual(['workflow_dispatch']);
    expect(triggers('playwright.yml')).toEqual(tests);
    expect(read(copy, '.github/workflows/playwright.yml')).toContain("if: always() && github.event_name == 'workflow_dispatch' &&");

    // A workflow that writes or publishes when main changes, and that apply.mjs does not know yet.
    const automatic = readdirSync(join(copy, '.github/workflows')).filter((name) => triggers(name).some((t) => t === 'push' || t === 'schedule') && /git push|npm publish|changeset publish|gh-pages/.test(read(copy, `.github/workflows/${name}`)));
    expect(automatic).toEqual(['playwright.yml']);

    const { publishing, warnings } = JSON.parse(read(copy, 'customisation-report.json'));
    expect(Object.keys(publishing.turnedOff.workflows)).toHaveLength(4);
    expect(warnings.join()).not.toContain('was not turned off');
    expect(publishing.beforeFirstPush.join()).toContain('git remote');
    expect(publishing.questions.join()).toMatch(/commit.*npm packages.*host/s);
  });

  test('customizes a copy that has no documentation site', () => {
    const copy = copyOfAgentica();
    rmSync(join(copy, 'site'), { recursive: true });
    spawnSync('git', ['-C', copy, 'add', '-A']);
    const { status, stderr } = node('customisation/apply.mjs', EXAMPLE, copy);
    expect(stderr).toBe('');
    expect(status).toBe(0);
    expect(JSON.parse(read(copy, 'customisation-report.json'))).not.toHaveProperty('phase2');
  });

  for (const [library, asked] of [['lucide', false], ['undecided', true]] as const) {
    test(`icons: ${library} ${asked ? 'asks later' : 'asks nothing'}`, () => {
      const copy = copyOfAgentica();
      const file = join(dir, 'custom.json');
      writeFileSync(file, JSON.stringify({ ...JSON.parse(read(EXAMPLE)), icons: { library } }));
      expect(node('customisation/apply.mjs', file, copy).status).toBe(0);
      const { tasks } = JSON.parse(read(copy, 'customisation-report.json')).phase1;
      expect(tasks.some((t: { task: string }) => t.task === 'discuss-icons')).toBe(asked);
      expect(read(copy, 'components/agtc-icon.js')).toContain("from 'lucide'");
    });
  }

  test('reports low contrast without blocking', () => {
    const { status, stdout } = check((d) => (d.colors.semantic['color.text.secondary'].light = '{primitive.color.stone.300}'));
    expect(status).toBe(0);
    expect(stdout).toContain('Low contrast, light: color.text.secondary on color.background.page');
  });

  test('applies the example once', () => {
    const copy = copyOfAgentica();
    const first = node('customisation/apply.mjs', EXAMPLE, copy);
    expect(first.stderr).toBe('');
    expect(first.status).toBe(0);

    const { color } = JSON.parse(read(copy, 'tokens/semantic.json')).semantic;
    expect(color.action.primary.$value).toBe('{primitive.color.mulberry.600}');
    expect(read(copy, 'components/agtc-button.js')).not.toContain('--agtc-');
    for (const file of ['build.js', 'docs/docs.css', 'marketing/marketing.css', 'shared/shared.css']) expect(read(copy, 'site', file), file).not.toContain('--agtc-');
    expect(read(copy, 'site/build.js')).not.toContain('Special+Gothic');
    // An alias declared on :root only would keep its light value inside a nested dark area.
    expect(read(copy, 'style-dictionary/aliases.css')).toContain(':root, [data-theme] {');
    const { tasks: agentTasks } = JSON.parse(read(copy, 'customisation-report.json')).phase1;
    expect(agentTasks.map((t: { task: string }) => t.task)).toEqual(
      expect.arrayContaining(['adr', 'replace-radix-rule', 'rename-system']),
    );
    expect(agentTasks.at(-1).task).toBe('verify');

    // The tests of the copy compare its palettes with this file.
    expect(JSON.parse(read(copy, 'agentica-custom.json')).colors.palettes).toHaveProperty('mulberry');
    // Sass variables and Tailwind names carry the prefix too.
    const build = read(copy, 'style-dictionary/build.cjs');
    expect(build).toContain('$kelp-${m3Role}-palette');
    expect(build).toContain("'kelp-' + t.path");
    // Enough to change the site gradients, and nothing that is not text.
    const mentions = agentTasks.find((t: { task: string }) => t.task === 'review-old-palette-mentions');
    expect(mentions.replacedSteps['color.teal.11']).toContain('color.mulberry.600');
    expect(mentions.files.filter((f: string) => f.endsWith('.png'))).toEqual([]);
    // A step no token uses still gets an equivalent, never listed twice.
    expect(mentions.closestSteps['color.teal.6']).toMatch(/^color\.mulberry\.\d+$/);
    expect(Object.keys(mentions.closestSteps).filter((step) => step in mentions.replacedSteps)).toEqual([]);

    expect(node('customisation/apply.mjs', EXAMPLE, copy).stderr).toContain('a file was already applied');
  });
});
