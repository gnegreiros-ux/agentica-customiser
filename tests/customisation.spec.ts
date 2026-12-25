import { expect, test } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// A copy of Agentica to read. Each test works on its own copy of it and never writes to it.
const AGENTICA = process.env['AGENTICA_PATH'];
const EXAMPLE = 'customisation/examples/kelp.json';

const node = (...args: string[]) => spawnSync('node', args, { encoding: 'utf8' });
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

test('the script of the exported zip is up to date', () => {
  expect(node('scripts/build-apply.mjs', dir).status).toBe(0);
  expect(read('src/app/export/apply.txt'), 'run: npm run bundle').toBe(read(dir, 'apply.txt'));
});

test.describe('applying a file', () => {
  test.skip(!AGENTICA, 'Set AGENTICA_PATH to a copy of Agentica');

  // What the script reads and writes, as a git repository: it lists files with git.
  function copyOfAgentica(): string {
    const copy = join(dir, 'copy');
    for (const path of ['decisions', 'tokens', 'components', 'style-dictionary', '.storybook', 'packages/tokens/package.json', 'site/build.js']) {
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
      expect(css).toContain(`--kelp-${component}: var(--kelp-component-button-primary-background-hover);`);
    });
  }

  test('numbers the ADRs after the last one of the copy', () => {
    const copy = copyOfAgentica();
    writeFileSync(join(copy, 'decisions/ADR-207-local.md'), '# ADR-207');
    expect(node('customisation/apply.mjs', EXAMPLE, copy).status).toBe(0);
    const { agentTasks } = JSON.parse(read(copy, 'customisation-report.json'));
    const adr = agentTasks.find((t: { task: string }) => t.task === 'adr');
    expect(adr).toMatchObject({ lastAdr: 'ADR-207', nextAdr: 'ADR-208' });
    expect(adr.input.find((d: { topic: string }) => d.topic === 'fonts').mayReplace).toEqual(['ADR-021', 'ADR-028']);
  });

  test('the script of the exported zip works alone, like the source', () => {
    const copy = copyOfAgentica();
    cpSync('src/app/export/apply.txt', join(dir, 'zip/apply.mjs'));
    cpSync(EXAMPLE, join(dir, 'zip/agentica-custom.json'));
    const { status, stderr } = spawnSync('node', ['apply.mjs', 'agentica-custom.json', copy], {
      cwd: join(dir, 'zip'),
      encoding: 'utf8',
    });
    expect(stderr).toBe('');
    expect(status).toBe(0);
    expect(read(copy, 'customisation-report.json')).toContain('"task": "verify"');
  });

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
    // An alias declared on :root only would keep its light value inside a nested dark area.
    expect(read(copy, 'style-dictionary/aliases.css')).toContain(':root, [data-theme] {');
    const { agentTasks } = JSON.parse(read(copy, 'customisation-report.json'));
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

    expect(node('customisation/apply.mjs', EXAMPLE, copy).stderr).toContain('a file was already applied');
  });
});
