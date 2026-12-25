import { expect, Page, test } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { button, expectAccessible, exportButton, exported, expectNoOverflow, field, openReview, openTypography, preview } from './flow';

const ATKINSON = 'node_modules/@fontsource/atkinson-hyperlegible/files/atkinson-hyperlegible-latin';
const REGULAR = `${ATKINSON}-400-normal.woff2`;
const BOLD = `${ATKINSON}-700-normal.woff2`;
const VARIABLE = 'node_modules/@fontsource-variable/lexend/files/lexend-latin-wght-normal.woff2';

const face = (family: string, weight: number) =>
  `@font-face{font-family:'${family}';font-weight:${weight};src:url(https://fonts.gstatic.com/test.woff2) format('woff2')}`;

/** Stands in for Google Fonts, with the same quirks as the real service. */
async function stubGoogle(page: Page, mode: 'online' | 'offline' = 'online') {
  const requests: string[] = [];
  await page.route(/fonts\.(googleapis|gstatic)\.com/, async (route) => {
    const url = new URL(route.request().url());
    requests.push(url.href);
    if (mode === 'offline') return route.abort();
    const headers = { 'access-control-allow-origin': '*' };
    if (url.host === 'fonts.gstatic.com') {
      return route.fulfill({ path: VARIABLE, contentType: 'font/woff2', headers });
    }
    const family = url.searchParams.get('family')!.split(':')[0];
    const weights = { Lexend: [400, 500, 700, 800], Inter: [400, 500, 700, 800], Pacifico: [400] }[family];
    // An unknown family gets a 400 without CORS headers.
    if (!weights) return route.fulfill({ status: 400, body: 'Missing font family' });
    return route.fulfill({ contentType: 'text/css', headers, body: weights.map((w) => face(family, w)).join('') });
  });
  return requests;
}

const previewFont = (page: Page, selector = 'h1') =>
  preview(page).locator(selector).first().evaluate((el) => getComputedStyle(el).fontFamily);
const radio = (page: Page, name: string) => page.getByRole('radio', { name, exact: true });

async function loadGoogleFont(page: Page, name: string) {
  await radio(page, 'A Google font').click();
  await field(page, 'Font name').fill(name);
  await field(page, 'Font name').press('Enter');
}

const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

test.beforeEach(async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  await openTypography(page);
  expect(problems).toEqual([]);
});

test('starts on Atkinson, with nothing to export', async ({ page }) => {
  expect(await previewFont(page)).toContain('Atkinson Hyperlegible');
  await openReview(page);
  await expect(page.getByText('Nothing to export yet')).toBeVisible();
  await expect(exportButton(page)).toHaveCount(0);
});

test('offers three choices and contacts Google only to load a named font', async ({ page }) => {
  const requests = await stubGoogle(page);
  await expect(page.getByRole('radiogroup', { name: 'Typeface' }).getByRole('radio')).toHaveCount(3);
  await radio(page, 'A Google font').click();
  await field(page, 'Font name').fill('Lexend');
  expect(requests).toEqual([]);
  await page.getByRole('button', { name: 'Load font' }).click();
  await expect(preview(page).locator('h1')).toHaveText('Lexend');
  expect(requests.length).toBeGreaterThan(0);
});

test('accepts a Google font name typed without capitals', async ({ page }) => {
  await stubGoogle(page);
  await loadGoogleFont(page, 'lexend');
  await expect(preview(page).locator('h1')).toHaveText('Lexend');
});

test('applies a Google font to the preview only, then exports it', async ({ page }) => {
  await stubGoogle(page);
  await loadGoogleFont(page, 'Lexend');
  await expect(preview(page).locator('h1')).toHaveText('Lexend');
  expect(await previewFont(page)).toContain('Lexend');
  // Inside a component, through its shadow DOM, and really loaded.
  expect(await previewFont(page, 'agtc-button button')).toContain('Lexend');
  expect(await preview(page).locator('h1').evaluate(() => document.fonts.check("800 1em 'Lexend'"))).toBe(true);
  expect(await page.locator('h1').evaluate((el) => getComputedStyle(el).fontFamily)).toContain('Atkinson');
  await expect(preview(page).getByText('Extrabold 800')).toBeVisible();

  await openReview(page);
  await field(page, 'Reason for the typeface (optional)').fill('Our brand typeface');
  const { custom } = await exported(page);
  expect(custom.organisation).toEqual({
    name: 'Kelp Cooperative',
    systemName: 'Kelp Cooperative Design System',
    lead: { name: 'Ana Roy', title: 'Head of design' },
  });
  expect(custom.fonts.base).toEqual({
    family: 'Lexend',
    fallback: ['system-ui', 'sans-serif'],
    source: 'google',
    weights: ['400', '500', '700', '800'],
  });
  expect(custom.decisions).toEqual([
    {
      topic: 'fonts',
      choice: 'Lexend replaces Atkinson Hyperlegible',
      reason: 'Our brand typeface',
      decidedBy: 'Ana Roy, Head of design',
    },
  ]);
});

test('finds another font with Enter and says when it has no bold', async ({ page }) => {
  await stubGoogle(page);
  await radio(page, 'A Google font').click();
  const name = field(page, 'Font name');
  await name.fill('Unknown Font');
  await name.press('Enter');
  await expect(page.getByText('Google Fonts has no “Unknown Font”')).toBeVisible();

  await name.fill('Pacifico');
  await expect(page.getByText('Google Fonts has no')).toHaveCount(0);
  await name.press('Enter');
  await expect(preview(page).locator('h1')).toHaveText('Pacifico');
  await expect(preview(page).getByText('No bold in this font')).toBeVisible();
  await openReview(page);
  const { custom } = await exported(page);
  expect(custom.fonts.base.weights).toEqual(['400']);
  expect(custom.decisions[0].reason).toBeNull();
});

