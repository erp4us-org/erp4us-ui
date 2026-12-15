import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import { capture, test } from './support/ui-audit';
import {
  holdWorkspaceAccessOnLoad,
  openWorkspaceSearch,
  setWorkspaceLanguage,
} from './support/workspace-preferences';
import { fixtureAuthorizationRedirect } from './support/fixture-provider';
import { workspaceSearchTrigger } from './support/workspace-search';

// Technical ID entry sits in a disclosure; the Sales line link comes first.
async function openTechnicalIds(page: Page) {
  const entry = page.locator('details:has(#shortages-plan)');
  if (!(await entry.evaluate((node) => (node as HTMLDetailsElement).open)))
    await entry.locator('summary').click();
}

const tenant = 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5';
const organization = '3e793fb5-75a7-45f6-8f66-45a58fcec674';
const otherTenant = '7ce39b13-bd32-46be-8cf5-e2f2341dd853';
const otherOrganization = '50c1473d-dfcc-4285-9f93-5d4637b06ca5';
const order = '242a290f-4bbc-438e-aefe-e3697a8bcd16';
const line = 'f77b278a-9b67-4c7e-b8ca-04ce05e84fb8';
const plan = 'bab4121a-fff3-4f06-ba4a-0f38e73bbd51';
const sourceEvent = '6ed2ef3a-ebe6-4748-81d1-ca06399fd826';
const reservationPath = `/v1/inventory/reservations/${order}/${line}`;
const sourcePath = `${reservationPath}/material-plan`;
const shortagePath = `${sourcePath}/${plan}/shortages`;
const allocationPath = `${sourcePath}/${plan}/current-leaf-allocation`;
const reservationPage = `/sales/orders/${order}/reservations/${line}?tenant=${tenant}&organization=${organization}`;
const historicalHeading = 'Historical shortages at netting time';
const allocationHeading = 'Observed current allocation';
const expectedSupplyHeading = 'Expected supply · issued purchase lines';
const receivedSupplyHeading = 'Received supply';
const purchasePath = `/v1/procurement/proposals/by-plan/${plan}/purchase-orders/expected-supply?sku=NM-ENDPLATE`;
const purchaseButton = 'Check purchase evidence · NM-ENDPLATE';

const root = { sku: 'NM-1000', revision: 'A' };
const leaf = {
  sku: 'NM-ENDPLATE',
  requested: '20',
  reserved: '8',
  uncovered: '12',
  parent_paths: [
    [root, { sku: 'NM-1100', revision: 'A' }],
    [root, { sku: 'NM-1200', revision: 'B' }],
  ],
};
const frozen = {
  basis: 'frozen_net_plan',
  order_id: order,
  line_id: line,
  plan_id: plan,
  sku: root.sku,
  product_revision: root.revision,
  created_at: '2026-12-05T13:00:00Z',
  source_event_id: sourceEvent,
  material_plan_path: sourcePath,
  unit: 'EA',
  current_allocation: 'not_evaluated',
  expected_open_purchase_supply: 'not_evaluated',
  shortages: [leaf],
};
const observed = {
  order_id: order,
  line_id: line,
  plan_id: plan,
  sku: root.sku,
  product_revision: root.revision,
  observed_at: '2026-12-05T13:15:00Z',
  unit: 'EA',
  allocation: {
    state: 'observed',
    leaves: [
      {
        sku: leaf.sku,
        required_pieces: '20',
        held_pieces: '14',
        missing_pieces: '6',
      },
    ],
  },
};
const issuedLine = {
  purchase_order_id: 'b6cedb17-31fc-4746-ad00-50e7c856885d',
  purchase_line_id: '8d8955ff-fdb5-454d-854e-db83e26a44d8',
  sku: leaf.sku,
  revision: null,
  unit: 'EA',
  ordered_pieces: '4',
  delivery: {
    status: 'confirmed',
    confirmed_delivery_date: '2026-12-10',
    confirmation_revision: 2,
    recorded_at: '2026-12-05T13:12:00Z',
  },
};
const purchaseEvidence = {
  plan_id: plan,
  sku: leaf.sku,
  batch_id: '4ce70f7d-1c4f-4f4a-9a9b-99d41bbbdee5',
  issued_at: '2026-12-05T13:05:00Z',
  observed_at: '2026-12-05T13:20:00Z',
  balance_status: 'unavailable',
  outstanding_pieces: null,
  lines: [issuedLine],
};
const lineDatesPath = `/v2/procurement/proposals/by-plan/${plan}/purchase-orders/${issuedLine.purchase_order_id}/lines/${issuedLine.purchase_line_id}/supplier-confirmation`;
const lineDates = {
  revision: issuedLine.delivery.confirmation_revision,
  confirmed_delivery_date: issuedLine.delivery.confirmed_delivery_date,
  requested_delivery: {
    date: '2026-12-07',
    actor_id: '9545cf40-a81a-4aeb-84e8-496aabf246ad',
    terms_revision: 3,
  },
};
const checkpointPath = `${sourcePath}/purchase-orders/${issuedLine.purchase_order_id}/lines/${issuedLine.purchase_line_id}/receipts/checkpoint`;
const checkpointMarker = {
  'X-Erp4us-Purchase-Receipt-Checkpoint-Fixture': '1',
};
const receiptGrants = [
  'inventory.purchase-receipt.read',
  'procurement.purchase-order.receipt-source.read',
];
const committedCheckpoint = {
  tenant_id: tenant,
  organization_id: organization,
  order_id: order,
  line_id: line,
  plan_id: plan,
  purchase_order_id: issuedLine.purchase_order_id,
  purchase_line_id: issuedLine.purchase_line_id,
  sku: issuedLine.sku,
  revision: issuedLine.revision,
  unit: 'EA',
  accepted_pieces: '8',
  through_receipt_sequence: 1,
  observed_at: '2026-12-05T13:21:00Z',
  completeness: 'complete',
};

