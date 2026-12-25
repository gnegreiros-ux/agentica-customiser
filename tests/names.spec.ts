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
  reloadWithDraft,
  title,
} from './flow';

async function openNames(page: Page) {
  await openTypography(page);
  await button(page, 'Continue to palette').click();
  await button(page, 'Continue to color roles').click();
  await button(page, 'Continue to token names').click();
  await expect(title(page)).toHaveText('Name your tokens');
  await expect(title(page)).toBeFocused();
}

const order = (page: Page, name: string) =>
  page.getByRole('radio', { name: new RegExp(`^${name}`) });
const names = (page: Page) => preview(page).locator('.names');

async function addName(page: Page, name: string, token: string) {
  await field(page, 'New name').fill(name);
  const list = page.getByRole('combobox', { name: 'Token it stands for' });
  await list.fill(token);
  await expect(page.getByRole('option').first()).toBeVisible();
  await list.press('Enter');
  await page.getByRole('button', { name: 'Add this name' }).click();
}

test('the generated names match the installed packages', () => {
  const dir = mkdtempSync(join(tmpdir(), 'names-'));
  expect(spawnSync('node', ['scripts/build-names.mjs', dir]).status).toBe(0);
  expect(readFileSync('src/app/names/tokens.json', 'utf8'), 'run: npm run names').toBe(
    readFileSync(join(dir, 'tokens.json'), 'utf8'),
  );
  rmSync(dir, { recursive: true });
});

test('shows what each order changes, live, for a semantic and a component token', async ({
  page,
}) => {
  await openNames(page);
  await field(page, 'Token prefix').fill('kelp');
  await expect(names(page).getByText('--kelp-semantic-color-background-page')).toBeVisible();
  for (const [label, semantic, component] of [
    ['Property first', 'color-background-page', 'button-color-background-primary-hover'],
    ['Concept first', 'color-page-background', 'button-color-background-primary-hover'],
    ['Readable', 'page-background-color', 'button-background-color-primary-hover'],
  ]) {
    await expect(order(page, label)).toContainText(semantic);
    await order(page, label).click();
    await expect(names(page).getByText(`--kelp-${semantic}`, { exact: true })).toBeVisible();
    await expect(names(page).getByText(`--kelp-${component}`, { exact: true })).toBeVisible();
  }
  await expect(page.getByText('Second names can be read, not redefined.')).toBeVisible();
});

test('asks for an own prefix before second names', async ({ page }) => {
  await openNames(page);
  await order(page, 'Readable').click();
  await button(page, 'Continue to review').click();
  await expect(page.getByText('Choose your own prefix to use second names.')).toBeVisible();
  await expect(field(page, 'Token prefix')).toBeFocused();
  await field(page, 'Token prefix').fill('kelp');
  await button(page, 'Continue to review').click();
  await expect(title(page)).toHaveText('Review and export');
});

test('refuses a name that is wrong, taken, or left in the field', async ({ page }) => {
  await openNames(page);
  await field(page, 'Token prefix').fill('kelp');
  await order(page, 'Readable').click();
  const add = page.getByRole('button', { name: 'Add this name' });
  await field(page, 'New name').fill('Big name');
  await add.click();
  await expect(page.getByText('Use letters, digits and single hyphens')).toBeVisible();
  await expect(page.getByText('Choose the token this name stands for.')).toBeVisible();
  await field(page, 'New name').fill('page-background-color');
  await add.click();
  await expect(
    page.getByText('“page-background-color” is already the name of a token.'),
  ).toBeVisible();
  await field(page, 'New name').fill('icon-size');
  await add.click();
  await expect(page.getByText('“icon-size” is already the name of a token.')).toBeVisible();
  await button(page, 'Continue to review').click();
  await expect(page.getByText('Add this name, or clear the field.')).toBeVisible();

  // Free without an order, taken once "Readable" is chosen.
  await order(page, 'No second names').click();
  await addName(page, 'page-background-color', 'text.primary');
  await expect(names(page).getByText('--kelp-page-background-color')).toBeVisible();
  await order(page, 'Readable').click();
  await button(page, 'Continue to review').click();
  await expect(page.getByText('Remove it above.')).toBeVisible();
  await page.getByRole('button', { name: 'Remove page-background-color' }).click();
  await expect(field(page, 'New name')).toBeFocused();
  await button(page, 'Continue to review').click();
  await expect(title(page)).toHaveText('Review and export');
});

test('keeps the names in the draft, exports them and applies them', async ({ page }) => {
  await openNames(page);
  await field(page, 'Token prefix').fill('kelp');
  await order(page, 'Concept first').click();
  await addName(page, 'cta', 'button.primary.background');
  await expect(field(page, 'New name')).toHaveValue('');
  await reloadWithDraft(page, '"name":"cta"');
  await expect(page.getByRole('button', { name: 'Remove cta' })).toBeVisible();
  await expect(order(page, 'Concept first')).toBeChecked();
  await expectAccessible(page);
  await button(page, 'Continue to review').click();
  const { custom } = await exported(page);
  expect(custom.naming).toEqual({
    prefix: 'kelp',
    aliases: { structure: 'concept-first', custom: { cta: 'component.button.primary.background' } },
  });
  expect(custom.decisions[0].choice).toBe(
    'Prefix kelp replaces agtc. Second names in the “Concept first” order. Names added by hand: cta',
  );

  const agentica = process.env['AGENTICA_PATH'];
  if (!agentica) return;
  const dir = mkdtempSync(join(tmpdir(), 'names-'));
  const file = join(dir, 'agentica-custom.json');
  writeFileSync(file, JSON.stringify(custom));
  const { stderr, status } = spawnSync(
    'node',
    ['customisation/apply.mjs', file, agentica, '--check'],
    {
      encoding: 'utf8',
    },
  );
  rmSync(dir, { recursive: true });
  expect(stderr).toBe('');
  expect(status).toBe(0);
});

test('shortens the long list of tokens and says so', async ({ page }) => {
  await openNames(page);
  await page.getByRole('combobox', { name: 'Token it stands for' }).click();
  await expect(page.getByRole('option')).toHaveCount(50);
  await expect(page.getByText(/^\d+ more\. Type to narrow the list\.$/)).toBeVisible();
  await expectAccessible(page);
});

test('is accessible in dark and fits from 320 px', async ({ page }) => {
  await openNames(page);
  await field(page, 'Token prefix').fill('longprefix12');
  await order(page, 'Property first').click();
  await page.getByText('Dark', { exact: true }).click();
  await expectAccessible(page);
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await expectNoOverflow(page);
  }
});
