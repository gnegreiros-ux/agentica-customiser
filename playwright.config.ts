import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:4173', reducedMotion: 'reduce', locale: 'fr-CA' },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        // Set where a browser is already installed; otherwise Playwright uses its own.
        launchOptions: { executablePath: process.env['CHROMIUM_PATH'] || undefined },
      },
    },
  ],
  webServer: {
    command: 'npm run build && npm run preview',
    url: 'http://localhost:4173/',
    reuseExistingServer: !process.env['CI'],
    timeout: 180_000,
  },
});