async function signIn(
  page: Page,
  allocation = false,
  purchase = false,
  checkpointGrants?: string[],
) {
  const permissions = [
    'manufacturing.plan.read',
    'inventory.material-plan.read',
    'inventory.reservation.read',
    'inventory.production-readiness.read',
    'procurement.purchase-order.read',
    ...(checkpointGrants ?? []),
  ];
  await page.route('**/v1/session', (route) =>
    route.fulfill({
      json: {
        grants: [
          { tenant_id: tenant, organization_id: organization, permissions },
          {
            tenant_id: tenant,
            organization_id: otherOrganization,
            permissions: ['inventory.material-plan.read'],
          },
          {
            tenant_id: otherTenant,
            organization_id: otherOrganization,
            permissions: permissions.slice(0, 2),
          },
        ],
      },
    }),
  );
  if (allocation || purchase) {
    // Exercise the existing sign-in flow with a synthetic browser provider.
    const issuer = 'https://127.0.0.1:9443/realms/erp4us-preview';
    await page.route('**/demo-oidc.json', (route) =>
      route.fulfill({
        json: {
          issuer,
          clientId: 'erp4us-workspace',
          currentLeafAllocation: allocation,
          purchaseSupplyEvidence: purchase,
          purchaseReceiptCheckpointFixture: checkpointGrants !== undefined,
        },
      }),
    );
    await page.route(`${issuer}/protocol/openid-connect/auth?**`, (route) => {
      const request = new URL(route.request().url());
      const location = fixtureAuthorizationRedirect(
        request.href,
        request.searchParams.get('redirect_uri') ?? '',
        'synthetic-code',
      );
      return route.fulfill({ status: 302, headers: { location } });
    });
    await page.route(`${issuer}/protocol/openid-connect/token`, (route) =>
      route.fulfill({
        headers: { 'Access-Control-Allow-Origin': 'http://127.0.0.1:4200' },
        json: {
          access_token: 'synthetic-material-planner',
          token_type: 'Bearer',
        },
      }),
    );
  }
  await holdWorkspaceAccessOnLoad(page);
  await page.goto('/local-access');
  if (allocation || purchase) {
    const signInButton = page.getByRole('button', {
      name: 'Sign in with Keycloak',
    });
    await expect(signInButton).toBeVisible();
    await capture(page, 'oidc-sign-in-entry');
    await signInButton.click();
  } else {
    await page.getByLabel('Demo token').fill('synthetic-material-planner');
    await page.getByRole('button', { name: 'Use for this session' }).click();
  }
  await expect(workspaceSearchTrigger(page)).toBeVisible();
}

async function mockCheckpointIssuance(
  page: Page,
  lines = [{ ...issuedLine, ordered_pieces: '12' }],
) {
  await page.route(`**${shortagePath}`, (route) =>
    route.fulfill({ json: frozen }),
  );
  await page.route(`**${purchasePath}`, (route) =>
    route.fulfill({ json: { ...purchaseEvidence, lines } }),
  );
}

async function usePlanForm(page: Page) {
  await openWorkspaceSearch(page);
  await page.getByRole('link', { name: 'Explain material shortages' }).click();
  await openTechnicalIds(page);
  await page.getByLabel('Sales order ID').fill(order);
  await page.getByLabel('Sales line ID').fill(line);
  await page.getByLabel('Inventory plan ID').fill(plan);
}

test('fixture: the German workspace goal shows committed receipts by exact line without calculating a balance', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await mockCheckpointIssuance(page);
  const methods: string[] = [];
  await page.route('**/v1/inventory/**/receipts/**', (route) => {
    const request = route.request();
    methods.push(request.method());
    expect(new URL(request.url()).pathname).toBe(checkpointPath);
    const headers = request.headers();
    if (request.method() === 'HEAD') {
      expect(headers.authorization).toBeUndefined();
      expect(headers['x-erp4us-tenant']).toBeUndefined();
      expect(headers['x-erp4us-organization']).toBeUndefined();
      expect(headers.referer).toBeUndefined();
      return route.fulfill({ status: 204, headers: checkpointMarker });
    }
    expect(request.method()).toBe('GET');
    expect(headers.authorization).toBe('Bearer synthetic-material-planner');
    expect(headers['x-erp4us-tenant']).toBe(tenant);
    expect(headers['x-erp4us-organization']).toBe(organization);
    return route.fulfill({
      headers: checkpointMarker,
      json: committedCheckpoint,
    });
  });
  await signIn(page, false, true, receiptGrants);
  const goal = await openWorkspaceSearch(page);
  await goal.fill(`Explain material shortages ${order} ${line} ${plan}`);
  await goal.press('Enter');
  await page.getByRole('button', { name: purchaseButton }).press('Enter');
  await setWorkspaceLanguage(page, 'de');
  const help = page.getByRole('button', { name: 'Hilfe zum Bereich' });
  await help.press('Enter');
  await expect(
    page.getByRole('complementary', {
      name: 'Hilfe zu Materialfehlmengen und erwartetem Zulauf',
    }),
  ).toContainText(
    /Erwarteter Zulauf ist kein tatsächlich eingegangener Bestand/,
  );
  await page.keyboard.press('Escape');
  await expect(help).toBeFocused();
  const purchase = page.locator('erp-purchase-supply');
  const read = purchase.getByRole('button', {
    name: 'Wareneingangs-Testdaten für Position prüfen · NM-ENDPLATE · 1',
  });
  await expect(read).toBeVisible();
  expect(methods).toEqual([]);
  await read.press('Enter');
  await expect(read).toBeFocused();
  await expect(purchase.getByText('12 EA', { exact: true })).toBeVisible();
  await expect(purchase.getByText('8 EA', { exact: true })).toBeVisible();
  await expect(
    purchase.locator(`time[datetime="${committedCheckpoint.observed_at}"]`),
  ).toBeVisible();
  await expect(purchase.getByText(/Bestellrest.*unbekannt/)).toHaveCount(2);
  await expect(purchase.getByText('4 EA', { exact: true })).toHaveCount(0);
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 320);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(methods).toEqual(['HEAD', 'GET']);
  await setWorkspaceLanguage(page, 'en');
  await page.getByLabel('Company and organization').selectOption({ index: 2 });
  await expect(purchase).toHaveCount(0);
});

