import { expect, test } from '@playwright/test';
import { execFileSync, spawn } from 'node:child_process';
import { cpSync } from 'node:fs';

// GitHub Pages does not send every address to index.html, unlike the server of the other tests.
test('the published files open the app at any address', async ({ page }, info) => {
  const folder = info.outputPath('site');
  cpSync('dist/agentica-customiser/browser', folder, { recursive: true });
  execFileSync('node', ['scripts/build-pages.mjs', folder]);

  const port = 4200 + info.parallelIndex + 1;
  const server = spawn('node', [
    'node_modules/serve/build/main.js',
    folder,
    '-l',
    String(port),
    '-L',
  ]);
  try {
    const site = `http://localhost:${port}`;
    await expect
      .poll(() =>
        fetch(site).then(
          (r) => r.status,
          () => 0,
        ),
      )
      .toBe(200);
    for (const address of ['/organization', '/review', '/preview', '/guide', '/guide/decisions']) {
      expect((await fetch(site + address)).status, address).toBe(200);
    }

    await page.goto(`${site}/organization`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.frameLocator('iframe').locator('body')).not.toBeEmpty();

    await page.goto(`${site}/guide/decisions`);
    await expect(page).toHaveTitle('Decisions (ADRs) - Guide - Customize Agentica');

    expect((await fetch(`${site}/nothing-here`)).status).toBe(404);
    await page.goto(`${site}/nothing-here`);
    await expect(page).toHaveURL(`${site}/organization`);
  } finally {
    server.kill();
  }
});
