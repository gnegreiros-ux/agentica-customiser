import { expect, test } from '@playwright/test';
import { button, expectAccessible, exportButton, exported, expectNoOverflow, field, fillOrganization, openReview, openTypography, preview, title } from './flow';

const steps = (page: import('@playwright/test').Page) => page.getByRole('navigation', { name: 'Steps' });

test('shows the six steps and opens only those that are ready', async ({ page }) => {
  await page.goto('/review');
  await expect(page).toHaveURL(/\/organization$/);
  await expect(page).toHaveTitle('Organization - Customize Agentica');
  await expect(steps(page).getByRole('listitem')).toHaveCount(6);
  await expect(steps(page).getByRole('link')).toHaveCount(1);
  await expect(steps(page).getByText('not started')).toHaveCount(5);

  await fillOrganization(page);
  await button(page, 'Continue to typography').click();
  await expect(title(page)).toBeFocused();
  await expect(page).toHaveTitle('Typography - Customize Agentica');
  await expect(steps(page).getByRole('link', { name: 'Organization (complete)' })).toBeVisible();
  await expect(steps(page).locator('[aria-current=step]')).toHaveText(/Typography/);
});

test('explains what is missing before continuing', async ({ page }) => {
  await page.goto('/');
  await field(page, 'Design system name').fill('Agentica Kelp');
  await field(page, 'Token prefix').fill('Kelp-');
  await button(page, 'Continue to typography').click();
  await expect(page.getByText('Enter the name of your organization.')).toBeVisible();
  await expect(page.getByText('Choose a name without “Agentica”')).toBeVisible();
  await expect(page.getByText('Use 2 to 12 lowercase letters or digits')).toBeVisible();
  await expect(field(page, 'Organization')).toBeFocused();
  await field(page, 'Organization').fill('Kelp');
  await expect(page.getByText('Enter the name of your organization.')).toHaveCount(0);
});

test('shows the name and the prefix live, and exports the prefix', async ({ page }) => {
  await page.goto('/');
  await fillOrganization(page);
  await field(page, 'Token prefix').fill('kelp');
  await expect(preview(page).locator('h1')).toHaveText('Kelp DS');
  await expect(preview(page).getByText('--kelp-semantic-color-action-primary')).toBeVisible();
  await button(page, 'Continue to typography').click();
  await openReview(page);
  const { custom } = await exported(page);
  expect(custom.organisation).toEqual({ name: 'Kelp Cooperative', systemName: 'Kelp DS' });
  expect(custom.naming).toEqual({ prefix: 'kelp' });
  expect(custom.decisions).toEqual([
    { topic: 'naming', choice: 'Prefix kelp replaces agtc', reason: null, decidedBy: 'Head of design' },
  ]);
  await expect(page.getByText('agentica-custom.json is downloaded')).toBeVisible();
});

test('asks to correct a step that was broken after going back', async ({ page }) => {
  await openTypography(page);
  await openReview(page);
  await page.getByRole('link', { name: 'Edit names' }).click();
  // A new step moves the focus to its title: typing before that would be lost.
  await expect(title(page)).toHaveText('Name your design system');
  await expect(title(page)).toBeFocused();
  await field(page, 'Decided by').fill('');
  await expect(field(page, 'Decided by')).toHaveValue('');
  await steps(page).getByRole('link', { name: 'Review and export' }).click();
  await expect(page.getByText('Complete Organization before you export.')).toBeVisible();
  await expect(steps(page).getByRole('link', { name: 'Organization (needs a correction)' })).toBeVisible();
  await expect(exportButton(page)).toHaveCount(0);
});