test('fixture: the classic shortage view keeps accepted quantity unknown for denied, foreign, missing, stale or incomplete evidence', async ({
  page,
}) => {
  await mockCheckpointIssuance(page);
  const emptyCheckpoint = {
    ...committedCheckpoint,
    accepted_pieces: '0',
    through_receipt_sequence: 0,
    observed_at: purchaseEvidence.observed_at,
  };
  const cases = [
    { status: 200, json: emptyCheckpoint, text: /shows accepted receipts/ },
    { status: 200, json: committedCheckpoint, text: /shows accepted receipts/ },
    {
      status: 200,
      json: {
        ...committedCheckpoint,
        accepted_pieces: '0',
        through_receipt_sequence: 0,
      },
      text: /checkpoint is stale/,
    },
    { status: 403, text: /Access to the receipt checkpoint is denied/ },
    {
      status: 404,
      text: /No checkpoint is available for this exact issued line/,
    },
    ...[
      { tenant_id: otherTenant },
      { organization_id: otherOrganization },
      { line_id: order },
      { purchase_line_id: line },
    ].map((foreign) => ({
      status: 200,
      json: { ...committedCheckpoint, ...foreign },
      text: /No verifiable receipt checkpoint/,
    })),
    {
      status: 200,
      json: { ...committedCheckpoint, observed_at: frozen.created_at },
      text: /checkpoint is stale/,
    },
    {
      status: 200,
      json: { ...committedCheckpoint, completeness: 'unknown' },
      text: /checkpoint is incomplete/,
    },
    {
      status: 206,
      json: committedCheckpoint,
      text: /checkpoint is incomplete/,
    },
  ];
  let reads = 0;
  const purchase = page.locator('erp-purchase-supply');
  const receiptNotice = purchase.getByRole('status').last();
  await page.route(`**${checkpointPath}`, async (route) => {
    if (route.request().method() === 'HEAD')
      return route.fulfill({ status: 204, headers: checkpointMarker });
    expect(route.request().method()).toBe('GET');
    // Consecutive responses can show the same text. Observe the loading state
    // before fulfilling this GET so the previous result cannot pass the check.
    await expect(receiptNotice).toContainText(
      'Checking the Inventory receipt fixture.',
    );
    const { status, json } = cases[reads++] ?? {
      status: 200,
      json: emptyCheckpoint,
    };
    return route.fulfill({ status, json, headers: checkpointMarker });
  });
  await signIn(page, false, true, receiptGrants);
  await usePlanForm(page);
  await openTechnicalIds(page);
  await page.getByLabel('Inventory plan ID').press('Enter');
  await page.getByRole('button', { name: purchaseButton }).press('Enter');
  const read = purchase.getByRole('button', {
    name: 'Check receipt fixture for issued line · NM-ENDPLATE · 1',
  });
  const checkReceipt = async (text: RegExp) => {
    const finished = page.waitForResponse(
      (response) =>
        response.url().endsWith(checkpointPath) &&
        response.request().method() === 'GET',
    );
    await read.press('Enter');
    await finished;
    await expect(receiptNotice).toContainText(text);
  };
  for (const [index, { text }] of cases.entries()) {
    await checkReceipt(text);
    await expect(purchase.getByText('12 EA', { exact: true })).toBeVisible();
    await expect(purchase.getByText('8 EA', { exact: true })).toHaveCount(
      index === 1 ? 1 : 0,
    );
    await expect(purchase.getByText('0 EA', { exact: true })).toHaveCount(
      index === 0 ? 1 : 0,
    );
  }
  expect(reads).toBe(cases.length);
  await page.getByRole('button', { name: purchaseButton }).press('Enter');
  await expect(receiptNotice).toHaveText(
    'Accepted receipt quantity is unknown.',
  );
  await checkReceipt(/checkpoint is stale/);
  await expect(purchase.getByText('0 EA', { exact: true })).toHaveCount(0);
  expect(reads).toBe(cases.length + 1);
});

for (const gate of ['missing grant', 'no linked line', 'unmarked route']) {
  test(`fixture: no checkpoint GET with ${gate}`, async ({ page }) => {
    await mockCheckpointIssuance(
      page,
      gate === 'no linked line' ? [] : undefined,
    );
    const methods: string[] = [];
    await page.route(`**${checkpointPath}`, (route) => {
      methods.push(route.request().method());
      return route.fulfill({ status: 204 });
    });
    await signIn(
      page,
      false,
      true,
      gate === 'missing grant' ? receiptGrants.slice(0, 1) : receiptGrants,
    );
    await usePlanForm(page);
    await openTechnicalIds(page);
    await page.getByLabel('Inventory plan ID').press('Enter');
    await page.getByRole('button', { name: purchaseButton }).press('Enter');
    const read = page.getByRole('button', { name: /Check receipt fixture/ });
    if (gate === 'unmarked route') {
      await read.press('Enter');
      await expect(
        page.getByText(/No verifiable receipt checkpoint/),
      ).toBeVisible();
      expect(methods).toEqual(['HEAD']);
    } else {
      await expect(
        page.getByText(
          gate === 'missing grant'
            ? /Access to the receipt checkpoint is denied/
            : /No matching issued lines/,
        ),
      ).toBeVisible();
      await expect(read).toHaveCount(0);
      expect(methods).toEqual([]);
    }
  });
}

