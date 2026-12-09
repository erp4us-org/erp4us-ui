import { execFileSync } from 'node:child_process';
import { defineConfig } from '@playwright/test';

const fixturePort = process.env.ERP4US_PLAYWRIGHT_FIXTURE_PORT;
const port =
  fixturePort &&
  /^[1-9]\d{3,4}$/.test(fixturePort) &&
  Number(fixturePort) <= 65535
    ? Number(fixturePort)
    : 4200;
const baseURL = `http://127.0.0.1:${port}`;
const sourceSha = execFileSync('git', ['rev-parse', 'HEAD'], {
  encoding: 'utf8',
}).trim();
const sourceChanges = execFileSync(
  'git',
  [
    'status',
    '--porcelain',
    '--untracked-files=all',
    '--',
    'src',
    'public',
    'angular.json',
    'proxy.cjs',
    'tsconfig.json',
    'package.json',
    'package-lock.json',
  ],
  { encoding: 'utf8' },
);
if (sourceChanges.trim())
  throw new Error(
    'Capture from a checkout with no uncommitted UI source changes.',
  );

export default defineConfig({
  testDir: './tests',
  testMatch: [
    'ui-inventory.audit.ts',
    'workspace-goal.spec.ts',
    'partners.spec.ts',
    'article-search.spec.ts',
    'article-retry.spec.ts',
    'manual-purchase.spec.ts',
    'supplier-confirmation.spec.ts',
    'material-shortages.spec.ts',
    'diagnostics-preview.spec.ts',
  ].map((file) => `**/${file}`),
  grep: /UI inventory:|the mobile global input opens|open the scoped profile by keyboard|distinguishes matches, denial and empty results|retry a temporary failure by keyboard|review by keyboard, retry the same save|keyboard preview is read-only|a workspace read preserves the frozen quantities|capture material shortage comparison with issued supply|proposed platform diagnostics are independent|service evidence stays separate/,
  outputDir: './dist/ui-audit',
  preserveOutput: 'always',
  workers: 1,
  timeout: 60_000,
  metadata: { uiAuditSourceSha: sourceSha },
  use: {
    baseURL,
    browserName: 'chromium',
    deviceScaleFactor: 1,
    locale: 'en-US',
    timezoneId: 'UTC',
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  },
  projects: [
    {
      name: 'desktop-light',
      use: { viewport: { width: 1440, height: 900 }, colorScheme: 'light' },
    },
    {
      name: 'desktop-dark',
      use: { viewport: { width: 1440, height: 900 }, colorScheme: 'dark' },
    },
    {
      name: 'mobile-light',
      use: { viewport: { width: 390, height: 844 }, colorScheme: 'light' },
    },
    {
      name: 'mobile-dark',
      use: { viewport: { width: 390, height: 844 }, colorScheme: 'dark' },
    },
  ],
  webServer: {
    command: `npm start -- --port ${port} --live-reload=false --hmr=false`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
