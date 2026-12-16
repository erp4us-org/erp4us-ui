import { openAdministrationArea } from './support/administration';
import { openWorkspaceAccess } from './support/workspace-preferences';
import {
  test,
  expect,
  type Page,
  type Request,
  type Response,
} from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { verifyReceiptBrowser } from './receipt-browser-walkthrough';
import { verifyReceiptOwners } from './receipt-owner-probe';
import { executionWalkthrough } from './execution-browser-walkthrough';
import {
  checkApplicationReadiness,
  checkAuditorOwnerDenials,
  checkNovaMotionCalculation,
  openOrderReservation,
  fillKeycloakLogin,
  novaMotion,
  forgetWorkspaceSignIn,
} from './support/preview-browser';
import { openWorkspaceSearch } from './support/workspace-search';

test.use({ ignoreHTTPSErrors: true }); // Only for the locally generated preview certificate.
// A stuck action fails with its locator instead of the whole test timing out.
test.use({ actionTimeout: 30000 });

const execution = process.env.ERP4US_EXECUTION_E2E === '1';
const origin = execution ? 'http://127.0.0.1:14200' : 'http://127.0.0.1:4200';
if (execution) test.describe.configure({ timeout: 60000 });

async function login(
  page: Page,
  user:
    | 'production'
    | 'auditor'
    | 'platform-monitor'
    | 'department-approver'
    | 'budget-approver'
    | 'purchase-issuer'
    | 'purchase-receiver'
    | 'manufacturing-releaser'
    | 'manufacturing-completer'
    | 'sales-dispatcher',
) {
  const identity = execution
    ? process.env.ERP4US_IDENTITY_DIR
    : '../.erp4us-preview';
  if (!identity) throw new Error('The isolated execution identity is required');
  const passwords: Record<string, string> = JSON.parse(
    readFileSync(join(identity, 'credentials.json'), 'utf8'),
  );
  if (execution) {
    const config = JSON.parse(
      readFileSync(join(identity, 'demo-oidc.json'), 'utf8'),
    );
    // Vite still serves the Angular UI; only the public local realm
    // metadata comes from the disposable directory.
    await page.route('**/demo-oidc.json', (route) =>
      route.fulfill({ json: config }),
    );
  }
  const stages: string[] = [];
  function record(request: Request, result: number | 'failed') {
    const path = new URL(request.url()).pathname;
    const identityStage =
      path === '/demo-oidc.json' ||
      path === '/auth/callback' ||
      path === '/v1/session' ||
      path.endsWith('/protocol/openid-connect/auth') ||
      path.endsWith('/protocol/openid-connect/token') ||
      path.endsWith('/login-actions/authenticate');
    if (identityStage) stages.push(`${request.method()} ${path}: ${result}`);
  }
  const onResponse = (response: Response) =>
    record(response.request(), response.status());
  const onFailure = (request: Request) => record(request, 'failed');
  page.on('response', onResponse);
  page.on('requestfailed', onFailure);
  try {
    await page.goto('/local-access');
    await fillKeycloakLogin(
      page,
      execution
        ? 'https://127.0.0.1:19443/realms/erp4us-execution'
        : 'https://127.0.0.1:9443/realms/erp4us-preview',
      user,
      passwords[user],
    );
    if (user === 'platform-monitor') {
      await expect(page.getByRole('banner')).toContainText(
        'Platform operations',
        { timeout: 20000 },
      );
    } else {
      await expect(page.getByLabel('Company and organization')).toBeVisible({
        timeout: 20000,
      });
    }
    await expect(page).toHaveURL(`${origin}/`);
  } catch (error) {
    // Keep diagnostics free of credentials, tokens and callback query strings.
    console.error(`Keycloak login stages for ${user}: ${stages.join('; ')}`);
    throw error;
  } finally {
    page.off('response', onResponse);
    page.off('requestfailed', onFailure);
  }
}