test('fixture: a workspace goal reads shared historical demand once, with keyboard-accessible paths', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const [first, alternative] = leaf.parent_paths;
  const nested = { sku: 'NM-1110', revision: 'A' };
  const shortage = {
    ...leaf,
    parent_paths: [
      [...first, nested],
      [...first, { ...nested, revision: 'B' }],
      [...alternative, nested],
    ],
  };
  const methods: string[] = [];
  await page.route('**/v1/procurement/**', (route) => {
    methods.push(route.request().method());
    return route.abort();
  });
  await page.route('**/v1/inventory/**', (route) => {
    methods.push(route.request().method());
    expect(new URL(route.request().url()).pathname).toBe(shortagePath);
    expect(route.request().headers()['x-erp4us-tenant']).toBe(tenant);
    expect(route.request().headers()['x-erp4us-organization']).toBe(
      organization,
    );
    return route.fulfill({ json: { ...frozen, shortages: [shortage] } });
  });
  await signIn(page);
  const goal = await openWorkspaceSearch(page);
  await goal.fill('Explain material shortages');
  await goal.press('Enter');
  await expect(page.getByLabel('Inventory plan ID')).toBeAttached();
  expect(methods).toEqual([]);
  // The goal navigated and closed the search; the exact IDs go in again.
  await openWorkspaceSearch(page);
  await goal.fill(`Explain material shortages ${order} ${line} ${plan}`);
  await goal.press('Enter');
  await expect(page).toHaveURL(/\/material-shortages$/);
  const result = page.getByRole('region', {
    name: 'Historical shortages at netting time',
  });
  await expect(
    result.getByRole('heading', { name: leaf.sku, exact: true }),
  ).toHaveCount(1);
  await expect(result.locator('dl dt')).toHaveText([
    'Required',
    'Held',
    'Missing',
  ]);
  await expect(result.locator('dl dd')).toHaveText(['20 EA', '8 EA', '12 EA']);
  const paths = result.getByRole('list', {
    name: 'Affected assembly paths (frozen plan)',
  });
  const rootAssembly = paths.getByText('NM-1000 / A', { exact: true });
  const firstAssembly = paths.getByText('NM-1100 / A', { exact: true });
  const alternateRevision = paths.getByText('NM-1110 / B', { exact: true });
  const alternativeAssembly = paths.getByText('NM-1200 / B', { exact: true });
  const leafReferences = paths.getByText('Shortage component: NM-ENDPLATE', {
    exact: true,
  });
  await expect(firstAssembly).toHaveCount(1);
  await expect(
    paths.getByText('NM-1110 / A', { exact: true }).first(),
  ).toBeVisible();
  await expect(leafReferences.filter({ visible: true })).toHaveCount(1);
  await rootAssembly.focus();
  await page.keyboard.press('Tab');
  await expect(firstAssembly).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(
    paths.getByText('NM-1110 / A', { exact: true }).first(),
  ).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(alternateRevision).toBeFocused();
  await page.keyboard.press('Space');
  await expect(alternateRevision).toBeFocused();
  await expect(leafReferences.filter({ visible: true })).toHaveCount(2);
  await page.keyboard.press('Tab');
  await expect(alternativeAssembly).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await expect(
    paths.getByText('NM-1110 / A', { exact: true }).last(),
  ).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(leafReferences.filter({ visible: true })).toHaveCount(3);
  await expect(result.getByText('12 EA', { exact: true })).toHaveCount(1);
  await expect(paths.getByRole('link')).toHaveCount(0);
  await expect(paths.getByText(/\d+ EA/)).toHaveCount(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await rootAssembly.press('Enter');
  await expect(rootAssembly).toBeFocused();
  await expect(firstAssembly).toBeHidden();
  await page.keyboard.press('Tab');
  const linear = result.getByText('Read paths in order · NM-ENDPLATE');
  await expect(linear).toBeFocused();
  await page.keyboard.press('Space');
  const orderedPaths = result.getByRole('list', {
    name: 'Read paths in order',
  });
  await expect(orderedPaths).toBeVisible();
  const steps = orderedPaths.getByRole('list');
  await expect(steps).toHaveCount(shortage.parent_paths.length);
  for (const [index, path] of shortage.parent_paths.entries()) {
    await expect(steps.nth(index).getByRole('listitem')).toHaveText([
      ...path.map(({ sku, revision }) => `${sku} / ${revision}`),
      leaf.sku,
    ]);
  }
  await expect(result.getByText('12 EA', { exact: true })).toHaveCount(1);
  await expect(page.getByText(sourceEvent)).toBeHidden();
  await page.getByText('Source: frozen Inventory material plan').press('Enter');
  await expect(page.getByText(sourceEvent)).toBeVisible();
  await expect(page.locator('time')).toHaveAttribute(
    'datetime',
    frozen.created_at,
  );
  await expect(
    page.getByRole('link', { name: 'Open source material plan' }),
  ).toHaveAttribute('href', reservationPage);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await expect(
    page.getByRole('region', { name: allocationHeading }),
  ).toContainText('Current allocation is unavailable in this runtime');
  await expect(
    page.getByRole('region', { name: expectedSupplyHeading }),
  ).toContainText('Purchase evidence is unavailable in this runtime');
  expect(methods).toEqual(['GET']);

  await page.getByLabel('Company and organization').selectOption({ index: 1 });
  await expect(result).toHaveCount(0);
  await expect(
    page.getByText('Access to shortage evidence is denied', { exact: false }),
  ).toBeVisible();
  await openWorkspaceSearch(page);
  await goal.fill(`Explain material shortages ${order} ${line} ${plan}`);
  await goal.press('Enter');
  await expect(page.locator('#workspace-goal-notice')).toContainText(
    'not available',
  );
  expect(methods).toEqual(['GET']);
});

