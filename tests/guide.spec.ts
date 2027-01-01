import { expect, Page, test } from '@playwright/test';
import { button, expectAccessible, field, fillOrganization, title } from './flow';

const menu = (page: Page) => page.getByRole('navigation', { name: 'Guide' });
const status = (page: Page) => page.locator('main [role=status]').first();
const PAGES = [
  ['Overview', 'Customize the rest of Agentica'],
  ['Decisions (ADRs)', 'Write down your decisions'],
  ['Governance rules', 'Adapt the rules to your team'],
  ['AI agents', 'Brief your AI agents'],
  ['Name and license', 'Name, license and images'],
  ['Everything you can change', 'Everything you can change'],
];

for (const theme of ['Light', 'Dark']) {
  for (const [name, width] of [['wide', 1280], ['phone', 320]] as const) {
    test(`every page is accessible and fits: ${theme}, ${name}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/guide');
      await button(page, theme).click();
      for (const [label, heading] of PAGES) {
        await menu(page).getByRole('link', { name: label }).click();
        await expect(title(page)).toHaveText(heading);
        await expect(menu(page).locator('[aria-current=page]')).toHaveText(label);
        await expect(page).toHaveTitle(`${label} - Guide - Customize Agentica`);
        if (label.startsWith('Everything')) await page.locator('summary').first().click();
        if (label === 'Governance rules' && name === 'phone') {
          await expect(page.getByRole('region', { name: 'Approvals in Agentica' })).toHaveAttribute('tabindex', '0');
        }
        await expectAccessible(page);
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
        ).toBeLessThanOrEqual(0);
      }
    });
  }
}

test('opens from the steps and comes back with the choices, the theme and the focus', async ({ page }) => {
  await page.goto('/organization');
  await fillOrganization(page);
  await button(page, 'Dark').click();
  await page.evaluate(() => ((window as any).sameDocument = true));
  await page.getByRole('link', { name: 'Guide' }).click();
  await expect(title(page)).toHaveText('Customize the rest of Agentica');
  await expect(title(page)).toBeFocused();
  await page.locator('main').getByRole('link', { name: 'Decisions (ADRs)' }).click();
  await expect(title(page)).toBeFocused();
  await expect(page.getByText('**Decision-makers:** Ana Roy, Head of design').first()).toBeVisible();

  await page.getByRole('link', { name: 'Back to the steps' }).click();
  await expect(page).toHaveURL(/\/organization$/);
  await expect(title(page)).toBeFocused();
  await expect(field(page, 'Organization')).toHaveValue('Kelp Cooperative');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await page.evaluate(() => (window as any).sameDocument)).toBe(true);
});

test('says when a change needs an ADR', async ({ page }) => {
  await page.goto('/guide/decisions');
  // As a person does: the native input is under the drawn box.
  const check = (name: string) => page.getByText(name, { exact: true }).click();
  await expect(status(page)).toHaveText('Nothing is checked yet.');
  await check('It would be hard to undo');
  await expect(status(page)).toContainText('No ADR for now');
  await check('No existing ADR covers this decision');
  await expect(status(page)).toContainText('Write an ADR.');
  await check('It would be hard to undo');
  await expect(status(page)).toContainText('No ADR for now');
  await check('You rejected other options');
  await expect(status(page)).toContainText('Write an ADR.');
});

test('copies a template without extra spaces', async ({ page, context, browserName }) => {
  // Headless Chromium needs a permission to copy, and the other browsers do not know it.
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/guide/decisions');
  await button(page, 'Copy template').click();
  // The browser writes to the clipboard after the click.
  await expect(page.getByText('Copied!').first()).toBeVisible();
  // Pasted as a person would: only Chromium lets a test read the clipboard directly.
  await page.evaluate(() => {
    const area = document.createElement('textarea');
    area.id = 'paste-here';
    document.body.append(area);
  });
  await page.locator('#paste-here').focus();
  await page.keyboard.press('ControlOrMeta+V');
  await expect(page.locator('#paste-here')).not.toHaveValue('');
  const copied = await page.locator('#paste-here').inputValue();
  expect(copied).toMatch(/^# ADR-\[number\]: \[short title\]\n\n> \*\*Date:/);
  expect(copied).toContain('**Decision-makers:** [Name], [title]');
  expect(copied).toBe(copied.trim());
});

test('finds a part by word, by ADR and by level, with the keyboard', async ({ page }) => {
  await page.goto('/guide/changes');
  await expect(status(page)).toHaveText('54 parts.');
  await button(page, 'Fixed').click();
  await expect(status(page)).toHaveText('7 parts.');
  await field(page, 'Search').or(page.getByRole('searchbox', { name: 'Search' })).fill('nothing like this');
  await expect(status(page)).toHaveText('0 parts.');
  await button(page, 'Show every part').click();
  await expect(status(page)).toHaveText('54 parts.');
  await field(page, 'Search').or(page.getByRole('searchbox', { name: 'Search' })).fill('adr-021');
  await expect(status(page)).toHaveText('1 part.');
  const part = page.locator('summary', { hasText: 'Text and code fonts' });
  await part.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Tried on a copy')).toBeVisible();
  await expect(page.getByText('Typography step')).toBeVisible();
});
