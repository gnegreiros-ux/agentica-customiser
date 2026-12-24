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
const exportButton = (page: Page) => page.getByRole('button', { name: 'Exporter le fichier' });

const field = (page: Page, name: string) => page.getByRole('textbox', { name });
const validate = new Ajv2020({ allErrors: true, strict: false }).compile(
  JSON.parse(readFileSync('tests/agentica-custom.schema.json', 'utf8')),
);

async function fillOrganisation(page: Page) {
  await field(page, 'Nom de votre organisation').fill('Coopérative fictive');
  await field(page, 'Nom de votre système de design').fill('Varech DS');
  await field(page, 'Qui prend cette décision ?').fill('Direction du design');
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
  await expect(preview(page).locator('h1')).toBeVisible();
  expect(problems).toEqual([]);
});

test('garde Atkinson par défaut et n’exporte rien', async ({ page }) => {
  expect(await previewFont(page)).toContain('Atkinson Hyperlegible');
  await expect(page.getByText('Vous remplacez une police')).toHaveCount(0);
  await expect(page.getByText('Rien à exporter')).toBeVisible();
  await expect(exportButton(page)).toHaveCount(0);
});

test('applique une police Google dans l’aperçu seulement, puis l’exporte', async ({ page }) => {
  const requests = await stubGoogle(page);
  await radio(page, 'Prendre une police Google Fonts').click();
  expect(requests).toEqual([]); // Google is contacted only once a font is chosen
  await radio(page, 'Lexend').click();

  await expect.poll(() => previewFont(page)).toContain('Lexend');
  // Inside a component, through its shadow DOM, and really loaded.
  expect(await previewFont(page, 'agtc-button button')).toContain('Lexend');
  expect(await preview(page).locator('h1').evaluate(() => document.fonts.check("700 1em 'Lexend'"))).toBe(true);
  expect(await page.locator('h1').evaluate((el) => getComputedStyle(el).fontFamily)).toContain('Atkinson');

  await expect(page.getByText('Vous remplacez une police choisie pour la basse vision')).toBeVisible();
  await page.getByLabel('Raison du changement (facultatif)').fill('Police de notre marque');
  await fillOrganisation(page);
  const { custom } = await exported(page);
  expect(custom.organisation).toEqual({ name: 'Coopérative fictive', systemName: 'Varech DS' });
  expect(custom.fonts.base).toEqual({
    family: 'Lexend',
    fallback: ['system-ui', 'sans-serif'],
    source: 'google',
    weights: ['400', '500', '700', '800'],
  });
  expect(custom.decisions).toEqual([
    {
      topic: 'fonts',
      choice: 'Lexend remplace Atkinson Hyperlegible',
      reason: 'Police de notre marque',
      decidedBy: 'Direction du design',
    },
  ]);
});

test('cherche une autre police avec Entrée et signale l’absence de gras', async ({ page }) => {
  await stubGoogle(page);
  await radio(page, 'Prendre une police Google Fonts').click();
  await radio(page, 'Une autre police').click();
  const name = page.getByRole('textbox', { name: 'Nom de la police' });

  await name.fill('Police Inconnue');
  await name.press('Enter');
  await expect(page.getByText('Google Fonts ne connaît pas « Police Inconnue »')).toBeVisible();

  await name.fill('Pacifico');
  await expect(page.getByText('Google Fonts ne connaît pas')).toHaveCount(0);
  await name.press('Enter');
  await expect.poll(() => previewFont(page)).toContain('Pacifico');
  await expect(page.getByText("Cette police n'a pas de gras")).toBeVisible();
  await fillOrganisation(page);
  const { custom } = await exported(page);
  expect(custom.fonts.base.weights).toEqual(['400']);
  expect(custom.decisions[0].reason).toBeNull();
});

test('distingue une panne de réseau d’une police inconnue', async ({ page }) => {
  await stubGoogle(page, 'offline');
  await radio(page, 'Prendre une police Google Fonts').click();
  await radio(page, 'Inter').click();
  await expect(page.getByText('Google Fonts ne répond pas')).toBeVisible();
  expect(await previewFont(page)).toContain('Atkinson');
});

test('applique des fichiers de police et exporte leur empreinte', async ({ page }) => {
  await radio(page, 'Utiliser mes fichiers de police').click();
  await page.getByLabel('Police normale').setInputFiles(REGULAR);
  await expect(page.getByText("Cette police n'a pas de gras")).toBeVisible();
  await page.getByLabel('Police grasse').setInputFiles(BOLD);
  await expect(page.getByText("Cette police n'a pas de gras")).toHaveCount(0);
  await expect.poll(() => previewFont(page)).toContain('agentica-apercu');

  await field(page, 'Nom de la police').fill('Ma Marque');
  await field(page, 'Licence de la police').fill('OFL-1.1');
  await fillOrganisation(page);
  const { custom, fonts } = await exported(page);
  expect(custom.fonts.base).toMatchObject({ family: 'Ma Marque', source: 'file', license: 'OFL-1.1', weights: ['400', '700'] });
  expect(custom.fonts.base.files).toEqual([
    { path: 'fonts/ma-marque-400.woff2', weight: '400', style: 'normal', sha256: sha256(readFileSync(REGULAR)) },
    { path: 'fonts/ma-marque-700.woff2', weight: '700', style: 'normal', sha256: sha256(readFileSync(BOLD)) },
  ]);
  for (const file of custom.fonts.base.files) expect(sha256(fonts[file.path])).toBe(file.sha256);
});

