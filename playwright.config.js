import { defineConfig } from '@playwright/test';

// The Arena sandbox cannot reach Playwright's browser CDN. This Chromium binary
// is distributed through npm, so E2E setup stays reproducible in restricted CI.
// Use its bundled Amazon Linux libraries to satisfy Chromium's runtime deps.
process.env.AWS_EXECUTION_ENV ||= 'AWS_Lambda_nodejs22.x';
const { default: chromiumBinary } = await import('@sparticuz/chromium');
const executablePath = await chromiumBinary.executablePath();

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.js',
  fullyParallel: true,
  workers: 4,
  timeout: 30000,
  use: {
    baseURL: 'http://127.0.0.1:5173',
    browserName: 'chromium',
    headless: true,
    launchOptions: {
      executablePath,
      // Keep normal browser security defaults; only disable sandboxing for the
      // root-owned CI container and avoid shared-memory exhaustion.
      args: ['--no-sandbox', '--disable-dev-shm-usage'],
    },
  },
  webServer: {
    command: 'VITE_SUPABASE_URL=http://127.0.0.1:55432 VITE_SUPABASE_ANON_KEY=playwright-only-placeholder npm run dev -- --host 127.0.0.1 --port 5173',
    url: 'http://127.0.0.1:5173',
    reuseExistingServer: !process.env.CI,
    timeout: 30000
  }
});
