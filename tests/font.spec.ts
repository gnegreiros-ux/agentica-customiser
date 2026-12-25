import AxeBuilder from '@axe-core/playwright';
import { expect, Page, test } from '@playwright/test';
import Ajv2020 from 'ajv/dist/2020.js';
import { strFromU8, unzipSync } from 'fflate';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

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

const preview = (page: Page) => page.frameLocator('iframe');
const previewFont = (page: Page, selector = 'h1') =>
  preview(page).locator(selector).first().evaluate((el) => getComputedStyle(el).fontFamily);
const radio = (page: Page, name: string) => page.getByRole('radio', { name, exact: true });
const exportButton = (page: Page) => page.getByRole('button', { name: 'Export file' });
const field = (page: Page, name: string) => page.getByRole('textbox', { name });
const validate = new Ajv2020({ allErrors: true, strict: false }).compile(
  JSON.parse(readFileSync('customisation/agentica-custom.schema.json', 'utf8')),
);

async function loadGoogleFont(page: Page, name: string) {
  await radio(page, 'A Google font').click();
  await field(page, 'Font name').fill(name);
  await field(page, 'Font name').press('Enter');
}

async function fillOrganization(page: Page) {
  await field(page, 'Organization').fill('Kelp Cooperative');
  await field(page, 'Design system name').fill('Kelp DS');
  await field(page, 'Decided by').fill('Head of design');
}

/** Exports, checks the JSON against the schema and returns it with the zipped fonts, if any. */
async function exported(page: Page) {
  const [download] = await Promise.all([page.waitForEvent('download'), exportButton(page).click()]);
  const bytes = readFileSync(await download.path());
  const zipped = download.suggestedFilename() === 'agentica-custom.zip';
  if (!zipped) expect(download.suggestedFilename()).toBe('agentica-custom.json');
  const files: Record<string, Uint8Array> = zipped ? unzipSync(bytes) : { 'agentica-custom.json': bytes };
  const { 'agentica-custom.json': json, ...fonts } = files;
  const custom = JSON.parse(strFromU8(json));
  validate(custom);
  expect(validate.errors).toBeNull();
  return { custom, fonts };
}

const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

test.beforeEach(async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  await page.goto('/');
  await expect(preview(page).locator('h1')).toHaveText('Atkinson Hyperlegible');
  expect(problems).toEqual([]);
});

test('starts on Atkinson, with nothing to export', async ({ page }) => {
  expect(await previewFont(page)).toContain('Atkinson Hyperlegible');
  await expect(page.getByText('Nothing to export yet')).toBeVisible();
  await expect(exportButton(page)).toHaveCount(0);
});

test('offers three choices and contacts Google only to load a named font', async ({ page }) => {
  const requests = await stubGoogle(page);
  await page.reload();
  await expect(preview(page).locator('h1')).toBeVisible();
  await expect(page.getByRole('radio')).toHaveCount(3);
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

  await field(page, 'Reason for the typeface (optional)').fill('Our brand typeface');
  await fillOrganization(page);
  const { custom } = await exported(page);
  expect(custom.organisation).toEqual({ name: 'Kelp Cooperative', systemName: 'Kelp DS' });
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
      decidedBy: 'Head of design',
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
  await fillOrganization(page);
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
  await fillOrganization(page);
  const { custom, fonts } = await exported(page);
  expect(custom.fonts.base).toMatchObject({ family: 'Kelp Sans', source: 'file', license: 'OFL-1.1', weights: ['400', '700'] });
  expect(custom.fonts.base.files).toEqual([
    { path: 'fonts/kelp-sans-400.woff2', weight: '400', style: 'normal', sha256: sha256(readFileSync(REGULAR)) },
    { path: 'fonts/kelp-sans-700.woff2', weight: '700', style: 'normal', sha256: sha256(readFileSync(BOLD)) },
  ]);
  for (const file of custom.fonts.base.files) expect(sha256(fonts[file.path])).toBe(file.sha256);
});