test('reconnaît une police variable', async ({ page }) => {
  await radio(page, 'Utiliser mes fichiers de police').click();
  await page.getByLabel('Police normale').setInputFiles(VARIABLE);
  await expect.poll(() => previewFont(page)).toContain('agentica-apercu');
  await expect(page.getByText("Cette police n'a pas de gras")).toHaveCount(0);
  await field(page, 'Licence de la police').fill('OFL-1.1');
  await fillOrganisation(page);
  const { custom, fonts } = await exported(page);
  expect(custom.fonts.base.weights).toEqual(['400', '500', '700', '800']);
  expect(custom.fonts.base.files).toMatchObject([{ path: 'fonts/lexend-latin-wght-variable.woff2', weight: '400 800' }]);
  expect(Object.keys(fonts)).toEqual([custom.fonts.base.files[0].path]);
});

test('refuse un fichier illisible et bloque l’export incomplet', async ({ page }) => {
  await radio(page, 'Utiliser mes fichiers de police').click();
  await exportButton(page).click();
  await expect(page.getByText('Choisissez le fichier de la police normale.')).toBeVisible();
  await expect(page.getByLabel('Police normale')).toBeFocused();

  await page.getByLabel('Police normale').setInputFiles({ name: 'faux.woff2', mimeType: 'font/woff2', buffer: Buffer.from('pas une police') });
  await expect(page.getByText("faux.woff2 n'est pas une police lisible")).toBeVisible();

  await page.getByLabel('Police normale').setInputFiles(REGULAR);
  await expect(page.getByText('atkinson-hyperlegible-latin-400-normal.woff2')).toBeVisible();
  await exportButton(page).click();
  await expect(page.getByText('Indiquez la licence')).toBeVisible();
  await expect(field(page, 'Licence de la police')).toBeFocused();

  await field(page, 'Licence de la police').fill('OFL-1.1');
  await fillOrganisation(page);
  await field(page, 'Nom de votre système de design').fill('Agentica Varech');
  await exportButton(page).click();
  await expect(page.getByText('Choisissez un nom sans « Agentica »')).toBeVisible();
  await expect(field(page, 'Nom de votre système de design')).toBeFocused();
});

test('change le thème de l’aperçu sans changer celui de l’application', async ({ page }) => {
  await page.getByRole('button', { name: 'Sombre', exact: true }).click();
  await expect(preview(page).locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('se parcourt entièrement au clavier', async ({ page }) => {
  await stubGoogle(page);
  await radio(page, `Garder Atkinson Hyperlegible`).focus();
  await page.keyboard.press('ArrowDown');
  await expect(radio(page, 'Prendre une police Google Fonts')).toBeChecked();
  // The new group becomes reachable once its radios have rendered, a few milliseconds later.
  await expect(radio(page, 'Lexend')).toHaveAttribute('tabindex', '0');
  await page.keyboard.press('Tab');
  await expect(radio(page, 'Lexend')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(radio(page, 'Lexend')).toBeChecked();
  await expect.poll(() => previewFont(page)).toContain('Lexend');
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Raison du changement (facultatif)')).toBeFocused();
  for (const name of ['Nom de votre organisation', 'Nom de votre système de design', 'Qui prend cette décision ?']) {
    await page.keyboard.press('Tab');
    await expect(field(page, name)).toBeFocused();
    await page.keyboard.type('Varech');
  }
  await page.keyboard.press('Tab');
  await expect(exportButton(page)).toBeFocused();
  const download = page.waitForEvent('download');
  await page.keyboard.press('Enter');
  await download;
  await expect(page.getByText('agentica-custom.json est téléchargé')).toBeVisible();
});

for (const theme of ['clair', 'sombre'] as const) {
  test(`respecte WCAG 2.2 AA selon axe, thème ${theme}`, async ({ page }) => {
    await stubGoogle(page);
    if (theme === 'sombre') {
      await page.getByRole('button', { name: 'Passer au thème sombre' }).click();
      await page.getByRole('button', { name: 'Sombre', exact: true }).click();
    }
    const check = async () => {
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
    };
    await check();
    await radio(page, 'Prendre une police Google Fonts').click();
    await radio(page, 'Lexend').click();
    await expect.poll(() => previewFont(page)).toContain('Lexend');
    await check();
    await radio(page, 'Utiliser mes fichiers de police').click();
    await exportButton(page).click();
    await expect(page.getByText('Choisissez le fichier de la police normale.')).toBeVisible();
    await check();
  });
}

for (const width of [320, 768]) {
  test(`ne déborde pas à ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await radio(page, 'Utiliser mes fichiers de police').click();
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    await expect.poll(overflow).toBeLessThanOrEqual(0);
    const inner = await preview(page).locator('html').evaluate((el) => el.scrollWidth - innerWidth);
    expect(inner).toBeLessThanOrEqual(0);
  });
}
