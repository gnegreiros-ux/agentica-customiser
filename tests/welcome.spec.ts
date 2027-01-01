import { expect, test } from '@playwright/test';
import {
  button,
  expectAccessible,
  expectNoOverflow,
  field,
  openTypography,
  preview,
  title,
} from './flow';

test('says what the app does and opens the first step', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Customize Agentica');
  await expect(title(page)).toHaveText('Make Agentica your own design system');
  await expect(preview(page).locator('h1')).toHaveText('Agentica');
  await page.getByRole('link', { name: 'Start customizing' }).click();
  await expect(page).toHaveURL(/\/organization$/);
  await expect(title(page)).toBeFocused();
});

test('shows a made-up organization without touching the choices', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('radio', { name: 'Harbor Credit Union' }).click();
  await expect(preview(page).locator('h1')).toHaveText('Harbor Credit Union');
  await expect(preview(page).getByText('--harbor-semantic-color-action-primary')).toBeVisible();
  await expect(preview(page).getByText('Lexend', { exact: true })).toBeVisible();
  await expect(page.getByText('# Customize Agentica for Harbor Credit Union')).toBeVisible();

  // The arrows of the keyboard work too.
  await page.keyboard.press('ArrowDown');
  await expect(preview(page).locator('h1')).toHaveText('Kiln Street Pottery');

  await page.getByRole('link', { name: 'Start customizing' }).click();
  await expect(field(page, 'Organization')).toHaveValue('');
  await expect(field(page, 'Token prefix')).toHaveValue('agtc');
});

test('takes a person who comes back to where they stopped', async ({ page }) => {
  await openTypography(page);
  await page.getByRole('link', { name: 'Customize Agentica' }).click();
  await expect(page.getByText('You stopped at Typography.')).toBeVisible();
  await page.getByRole('link', { name: 'Continue with Kelp Cooperative' }).click();
  await expect(title(page)).toHaveText('Choose your typeface');
});

test('sums up the choices in the steps', async ({ page }) => {
  await openTypography(page);
  await page.getByRole('radio', { name: 'Loud' }).click();
  await expect(field(page, 'Ratio')).toHaveValue('1.333');
  await field(page, 'Ratio').fill('1.4');
  for (const name of ['Quiet', 'Clear', 'Loud']) {
    await expect(page.getByRole('radio', { name })).not.toBeChecked();
  }
  const steps = page.getByRole('navigation', { name: 'Steps' });
  await expect(steps.getByText('Kelp Cooperative')).toBeVisible();
  await expect(steps.getByText('Atkinson Hyperlegible')).toBeVisible();
});

for (const theme of ['Light', 'Dark']) {
  for (const name of ['Agentica', 'Harbor Credit Union', 'Kiln Street Pottery']) {
    test(`meets WCAG 2.2 AA according to axe with ${name}, ${theme.toLowerCase()} theme`, async ({
      page,
    }) => {
      await page.goto('/');
      await button(page, theme).click();
      await page.getByRole('radio', { name }).click();
      await expect(preview(page).locator('h1')).toHaveText(name);
      await expectAccessible(page);
    });
  }
}

for (const width of [320, 768, 1024, 1440]) {
  test(`does not overflow at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    await page.getByRole('radio', { name: 'Harbor Credit Union' }).click();
    await expect(preview(page).locator('h1')).toHaveText('Harbor Credit Union');
    await expectNoOverflow(page);
  });
}