test('recognizes a variable font', async ({ page }) => {
  await radio(page, 'My own font files').click();
  await page.getByLabel('Regular (weight 400)').setInputFiles(VARIABLE);
  await expect(preview(page).getByText('Extrabold 800')).toBeVisible();
  await field(page, 'Font license').fill('OFL-1.1');
  await fillOrganization(page);
  const { custom, fonts } = await exported(page);
  expect(custom.fonts.base.weights).toEqual(['400', '500', '700', '800']);
  expect(custom.fonts.base.files).toMatchObject([{ path: 'fonts/lexend-latin-wght-variable.woff2', weight: '400 800' }]);
  expect(Object.keys(fonts)).toEqual([custom.fonts.base.files[0].path]);
});

test('refuses an unreadable file and an incomplete export', async ({ page }) => {
  await radio(page, 'My own font files').click();
  await exportButton(page).click();
  await expect(page.getByText('Choose the regular font file.')).toBeVisible();
  await expect(page.getByLabel('Regular (weight 400)')).toBeFocused();

  await page.getByLabel('Regular (weight 400)').setInputFiles({ name: 'fake.woff2', mimeType: 'font/woff2', buffer: Buffer.from('not a font') });
  await expect(page.getByText('fake.woff2 is not a readable font')).toBeVisible();

  await page.getByLabel('Regular (weight 400)').setInputFiles(REGULAR);
  await expect(page.getByText('atkinson-hyperlegible-latin-400-normal.woff2')).toBeVisible();
  await exportButton(page).click();
  await expect(page.getByText('Enter the license')).toBeVisible();
  await expect(field(page, 'Font license')).toBeFocused();

  await field(page, 'Font license').fill('OFL-1.1');
  await fillOrganization(page);
  await field(page, 'Design system name').fill('Agentica Kelp');
  await exportButton(page).click();
  await expect(page.getByText('Choose a name without “Agentica”')).toBeVisible();
  await expect(field(page, 'Design system name')).toBeFocused();
});

test('works from the keyboard alone', async ({ page }) => {
  await stubGoogle(page);
  await radio(page, 'Atkinson Hyperlegible').focus();
  await page.keyboard.press('ArrowDown');
  await expect(radio(page, 'A Google font')).toBeChecked();
  // The field appears within a few frames, which a script can outrun but a person cannot.
  await expect(field(page, 'Font name')).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(field(page, 'Font name')).toBeFocused();
  await page.keyboard.type('Lexend');
  await page.keyboard.press('Enter');
  await expect(preview(page).locator('h1')).toHaveText('Lexend');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Load font' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Browse Google Fonts' })).toBeFocused();
  for (const name of ['Base size in pixels', 'Ratio']) {
    await page.keyboard.press('Tab');
    await expect(field(page, name)).toBeFocused();
  }
  for (const name of ['Organization', 'Design system name', 'Decided by', 'Reason for the typeface (optional)']) {
    await page.keyboard.press('Tab');
    await expect(field(page, name)).toBeFocused();
    await page.keyboard.type('Kelp');
  }
  await page.keyboard.press('Tab');
  await expect(exportButton(page)).toBeFocused();
  const download = page.waitForEvent('download');
  await page.keyboard.press('Enter');
  await download;
  await expect(page.getByText('agentica-custom.json is downloaded')).toBeVisible();
});

for (const theme of ['Light', 'Dark'] as const) {
  test(`meets WCAG 2.2 AA according to axe, ${theme.toLowerCase()} theme`, async ({ page }) => {
    await stubGoogle(page);
    await page.getByRole('button', { name: theme, exact: true }).click();
    await expect(preview(page).locator('html')).toHaveAttribute('data-theme', theme.toLowerCase());
    const check = async () => {
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
    };
    await check();
    await loadGoogleFont(page, 'Lexend');
    await expect(preview(page).locator('h1')).toHaveText('Lexend');
    await check();
    await radio(page, 'My own font files').click();
    await exportButton(page).click();
    await expect(page.getByText('Choose the regular font file.')).toBeVisible();
    await check();
  });
}

for (const width of [320, 768, 1440]) {
  test(`does not overflow at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await radio(page, 'My own font files').click();
    await expect(page.getByLabel('Regular (weight 400)')).toBeAttached();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    const inner = await preview(page).locator('html').evaluate((el) => el.scrollWidth - innerWidth);
    expect(inner).toBeLessThanOrEqual(0);
  });
}