test('real OIDC: production planner calculates the NovaMotion bill of materials', async ({
  page,
}) => {
  test.skip(
    process.env.ERP4US_REAL_OIDC_E2E !== '1',
    'Requires the dedicated Keycloak preview stack',
  );
  await login(page, 'production');
  await checkNovaMotionCalculation(page);
  await page.getByRole('link', { name: 'Master data', exact: true }).click();
  await page.getByRole('link', { name: 'Business partners' }).click();
  // The partner catalog lists customers and suppliers together with their role.
  const catalog = page.getByRole('table', { name: 'Partner catalog' });
  await expect(
    catalog
      .getByRole('row')
      .filter({ hasText: 'Atlas Handling Technologies GmbH' })
      .getByRole('cell', { name: 'Customer', exact: true }),
  ).toBeVisible();
  const vectorDrive = catalog
    .getByRole('row')
    .filter({ hasText: 'VectorDrive' });
  await expect(
    vectorDrive.getByRole('cell', { name: 'Supplier', exact: true }),
  ).toBeVisible();
  const supplier = vectorDrive.getByRole('link');
  const target = new URL((await supplier.getAttribute('href')) ?? '', origin);
  const [detail] = await Promise.all([
    page.waitForResponse(`${origin}/v1${target.pathname}`),
    supplier.press('Enter'),
  ]);
  expect(detail.request().method()).toBe('GET');
  expect(detail.request().headers()['x-erp4us-organization']).toBe(
    novaMotion['x-erp4us-organization'],
  );
  expect(detail.status()).toBe(200);
  const profile = page.getByRole('main');
  await expect(
    profile.getByRole('heading', { name: /VectorDrive/ }),
  ).toBeVisible();
  await expect(
    profile.getByText('Billing address', { exact: true }),
  ).toBeVisible();
  await expect(
    profile.getByText('Payment term in days', { exact: true }),
  ).toBeVisible();
});

test('real OIDC: the other tenant cannot read NovaMotion manufacturing data', async ({
  page,
}) => {
  test.skip(
    process.env.ERP4US_REAL_OIDC_E2E !== '1',
    'Requires the dedicated Keycloak preview stack',
  );
  // Read the actual access token from the session-call request in memory. Send
  // it back to the owning service with explicitly unrelated scope headers.
  const session = page.waitForRequest((request) =>
    request.url().endsWith('/v1/session'),
  );
  await login(page, 'auditor');
  const authorization = (await (await session).allHeaders()).authorization;
  expect(await page.getByRole('link', { name: 'Manufacturing' }).count()).toBe(
    0,
  );
  expect(
    await page.getByRole('link', { name: 'Sales', exact: true }).count(),
  ).toBe(0);
  await checkAuditorOwnerDenials(page, authorization);
});

test('real OIDC: the workspace goal reads an article with assistance off', async ({
  page,
}) => {
  test.skip(
    process.env.ERP4US_REAL_OIDC_E2E !== '1' || execution,
    'Requires the standard Keycloak preview stack',
  );
  const intentRequests: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/v1/workspace/goals') {
      intentRequests.push(request.method());
    }
  });
  await login(page, 'production');
  // Create the disposable record explicitly before exercising the read path.
  const sku = `GOAL-${randomUUID().slice(0, 8).toUpperCase()}`;
  const name = 'Workspace goal proof';
  await page.getByRole('link', { name: 'Master data', exact: true }).click();
  await page.getByRole('link', { name: 'Register product' }).click();
  await page.getByLabel('Article no.', { exact: true }).fill(sku);
  await page.getByLabel('Name', { exact: true }).fill(name);
  await page.getByRole('button', { name: 'Save product' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Article registered.' }),
  ).toBeVisible();

  const goal = await openWorkspaceSearch(page);
  await goal.fill(`Find article ${sku}`);
  await expect(
    page.getByRole('button', { name: 'Send this question for assistance' }),
  ).toHaveCount(0);
  const [ownerRead] = await Promise.all([
    page.waitForResponse((response) => {
      const url = new URL(response.url());
      return (
        url.origin === origin &&
        url.pathname === '/v1/articles:find-by-sku' &&
        url.searchParams.get('sku') === sku &&
        response.request().method() === 'GET'
      );
    }),
    goal.press('Enter'),
  ]);
  expect(ownerRead.status()).toBe(200);
  await expect(
    page.getByRole('link', { name: `${sku} — ${name}` }),
  ).toBeVisible();
  expect(intentRequests).toEqual([]);
});