test('fixture: classic navigation reads the exact saved plan and preserves partial evidence', async ({
  page,
}) => {
  await page.route(`**${reservationPath}`, (route) =>
    route.fulfill({
      json: {
        order_id: order,
        line_id: line,
        sku: root.sku,
        product_revision: root.revision,
        requested: '10',
        reserved: '0',
        outstanding: '10',
        unit: 'EA',
        source_event_id: sourceEvent,
      },
    }),
  );
  await page.route(`**${sourcePath}`, (route) =>
    route.fulfill({
      json: {
        id: plan,
        order_id: order,
        line_id: line,
        production: [],
        materials: [],
      },
    }),
  );
  await page.route(`**${sourcePath}/procurement-handoff`, (route) =>
    route.fulfill({ status: 404 }),
  );
  let historicalReads = 0;
  await page.route(`**${shortagePath}`, (route) =>
    route.fulfill({
      json:
        historicalReads++ === 0
          ? { ...frozen, shortages: [{ ...leaf, parent_paths: null }] }
          : frozen,
    }),
  );
  await page.route(`**${allocationPath}`, (route) =>
    route.fulfill({ json: observed }),
  );
  let purchaseReads = 0;
  await page.route('**/expected-supply?**', (route) => {
    const url = new URL(route.request().url());
    expect(url.pathname + url.search).toBe(purchasePath);
    expect(route.request().method()).toBe('GET');
    purchaseReads++;
    return route.fulfill({ json: purchaseEvidence });
  });
  await signIn(page, true, true);
  await usePlanForm(page);
  await openTechnicalIds(page);
  await page.getByLabel('Inventory plan ID').press('Enter');
  await expect(
    page.getByRole('heading', { name: historicalHeading }),
  ).toBeFocused();
  const history = page.getByRole('region', { name: historicalHeading });
  const paths = history.getByRole('list', {
    name: 'Affected assembly paths (frozen plan)',
  });
  await expect(
    history.getByText(
      'Pinned assembly paths are unavailable for this saved plan.',
    ),
  ).toBeVisible();
  await expect(paths).toHaveCount(0);
  await expect(history.getByText('12 EA', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Open source material plan' }).click();
  await expect(page).toHaveURL(reservationPage);
  await page
    .getByRole('main')
    .getByRole('link', { name: 'Explain material shortages' })
    .click();
  await expect(page).toHaveURL(
    new RegExp(`/material-shortages/${order}/${line}/${plan}$`),
  );
  await expect(paths.getByText('NM-1100 / A', { exact: true })).toBeVisible();
  await paths.getByText('NM-1200 / B', { exact: true }).click();
  await expect(
    paths
      .getByText('Shortage component: NM-ENDPLATE', { exact: true })
      .filter({ visible: true }),
  ).toHaveCount(2);
  await expect(history.getByText('12 EA', { exact: true })).toBeVisible();
  const current = page.getByRole('region', { name: allocationHeading });
  await expect(current.getByText('14 EA', { exact: true })).toBeVisible();
  expect(purchaseReads).toBe(0);
  await page.getByRole('button', { name: purchaseButton }).click();
  await expect(page.getByText('4 EA', { exact: true })).toBeVisible();
  await expect(page.getByText(issuedLine.purchase_line_id)).toBeHidden();
  expect(purchaseReads).toBe(1);
});

test('fixture: distinguishes denied, missing, stale and unavailable evidence and can retry', async ({
  page,
}) => {
  const responses = [
    { status: 403 },
    { status: 404 },
    { status: 409 },
    { status: 503 },
    { json: { ...frozen, shortages: [leaf, leaf] } },
    { json: { ...frozen, plan_id: order } },
    {
      json: {
        ...frozen,
        shortages: [{ ...leaf, parent_paths: [[{ ...root, revision: 'B' }]] }],
      },
    },
    { json: { ...frozen, shortages: [] } },
  ];
  let readCount = 0;
  await page.route(`**${shortagePath}`, (route) => {
    expect(route.request().method()).toBe('GET');
    return route.fulfill(responses[readCount++]);
  });
  await signIn(page);
  await usePlanForm(page);
  const read = page.getByRole('button', { name: 'Read frozen shortages' });
  for (const message of [
    'Access to shortage evidence is denied',
    'No frozen plan is available',
    'The selected plan ID no longer matches',
    'Inventory could not provide verifiable shortage evidence',
    'Inventory could not provide verifiable shortage evidence',
    'Inventory could not provide verifiable shortage evidence',
    'Inventory could not provide verifiable shortage evidence',
  ]) {
    const finished = page.waitForResponse((response) =>
      response.url().endsWith(shortagePath),
    );
    await read.click();
    await finished;
    await expect(page.getByRole('main').getByRole('status')).toContainText(
      message,
    );
    await expect(
      page.getByRole('region', {
        name: 'Historical shortages at netting time',
      }),
    ).toHaveCount(0);
  }
  await read.click();
  await expect(
    page.getByText('This plan had no uncovered leaf material at netting time.'),
  ).toBeVisible();
  await expect(
    page.getByText(/does not establish build readiness/),
  ).toBeVisible();
  await expect(page.getByLabel('Inventory plan ID')).toHaveValue(plan);

  await openTechnicalIds(page);
  await page.getByLabel('Inventory plan ID').fill(order);
  await expect(
    page.getByRole('region', { name: 'Historical shortages at netting time' }),
  ).toHaveCount(0);
  expect(readCount).toBe(responses.length);

  await page.getByLabel('Company and organization').selectOption({ index: 2 });
  await expect(page.getByLabel('Inventory plan ID')).toHaveValue('');
  await expect(
    page.getByText('This plan had no uncovered leaf material at netting time.'),
  ).toHaveCount(0);
  expect(readCount).toBe(responses.length);
});

test('fixture: a workspace read preserves the frozen quantities beside current allocation and discards a pending observation on scope change', async ({
  page,
}) => {
  if (!test.info().project.metadata.uiAuditSourceSha)
    await page.setViewportSize({ width: 360, height: 800 });
  await page.route(`**${shortagePath}`, (route) =>
    route.fulfill({ json: frozen }),
  );
  let releasePending = () => {};
  const delayed = new Promise<void>((resolve) => {
    releasePending = resolve;
  });
  let reads = 0;
  await page.route(`**${allocationPath}`, async (route) => {
    expect(route.request().method()).toBe('GET');
    expect(route.request().headers()['x-erp4us-tenant']).toBe(tenant);
    expect(route.request().headers()['x-erp4us-organization']).toBe(
      organization,
    );
    if (++reads === 2) await delayed;
    await route.fulfill({ json: observed });
  });
  await signIn(page, true);
  const goal = await openWorkspaceSearch(page);
  await goal.fill(`Explain material shortages ${order} ${line} ${plan}`);
  await goal.press('Enter');
  const history = page.getByRole('region', { name: historicalHeading });
  const current = page.getByRole('region', { name: allocationHeading });
  await expect(history.getByText('20 EA', { exact: true })).toBeVisible();
  await expect(history.getByText('8 EA', { exact: true })).toBeVisible();
  await expect(history.getByText('12 EA', { exact: true })).toBeVisible();
  for (const pieces of ['20 EA', '14 EA', '6 EA']) {
    await expect(current.getByText(pieces, { exact: true })).toBeVisible();
  }
  const snapshot = page.locator('details').filter({
    has: page.getByText('Inventory allocation snapshot', { exact: true }),
  });
  await expect(snapshot.locator('time')).toBeHidden();
  await snapshot.locator('summary').press('Enter');
  await expect(snapshot.getByText(plan)).toBeVisible();
  await expect(snapshot.getByText('NM-1000 / A')).toBeVisible();
  await expect(snapshot.locator('time')).toHaveAttribute(
    'datetime',
    observed.observed_at,
  );
  await capture(page, 'material-shortages-and-allocation');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  const pending = page.waitForRequest((request) =>
    request.url().endsWith(allocationPath),
  );
  await openTechnicalIds(page);
  await page.getByRole('button', { name: 'Read frozen shortages' }).click();
  await pending;
  await expect(current.getByRole('status')).toContainText(
    'Reading the Inventory allocation snapshot',
  );
  await page.getByLabel('Company and organization').selectOption({ index: 2 });
  await expect(current).toHaveCount(0);
  await expect(history).toHaveCount(0);
  releasePending();
  await openWorkspaceSearch(page);
  await goal.fill(`Explain material shortages ${order} ${line} ${plan}`);
  await goal.press('Enter');
  await expect(history.getByText('8 EA', { exact: true })).toBeVisible();
  await expect(current.getByRole('status')).toContainText(
    'Access to current allocation is denied',
  );
  await expect(current.getByText('14 EA', { exact: true })).toHaveCount(0);
  expect(reads).toBe(2);
});

test('fixture: stale, unavailable and partial snapshots do not replace the historical record', async ({
  page,
}) => {
  const responses = [
    { status: 403 },
    { status: 409 },
    { status: 404 },
    { status: 503 },
    { json: { ...observed, observed_at: '2026-12-05T12:59:59Z' } },
    { json: { ...observed, product_revision: 'B' } },
    {
      json: {
        ...observed,
        allocation: {
          state: 'observed',
          leaves: [{ ...observed.allocation.leaves[0], missing_pieces: '0' }],
        },
      },
    },
    ...['missing_structure', 'not_waiting', 'execution_started'].map(
      (reason) => ({
        json: { ...observed, allocation: { state: 'unavailable', reason } },
      }),
    ),
    { json: observed },
  ];
  await page.route(`**${shortagePath}`, (route) =>
    route.fulfill({ json: frozen }),
  );
  let reads = 0;
  await page.route(`**${allocationPath}`, (route) =>
    route.fulfill(responses[reads++]),
  );
  await signIn(page, true);
  await usePlanForm(page);
  const read = page.getByRole('button', { name: 'Read frozen shortages' });
  const current = page.getByRole('region', { name: allocationHeading });
  for (const message of [
    /access to current allocation is denied/i,
    /evidence is stale/,
    /could not provide verifiable current allocation/,
    /could not provide verifiable current allocation/,
    /evidence is stale/,
    /could not provide verifiable current allocation/,
    /could not provide verifiable current allocation/,
    /pinned structure is missing/,
    /released or unlinked/,
    /production or consumption is recorded/,
  ]) {
    const finished = page.waitForResponse((response) =>
      response.url().endsWith(allocationPath),
    );
    await read.click();
    await finished;
    await expect(current.getByRole('status')).toContainText(message);
    await expect(current.getByRole('heading', { name: leaf.sku })).toHaveCount(
      0,
    );
    await expect(
      page
        .getByRole('region', { name: historicalHeading })
        .getByText('8 EA', { exact: true }),
    ).toBeVisible();
  }
  const snapshot = page.locator('details').filter({
    has: page.getByText('Inventory allocation snapshot', { exact: true }),
  });
  await expect(snapshot.locator('time')).toBeHidden();
  await snapshot.locator('summary').press('Enter');
  await expect(snapshot.locator('time')).toHaveAttribute(
    'datetime',
    observed.observed_at,
  );
  await read.click();
  await expect(current.getByText('14 EA', { exact: true })).toBeVisible();
  expect(reads).toBe(responses.length);
});

test('fixture: one keyboard read per shared shortage preserves both Inventory lanes and clears on scope change', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  let releasePending = () => {};
  const delayed = new Promise<void>((resolve) => {
    releasePending = resolve;
  });
  let reads = 0;
  await page.route('**/v1/{inventory,procurement}/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    expect(request.method()).toBe('GET');
    if (url.pathname === shortagePath) {
      return route.fulfill({ json: frozen });
    }
    expect(request.headers()['x-erp4us-tenant']).toBe(tenant);
    expect(request.headers()['x-erp4us-organization']).toBe(organization);
    if (url.pathname === allocationPath) {
      return route.fulfill({ json: observed });
    }
    expect(url.pathname + url.search).toBe(purchasePath);
    if (++reads === 2) await delayed;
    await route.fulfill({ json: purchaseEvidence });
  });
  await signIn(page, true, true);
  const goal = await openWorkspaceSearch(page);
  await goal.fill('Explain material shortages');
  await goal.press('Enter');
  await expect(page.getByLabel('Inventory plan ID')).toBeAttached();
  await expect(page.getByRole('button', { name: purchaseButton })).toHaveCount(
    0,
  );
  expect(reads).toBe(0);

  const exactGoal = `Explain material shortages ${order} ${line} ${plan}`;
  await openWorkspaceSearch(page);
  await goal.fill(exactGoal);
  await goal.press('Enter');
  const history = page.getByRole('region', { name: historicalHeading });
  const current = page.getByRole('region', { name: allocationHeading });
  const expected = page.getByRole('region', { name: expectedSupplyHeading });
  const received = page.getByRole('region', { name: receivedSupplyHeading });
  const paths = history.getByRole('list', {
    name: 'Affected assembly paths (frozen plan)',
  });
  const purchase = expected.locator('erp-purchase-supply');
  const read = purchase.getByRole('button', { name: purchaseButton });
  await expect(read).toHaveCount(1);
  await expect(current.getByText('6 EA', { exact: true })).toBeVisible();
  expect(reads).toBe(0);
  await paths.getByText('NM-1200 / B', { exact: true }).press('Enter');
  await expect(
    paths
      .getByText('Shortage component: NM-ENDPLATE', { exact: true })
      .filter({ visible: true }),
  ).toHaveCount(2);
  await read.press('Enter');
  await expect(read).toBeFocused();
  await expect(purchase.getByText('4 EA', { exact: true })).toHaveCount(1);
  await expect(
    purchase.getByText(/the open balance is unavailable/),
  ).toBeVisible();
  await expect(purchase.getByText(/not a delivery guarantee/)).toBeVisible();
  await expect(received).toContainText('This view has no receipt evidence');
  await expect(received.getByText(/\d+ EA/)).toHaveCount(0);
  await expect(purchase.getByText(issuedLine.purchase_line_id)).toBeHidden();
  await expect(purchase.getByText(purchaseEvidence.batch_id)).toBeHidden();
  await expect(
    purchase.locator(`time[datetime="${purchaseEvidence.observed_at}"]`),
  ).toBeHidden();
  const lineSource = purchase.getByText('Issued line references · 1');
  await lineSource.press('Enter');
  await expect(lineSource).toBeFocused();
  await purchase
    .getByText('Procurement issued purchase batch · NM-ENDPLATE')
    .press('Enter');
  for (const reference of [
    plan,
    leaf.sku,
    purchaseEvidence.batch_id,
    issuedLine.purchase_order_id,
    issuedLine.purchase_line_id,
  ]) {
    await expect(purchase.getByText(reference, { exact: true })).toBeVisible();
  }
  for (const timestamp of [
    purchaseEvidence.issued_at,
    purchaseEvidence.observed_at,
    issuedLine.delivery.confirmed_delivery_date,
    issuedLine.delivery.recorded_at,
  ]) {
    await expect(
      purchase.locator(`time[datetime="${timestamp}"]`),
    ).toBeVisible();
  }
  await expect(history.getByText('12 EA', { exact: true })).toBeVisible();
  await expect(current.getByText('6 EA', { exact: true })).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(reads).toBe(1);

  const pending = page.waitForRequest((request) =>
    request.url().endsWith(purchasePath),
  );
  await read.click();
  await pending;
  await expect(purchase.getByText(issuedLine.purchase_line_id)).toHaveCount(0);
  await page.getByLabel('Company and organization').selectOption({ index: 1 });
  await expect(history).toHaveCount(0);
  await expect(
    page.getByText('Access to shortage evidence is denied', { exact: false }),
  ).toBeVisible();
  await page.getByLabel('Company and organization').selectOption({ index: 2 });
  await openWorkspaceSearch(page);
  await goal.fill(exactGoal);
  await goal.press('Enter');
  await expect(
    expected.getByText('Access to purchase evidence is denied', {
      exact: false,
    }),
  ).toBeVisible();
  releasePending();
  await expect(read).toHaveCount(0);
  await expect(purchase.getByText(issuedLine.purchase_line_id)).toHaveCount(0);
  expect(reads).toBe(2);
});

