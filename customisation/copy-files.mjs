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
  grepInvert: /^.*the site and the package give the shadows the same values$/,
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

/** Files that only serve the documentation site: phase 2. */
export const SITE_ONLY = /^(site\/|tests\/visual\/(home|documentation)|tests\/(functional\/|governance\/site-)|screen-reader\/|scripts\/(axe-audit|smoke-test)|\.github\/workflows\/(axe|deploy-site|site-))/;

/** Refuses a copy whose texts still carry the name of Agentica. */
export const SYSTEM_NAME = `// Fails when a text still says "Agentica", the name of the system this copy comes from.
// Usage: node scripts/check-system-name.js          the design system, without its documentation site
//        node scripts/check-system-name.js --site   everything, the built site included
// Three things may keep the name: the files of KEPT_FILES, the technical names of TECHNICAL, which are
// listed, and the sentences declared in "keptMentions" of customisation-report.json, which are shown.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

const withSite = process.argv.includes('--site');
const SITE_ONLY = ${SITE_ONLY};
const KEPT_FILES = [
  /(^|\\/)(LICENSE|NOTICE|TRADEMARK\\.md)$/, // license and attribution
  /^decisions\\/|(^|\\/)CHANGELOG\\.md$|^site\\/dist\\/(.+\\/)?(decisions\\/|changelog(-archive)?\\.html$)/, // history
  /^(Brand|framework-examples)\\//, // files of Agentica, and examples that install its packages
  /(^|\\/)package-lock\\.json$|^tests\\/visual\\/snapshots\\//, // generated
  /^(agentica-custom\\.(md|json)|customisation-report\\.json|scripts\\/check-(system-name|site-images)\\.js)$/, // the customization itself
];
const TECHNICAL = {
  'npm packages': /@agentica-ds(\\/[\\w./-]*\\w)?/g,
  'addresses': /(https?:\\/\\/|git@|[\\w.-]+@)[^\\s"'\`<>()\\]]*agentica[^\\s"'\`<>()\\]]*|[\\w.-]*\\bagentica\\.design\\b[\\w./-]*/g,
  'token keys': /\\bcom\\.agentica\\b[\\w.]*/g,
  'class names': /\\bAgentica[A-Z]\\w*(\\.swift)?\\b/g,
  'file names': /[\\w./-]*agentica[\\w./-]*\\.(md|js|ts|html|json|png|svg|css)\\b/gi,
  // In lowercase and attached to something else, or alone between quotes: an identifier, not a word.
  'identifiers': /[\\w./:-]*[\\w][./:_-]agentica(?![\\w])([-_/:][\\w./:-]*)?|\\bagentica[-_/:]\\w[\\w./:-]*|(["'])agentica\\2|^name: agentica$/gm,
};
const REASONS = ['attribution', 'history', 'belongs to Agentica'];

const report = JSON.parse(readFileSync('customisation-report.json', 'utf8'));
const kept = (report.keptMentions ?? []).map((mention) => ({ ...mention, used: 0 }));
const errors = [];
for (const { file, text, why } of kept) {
  // The name alone would hide everything else.
  if (!file || !/agentica/i.test(text ?? '') || text.trim().split(/\\s+/).length < 3) errors.push(\`keptMentions: give a file and at least three words around the name: \${JSON.stringify({ file, text })}\`);
  if (!REASONS.includes(why)) errors.push(\`keptMentions: "why" must be one of \${REASONS.join(', ')}: \${JSON.stringify({ file, text })}\`);
}

const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8', maxBuffer: 1e8 })
  .split('\\0').filter((file) => file && existsSync(file) && !KEPT_FILES.some((pattern) => pattern.test(file)));
const technical = {};
const left = [];
const site = new Set();
for (const file of new Set(files)) {
  let text;
  try { text = readFileSync(file, 'utf8'); } catch { continue; } // a folder: a git submodule
  if (text.includes('\\0') || !/agentica/i.test(text)) continue;
  if (!withSite && SITE_ONLY.test(file)) { site.add(file); continue; }
  for (const mention of errors.length ? [] : kept) {
    if (mention.file !== file && !(mention.file.endsWith('/') && file.startsWith(mention.file))) continue;
    const parts = text.split(mention.text);
    mention.used += parts.length - 1;
    text = parts.join(' ');
  }
  for (const [kind, pattern] of Object.entries(TECHNICAL)) {
    text = text.replace(pattern, (name) => {
      if (!/agentica/i.test(name)) return name;
      ((technical[kind] ??= {})[name.replace(/[.:*]+$/, '')] ??= new Set()).add(file);
      return '';
    });
  }
  text.split('\\n').forEach((line, i) => {
    const at = line.search(/agentica/i);
    if (at >= 0) left.push(\`\${file}:\${i + 1}: \${line.slice(Math.max(0, at - 60), at + 70).trim()}\`);
  });
}
for (const { file, text, used } of kept) if (!used && !errors.length && (withSite || !SITE_ONLY.test(file))) errors.push(\`keptMentions: not found, remove it: \${JSON.stringify({ file, text })}\`);

console.log('Technical names that stay, to show to the person:');
for (const [kind, names] of Object.entries(technical)) {
  console.log(\`  \${kind}\`);
  for (const [name, places] of Object.entries(names)) console.log(\`    \${name} (\${places.size} file\${places.size > 1 ? 's' : ''})\`);
}
if (kept.length) console.log('Sentences that keep the name, to show to the person:');
for (const { file, text, why } of kept) console.log(\`  \${file}: "\${text}" (\${why})\`);
if (site.size) console.log(\`Not checked: \${site.size} files of the documentation site still name Agentica. The site must not be published as it is.\`);
for (const error of errors) console.error(error);
for (const line of left) console.error(line);
console.log(\`\${left.length} line(s) still name Agentica\`);
process.exitCode = left.length || errors.length ? 1 : 0;
`;
