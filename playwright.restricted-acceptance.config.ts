import { defineConfig } from '@playwright/test';
import { workspaceOrigin } from './tests/support/restricted-target';

export default defineConfig({
  testDir: './tests',
  testMatch: 'restricted-acceptance.probe.ts',
  workers: 1,
  retries: 0,
  timeout: 180_000,
  reporter: './tests/support/restricted-reporter.ts',
  use: {
    baseURL: workspaceOrigin,
    locale: 'en-US',
    trace: 'off',
    screenshot: 'off',
    video: 'off',
  },
});
