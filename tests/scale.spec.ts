import { expect, test } from '@playwright/test';
import { AGENTICA_SIZES, STEPS, typeScale } from '../src/app/scale/type-scale';
import { button, expectAccessible, exported, expectNoOverflow, field, openReview, openTypography, preview, readJson } from './flow';

test('Agentica’s sizes are those of the installed tokens', () => {
  const { fontSize } = readJson('node_modules/@agentica-ds/tokens/tokens/primitives.json').primitive;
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
    await openTypography(page);
  });

  test('changes the preview only, and exports the scale without a typeface', async ({ page }) => {
    await field(page, 'Ratio').fill('1,25'); // decimal comma
    const headline = preview(page).getByText('Mend it', { exact: true });
    await expect(headline).toHaveCSS('font-size', '76px');
    await expect(headline).toBeInViewport();
    await expect(preview(page).getByText('(Agentica 60)')).toBeVisible();
    await expect(preview(page).locator('agtc-button button').first()).toHaveCSS('font-size', '14px');
    await expect(page.locator('main h1')).toHaveCSS('font-size', '48px');
    await expect(page.getByText('Your sizes go from 12 to 76 px.')).toBeVisible();

    await openReview(page);
    await field(page, 'Reason for the type scale (optional)').fill('Stronger headings');
    const { custom } = await exported(page);
    expect(custom.fonts).toBeUndefined();
    expect(custom.typeScale.method).toEqual({ basePx: 16, ratio: 1.25, roundToPx: 2 });
    expect(custom.typeScale.fontSize).toMatchObject({ xs: '0.75rem', base: '1rem', lg: '1.25rem', '6xl': '4.75rem' });
    expect(custom.decisions).toEqual([
      {
        topic: 'typeScale',
        choice: 'Base 16 px and ratio 1.25 replace 16 px and 1.2',
        reason: 'Stronger headings',
        decidedBy: 'Ana Roy, Head of design',
      },
    ]);
  });

  test('changes the body size in the components', async ({ page }) => {
    await field(page, 'Base size in pixels').fill('18');
    await expect(preview(page).locator('agtc-button button').first()).toHaveCSS('font-size', '16px');
    await field(page, 'Base size in pixels').fill('14');
    await expect(page.getByText('Text under 12 px is hard to read.')).toBeVisible();
  });

  test('explains a wrong number, keeps the last scale and does not continue', async ({ page }) => {
    const ratio = field(page, 'Ratio');
    await ratio.fill('1.25');
    await ratio.fill('9');
    await ratio.press('Enter');
    await expect(page.getByText('Enter a number from 1.125 to 1.5')).toBeVisible();
    await expect(preview(page).getByText('Mend it', { exact: true })).toHaveCSS('font-size', '76px');
    await button(page, 'Continue to palette').click();
    await expect(ratio).toBeFocused();
  });

  test('goes back to Agentica’s scale without losing the focus', async ({ page }) => {
    await field(page, 'Ratio').fill('1.5');
    await page.getByRole('button', { name: 'Use Agentica\'s scale' }).click();
    await expect(field(page, 'Ratio')).toHaveValue('1.2');
    await expect(field(page, 'Base size in pixels')).toBeFocused();
    await expect(preview(page).getByText('Mend it', { exact: true })).toHaveCSS('font-size', '60px');
    await openReview(page);
    await expect(page.getByText('Nothing to export yet')).toBeVisible();
  });

  for (const theme of ['Light', 'Dark']) {
    test(`meets WCAG 2.2 AA according to axe, ${theme.toLowerCase()} theme`, async ({ page }) => {
      await page.getByRole('button', { name: theme, exact: true }).click();
      await field(page, 'Ratio').fill('9');
      await field(page, 'Base size in pixels').fill('18');
      await expect(page.getByText('Enter a number from 1.125 to 1.5')).toBeVisible();
      await expect(preview(page).getByText('(Agentica 60)')).toBeVisible();
      await expectAccessible(page);
    });
  }

  test('keeps the preview in view on a phone, never over the focused field', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await field(page, 'Ratio').fill('1.25');
    await expect(preview(page).getByText('Mend it', { exact: true })).toBeInViewport();
    const covered = () =>
      page.evaluate(() => {
        const frame = document.querySelector('iframe')!.getBoundingClientRect();
        const focused = document.activeElement!;
        const { top, bottom } = focused.getBoundingClientRect();
        return top < frame.bottom
          ? `${focused.localName} ${focused.textContent.trim()}, ${top} to ${bottom}, preview ${frame.top} to ${frame.bottom}, scroll ${scrollY}`
          : '';
      });
    for (const key of ['Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab']) {
      await page.keyboard.press(key);
      expect(await covered(), key).toBe('');
    }
  });

  test('fits 320 px with the strongest scale', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await field(page, 'Base size in pixels').fill('20');
    await field(page, 'Ratio').fill('1.5');
    await expect(page.getByText('to 342 px')).toBeVisible();
    await expect(preview(page).getByText('(Agentica 60)')).toBeVisible();
    await expectNoOverflow(page);
  });
});
