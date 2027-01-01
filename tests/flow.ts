import AxeBuilder from '@axe-core/playwright';
import { expect, Page } from '@playwright/test';
import Ajv2020 from 'ajv/dist/2020.js';
import { readFileSync } from 'node:fs';
import { readMarkdown } from '../customisation/markdown.mjs';

export const preview = (page: Page) => page.frameLocator('iframe');
export const field = (page: Page, name: string) => page.getByRole('textbox', { name });
export const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
export const title = (page: Page) => page.locator('main h1');
// Not exact: Agentica's button also exposes the name of its icon.
export const exportButton = (page: Page) => page.getByRole('button', { name: 'Export file' });

export const readJson = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const validate = new Ajv2020({ allErrors: true, strict: false }).compile(
  readJson('customisation/agentica-custom.schema.json'),
);

export async function fillOrganization(page: Page) {
  await field(page, 'Organization').fill('Kelp Cooperative');
  await field(page, 'Person responsible for the design system').fill('Ana Roy');
  await field(page, 'Their title').fill('Head of design');
}

export async function openTypography(page: Page) {
  await page.goto('/organization');
  await fillOrganization(page);
  await button(page, 'Continue to typography').click();
  await expect(title(page)).toHaveText('Choose your typeface');
  await expect(preview(page).locator('h1')).toHaveText('Atkinson Hyperlegible');
}

export async function openReview(page: Page) {
  await button(page, 'Continue to palette').click();
  await expect(title(page)).toHaveText('Choose your colors');
  await button(page, 'Continue to color roles').click();
  await expect(title(page)).toHaveText('Adjust the color roles');
  await button(page, 'Continue to token names').click();
  await expect(title(page)).toHaveText('Name your tokens');
  await button(page, 'Continue to review').click();
  await expect(title(page)).toHaveText('Review and export');
}

/** The draft is saved a few milliseconds after the page shows a change: a reload before that loses it. */
export async function reloadWithDraft(page: Page, expected: string) {
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('agentica-customiser-draft')))
    .toContain(expected);
  await page.reload();
}

/** Exports, checks the choices in the Markdown file against the schema and returns them. */
export async function exported(page: Page) {
  const [download] = await Promise.all([page.waitForEvent('download'), exportButton(page).click()]);
  expect(download.suggestedFilename()).toBe('agentica-custom.md');
  const custom = readMarkdown(readFileSync(await download.path(), 'utf8')) as any;
  validate(custom);
  expect(validate.errors).toBeNull();
  return { custom };
}

/** `withPreview: false` when the person chose colors that fail on purpose. */
export async function expectAccessible(page: Page, { withPreview = true } = {}) {
  // Agentica fades colors when the theme changes: axe would measure a color halfway.
  for (const frame of page.frames()) {
    await frame.evaluate(async () => {
      const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
      await nextFrame();
      await nextFrame();
      // document.getAnimations() leaves out what runs inside a component.
      const rootsIn = (root: Document | ShadowRoot): (Document | ShadowRoot)[] => [
        root,
        ...[...root.querySelectorAll('*')].flatMap((el) => (el.shadowRoot ? rootsIn(el.shadowRoot) : [])),
      ];
      const running = rootsIn(document).flatMap((root) => root.getAnimations());
      await Promise.allSettled(running.map(({ finished }) => finished));
    });
  }
  const axe = new AxeBuilder({ page });
  const { violations } = await (withPreview ? axe : axe.exclude('iframe'))
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(
    violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`),
  ).toEqual([]);
}

/** The elements that end past the right edge, with the ones inside components, for the error message. */
function tooWide(page: Page) {
  return page.evaluate(() => {
    const found: string[] = [];
    const look = (root: Document | ShadowRoot) => {
      for (const el of root.querySelectorAll('*')) {
        const { left, right } = el.getBoundingClientRect();
        if (right > innerWidth + 1) {
          found.push(`${el.localName}.${el.className} ${Math.round(left)} to ${Math.round(right)}`);
        }
        if (el.shadowRoot) look(el.shadowRoot);
      }
    };
    look(document);
    return found.join('\n');
  });
}

export async function expectNoOverflow(page: Page) {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(extra, extra > 0 ? await tooWide(page) : '').toBeLessThanOrEqual(0);
  expect(
    await preview(page)
      .locator('html')
      .evaluate((el) => el.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(0);
}