test('fixture: purchase evidence distinguishes empty, unknown-date, partial, denied, stale and invalid results', async ({
  page,
}) => {
  const revisioned = { ...issuedLine, revision: 'A' };
  const unknown = { ...issuedLine, delivery: { status: 'unknown' } };
  const responses = [
    { status: 403 },
    { status: 404 },
    { status: 503 },
    { status: 206, json: purchaseEvidence },
    { json: { ...purchaseEvidence, observed_at: '2026-12-05T12:59:59Z' } },
    { json: { ...purchaseEvidence, plan_id: order } },
    {
      json: { ...purchaseEvidence, lines: [{ ...issuedLine, sku: root.sku }] },
    },
    { json: { ...purchaseEvidence, outstanding_pieces: '4' } },
    { json: { ...purchaseEvidence, lines: [issuedLine, issuedLine] } },
    {
      json: {
        ...purchaseEvidence,
        lines: [
          {
            ...issuedLine,
            delivery: {
              ...issuedLine.delivery,
              confirmed_delivery_date: '2026-02-30',
            },
          },
        ],
      },
    },
    { json: { ...purchaseEvidence, lines: [] } },
    { json: { ...purchaseEvidence, lines: [revisioned] } },
    { json: { ...purchaseEvidence, lines: [unknown] } },
  ];
  await page.route(`**${shortagePath}`, (route) =>
    route.fulfill({ json: frozen }),
  );
  let reads = 0;
  await page.route('**/v1/procurement/**', (route) => {
    expect(route.request().method()).toBe('GET');
    expect(route.request().url().endsWith(purchasePath)).toBe(true);
    return route.fulfill(responses[reads++]);
  });
  await signIn(page, false, true);
  await usePlanForm(page);
  await page.getByRole('button', { name: 'Read frozen shortages' }).click();
  const expected = page.getByRole('region', { name: expectedSupplyHeading });
  const status = expected.getByRole('status');
  const unavailable = /could not provide verifiable purchase evidence/;
  for (const message of [
    /Access to purchase evidence is denied/,
    /No issued batch was found/,
    unavailable,
    /returned an incomplete response/,
    /purchase evidence is stale/,
    unavailable,
    unavailable,
    unavailable,
    unavailable,
    unavailable,
    /No matching issued lines/,
    /only revision-specific issued lines/,
  ]) {
    const finished = page.waitForResponse((response) =>
      response.url().endsWith(purchasePath),
    );
    await expected.getByRole('button', { name: purchaseButton }).click();
    await finished;
    await expect(status).toContainText(message);
    await expect(expected.getByText('4 EA', { exact: true })).toHaveCount(0);
  }
  await expected.getByRole('button', { name: purchaseButton }).click();
  await expect(status).toContainText('Partial purchase evidence');
  await expect(
    expected.getByText('Unknown — no supplier date recorded'),
  ).toBeVisible();
  await expect(expected.getByText('4 EA', { exact: true })).toBeVisible();
  expect(reads).toBe(responses.length);
  await openTechnicalIds(page);
  await page.getByLabel('Inventory plan ID').fill(order);
  await expect(expected).toHaveCount(0);
});

