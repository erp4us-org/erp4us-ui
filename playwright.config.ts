import { defineConfig } from '@playwright/test';

const requestedPort = process.env.ERP4US_PLAYWRIGHT_FIXTURE_PORT;
const execution =
  process.env.ERP4US_REAL_OIDC_E2E === '1' &&
  process.env.ERP4US_EXECUTION_E2E === '1';
const fixturePort =
  process.env.ERP4US_REAL_OIDC_E2E !== '1' &&
  requestedPort &&
  /^[1-9]\d{3,4}$/.test(requestedPort) &&
  Number(requestedPort) <= 65535
    ? requestedPort
    : undefined;
const port = execution ? '14200' : fixturePort;
const url = `http://127.0.0.1:${port || '4200'}`;
const stockRunMock = process.env.ERP4US_STOCK_RUN_MOCK_E2E === '1';

export default defineConfig({
  testDir: './tests',
  // CI prints each failure as it happens, so a timed-out job still reports it.
  reporter: process.env.CI ? 'line' : 'list',
  use: {
    baseURL: url,
    // Keep a trace of CI failures for diagnosis; locally tracing stays off.
    trace: process.env.CI ? 'retain-on-failure' : 'off',
    locale: 'en-US',
    storageState: {
      cookies: [],
      origins: [
        {
          origin: url,
          localStorage: [
            { name: 'erp4us.browser-fixture-access', value: 'enabled' },
          ],
        },
      ],
    },
  },
  webServer:
    process.env.ERP4US_E2E_STATIC_RUNTIME === '1'
      ? undefined
      : {
          command: stockRunMock
            ? `ERP4US_MOCK_UI_PORT=${port || '4200'} npm run start:mock`
            : execution
              ? 'npm start -- --port 14200 --live-reload=false --hmr=false'
              : port
                ? `npm start -- --port ${port}`
                : 'npm start',
          url,
          reuseExistingServer: !execution && !process.env.CI,
        },
});
