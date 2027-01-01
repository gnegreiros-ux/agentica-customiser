import { expect, test } from '@playwright/test';
import { createHash } from 'node:crypto';
import { button, expectAccessible, exportButton, exported, expectNoOverflow, field, fillOrganization, openReview, openTypography, preview, reloadWithDraft, title } from './flow';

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
  await page.goto('/organization');
  await field(page, 'Token prefix').fill('Kelp-');
  await button(page, 'Continue to typography').click();
  await expect(page.getByText('Enter the name of your organization.')).toBeVisible();
  await expect(page.getByText('Enter the name of the person responsible.')).toBeVisible();
  await expect(page.getByText('Enter the title of this person.')).toBeVisible();
  await expect(page.getByText('Use 2 to 12 lowercase letters or digits')).toBeVisible();
  await expect(field(page, 'Organization')).toBeFocused();
  await field(page, 'Organization').fill('Agentica Kelp');
  await expect(page.getByText('Enter the name of your organization.')).toHaveCount(0);
  await button(page, 'Continue to typography').click();
  await expect(page.getByText('Enter a name without “Agentica”')).toBeVisible();
});

test('shows the name and the prefix live, and exports the prefix', async ({ page }) => {
  await page.goto('/organization');
  await fillOrganization(page);
  await field(page, 'Token prefix').fill('kelp');
  await expect(preview(page).locator('h1')).toHaveText('Kelp Cooperative');
  await expect(preview(page).getByText('--kelp-semantic-color-action-primary')).toBeVisible();
  await button(page, 'Continue to typography').click();
  await openReview(page);
  const { custom } = await exported(page);
  expect(custom.organisation).toEqual({
    name: 'Kelp Cooperative',
    systemName: 'Kelp Cooperative Design System',
    lead: { name: 'Ana Roy', title: 'Head of design' },
  });
  expect(custom.naming).toEqual({ prefix: 'kelp' });
  expect(custom.decisions).toEqual([
    { topic: 'naming', choice: 'Prefix kelp replaces agtc', reason: null, decidedBy: 'Ana Roy, Head of design' },
  ]);
  await expect(page.getByText('agentica-custom.md is downloaded')).toBeVisible();
});

const LOGO = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 4"><path d="M0 0h8v4H0z"/></svg>';
const logoFile = (name: string, content: string) => ({ name, mimeType: 'image/svg+xml', buffer: Buffer.from(content) });

test('shows the logo, keeps it in the draft and exports what identifies it, without asking where it is', async ({ page }) => {
  await page.goto('/organization');
  await fillOrganization(page);
  await field(page, 'Token prefix').fill('kelp');
  const logo = preview(page).getByRole('img', { name: 'Kelp Cooperative logo' });
  await page.getByLabel('Logo (optional)').setInputFiles(logoFile('broken.svg', 'not an image'));
  await expect(page.getByText('broken.svg is not a readable image')).toBeVisible();
  await expect(logo).toHaveCount(0);

  await page.getByLabel('Logo (optional)').setInputFiles(logoFile('kelp.svg', LOGO));
  await expect(logo).toBeVisible();
  await reloadWithDraft(page, 'kelp.svg');
  await expect(logo).toBeVisible();
  await expectAccessible(page);
  await button(page, 'Continue to typography').click();
  await openReview(page);
  await expect(page.getByText('The export does not contain your logo.')).toBeVisible();
  const { custom } = await exported(page);
  expect(custom.organisation.logo).toEqual({
    name: 'kelp.svg',
    size: LOGO.length,
    sha256: createHash('sha256').update(LOGO).digest('hex'),
  });
});

test('accepts a JPG logo, in both spellings of its extension', async ({ page }) => {
  await page.goto('/organization');
  await fillOrganization(page);
  await field(page, 'Token prefix').fill('kelp');
  const jpg = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 80, height: 40 });
    canvas.getContext('2d')!.fillRect(0, 0, 80, 40);
    return canvas.toDataURL('image/jpeg').split(',')[1];
  });
  const buffer = Buffer.from(jpg, 'base64');
  await page.getByLabel('Logo (optional)').setInputFiles({ name: 'kelp.jpg', mimeType: 'image/jpeg', buffer });
  await page.getByLabel('Logo for the dark theme (optional)').setInputFiles({ name: 'kelp-dark.JPEG', mimeType: 'image/jpeg', buffer });
  const logo = preview(page).getByRole('img', { name: 'Kelp Cooperative logo' });
  await expect(logo).toHaveAttribute('src', `data:image/jpeg;base64,${jpg}`);
  await reloadWithDraft(page, 'kelp-dark.JPEG');
  await expect(logo).toBeVisible();
  await button(page, 'Continue to typography').click();
  await openReview(page);
  const { custom } = await exported(page);
  const sha256 = createHash('sha256').update(buffer).digest('hex');
  expect(custom.organisation.logo).toEqual({
    name: 'kelp.jpg', size: buffer.length, sha256,
    dark: { name: 'kelp-dark.JPEG', size: buffer.length, sha256 },
  });
});

test('uses a second logo in the dark theme', async ({ page }) => {
  const DARK = LOGO.replace('<path', '<path fill="#fff"');
  await page.goto('/organization');
  await fillOrganization(page);
  await field(page, 'Token prefix').fill('kelp');
  await expect(page.getByLabel('Logo for the dark theme (optional)')).toHaveCount(0);
  await page.getByLabel('Logo (optional)').setInputFiles(logoFile('kelp.svg', LOGO));
  await page.getByLabel('Logo for the dark theme (optional)').setInputFiles(logoFile('kelp-dark.svg', DARK));
  const logo = preview(page).getByRole('img', { name: 'Kelp Cooperative logo' });
  const url = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
  await expect(logo).toHaveAttribute('src', url(LOGO));
  await button(page, 'Dark').click();
  await expect(logo).toHaveAttribute('src', url(DARK));
  await expectAccessible(page);
  await button(page, 'Continue to typography').click();
  await openReview(page);
  const { custom } = await exported(page);
  expect(custom.organisation.logo.dark).toEqual({
    name: 'kelp-dark.svg',
    size: DARK.length,
    sha256: createHash('sha256').update(DARK).digest('hex'),
  });
});