test('fixture: keyboard reads delivery dates for only the linked line and opens review on mobile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.route(`**${shortagePath}`, (route) =>
    route.fulfill({ json: frozen }),
  );
  await page.route(`**${purchasePath}`, (route) =>
    route.fulfill({ json: purchaseEvidence }),
  );
  const nonReads: string[] = [];
  page.on('request', (request) => {
    if (
      new URL(request.url()).pathname.includes('/procurement/') &&
      request.method() !== 'GET'
    )
      nonReads.push(request.method());
  });
  const reads: string[] = [];
  await page.route('**/v2/procurement/**', (route) => {
    const request = route.request();
    reads.push(new URL(request.url()).pathname);
    expect(request.method()).toBe('GET');
    expect(request.headers()['x-erp4us-tenant']).toBe(tenant);
    expect(request.headers()['x-erp4us-organization']).toBe(organization);
    return route.fulfill({ json: lineDates });
  });
  await signIn(page, false, true);
  await usePlanForm(page);
  await openTechnicalIds(page);
  await page.getByLabel('Inventory plan ID').press('Enter');
  await page.getByRole('button', { name: purchaseButton }).press('Enter');
  await page.getByText('Issued line references · 1').press('Enter');
  expect(reads).toEqual([]);
  const read = page.getByRole('button', {
    name: 'Check recorded delivery dates',
  });
  await read.press('Enter');
  await expect(read).toBeFocused();
  const dates = page.getByRole('region', { name: expectedSupplyHeading });
  const requested = dates.locator(
    `time[datetime="${lineDates.requested_delivery.date}"]`,
  );
  const confirmed = dates.locator(
    `time[datetime="${lineDates.confirmed_delivery_date}"]`,
  );
  await expect(requested).toHaveText('Dec 7, 2026');
  await expect(confirmed).toHaveText('Dec 10, 2026');
  await expect(
    dates.getByText('Verified against approved purchase terms'),
  ).toBeVisible();
  await expect(
    dates.getByText(lineDates.requested_delivery.actor_id),
  ).toBeVisible();
  await expect(
    dates
      .locator('dl')
      .filter({ hasText: 'Terms revision of the request' })
      .getByText('3', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('region', { name: historicalHeading }),
  ).toContainText('12 EA');
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 320);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await setWorkspaceLanguage(page, 'de');
  const germanDates = page.getByRole('region', {
    name: 'Erwarteter Zugang · ausgelöste Bestellpositionen',
  });
  await expect(
    germanDates.locator(
      `time[datetime="${lineDates.requested_delivery.date}"]`,
    ),
  ).toHaveText('07.12.2026');
  await expect(
    germanDates.locator(
      `time[datetime="${lineDates.confirmed_delivery_date}"]`,
    ),
  ).toHaveText('10.12.2026');
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 320);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  const review = page.getByRole('link', { name: 'Liefertermine prüfen' });
  const query = new URLSearchParams({
    plan,
    order: issuedLine.purchase_order_id,
    line: issuedLine.purchase_line_id,
  });
  await expect(review).toHaveAttribute(
    'href',
    `/supplier-confirmations?${query}`,
  );
  await review.press('Enter');
  await expect(page).toHaveURL(new RegExp('/supplier-confirmations\\?'));
  expect(reads).toEqual([lineDatesPath]);
  expect(nonReads).toEqual([]);
});

