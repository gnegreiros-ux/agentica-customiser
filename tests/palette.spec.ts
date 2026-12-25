import { expect, Page, test } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  button,
  expectAccessible,
  expectNoOverflow,
  exported,
  field,
  openTypography,
  preview,
  title,
  reloadWithDraft,
} from './flow';

const role = (page: Page, name: string) => page.getByRole('combobox', { name });
const source = (page: Page, name: string) => page.getByRole('radio', { name });
const primary = (page: Page) =>
  preview(page)
    .locator('html')
    .evaluate((html) =>
      getComputedStyle(html).getPropertyValue('--agtc-semantic-color-action-primary').trim(),
    );

async function openPalette(page: Page) {
  await openTypography(page);
  await button(page, 'Continue to palette').click();
  await expect(title(page)).toHaveText('Choose your colors');
}

async function pick(page: Page, name: string, typed: string) {
  await role(page, name).fill(typed);
  // The list of a source just chosen appears on the next frame.
  await expect(page.getByRole('option').first()).toBeVisible();
  await role(page, name).press('Enter');
}

async function review(page: Page) {
  await button(page, 'Continue to color roles').click();
  await button(page, 'Continue to token names').click();
  await button(page, 'Continue to review').click();
  await expect(title(page)).toHaveText('Review and export');
}

const upload = (page: Page, name: string, text: string) =>
  page
    .locator('input[type=file]')
    .setInputFiles({ name, mimeType: 'text/plain', buffer: Buffer.from(text) });

const BLUES = ['#eff6ff', '#bfdbfe', '#60a5fa', '#2563eb', '#1e40af', '#172554'];
const blueTokens = Object.fromEntries(BLUES.map((hex, i) => [`${(i + 1) * 100}`, { $value: hex }]));

test('the generated colors match the installed packages', () => {
  const dir = mkdtempSync(join(tmpdir(), 'colors-'));
  expect(spawnSync('node', ['scripts/build-colors.mjs', dir]).status).toBe(0);
  for (const name of ['agentica-colors.json', 'libraries.json']) {
    expect(readFileSync(join('src/app/color', name), 'utf8'), 'run: npm run colors').toBe(
      readFileSync(join(dir, name), 'utf8'),
    );
  }
  rmSync(dir, { recursive: true });
});

test('changes nothing until a family is chosen', async ({ page }) => {
  await openPalette(page);
  await expect(page.getByText('All 128 checked color pairs meet WCAG AA')).toBeVisible();
  await expect(page.getByText('ADR-114')).toHaveCount(0);
  await review(page);
  await expect(page.getByText('Nothing to export yet.')).toBeVisible();
});

test('matches every role with Tailwind, live in both themes, and goes back', async ({ page }) => {
  await openPalette(page);
  await source(page, 'Tailwind CSS').click();
  await button(page, 'Match roles with Tailwind CSS').click();
  await expect(role(page, 'Neutral')).toHaveValue('Slate');
  await expect(role(page, 'Accent')).toHaveValue('Rose');
  await expect(button(page, 'Match roles with Tailwind CSS')).toHaveCount(0);
  await pick(page, 'Action', 'viol');
  await expect.poll(() => primary(page)).toBe('#7f22fe');
  await page.getByText('Dark', { exact: true }).click();
  await expect.poll(() => primary(page)).not.toBe('#7f22fe');
  await expect(page.getByText('ADR-114')).toBeVisible();
  await button(page, "Use Agentica's colors").click();
  await expect(role(page, 'Action')).toHaveValue('Teal');
  await expect(role(page, 'Action')).toBeFocused();
  await expect(page.getByText('ADR-114')).toHaveCount(0);
});

