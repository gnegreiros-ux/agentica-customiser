import AxeBuilder from '@axe-core/playwright';
import { expect, Page, test } from '@playwright/test';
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

// The native checkbox is visually hidden under Agentica's own box: people click the label.
const acceptLicence = async (page: Page) => {
  await page.locator('agtc-checkbox .label-text').click();
  await expect(page.getByRole('checkbox')).toBeChecked();
};

async function exported(page: Page) {
  const [download] = await Promise.all([page.waitForEvent('download'), exportButton(page).click()]);
  expect(download.suggestedFilename()).toBe('agentica-customisation.json');
  return JSON.parse(readFileSync(await download.path(), 'utf8'));
}

test.beforeEach(async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  await page.goto('/');
  await expect(preview(page).locator('h1')).toBeVisible();
  expect(problems).toEqual([]);
});

test('garde Atkinson par défaut et exporte un fichier sans changement', async ({ page }) => {
  expect(await previewFont(page)).toContain('Atkinson Hyperlegible');
  await expect(page.getByText('Vous remplacez une police')).toHaveCount(0);
  const file = await exported(page);
  expect(file).toMatchObject({ format: 'agentica-customisation', status: 'provisional', changes: [], decisions: [] });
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
  const file = await exported(page);
  expect(file.changes[0]).toMatchObject({
    token: 'primitive.fontFamily.base',
    $value: "'Lexend', system-ui, sans-serif",
    previousValue: "'Atkinson Hyperlegible', system-ui, sans-serif",
    source: { kind: 'google-fonts', family: 'Lexend', weights: [400, 500, 700, 800] },
    warnings: [],
  });
  expect(file.decisions[0]).toMatchObject({ supersedes: 'ADR-021', rationale: 'Police de notre marque' });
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
  const file = await exported(page);
  expect(file.changes[0].warnings).toEqual(['no-bold-weight']);
  expect(file.decisions[0].rationale).toBeNull();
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

  await page.getByRole('textbox', { name: 'Nom de la police' }).fill('Ma Marque');
  await acceptLicence(page);
  const file = await exported(page);
  const sha256 = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
  expect(file.changes[0].$value).toBe("'Ma Marque', system-ui, sans-serif");
  expect(file.changes[0].source).toMatchObject({
    kind: 'file',
    licenceConfirmed: true,
    files: [
      { weight: '400', format: 'woff2', variable: false, sha256: sha256(REGULAR) },
      { weight: '700', format: 'woff2', variable: false, sha256: sha256(BOLD) },
    ],
  });
});

test('reconnaît une police variable', async ({ page }) => {
  await radio(page, 'Utiliser mes fichiers de police').click();
  await page.getByLabel('Police normale').setInputFiles(VARIABLE);
  await expect.poll(() => previewFont(page)).toContain('agentica-apercu');
  await expect(page.getByText("Cette police n'a pas de gras")).toHaveCount(0);
  await acceptLicence(page);
  const file = await exported(page);
  expect(file.changes[0].source.files).toMatchObject([{ weight: '400 800', variable: true }]);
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
  await expect(page.getByText('Confirmez que votre organisation')).toBeVisible();
  await expect(page.getByRole('checkbox')).toBeFocused();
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
  await page.keyboard.press('Tab');
  await page.keyboard.press('Space');
  await expect(radio(page, 'Lexend')).toBeChecked();
  await expect.poll(() => previewFont(page)).toContain('Lexend');
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Raison du changement (facultatif)')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(exportButton(page)).toBeFocused();
  const download = page.waitForEvent('download');
  await page.keyboard.press('Enter');
  await download;
  await expect(page.getByText('agentica-customisation.json est téléchargé')).toBeVisible();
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