test('fixture: line-date failures clear dates, and a same-SKU ad hoc line is never looked up', async ({
  page,
}) => {
  await page.route(`**${shortagePath}`, (route) =>
    route.fulfill({ json: frozen }),
  );
  let batchReads = 0;
  await page.route(`**${purchasePath}`, (route) =>
    route.fulfill({
      json:
        batchReads++ === 0
          ? purchaseEvidence
          : { ...purchaseEvidence, lines: [] },
    }),
  );
  const responses = [
    { json: lineDates },
    { status: 403 },
    { status: 404 },
    { json: { ...lineDates, revision: lineDates.revision + 1 } },
    { json: { ...lineDates, confirmed_delivery_date: '2026-12-11' } },
    { status: 503 },
    {
      json: {
        revision: lineDates.revision,
        confirmed_delivery_date: lineDates.confirmed_delivery_date,
      },
    },
    { json: { ...lineDates, requested_delivery: null } },
  ];
  let reads = 0;
  await page.route('**/v2/procurement/**', (route) => {
    expect(new URL(route.request().url()).pathname).toBe(lineDatesPath);
    expect(route.request().method()).toBe('GET');
    return route.fulfill(responses[reads++]);
  });
  // This ad hoc issuance of the same SKU has no tuple in the selected batch.
  const adHocOrder = 'c6cee29c-4c65-4340-a79a-96d43789e5c4';
  let adHocReads = 0;
  await page.route(`**/v2/procurement/**/${adHocOrder}/lines/**`, (route) => {
    adHocReads++;
    return route.fulfill({ json: lineDates });
  });
  await signIn(page, false, true);
  await usePlanForm(page);
  await openTechnicalIds(page);
  await page.getByLabel('Inventory plan ID').press('Enter');
  const batch = page.getByRole('button', { name: purchaseButton });
  await batch.press('Enter');
  await page.getByText('Issued line references · 1').press('Enter');
  const read = page.getByRole('button', {
    name: 'Check recorded delivery dates',
  });
  const evidence = page.getByRole('region', { name: expectedSupplyHeading });
  await read.click();
  await expect(
    evidence.getByText(lineDates.requested_delivery.actor_id),
  ).toBeVisible();
  for (const message of [
    'Access to purchase evidence is denied',
    'The exact issued line is unavailable',
    'The delivery evidence is stale',
    'The delivery evidence is stale',
    'Procurement could not verify the delivery dates',
    'Procurement could not verify the delivery dates',
  ]) {
    await read.click();
    await expect(
      evidence.getByRole('status').filter({ hasText: message }),
    ).toBeVisible();
    await expect(
      evidence.locator(
        `time[datetime="${lineDates.confirmed_delivery_date}"], time[datetime="${lineDates.requested_delivery.date}"]`,
      ),
    ).toHaveCount(0);
    await expect(
      evidence.getByText(lineDates.requested_delivery.actor_id),
    ).toHaveCount(0);
  }
  await read.click();
  await expect(evidence.getByText('Unknown — None recorded')).toBeVisible();
  await batch.press('Enter');
  await expect(
    evidence.getByText('No matching issued lines', { exact: false }),
  ).toBeVisible();
  await expect(
    evidence.getByRole('link', { name: 'Review delivery dates' }),
  ).toHaveCount(0);
  await expect(read).toHaveCount(0);
  expect(reads).toBe(responses.length);
  expect(adHocReads).toBe(0);
});

test('fixture: material shortages reflow in German dark mode', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.emulateMedia({ colorScheme: 'dark' });
  const [first, alternative] = leaf.parent_paths;
  const deepPath = [
    ...first,
    ...Array.from({ length: 14 }, (_, index) => ({
      sku: `NM-${index}-${'COMPONENT'.repeat(6)}`,
      revision: 'LONG-REVISION-0123456789',
    })),
  ];
  await page.route(`**${shortagePath}`, (route) =>
    route.fulfill({
      json: {
        ...frozen,
        shortages: [
          {
            ...leaf,
            requested: '1234',
            uncovered: '1226',
            parent_paths: [deepPath, alternative],
          },
        ],
      },
    }),
  );
  await signIn(page);
  const goal = await openWorkspaceSearch(page);
  await goal.fill(`Explain material shortages ${order} ${line} ${plan}`);
  await goal.press('Enter');
  await setWorkspaceLanguage(page, 'de');
  const history = page.getByRole('region', {
    name: 'Historische Engpässe zum Planungszeitpunkt',
  });
  await expect(history.locator('dl dt')).toHaveText([
    'Benötigt',
    'Gebunden',
    'Fehlend',
  ]);
  await expect(history.locator('dl dd')).toHaveText([
    '1.234 EA',
    '8 EA',
    '1.226 EA',
  ]);
  const paths = history.getByRole('list', {
    name: 'Betroffene Baugruppenpfade (festgeschriebener Plan)',
  });
  await expect(paths.getByText('NM-1100 / A', { exact: true })).toBeVisible();
  await paths.getByText('NM-1200 / B', { exact: true }).press('Enter');
  await expect(
    history
      .getByText('Fehlende Komponente: NM-ENDPLATE', { exact: true })
      .filter({ visible: true }),
  ).toHaveCount(2);
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', 320);
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test('fixture: capture material shortage comparison with issued supply', async ({
  page,
}) => {
  await page.route(`**${shortagePath}`, (route) =>
    route.fulfill({ json: frozen }),
  );
  await page.route(`**${allocationPath}`, (route) =>
    route.fulfill({ json: observed }),
  );
  await page.route(`**${purchasePath}`, (route) =>
    route.fulfill({ json: purchaseEvidence }),
  );
  await signIn(page, true, true);
  const goal = await openWorkspaceSearch(page);
  await goal.fill(`Explain material shortages ${order} ${line} ${plan}`);
  await goal.press('Enter');
  const history = page.getByRole('region', { name: historicalHeading });
  await expect(history).toBeVisible();
  await expect(
    page
      .getByRole('region', { name: allocationHeading })
      .getByText('6 EA', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: purchaseButton }).press('Enter');
  await expect(page.getByText('4 EA', { exact: true })).toBeVisible();
  await capture(page, 'shortages-initial-path');
  const paths = history.getByRole('list', {
    name: 'Affected assembly paths (frozen plan)',
  });
  await paths.getByText('NM-1200 / B', { exact: true }).press('Enter');
  await expect(
    paths
      .getByText('Shortage component: NM-ENDPLATE', { exact: true })
      .filter({ visible: true }),
  ).toHaveCount(2);
  await expect(page.locator('html')).toHaveJSProperty(
    'scrollWidth',
    page.viewportSize()?.width,
  );
  await capture(page, 'shortages-with-issued-supply');
});
