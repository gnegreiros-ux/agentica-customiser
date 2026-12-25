import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:4173', reducedMotion: 'reduce', locale: 'en-CA' },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        // Set where a browser is already installed; otherwise Playwright uses its own.
        launchOptions: { executablePath: process.env['CHROMIUM_PATH'] || undefined },
      },
    },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    // The engine of Safari, not Safari itself.
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: {
    command: 'npm run build && npm run preview',
    url: 'http://localhost:4173/',
    reuseExistingServer: !process.env['CI'],
    timeout: 180_000,
  },
});