test('chooses a family with the keyboard only, or gives up without a change', async ({ page }) => {
  await openPalette(page);
  const action = role(page, 'Action');
  await action.focus();
  await page.keyboard.press('ArrowDown');
  await expect(action).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('option', { selected: true })).toContainText('Teal');
  await page.keyboard.press('ArrowDown');
  await expect(action).toHaveAttribute('aria-activedescendant', /-1$/);
  await page.keyboard.press('Escape');
  await expect(action).toHaveValue('Teal');
  await page.keyboard.type('zzz');
  await expect(page.locator('.empty')).toHaveText('No results');
  await page.keyboard.press('Tab');
  await expect(action).toHaveValue('Teal');
  await action.focus();
  await page.keyboard.type('iris');
  await page.keyboard.press('Enter');
  await expect(action).toHaveValue('Iris');
  await expect(title(page)).toHaveText('Choose your colors');
});

test('mixes sources, exports the scales and keeps the choice in the draft', async ({ page }) => {
  await openPalette(page);
  await pick(page, 'Action', 'violet');
  await source(page, 'Tailwind CSS').click();
  await pick(page, 'Neutral', 'stone');
  await expect(role(page, 'Action')).toHaveValue('Violet');
  await reloadWithDraft(page, 'stone');
  await expect(role(page, 'Neutral')).toHaveValue('Stone');
  await review(page);
  await field(page, 'Reason for the colors').fill('Existing identity');
  const { custom } = await exported(page);
  expect(Object.keys(custom.colors.palettes)).toEqual(['radixviolet', 'tailwindstone']);
  expect(Object.keys(custom.colors.palettes.radixviolet.dark)).toHaveLength(12);
  expect(custom.colors.palettes.tailwindstone.dark).toBeUndefined();
  expect(custom.colors.semantic['color.action.primary']).toEqual({
    light: '{primitive.color.radixviolet.11}',
    dark: '{primitive.color-dark.radixviolet.11}',
  });
  expect(custom.colors.semantic['color.feedback.danger']).toBeUndefined();
  expect(custom.colors.retired.sort()).toEqual(['mauve', 'slate', 'teal']);
  expect(custom.colors.themeRoles).toEqual({ primary: 'radixviolet', neutral: 'tailwindstone' });
  expect(custom.decisions).toEqual([
    {
      topic: 'colors',
      choice: 'New families: action violet (Radix Colors), neutral stone (Tailwind CSS)',
      reason: 'Existing identity',
      decidedBy: 'Ana Roy, Head of design',
    },
  ]);
});

test('shows low contrast and lets the person keep it', async ({ page }) => {
  await openPalette(page);
  await source(page, 'Material Design').click();
  await pick(page, 'Warning', 'amber material');
  await expect(page.getByText(/^\d of 128 checked color pairs are below WCAG AA/)).toBeVisible();
  await expectAccessible(page, { withPreview: false });
  await review(page);
  await expect(page.getByText(/checked color pairs are below WCAG AA/)).toBeVisible();
  await exported(page);
});

test('reads a token file: aliases, dark scale, object values, and what is left out', async ({
  page,
}) => {
  await openPalette(page);
  await source(page, 'My own color file').click();
  await upload(
    page,
    'kelp.tokens.json',
    JSON.stringify({
      color: {
        $type: 'color',
        'kelp-primary': {
          ...blueTokens,
          500: { $value: { colorSpace: 'srgb', components: [0, 0, 1] } },
          600: { $value: '{color.kelp-primary.400}' },
        },
        'kelp-gray': Object.fromEntries(
          ['#fafafa', '#e5e5e5', '#a3a3a3', '#525252', '#171717'].map((v, i) => [
            i + 1,
            { $value: v },
          ]),
        ),
        logo: { $value: '#ff0000' },
        few: { 1: { $value: '#fff' } },
      },
      'color-dark': { $type: 'color', 'kelp-primary': blueTokens },
      space: { 1: { $type: 'dimension', $value: '4px' } },
    }),
  );
  await expect(page.getByText('2 families')).toBeVisible();
  await expect(page.getByText('color-logo: not part of a numbered scale')).toBeVisible();
  await expect(page.getByText('few: fewer than 5 shades')).toBeVisible();
  await expect(role(page, 'Action')).toHaveValue(/primary/i);
  await expect(role(page, 'Neutral')).toHaveValue(/gray/i);
  await expect(role(page, 'Danger')).toHaveValue('Red');
  await reloadWithDraft(page, '"families":{"action":"file:');
  await expect(role(page, 'Action')).toHaveValue(/primary/i);
  await expectAccessible(page);
  await review(page);
  const { custom } = await exported(page);
  const own = Object.values<any>(custom.colors.palettes)[0];
  expect(own.source).toMatchObject({ type: 'dtcg-file', name: 'kelp.tokens.json' });
  expect(own.light).toMatchObject({ 500: '#0000ff', 600: '#2563eb' });
  expect(Object.keys(own.dark)).toHaveLength(6);
});