test('tells a network failure from an unknown font', async ({ page }) => {
  await stubGoogle(page, 'offline');
  await loadGoogleFont(page, 'Lexend');
  await expect(page.getByText('Google Fonts is not responding')).toBeVisible();
  expect(await previewFont(page)).toContain('Atkinson');
});

test('applies font files and exports them with their checksum', async ({ page }) => {
  await radio(page, 'My own font files').click();
  await page.getByLabel('Regular (weight 400)').setInputFiles(REGULAR);
  await expect(preview(page).getByText('No bold in this font')).toBeVisible();
  await page.getByLabel('Bold (weight 700, optional)').setInputFiles(BOLD);
  await expect(preview(page).getByText('Bold 700')).toBeVisible();
  expect(await previewFont(page)).toContain('agentica-preview');

  await field(page, 'Font name').fill('Kelp Sans');
  await field(page, 'Font license').fill('OFL-1.1');
  // Windows puts quotes around a copied path.
  await field(page, 'Location of the regular file').fill(`"C:\\My fonts\\${basename(REGULAR)}"`);
  await field(page, 'Location of the bold file').fill(`~/fonts/${basename(BOLD)}`);
  await openReview(page);
  await expect(page.getByText('gives the location of your fonts')).toBeVisible();
  const { custom } = await exported(page);
  expect(custom.fonts.base).toMatchObject({ family: 'Kelp Sans', source: 'file', license: 'OFL-1.1', weights: ['400', '700'] });
  expect(custom.fonts.base.files).toEqual([
    { path: `C:\\My fonts\\${basename(REGULAR)}`, weight: '400', style: 'normal', sha256: sha256(readFileSync(REGULAR)) },
    { path: `~/fonts/${basename(BOLD)}`, weight: '700', style: 'normal', sha256: sha256(readFileSync(BOLD)) },
  ]);
});

test('recognizes a variable font', async ({ page }) => {
  await radio(page, 'My own font files').click();
  await page.getByLabel('Regular (weight 400)').setInputFiles(VARIABLE);
  await expect(preview(page).getByText('Extrabold 800')).toBeVisible();
  await field(page, 'Font license').fill('OFL-1.1');
  await field(page, 'Location of the regular file').fill(`/fonts/${basename(VARIABLE)}`);
  await openReview(page);
  const { custom } = await exported(page);
  expect(custom.fonts.base.weights).toEqual(['400', '500', '700', '800']);
  expect(custom.fonts.base.files).toMatchObject([{ path: `/fonts/${basename(VARIABLE)}`, weight: '400 800' }]);
});

test('refuses an unreadable file and an incomplete choice', async ({ page }) => {
  await radio(page, 'My own font files').click();
  await button(page, 'Continue to palette').click();
  await expect(page.getByText('Choose the regular font file.')).toBeVisible();
  await expect(page.getByLabel('Regular (weight 400)')).toBeFocused();

  await page.getByLabel('Regular (weight 400)').setInputFiles({ name: 'fake.woff2', mimeType: 'font/woff2', buffer: Buffer.from('not a font') });
  await expect(page.getByText('fake.woff2 is not a readable font')).toBeVisible();

  await page.getByLabel('Regular (weight 400)').setInputFiles(REGULAR);
  await expect(page.getByText('atkinson-hyperlegible-latin-400-normal.woff2', { exact: true })).toBeVisible();
  await button(page, 'Continue to palette').click();
  await expect(page.getByText('Enter the license')).toBeVisible();
  await expect(page.getByText(`Enter the location of ${basename(REGULAR)}`)).toBeVisible();
  await expect(field(page, 'Location of the regular file')).toBeFocused();
});

test('continuing looks up a typed Google font first', async ({ page }) => {
  await stubGoogle(page);
  await radio(page, 'A Google font').click();
  await field(page, 'Font name').fill('Unknown Font');
  await button(page, 'Continue to palette').click();
  await expect(page.getByText('Google Fonts has no “Unknown Font”')).toBeVisible();
  await expect(field(page, 'Font name')).toBeFocused();
  await field(page, 'Font name').fill('Lexend');
  await openReview(page);
  await expect(page.getByText('Lexend replaces Atkinson Hyperlegible.')).toBeVisible();
});

for (const theme of ['Light', 'Dark'] as const) {
  test(`meets WCAG 2.2 AA according to axe, ${theme.toLowerCase()} theme`, async ({ page }) => {
    await stubGoogle(page);
    await button(page, theme).click();
    await expect(preview(page).locator('html')).toHaveAttribute('data-theme', theme.toLowerCase());
    await loadGoogleFont(page, 'Lexend');
    await expect(preview(page).locator('h1')).toHaveText('Lexend');
    await expectAccessible(page);
    await radio(page, 'My own font files').click();
    await button(page, 'Continue to palette').click();
    await expect(page.getByText('Choose the regular font file.')).toBeVisible();
    await expectAccessible(page);
  });
}

for (const width of [320, 768, 1440]) {
  test(`does not overflow at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await radio(page, 'My own font files').click();
    await expect(page.getByLabel('Regular (weight 400)')).toBeAttached();
    await expectNoOverflow(page);
  });
}
