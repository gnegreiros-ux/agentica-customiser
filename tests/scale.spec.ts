import AxeBuilder from '@axe-core/playwright';
import { expect, Page, test } from '@playwright/test';
import Ajv2020 from 'ajv/dist/2020.js';
import { readFileSync } from 'node:fs';
import { AGENTICA_SIZES, STEPS, typeScale } from '../src/app/scale/type-scale';

const json = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const preview = (page: Page) => page.frameLocator('iframe');
const field = (page: Page, name: string) => page.getByRole('textbox', { name });
const exportButton = (page: Page) => page.getByRole('button', { name: 'Export file' });
const validate = new Ajv2020({ allErrors: true, strict: false }).compile(
  json('customisation/agentica-custom.schema.json'),
);

test('Agentica’s sizes are those of the installed tokens', () => {
  const { fontSize } = json('node_modules/@agentica-ds/tokens/tokens/primitives.json').primitive;
  for (const step of STEPS) expect(parseFloat(fontSize[step].$value) * 16, step).toBe(AGENTICA_SIZES[step]);
  expect(typeScale(16, 1.2).sizes).toEqual(AGENTICA_SIZES);
});

test('sizes always increase within the limits', () => {
  for (let base = 14; base <= 20; base++) {
    for (let ratio = 1125; ratio <= 1500; ratio++) {
      const { sizes } = typeScale(base, ratio / 1000);
      STEPS.slice(1).forEach((step, index) =>
        expect(sizes[step], `${base} px, ${ratio / 1000}, ${step}`).toBeGreaterThan(sizes[STEPS[index]]),
      );
    }
  }
});

test.describe('on the page', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await expect(preview(page).locator('h1')).toHaveText('Atkinson Hyperlegible');
  });

  test('changes the preview only, and exports the scale without a typeface', async ({ page }) => {
    await field(page, 'Ratio').fill('1,25'); // decimal comma
    const headline = preview(page).getByText('Mend it', { exact: true });
    await expect(headline).toHaveCSS('font-size', '76px');
    await expect(headline).toBeInViewport();
    await expect(preview(page).getByText('(Agentica 60)')).toBeVisible();
    await expect(preview(page).locator('agtc-button button').first()).toHaveCSS('font-size', '14px');
    await expect(page.locator('h1')).toHaveCSS('font-size', '48px');
    await expect(page.getByText('Your sizes go from 12 to 76 px.')).toBeVisible();

    await field(page, 'Organization').fill('Kelp Cooperative');
    await field(page, 'Design system name').fill('Kelp DS');
    await field(page, 'Decided by').fill('Head of design');
    await field(page, 'Reason for the type scale (optional)').fill('Stronger headings');
    const [download] = await Promise.all([page.waitForEvent('download'), exportButton(page).click()]);
    expect(download.suggestedFilename()).toBe('agentica-custom.json');
    const custom = json(await download.path());
    validate(custom);
    expect(validate.errors).toBeNull();
    expect(custom.fonts).toBeUndefined();
    expect(custom.typeScale.method).toEqual({ basePx: 16, ratio: 1.25, roundToPx: 2 });
    expect(custom.typeScale.fontSize).toMatchObject({ xs: '0.75rem', base: '1rem', lg: '1.25rem', '6xl': '4.75rem' });
    expect(custom.decisions).toEqual([
      {
        topic: 'typeScale',
        choice: 'Base 16 px and ratio 1.25 replace 16 px and 1.2',
        reason: 'Stronger headings',
        decidedBy: 'Head of design',
      },
    ]);
  });

  test('changes the body size in the components', async ({ page }) => {
    await field(page, 'Base size in pixels').fill('18');
    await expect(preview(page).locator('agtc-button button').first()).toHaveCSS('font-size', '16px');
    await field(page, 'Base size in pixels').fill('14');
    await expect(page.getByText('Text under 12 px is hard to read.')).toBeVisible();
  });

  test('explains a wrong number, keeps the last scale and blocks the export', async ({ page }) => {
    const ratio = field(page, 'Ratio');
    await ratio.fill('1.25');
    await ratio.fill('9');
    await ratio.press('Enter');
    await expect(page.getByText('Enter a number from 1.125 to 1.5')).toBeVisible();
    await expect(page.getByText('Enter the name of your organization.')).toHaveCount(0);
    await expect(preview(page).getByText('Mend it', { exact: true })).toHaveCSS('font-size', '76px');
    await exportButton(page).click();
    await expect(ratio).toBeFocused();
  });

  test('goes back to Agentica’s scale without losing the focus', async ({ page }) => {
    await field(page, 'Ratio').fill('1.5');
    await page.getByRole('button', { name: 'Use Agentica\'s scale' }).click();
    await expect(field(page, 'Ratio')).toHaveValue('1.2');
    await expect(field(page, 'Base size in pixels')).toBeFocused();
    await expect(preview(page).getByText('Mend it', { exact: true })).toHaveCSS('font-size', '60px');
    await expect(page.getByText('Nothing to export yet')).toBeVisible();
  });

  for (const theme of ['Light', 'Dark']) {
    test(`meets WCAG 2.2 AA according to axe, ${theme.toLowerCase()} theme`, async ({ page }) => {
      await page.getByRole('button', { name: theme, exact: true }).click();
      await field(page, 'Ratio').fill('9');
      await field(page, 'Base size in pixels').fill('18');
      await expect(page.getByText('Enter a number from 1.125 to 1.5')).toBeVisible();
      await expect(preview(page).getByText('(Agentica 60)')).toBeVisible();
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
    });
  }

  test('keeps the preview in view on a phone, never over the focused field', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await field(page, 'Ratio').fill('1.25');
    await expect(preview(page).getByText('Mend it', { exact: true })).toBeInViewport();
    const covered = () =>
      page.evaluate(() => {
        const frame = document.querySelector('iframe')!.getBoundingClientRect();
        return document.activeElement!.getBoundingClientRect().top < frame.bottom;
      });
    for (const key of ['Tab', 'Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab']) {
      await page.keyboard.press(key);
      expect(await covered(), key).toBe(false);
    }
  });

  test('fits 320 px with the strongest scale', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await field(page, 'Base size in pixels').fill('20');
    await field(page, 'Ratio').fill('1.5');
    await expect(page.getByText('to 342 px')).toBeVisible();
    await expect(preview(page).getByText('(Agentica 60)')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    expect(await preview(page).locator('html').evaluate((el) => el.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  });
});