test('reads CSS variables with a dark block', async ({ page }) => {
  await openPalette(page);
  await source(page, 'My own color file').click();
  const block = BLUES.map((hex, i) => `--ds-danger-${(i + 1) * 100}: ${hex};`).join('\n');
  await upload(
    page,
    'colors.css',
    `/* { */ :root { ${block} --ds-space-1: 4px; } @media (prefers-color-scheme: dark) { :root { ${block} } }`,
  );
  await expect(page.getByText('1 family', { exact: true })).toBeVisible();
  await expect(role(page, 'Danger')).toHaveValue(/danger/i);
});

for (const [name, text, message] of [
  ['broken.json', '{', 'is not valid JSON'],
  ['empty.json', '{}', 'has no color scale'],
  ['null.json', 'null', 'has no color scale'],
  ['odd.css', '}}{{ --a: red', 'has no color scale'],
]) {
  test(`explains why ${name} cannot be used`, async ({ page }) => {
    await openPalette(page);
    await source(page, 'My own color file').click();
    await upload(page, name, text);
    await expect(page.getByRole('alert').filter({ hasText: message })).toBeVisible();
  });
}

test('starts over without a trace of the colors', async ({ page }) => {
  await openPalette(page);
  await pick(page, 'Action', 'iris');
  await review(page);
  await page.getByRole('button', { name: 'Start over' }).click();
  await page.waitForTimeout(600); // The button ignores a second click within 500 ms.
  await page.getByRole('button', { name: 'Erase everything?' }).click();
  await expect(title(page)).toHaveText('Identify your organization');
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('agentica-customiser-draft')))
    .not.toContain('iris');
});

test('is accessible with an open list, in both themes and from 320 px', async ({ page }) => {
  await openPalette(page);
  for (const theme of ['Light', 'Dark']) {
    await page.getByText(theme, { exact: true }).click();
    await role(page, 'Action').click();
    await expect(page.getByRole('listbox')).toBeVisible();
    await expectAccessible(page);
    await role(page, 'Action').press('Escape');
  }
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await expectNoOverflow(page);
  }
});

test.describe('applied to a copy', () => {
  const AGENTICA = process.env['AGENTICA_PATH'];
  test.skip(!AGENTICA, 'Set AGENTICA_PATH to a copy of Agentica');

  test('the exported colors are accepted, with the same contrast results', async ({ page }) => {
    await openPalette(page);
    await source(page, 'Material Design').click();
    await button(page, 'Match roles with Material Design').click();
    await pick(page, 'Warning', 'amber material');
    const shown = Number(
      (await page.getByText(/of 128 checked color pairs/).textContent())!.match(/\d+/)![0],
    );
    await review(page);
    const { custom } = await exported(page);
    const dir = mkdtempSync(join(tmpdir(), 'palette-'));
    const file = join(dir, 'agentica-custom.json');
    writeFileSync(file, JSON.stringify(custom));
    const { stdout, stderr, status } = spawnSync(
      'node',
      ['customisation/apply.mjs', file, AGENTICA!, '--check'],
      { encoding: 'utf8' },
    );
    rmSync(dir, { recursive: true });
    expect(stderr).toBe('');
    expect(status).toBe(0);
    expect(stdout).toContain(`128 contrasts checked (light and dark), ${shown} below WCAG AA`);
  });
});
