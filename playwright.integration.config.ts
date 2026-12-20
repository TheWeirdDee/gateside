import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/integration',
  workers: 1,
  retries: 0,
  forbidOnly: !!process.env.CI,
  use: { baseURL: 'http://localhost:8788', browserName: 'chromium' },
  webServer: {
    command:
      'npm run build && npx wrangler d1 migrations apply gateside --local --persist-to .wrangler/integration && npx wrangler dev --port 8788 --persist-to .wrangler/integration --var ALLOWED_ORIGINS:http://localhost:8788',
    url: 'http://localhost:8788/api/health',
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      PUBLIC_BUILD_DATE: '2026-12-20',
      PUBLIC_API_BASE: '',
      PUBLIC_LIVE_HOST: '',
      ASTRO_TELEMETRY_DISABLED: '1',
      WRANGLER_SEND_METRICS: 'false',
    },
  },
});