test('keeps a draft after a reload, until starting over', async ({ page }) => {
  await openTypography(page);
  await field(page, 'Ratio').fill('1.25');
  await openReview(page);
  await page.reload();
  await expect(title(page)).toHaveText('Review and export');
  await expect(page.getByText('Base 16 px and ratio 1.25')).toBeVisible();

  await button(page, 'Start over').click();
  await expect(page.getByText('Base 16 px and ratio 1.25')).toBeVisible(); // asks first
  await page.waitForTimeout(600); // the button ignores a second click within half a second
  await button(page, 'Erase everything?').click();
  await expect(title(page)).toHaveText('Name your design system');
  await expect(field(page, 'Organization')).toHaveValue('');
  await page.goto('/review');
  await expect(page).toHaveURL(/\/organization$/);
  await expect(field(page, 'Organization')).toHaveValue('');
});

test('ignores a damaged draft', async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem('agentica-customiser-draft', '{"fields":{"organisation":3,"systemName":"Kelp"},"googleFont":{"family":"\'x"},"reached":99}'),
  );
  await page.goto('/');
  await expect(field(page, 'Design system name')).toHaveValue('Kelp');
  await expect(field(page, 'Organization')).toHaveValue('');
});

test('works from the keyboard alone', async ({ page }) => {
  await page.goto('/');
  await field(page, 'Organization').focus();
  await page.keyboard.type('Kelp');
  for (const [name, value] of [['Design system name', 'Kelp DS'], ['Token prefix', ''], ['Decided by', 'Me']]) {
    await page.keyboard.press('Tab');
    await expect(field(page, name)).toBeFocused();
    await page.keyboard.type(value);
  }
  await page.keyboard.press('Enter');
  await expect(title(page)).toBeFocused();

  await page.keyboard.press('Tab');
  await expect(page.getByRole('radio', { name: 'Atkinson Hyperlegible' })).toBeFocused();
  for (const [name, value] of [['Base size in pixels', ''], ['Ratio', '1.25']]) {
    await page.keyboard.press('Tab');
    await expect(field(page, name)).toBeFocused();
    if (value) await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.type(value);
  }
  await expect(button(page, "Use Agentica's scale")).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(button(page, "Use Agentica's scale")).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(button(page, 'Continue to palette')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(title(page)).toHaveText('Choose your colors');
  await expect(title(page)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('radio', { name: 'Radix Colors' })).toBeFocused();
  for (const role of ['Action', 'Neutral', 'Danger', 'Success', 'Warning', 'Information', 'Accent', 'Secondary']) {
    await page.keyboard.press('Tab');
    await expect(page.getByRole('combobox', { name: role })).toBeFocused();
  }
  await page.keyboard.press('Tab');
  await expect(button(page, 'Continue to color roles')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(title(page)).toHaveText('Adjust the color roles');
  await expect(title(page)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: /^Action primary Light/ })).toBeFocused();
  await button(page, 'Continue to token names').focus();
  await page.keyboard.press('Enter');
  await expect(title(page)).toHaveText('Name your tokens');
  await expect(title(page)).toBeFocused();
  await button(page, 'Continue to review').focus();
  await page.keyboard.press('Enter');
  await expect(title(page)).toHaveText('Review and export');
  await expect(title(page)).toBeFocused();
  await exportButton(page).focus();
  const download = page.waitForEvent('download');
  await page.keyboard.press('Enter');
  await download;
});

for (const theme of ['Light', 'Dark']) {
  test(`meets WCAG 2.2 AA according to axe, ${theme.toLowerCase()} theme`, async ({ page }) => {
    await page.goto('/');
    await button(page, theme).click();
    await button(page, 'Continue to typography').click();
    await expect(page.getByText('Enter the name of your organization.')).toBeVisible();
    await expectAccessible(page);
    await fillOrganization(page);
    await field(page, 'Token prefix').fill('kelp');
    await button(page, 'Continue to typography').click();
    await openReview(page);
    await expectAccessible(page);
  });
}

for (const width of [320, 768, 1024, 1440]) {
  test(`does not overflow at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    await fillOrganization(page);
    await expect(preview(page).locator('h1')).toHaveText('Kelp DS');
    await expectNoOverflow(page);
    await button(page, 'Continue to typography').click();
    await openReview(page);
    await expectNoOverflow(page);
  });
}