test('real OIDC: platform monitor sees actual application health', async ({
  page,
}) => {
  test.skip(
    process.env.ERP4US_REAL_OIDC_E2E !== '1',
    'Requires the dedicated Keycloak preview stack',
  );
  await login(page, 'platform-monitor');
  await checkApplicationReadiness(page);
  await openAdministrationArea(page, 'NATS & JetStream');
  // The overview repeats the heartbeat summary in a hidden tab; read this area only.
  const messaging = page.getByRole('region', { name: 'NATS & JetStream' });
  await expect(
    messaging.getByText('Stored messages', { exact: true }),
  ).toBeVisible();
  const consumers = messaging.getByRole('table', { name: 'Consumers' });
  for (const name of [
    /^Article receipts/,
    /^Sales orders to Inventory/,
    /^Material plans to Procurement/,
  ])
    await expect(consumers.getByRole('rowheader', { name })).toBeVisible();
  // Every consumer reports its counters; none is unobserved.
  await expect(consumers.getByRole('row')).toHaveCount(4);
  await expect(consumers).not.toContainText('No current observation');
  await expect(
    messaging.getByRole('heading', { name: 'Article changes to other areas' }),
  ).toBeVisible();
  await expect(
    messaging.getByText('Reported recently', { exact: true }),
  ).toBeVisible({ timeout: 20000 });
  await expect(
    messaging.getByText('Seconds since the last report', { exact: true }),
  ).toBeVisible();
});

