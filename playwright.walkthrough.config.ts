import { defineConfig } from '@playwright/test';

const port = process.env.ERP4US_WALKTHROUGH_EXECUTION === '1' ? 14200 : 4200;
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './tests/walkthrough',
  testMatch: '**/*.walkthrough.ts',
  outputDir: './dist/walkthrough',
  preserveOutput: 'always',
  workers: 1,
  timeout: 45_000,
  use: {
    baseURL,
    browserName: 'chromium',
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    locale: 'en-US',
    timezoneId: 'UTC',
    colorScheme: 'light',
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  },
  webServer: {
    command: `npm start -- --port ${port} --live-reload=false --hmr=false`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
