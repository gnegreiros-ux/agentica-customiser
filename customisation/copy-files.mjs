// Files the script adds to the copy, as text: the exported script is a single file.

/** Checks that need no documentation site. The configuration of Agentica starts one. */
export const CONFIG = `// Checks of the design system alone, on Storybook. The documentation site is optional here.
// Usage: npm run build-storybook && npx playwright test --config playwright.system.config.js
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  testMatch: [
    'stories/*.spec.js',
    'governance/foundation-rule-structure.spec.js',
    'governance/packages-published-build-determinism.spec.js',
    'governance/storybook-component-registration.spec.js',
    'governance/tokens-*.spec.js',
  ],
  // It also reads the built site.
  testIgnore: 'governance/tokens-density-spacing.spec.js',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: { ...devices['Desktop Chrome'], reducedMotion: 'reduce' },
  webServer: {
    command: 'npx serve storybook-static -p 6007 --no-clipboard',
    url: 'http://localhost:6007',
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
`;

export const STORIES = `// axe on every Storybook story, light and dark: the accessibility check that needs no documentation site.
// Same WCAG tags and same blocking impacts as scripts/axe-audit.js.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

const { entries } = JSON.parse(readFileSync('storybook-static/index.json', 'utf8'));
const stories = Object.values(entries).filter(({ type }) => type === 'story');

for (const { id } of stories) {
  for (const theme of ['light', 'dark']) {
    test(\`\${id}, \${theme}\`, async ({ page }) => {
      // Web fonts change no contrast, and the check then works offline.
      await page.route(/fonts\\.(googleapis|gstatic)\\.com/, (route) => route.abort());
      // Not iframe.html: serve would redirect it and lose the story.
      await page.goto(\`http://localhost:6007/iframe?id=\${id}&viewMode=story&globals=theme:\${theme}\`);
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await expect(page.locator('#storybook-root > *').first()).toBeAttached();
      // axe must not measure a color while it fades.
      await page.waitForTimeout(400);
      // axe skips the text of an element in \`display: contents\`, such as the label of agtc-button.
      await page.evaluate(() => {
        const visit = (root) => {
          for (const element of root.querySelectorAll('*')) {
            if (getComputedStyle(element).display === 'contents' && element.localName !== 'slot') element.style.display = 'inline-flex';
            if (element.shadowRoot) visit(element.shadowRoot);
          }
        };
        visit(document.querySelector('#storybook-root'));
      });
      const { violations } = await new AxeBuilder({ page })
        .include('#storybook-root')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      const blocking = violations.filter(({ impact }) => impact === 'critical' || impact === 'serious');
      expect(blocking.map((v) => \`\${v.id}: \${v.nodes.map((n) => n.target.join(' ')).join(' | ')}\`)).toEqual([]);
    });
  }
}
`;

/** Refuses a documentation site that still shows an image of Agentica. */
export const SITE_IMAGES = `// Fails when site/dist still holds an image of Agentica, whatever its name.
// Usage: node scripts/check-site-images.js, after node site/build.js
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const { agenticaImages } = JSON.parse(readFileSync('customisation-report.json', 'utf8')).phase2;
const known = new Set(agenticaImages.map(({ sha256 }) => sha256));
const found = readdirSync('site/dist', { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => join(entry.parentPath ?? entry.path, entry.name))
  .filter((file) => known.has(createHash('sha256').update(readFileSync(file)).digest('hex')));
for (const file of found) console.error(\`Image of Agentica: \${file}\`);
console.log(\`\${found.length} image(s) of Agentica in site/dist\`);
process.exitCode = found.length ? 1 : 0;
`;