test('real OIDC: production user saves and confirms a priced order; an authorized issuer records its approved purchase', async ({
  page,
  browser,
}) => {
  test.skip(
    process.env.ERP4US_REAL_OIDC_E2E !== '1',
    'Requires the dedicated Keycloak preview stack',
  );
  const issuance = process.env.ERP4US_PURCHASE_ISSUANCE_E2E === '1';
  const receiptProbe = process.env.ERP4US_RECEIVING_OWNER_E2E === '1';
  const receiptBrowser = process.env.ERP4US_RECEIVING_BROWSER_E2E === '1';
  if ((receiptProbe || receiptBrowser) && !issuance)
    throw new Error('Receiving proof needs the issued NovaMotion order');
  if (receiptProbe && receiptBrowser)
    throw new Error(
      'The two receiving proofs require separate fresh warehouses',
    );
  if (process.env.ERP4US_BUDGET_APPROVAL_E2E === '1') {
    test.setTimeout(
      execution
        ? 420000
        : receiptBrowser
          ? 210000
          : receiptProbe
            ? 150000
            : issuance
              ? 100000
              : 70000,
    );
  }
  await login(page, 'production');
  await page.getByRole('link', { name: 'Sales', exact: true }).click();
  // The draft form opens on demand from the page heading.
  await page.getByRole('button', { name: 'New draft' }).click();
  await expect(page.getByRole('option', { name: /CUS-ATLAS/ })).toHaveCount(1);
  await page
    .getByLabel('Customer', { exact: true })
    .selectOption({ label: 'CUS-ATLAS · Atlas Handling Technologies GmbH' });
  await expect(page.getByRole('option', { name: /NM-1000/ })).toHaveCount(1);
  await page.getByLabel('Pieces', { exact: true }).fill('10');
  if (execution) {
    const terms = page.getByTestId('sales-ship-complete');
    await expect(terms).not.toBeChecked();
    await terms.check();
  }
  const saved = page.waitForResponse(
    (response) =>
      response.url().endsWith('/v1/sales/orders') &&
      response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Save draft' }).click();
  const draft = await saved;
  expect(draft.status()).toBe(201);
  const { id, line } = await draft.json();
  if (execution) {
    expect(line).toMatchObject({
      sku: 'NM-1000',
      product_revision: 'A',
      pieces: '10',
      unit_price: '2490.00',
      shipment_terms: 'ship-complete',
    });
  }
  await expect(page.getByText('Draft saved: EUR 24,900.00')).toBeVisible();
  const orderPath = `/v1/sales/orders/${id}`;
  const directoryPath = `/v1/sales/order-directory?limit=25&order_id=${id}`;
  const orderBookmark = `/sales/orders/${id}?tenant=${novaMotion['x-erp4us-tenant']}&organization=${novaMotion['x-erp4us-organization']}`;
  // Sales exposes the order directory: the detail reads the exact order
  // there and only falls back to the scoped v1 order on an older owner.
  const orderRead = () =>
    page.waitForResponse((response) => {
      const url = new URL(response.url());
      return (
        response.request().method() === 'GET' &&
        (url.pathname === orderPath ||
          `${url.pathname}${url.search}` === directoryPath)
      );
    });
  const main = page.getByRole('main');
  await test.step('Read the exact draft through the link returned by the saved result', async () => {
    const link = page.getByRole('link', { name: 'Open saved order' });
    await expect(link).toHaveAttribute('href', orderBookmark);
    const [opened] = await Promise.all([orderRead(), link.press('Enter')]);
    expect(opened.status()).toBe(200);
    for (const [header, value] of Object.entries(novaMotion))
      expect(opened.request().headers()[header]).toBe(value);
    await expect(
      main.getByRole('heading', { name: 'Status: Draft' }),
    ).toBeVisible();
    await expect(main).toContainText(id);
    await page.goBack();
  });
  await page.getByRole('link', { name: 'Manufacturing' }).click();
  await page.getByRole('link', { name: 'Sales', exact: true }).click();
  const draftRow = page
    .getByRole('row')
    // The list names drafts in words; the row links to the exact order.
    .filter({ has: page.locator(`a[href*="${id}"]`) })
    .filter({ hasText: 'Atlas Handling Technologies GmbH' })
    .filter({ hasText: 'NM-1000' })
    .filter({ hasText: 'EUR 24,900.00' });
  await expect(draftRow).toContainText('10 EA');
  await draftRow.getByRole('button', { name: 'Review confirmation' }).click();
  await expect(
    page.getByText('Confirmation commits the saved commercial terms.', {
      exact: false,
    }),
  ).toBeVisible();
  const committed = page.waitForResponse((response) =>
    response.url().endsWith(`/v1/sales/orders/${id}/confirmation`),
  );
  await page.getByRole('button', { name: 'Confirm order' }).click();
  const confirmation = await committed;
  expect(confirmation.status()).toBe(200);
  const number = confirmation.headers()['sales-order-number'];
  expect(number).toMatch(/^SO-\d{8,19}$/);
  // Once numbered, the row shows the order number instead of the technical ID.
  const match = page
    .getByRole('row')
    .filter({ has: page.getByRole('link', { name: number, exact: true }) })
    .filter({ hasText: 'Atlas Handling Technologies GmbH' })
    .filter({ hasText: 'NM-1000' })
    .filter({ hasText: 'EUR 24,900.00' });
  if (execution)
    expect(await confirmation.json()).toMatchObject({
      line: { id: line.id, shipment_terms: 'ship-complete' },
      total: '24900.00',
    });
  await expect(
    match.getByRole('cell', { name: 'Confirmed', exact: true }),
  ).toBeVisible();
  await test.step('Reopen the same order as confirmed, including an OIDC return without writes', async () => {
    const requests: string[] = [];
    const record = (request: Request) => {
      const { pathname, search } = new URL(request.url());
      if (pathname.startsWith('/v1/sales/'))
        requests.push(`${request.method()} ${pathname}${search}`);
    };
    page.on('request', record);
    try {
      const link = page.getByRole('link', { name: 'Open confirmed order' });
      await expect(link).toHaveAttribute('href', orderBookmark);
      const [opened] = await Promise.all([orderRead(), link.press('Enter')]);
      expect(opened.status()).toBe(200);
      await expect(
        main.getByRole('heading', { name: 'Status: Confirmed' }),
      ).toBeVisible();

      // The provider session survives a reload: the same tab reopens the
      // order through a silent sign-in, without a login form or stored token.
      const [restored] = await Promise.all([orderRead(), page.reload()]);
      expect(restored.status()).toBe(200);
      await expect(page).toHaveURL(orderBookmark);
      await expect(
        main.getByRole('heading', { name: 'Status: Confirmed' }),
      ).toBeVisible();
      // A bookmark opened in a new tab still needs an explicit sign-in.
      await forgetWorkspaceSignIn(page);
      await page.reload();
      await expect(main).toContainText('Sign in through Workspace access');
      await expect(main).not.toContainText(id);
      await openWorkspaceAccess(page, { keyboard: true });
      const [reopened] = await Promise.all([
        orderRead(),
        page
          .getByRole('button', { name: 'Sign in with Keycloak' })
          .press('Enter'),
      ]);
      expect(reopened.status()).toBe(200);
      await expect(page).toHaveURL(orderBookmark);
      await expect(
        main.getByRole('heading', { name: 'Status: Confirmed' }),
      ).toBeVisible();
      await expect(main).toContainText(id);
      // Each open reads the exact directory entry once and writes nothing.
      expect(requests).toEqual([
        `GET ${directoryPath}`,
        `GET ${directoryPath}`,
        `GET ${directoryPath}`,
      ]);
    } finally {
      page.off('request', record);
    }
  });
  await page.getByRole('link', { name: 'Manufacturing' }).click();
  await page.getByRole('link', { name: 'Sales', exact: true }).click();
  await expect(
    match.getByRole('cell', { name: 'Confirmed', exact: true }),
  ).toBeVisible();
  await match.getByRole('link', { name: 'Check reservation' }).click();
  const reservationHeading = page.getByRole('heading', { name: 'NM-1000 · A' });
  await expect(reservationHeading).toBeVisible();
  const reservationUrl = page.url();
  await page.goBack();
  await expect(page).toHaveURL(`${origin}/sales/orders`);
  await page.goForward();
  await expect(page).toHaveURL(reservationUrl);
  await expect(reservationHeading).toBeVisible();
  await expect(page.getByText('0 EA', { exact: true })).toBeVisible();
  await expect(page.getByText('10 EA', { exact: true })).toHaveCount(2);
  const planPath = `/v1/inventory/reservations/${id}/${line.id}/material-plan`;
  const planSaved = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === planPath &&
      response.request().method() === 'POST',
  );
  await page
    .getByRole('button', { name: 'Plan and reserve materials' })
    .click();
  const { id: planId } = await (await planSaved).json();
  const materials = page.getByRole('table', { name: 'Material requirements' });
  for (const [sku, pieces] of Object.entries({
    'NM-ENDPLATE': 12,
    'NM-MOTOR': 6,
    'NM-SPINDLE': 10,
    'NM-RAIL': 8,
    'NM-SENSOR': 10,
  })) {
    await expect(
      materials
        .getByRole('row')
        .filter({ hasText: sku })
        .getByRole('cell')
        .last(),
    ).toHaveText(`${pieces} EA`);
  }
  const production = page.getByRole('table', {
    name: 'Production requirements',
  });
  for (const sku of ['NM-1000', 'NM-1100', 'NM-1200']) {
    await expect(
      production
        .getByRole('row')
        .filter({ hasText: sku })
        .getByRole('cell')
        .last(),
    ).toHaveText('10 EA');
  }
  await test.step('Reopen the exact saved Inventory plan through the read-only bookmark and OIDC return', async () => {
    const bookmark = `/material-plans/${id}/${line.id}/${planId}?tenant=${novaMotion['x-erp4us-tenant']}&organization=${novaMotion['x-erp4us-organization']}`;
    const requests: string[] = [];
    const record = (request: Request) => {
      if (
        /^\/v[12]\/(?:inventory|sales|procurement|manufacturing)\//.test(
          new URL(request.url()).pathname,
        )
      )
        requests.push(`${request.method()} ${new URL(request.url()).pathname}`);
    };
    const planRead = () =>
      page.waitForResponse(
        (response) =>
          new URL(response.url()).pathname === planPath &&
          response.request().method() === 'GET',
      );
    const verifyPlan = async (response: Response) => {
      expect(response.status()).toBe(200);
      for (const [header, value] of Object.entries(novaMotion))
        expect(response.request().headers()[header]).toBe(value);
      expect(await response.json()).toMatchObject({
        id: planId,
        order_id: id,
        line_id: line.id,
      });
      await expect(page).toHaveURL(`${origin}${bookmark}`);
      await expect(
        main.getByRole('heading', { name: 'Saved material plan' }),
      ).toBeVisible();
      await expect(main).toContainText(planId);
      await expect(
        materials.getByRole('row', { name: /^NM-ENDPLATE/ }).getByRole('cell'),
      ).toHaveText(['20 EA', '8 EA', '12 EA']);
    };
    const link = page.getByRole('link', { name: 'Open saved material plan' });
    await expect(link).toHaveAttribute('href', bookmark);
    page.on('request', record);
    try {
      const [opened] = await Promise.all([planRead(), link.press('Enter')]);
      await verifyPlan(opened);
      await forgetWorkspaceSignIn(page);
      await page.reload();
      await expect(main).toContainText('Sign in through Workspace access');
      await expect(main).not.toContainText(planId);
      await openWorkspaceAccess(page, { keyboard: true });
      const [reopened] = await Promise.all([
        planRead(),
        page
          .getByRole('button', { name: 'Sign in with Keycloak' })
          .press('Enter'),
      ]);
      await verifyPlan(reopened);
      expect(requests).toEqual([`GET ${planPath}`, `GET ${planPath}`]);
    } finally {
      page.off('request', record);
    }
    await main.getByRole('link', { name: 'Check reservation' }).press('Enter');
    await expect(reservationHeading).toBeVisible();
  });
  await page
    .getByRole('button', { name: 'Send shortages to Procurement' })
    .click();
  const proposal = page.getByRole('table', { name: 'Purchase proposal draft' });
  await expect(proposal.getByRole('row')).toHaveCount(6);
  for (const [sku, pieces] of Object.entries({
    'NM-ENDPLATE': 12,
    'NM-MOTOR': 6,
    'NM-SPINDLE': 10,
    'NM-RAIL': 8,
    'NM-SENSOR': 10,
  })) {
    await expect(
      proposal
        .getByRole('row')
        .filter({ hasText: sku })
        .getByRole('cell')
        .last(),
    ).toHaveText(`${pieces} EA`);
  }
  const proposalRef = page.getByText(/^Proposal ID:/);
  await expect(proposalRef).toBeVisible();
  const ref = await proposalRef.innerText();
  if (process.env.ERP4US_PURCHASE_TERMS_E2E === '1') {
    const help = page.getByRole('button', { name: 'View help' });
    await help.press('Enter');
    const title = 'Planned purchasing and receiving guide';
    const guide = page.getByRole('complementary', { name: title });
    await expect(guide.getByRole('heading', { name: title })).toBeFocused();
    await expect(guide).toContainText(/separate confirmation records/);
    await page.keyboard.press('Escape');
    await expect(help).toBeFocused();
    await expect(
      page.getByRole('textbox', { name: 'Unit price (EUR) NM-ENDPLATE' }),
    ).toHaveAccessibleDescription(/EUR for 1 piece \(EA\)/);
    for (const [sku, price] of Object.entries({
      'NM-ENDPLATE': '30.10',
      'NM-MOTOR': '149.95',
      'NM-SPINDLE': '45.20',
      'NM-RAIL': '12.00',
      'NM-SENSOR': '7.35',
    })) {
      await page
        .getByRole('combobox', { name: `Supplier ${sku}` })
        .selectOption({
          label: 'SUP-VECTORDRIVE · VectorDrive Components GmbH',
        });
      await page
        .getByRole('textbox', { name: `Unit price (EUR) ${sku}` })
        .fill(price);
    }
    await page
      .getByRole('button', { name: 'Save draft purchase terms' })
      .click();
    await expect(page.getByText(/Draft total: EUR 1882\.40/)).toBeVisible();
    const saved = page.getByRole('table', {
      name: 'Saved draft purchase terms',
    });
    const endPlateTerms = saved.getByRole('row', { name: /^NM-ENDPLATE/ });
    await expect(endPlateTerms).toContainText('No requested date recorded');
    await page
      .getByLabel('New requested delivery date NM-ENDPLATE', { exact: true })
      .fill('2027-03-12');
    await page
      .getByRole('button', { name: 'Save draft purchase terms' })
      .click();
    await expect(endPlateTerms).toContainText('March 12, 2027');
  }
  await page
    .getByRole('navigation', { name: 'Modules' })
    .getByRole('link', { name: 'Sales', exact: true })
    .click();
  await match.getByRole('link', { name: 'Check reservation' }).click();
  await expect(proposalRef).toHaveText(ref);
  if (process.env.ERP4US_PURCHASE_TERMS_E2E === '1') {
    await expect(page.getByText(/Draft total: EUR 1882\.40/)).toBeVisible();
    await expect(
      page
        .getByRole('table', { name: 'Saved draft purchase terms' })
        .getByRole('row', { name: /^NM-ENDPLATE/ }),
    ).toContainText('March 12, 2027');
    await expect(
      page.getByRole('button', { name: 'Save draft purchase terms' }),
    ).toBeDisabled();
  }
  if (process.env.ERP4US_BUDGET_APPROVAL_E2E === '1') {
    await expect(
      page.getByRole('button', { name: /Approve stage/ }),
    ).toHaveCount(0);
    for (const [user, stage] of [
      ['department-approver', 'Department approval'],
      ['budget-approver', 'Budget approval'],
    ] as const) {
      const context = await browser.newContext({
        baseURL: origin,
        ignoreHTTPSErrors: true,
      });
      try {
        const approver = await context.newPage();
        await login(approver, user);
        await openOrderReservation(approver, number);
        await expect(
          approver.getByText(/Reviewed draft total: EUR 1882\.40/),
        ).toBeVisible();
        await expect(
          approver.getByRole('button', { name: 'Save draft purchase terms' }),
        ).toHaveCount(0);
        await approver
          .getByRole('button', { name: `Approve stage: ${stage}` })
          .click();
        await expect(
          approver.getByText(`${stage} · Approved`, { exact: true }),
        ).toBeVisible();
        if (user === 'department-approver') {
          await expect(
            approver.getByText('Budget approval · Pending', { exact: true }),
          ).toBeVisible();
        }
      } finally {
        await context.close();
      }
    }
    await page.getByRole('button', { name: 'Refresh approvals' }).click();
    await expect(
      page.getByText(
        'All required stages are approved. Approval alone does not issue purchase orders.',
      ),
    ).toBeVisible();
  }
  await expect(
    page.getByRole('button', { name: /place|approve/i }),
  ).toHaveCount(0);
  if (issuance) {
    const batchPath =
      /\/v1\/procurement\/proposals\/by-plan\/[^/]+\/purchase-orders$/;
    const reviewName = 'Review purchase issuance';
    const confirmationName = 'Issue local purchase orders';
    const heading = 'Issued purchase orders';
    await expect(page.getByRole('button', { name: reviewName })).toHaveCount(0);
    const context = await browser.newContext({
      baseURL: origin,
      ignoreHTTPSErrors: true,
    });
    let purchaseOrderId: string;
    try {
      const issuer = await context.newPage();
      await login(issuer, 'purchase-issuer');
      const unissued = issuer.waitForResponse(
        (response) =>
          batchPath.test(response.url()) &&
          response.request().method() === 'GET',
      );
      await openOrderReservation(issuer, number);
      expect((await unissued).status()).toBe(404); // Neither approval issued anything.
      await expect(
        issuer.getByRole('button', { name: 'Save draft purchase terms' }),
      ).toHaveCount(0);
      await expect(
        issuer.getByRole('button', { name: /Approve stage/ }),
      ).toHaveCount(0);
      await expect(
        issuer.getByRole('button', { name: confirmationName }),
      ).toHaveCount(0);
      await issuer.getByRole('button', { name: reviewName }).click();
      const recorded = issuer.waitForResponse(
        (response) =>
          batchPath.test(response.url()) &&
          response.request().method() === 'POST',
      );
      await issuer.getByRole('button', { name: confirmationName }).click();
      const response = await recorded;
      expect(response.status()).toBe(201);
      const result = await response.json();
      expect(result).toMatchObject({
        order_id: id,
        state: 'issued',
        total: '1882.40',
        currency: 'EUR',
      });
      expect(result.purchase_orders).toHaveLength(1);
      expect(result.purchase_orders[0].lines).toHaveLength(5);
      expect(result.purchase_orders[0].lines).toContainEqual(
        expect.objectContaining({ sku: 'NM-ENDPLATE', pieces: '12' }),
      );
      purchaseOrderId = result.purchase_orders[0].purchase_order_id;
      await expect(
        issuer.getByRole('heading', { name: heading }),
      ).toBeVisible();
      await expect(issuer.getByText(new RegExp(purchaseOrderId))).toBeVisible();
    } finally {
      await context.close();
    }
    await page
      .getByRole('navigation', { name: 'Modules' })
      .getByRole('link', { name: 'Sales', exact: true })
      .click();
    const retrieved = page.waitForResponse(
      (response) =>
        batchPath.test(response.url()) && response.request().method() === 'GET',
    );
    await match.getByRole('link', { name: 'Check reservation' }).click();
    const response = await retrieved;
    expect(response.status()).toBe(200);
    const batch = await response.json();
    expect(batch.purchase_orders[0].purchase_order_id).toBe(purchaseOrderId);
    await expect(page.getByRole('heading', { name: heading })).toBeVisible();
    const issued = page.getByRole('table', {
      name: 'SUP-VECTORDRIVE · VectorDrive Components GmbH',
    });
    await expect(
      issued.getByRole('row').filter({ hasText: 'NM-ENDPLATE' }),
    ).toContainText('12 EA');
    await expect(page.getByRole('button', { name: reviewName })).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: 'Save draft purchase terms' }),
    ).toHaveCount(0);
    await test.step('Reopen the issued batch through its scoped link and real sign-in return', async () => {
      const link = page.getByRole('link', {
        name: 'Open issued purchase review',
      });
      const target = `/issued-purchases/${batch.plan_id}/${batch.batch_id}?tenant=${novaMotion['x-erp4us-tenant']}&organization=${novaMotion['x-erp4us-organization']}`;
      await expect(link).toHaveAttribute('href', target);
      const batchRequests: string[] = [];
      const recordBatch = (request: Request) => {
        if (batchPath.test(request.url())) batchRequests.push(request.method());
      };
      page.on('request', recordBatch);
      try {
        const ownerRead = () =>
          page.waitForResponse(
            (response) =>
              batchPath.test(response.url()) &&
              response.request().method() === 'GET',
          );
        const [opened] = await Promise.all([ownerRead(), link.press('Enter')]);
        expect(opened.status()).toBe(200);
        expect(new URL(opened.url()).pathname).toBe(
          `/v1/procurement/proposals/by-plan/${batch.plan_id}/purchase-orders`,
        );
        for (const [header, value] of Object.entries(novaMotion))
          expect(opened.request().headers()[header]).toBe(value);
        await expect(page).toHaveURL(target);
        const main = page.getByRole('main');
        await expect(main).toContainText(batch.batch_id);

        await forgetWorkspaceSignIn(page);
        await page.reload();
        await expect(main).toContainText(
          'Sign in to open this issued purchase review.',
        );
        await expect(main).not.toContainText(batch.batch_id);
        await openWorkspaceAccess(page, { keyboard: true });
        const [reopened] = await Promise.all([
          ownerRead(),
          page
            .getByRole('button', { name: 'Sign in with Keycloak' })
            .press('Enter'),
        ]);
        expect(reopened.status()).toBe(200);
        await expect(page).toHaveURL(target);
        await expect(main).toContainText(batch.batch_id);
        await expect(
          issued.getByRole('row').filter({ hasText: 'NM-ENDPLATE' }),
        ).toContainText('12 EA');
        expect(batchRequests).toEqual(['GET', 'GET']);
      } finally {
        page.off('request', recordBatch);
      }
    });
    if (receiptProbe) {
      await test.step('Verify both receipt owners with real OIDC, a lost reply and a new session', () =>
        verifyReceiptOwners(browser, login, batch));
    }
    if (receiptBrowser) {
      const walkthrough = execution
        ? executionWalkthrough(browser, login, origin, id, line.id)
        : undefined;
      await test.step('Receive all issued material through the browser, including recovery after a lost reply', () =>
        verifyReceiptBrowser(browser, login, number, {
          baseURL: origin,
          afterPartial: walkthrough?.afterPartialReceipt,
          splitRails: execution,
        }));
      if (walkthrough) {
        await test.step(
          'Release and complete three exact runs through distinct actors',
          walkthrough.manufacture,
        );
        await test.step(
          'Reject partial dispatch, ship all ten and reopen the committed posting',
          walkthrough.dispatch,
        );
      }
    }
  }
});
