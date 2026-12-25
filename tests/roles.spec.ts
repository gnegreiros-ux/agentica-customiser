import { expect, Page, test } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  button,
  expectAccessible,
  expectNoOverflow,
  exported,
  openTypography,
  preview,
  title,
  reloadWithDraft,
} from './flow';

const combobox = (page: Page, name: string) => page.getByRole('combobox', { name, exact: true });
const row = (page: Page, name: string) =>
  page.getByRole('button', { name: new RegExp(`^${name} Light`) });
const token = (page: Page, name: string) =>
  preview(page)
    .locator('html')
    .evaluate(
      (html, property) => getComputedStyle(html).getPropertyValue(property).trim(),
      `--agtc-${name}`,
    );

async function pick(page: Page, name: string, typed: string) {
  await combobox(page, name).fill(typed);
  await expect(page.getByRole('option').first()).toBeVisible();
  await combobox(page, name).press('Enter');
}

/** With Tailwind's indigo as the action family. */
async function openRoles(page: Page) {
  await openTypography(page);
  await button(page, 'Continue to palette').click();
  await page.getByRole('radio', { name: 'Tailwind CSS' }).click();
  await expect(button(page, 'Match roles with Tailwind CSS')).toBeVisible();
  await pick(page, 'Action', 'indigo');
  await button(page, 'Continue to color roles').click();
  await expect(title(page)).toHaveText('Adjust the color roles');
}

async function review(page: Page) {
  await button(page, 'Continue to token names').click();
  await button(page, 'Continue to review').click();
  await expect(title(page)).toHaveText('Review and export');
}

test('changes one shade, shows the gap, corrects it and goes back to the automatic one', async ({
  page,
}) => {
  await openRoles(page);
  await expect(page.getByText('All 128 checked color pairs meet WCAG AA')).toBeVisible();
  const automatic = await token(page, 'semantic-color-action-primary');
  await row(page, 'Action primary').click();
  await pick(page, 'Action primary, light', '400');
  await expect(combobox(page, 'Action primary, light')).toHaveValue('400');
  await expect(page.getByText('1 of 128 checked color pairs is below WCAG AA.')).toBeVisible();
  await expect(row(page, 'Action primary')).toContainText('Below AA in light. Set by you.');
  await expect.poll(() => token(page, 'semantic-color-action-primary')).toBe('#7c86ff');

  await button(page, 'Use 500 for action primary').click();
  await expect(page.getByRole('heading', { name: 'Check the contrast' })).toBeFocused();
  await expect(page.getByText('All 128 checked color pairs meet WCAG AA')).toBeVisible();
  await button(page, 'Use the automatic shade').click();
  await expect(row(page, 'Action primary')).toBeFocused();
  await expect(row(page, 'Action primary')).not.toContainText('Set by you');
  await expect.poll(() => token(page, 'semantic-color-action-primary')).toBe(automatic);
});

test('exports a kept gap and a component exception, and applies them', async ({ page }) => {
  await openRoles(page);
  await row(page, 'Action primary').click();
  await pick(page, 'Action primary, light', '400');
  await page.getByRole('switch', { name: 'Customize by component' }).click({ force: true });
  await pick(page, 'Component', 'link');
  await pick(page, 'Text', 'brand accent text');
  await expect(page.getByText('Agentica uses action primary text.')).toBeVisible();
  await expect
    .poll(() => token(page, 'component-link-default-text'))
    .toBe(await token(page, 'semantic-color-brand-accent-text'));
  await reloadWithDraft(page, 'brand.accent-text');
  await expect(row(page, 'Action primary')).toContainText('Set by you');
  await expect(page.getByRole('switch', { name: 'Customize by component' })).toBeChecked();
  await review(page);
  await expect(page.getByText('1 of 128 checked color pairs is below WCAG AA.')).toBeVisible();
  const { custom } = await exported(page);
  expect(custom.colors.semantic['color.action.primary'].light).toBe(
    '{primitive.color.tailwindindigo.400}',
  );
  expect(custom.components).toEqual({ 'link.default.text': '{semantic.color.brand.accent-text}' });
  expect(
    custom.decisions.map((d: { topic: string; choice: string }) => [d.topic, d.choice]),
  ).toEqual([
    ['colors', 'New families: action indigo (Tailwind CSS). Shades set by hand: action primary'],
    ['components', 'link.default.text uses brand.accent-text'],
  ]);

  const agentica = process.env['AGENTICA_PATH'];
  if (!agentica) return;
  const dir = mkdtempSync(join(tmpdir(), 'roles-'));
  const file = join(dir, 'agentica-custom.json');
  writeFileSync(file, JSON.stringify(custom));
  const { stdout, stderr } = spawnSync(
    'node',
    ['customisation/apply.mjs', file, agentica, '--check'],
    { encoding: 'utf8' },
  );
  rmSync(dir, { recursive: true });
  expect(stderr).toBe('');
  expect(stdout).toContain('1 below WCAG AA');
});

test('forgets a shade when its family is replaced, and undoes everything at once', async ({
  page,
}) => {
  await openRoles(page);
  await row(page, 'Action primary').click();
  await pick(page, 'Action primary, light', '400');
  await row(page, 'Text primary').click();
  await pick(page, 'Text primary, light', '11');
  await page.getByRole('link', { name: 'Back to palette' }).click();
  await pick(page, 'Action', 'violet');
  await button(page, 'Continue to color roles').click();
  await expect(row(page, 'Action primary')).not.toContainText('Set by you');
  await expect(row(page, 'Text primary')).toContainText('Set by you');
  await button(page, 'Undo every adjustment').click();
  await expect(page.getByText('Set by you')).toHaveCount(0);
  await expect(button(page, 'Undo every adjustment')).toHaveCount(0);
});

test('is accessible with a color open, in both themes and from 320 px', async ({ page }) => {
  await openRoles(page);
  await page.getByRole('switch', { name: 'Customize by component' }).click({ force: true });
  await row(page, 'Text primary').click();
  for (const theme of ['Light', 'Dark']) {
    await page.getByText(theme, { exact: true }).click();
    await expectAccessible(page);
  }
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await expectNoOverflow(page);
  }
});
