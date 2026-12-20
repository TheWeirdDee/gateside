import { defineConfig } from '@playwright/test';

/** Set BASE_URL to run against a site that is already up. */
const live = process.env.BASE_URL;

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: 'list',
  use: { baseURL: live ?? 'http://localhost:4330', browserName: 'chromium' },
  projects: [
    { name: 'phone', use: { viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true } },
    { name: 'laptop', use: { viewport: { width: 1366, height: 768 } } },
  ],
  ...(live
    ? {}
    : {
        webServer: {
          command: 'npm run build && npm run preview -- --port 4330',
          url: 'http://localhost:4330/check',
          // The tests fix the clock to 21 December 2026, so the build must not be dated after it.
          env: {
            PUBLIC_BUILD_DATE: '2026-12-20',
            PUBLIC_API_BASE: '',
            PUBLIC_LIVE_HOST: '',
            ASTRO_TELEMETRY_DISABLED: '1',
          },
          reuseExistingServer: false,
          timeout: 120_000,
        },
      }),
});