test('continues without the logo once it is removed', async ({ page }) => {
  await page.goto('/organization');
  await fillOrganization(page);
  await page.getByLabel('Logo (optional)').setInputFiles(logoFile('kelp.svg', LOGO));
  await button(page, 'Remove logo').click();
  await expect(page.getByLabel('Logo (optional)')).toBeFocused();
  await button(page, 'Continue to typography').click();
  await openReview(page);
  await expect(page.getByText('None. The agent will ask you for it.')).toBeVisible();
});

test('asks to correct a step that was broken after going back', async ({ page }) => {
  await openTypography(page);
  await openReview(page);
  await page.getByRole('link', { name: 'Edit organization' }).click();
  // A new step moves the focus to its title: typing before that would be lost.
  await expect(title(page)).toHaveText('Identify your organization');
  await expect(title(page)).toBeFocused();
  await field(page, 'Their title').fill('');
  await expect(field(page, 'Their title')).toHaveValue('');
  await steps(page).getByRole('link', { name: 'Review and export' }).click();
  await expect(page.getByText('Complete Organization before you export.')).toBeVisible();
  await expect(steps(page).getByRole('link', { name: 'Organization (needs a correction)' })).toBeVisible();
  await expect(exportButton(page)).toHaveCount(0);
});

test('keeps a draft after a reload, until starting over', async ({ page }) => {
  await openTypography(page);
  await field(page, 'Ratio').fill('1.25');
  await openReview(page);
  await reloadWithDraft(page, '"reached":5');
  await expect(title(page)).toHaveText('Review and export');
  await expect(page.getByText('Base 16 px and ratio 1.25')).toBeVisible();

  await button(page, 'Start over').click();
  await expect(page.getByText('Base 16 px and ratio 1.25')).toBeVisible(); // asks first
  await page.waitForTimeout(600); // the button ignores a second click within half a second
  await button(page, 'Erase everything?').click();
  await expect(title(page)).toHaveText('Identify your organization');
  await expect(field(page, 'Organization')).toHaveValue('');
  await page.goto('/review');
  await expect(page).toHaveURL(/\/organization$/);
  await expect(field(page, 'Organization')).toHaveValue('');
});

test('keeps Lucide, or leaves the icons for later', async ({ page }) => {
  await page.goto('/organization');
  await fillOrganization(page);
  await field(page, 'Token prefix').fill('kelp');
  await button(page, 'Continue to typography').click();
  await expect(page.getByRole('radio', { name: 'Keep Lucide' })).toBeChecked();
  await openReview(page);
  const kept = await exported(page);
  expect(kept.custom.icons).toEqual({ library: 'lucide' });

  await page.getByRole('link', { name: 'Edit icons' }).click();
  await expect(title(page)).toBeFocused();
  await page.getByRole('radio', { name: 'Decide later' }).click();
  await expect(page.getByText('Lucide stays in place for now.')).toBeVisible();
  await reloadWithDraft(page, '"icons":"undecided"');
  await expect(page.getByRole('radio', { name: 'Decide later' })).toBeChecked();
  await expectAccessible(page);
  await openReview(page);
  await expect(page.getByText('To decide later. Lucide stays for now.')).toBeVisible();
  const later = await exported(page);
  expect(later.custom.icons).toEqual({ library: 'undecided' });
  // Nothing is decided: no decision record to write.
  expect(later.custom.decisions).toEqual(kept.custom.decisions);
});

test('ignores a damaged draft', async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem('agentica-customiser-draft', '{"fields":{"organisation":3,"leadName":"Ana"},"logos":{"logo":{"name":"x.svg","dataUrl":"https://example.com/x.svg"}},"googleFont":{"family":"\'x"},"reached":99}'),
  );
  await page.goto('/organization');
  await expect(field(page, 'Person responsible for the design system')).toHaveValue('Ana');
  await expect(page.getByText('No file chosen')).toBeVisible();
  await expect(field(page, 'Organization')).toHaveValue('');
});

test('works from the keyboard alone', async ({ page }) => {
  await page.goto('/organization');
  await field(page, 'Organization').focus();
  await page.keyboard.type('Kelp');
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Logo (optional)')).toBeFocused();
  for (const [name, value] of [['Token prefix', ''], ['Person responsible for the design system', 'Me'], ['Their title', 'Designer']]) {
    await page.keyboard.press('Tab');
    await expect(field(page, name)).toBeFocused();
    await page.keyboard.type(value);
  }
  await page.keyboard.press('Enter');
  await expect(title(page)).toBeFocused();

  await page.keyboard.press('Tab');
  await expect(page.getByRole('radio', { name: 'Atkinson Hyperlegible' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('radio', { name: 'Quiet' })).toBeFocused();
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
  await expect(page.getByRole('radio', { name: 'Keep Lucide' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('radio', { name: 'Decide later' })).toBeChecked();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: /^Browse Lucide icons/ })).toBeFocused();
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
    await page.goto('/organization');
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
    await page.goto('/organization');
    await fillOrganization(page);
    await expect(preview(page).locator('h1')).toHaveText('Kelp Cooperative');
    await expectNoOverflow(page);
    await button(page, 'Continue to typography').click();
    await openReview(page);
    await expectNoOverflow(page);
  });
}
