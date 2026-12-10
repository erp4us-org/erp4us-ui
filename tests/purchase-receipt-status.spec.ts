import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Route } from '@playwright/test';
import {
  openWorkspaceAccess,
  setWorkspaceLanguage,
} from './support/workspace-preferences';

const tenant = 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5';
const organization = 'feb9ba8d-4caa-458d-9f07-fa3aa38e2ea1';
const origin = 'http://127.0.0.1:4200';
const issuer = 'https://127.0.0.1:9443/realms/erp4us-preview';
const id = (suffix: number) =>
  `a0000000-0000-4000-8000-${String(suffix).padStart(12, '0')}`;
const batch = {
  batch_id: id(1),
  plan_id: id(2),
  proposal_id: id(3),
  order_id: id(4),
  line_id: id(5),
  terms_revision: 2,
  policy_id: id(6),
  policy_revision: 1,
  state: 'issued',
  currency: 'EUR',
  total: '949.00',
  issued_at: '2026-12-10T09:00:00Z',
  purchase_orders: [
    {
      purchase_order_id: id(7),
      supplier: { id: id(8), code: 'SUP-01', name: 'Automation supplier' },
      total: '949.00',
      lines: [
        {
          purchase_line_id: id(9),
          sku: 'NM2-AUT-00001',
          revision: null,
          unit: 'EA',
          pieces: '4',
          unit_price: '237.25',
          line_total: '949.00',
        },
      ],
    },
  ],
};
const batchPath = `/v1/procurement/proposals/by-plan/${batch.plan_id}/purchase-orders`;
const receiptPath = `${batchPath}/${id(7)}/lines/${id(9)}/receipt-status`;
const bookmark = `/issued-purchases/${batch.plan_id}/${batch.batch_id}?tenant=${tenant}&organization=${organization}`;
const unknown = {
  purchase_order_id: id(7),
  purchase_line_id: id(9),
  unit: 'EA',
  ordered_pieces: '4',
  state: 'unknown',
  received_pieces: null,
  open_pieces: null,
  through_receipt_sequence: null,
  projected_at: null,
};
const partial = {
  ...unknown,
  state: 'observed',
  received_pieces: '1',
  open_pieces: '3',
  through_receipt_sequence: 1,
  projected_at: '2026-12-10T09:05:00Z',
};
const complete = {
  ...partial,
  received_pieces: '4',
  open_pieces: '0',
  through_receipt_sequence: 2,
  projected_at: '2026-12-10T09:10:00Z',
};

async function fixture(page: Page, enabled: boolean) {
  const calls: string[] = [];
  const state = {
    receipt: (route: Route) => route.fulfill({ json: unknown }),
  };
  await page.route('**/demo-oidc.json', (route) =>
    route.fulfill({
      json: {
        issuer,
        clientId: 'erp4us-workspace',
        automationPurchaseReceiptStatus: enabled,
      },
    }),
  );
  await page.route(/\/v[12]\//, (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const headers = request.headers();
    calls.push(url.pathname);
    expect(request.method()).toBe('GET');
    expect(url.search).toBe('');
    if (url.pathname === '/v1/session') {
      expect(headers.authorization).toMatch(
        /^Bearer (reader|no-purchase-read)$/,
      );
      const permissions =
        headers.authorization === 'Bearer reader'
          ? ['procurement.purchase-order.read']
          : [];
      return route.fulfill({
        json: {
          actor_id: id(10),
          grants: [
            { tenant_id: tenant, organization_id: organization, permissions },
            { tenant_id: id(11), organization_id: id(12), permissions },
          ],
        },
      });
    }
    expect(headers.authorization).toBe('Bearer reader');
    expect(headers['x-erp4us-tenant']).toBe(tenant);
    expect(headers['x-erp4us-organization']).toBe(organization);
    if (url.pathname === batchPath) return route.fulfill({ json: batch });
    expect(url.pathname).toBe(receiptPath);
    return state.receipt(route);
  });
  return { calls, state };
}

async function openBookmark(page: Page, actor: string) {
  await page.route(`${issuer}/protocol/openid-connect/auth?**`, (route) => {
    const request = new URL(route.request().url());
    const callback = new URL('/auth/callback', origin);
    callback.searchParams.set('state', request.searchParams.get('state') ?? '');
    callback.searchParams.set('code', 'automation-receipt-fixture');
    return route.fulfill({ status: 302, headers: { location: callback.href } });
  });
  await page.route(`${issuer}/protocol/openid-connect/token`, (route) =>
    route.fulfill({
      headers: { 'Access-Control-Allow-Origin': origin },
      json: { access_token: actor, token_type: 'Bearer' },
    }),
  );
  await page.goto(bookmark);
  await expect(
    page.getByText('Sign in to open this issued purchase review.'),
  ).toBeVisible();
  await openWorkspaceAccess(page, { keyboard: true });
  await page
    .getByRole('button', { name: 'Sign in with Keycloak' })
    .press('Enter');
  await expect(page).toHaveURL(bookmark);
}

test('fixture: an Automation buyer reads partial and complete owner quantities on mobile', async ({
  page,
}) => {
  const api = await fixture(page, true);
  await page.setViewportSize({ width: 320, height: 900 });
  await openBookmark(page, 'reader');
  const panel = page.locator('erp-purchase-receipt-status');
  const check = panel.getByRole('button', {
    name: 'Check receipt status: NM2-AUT-00001',
  });
  await expect(check).toBeVisible();
  expect(api.calls).toEqual(['/v1/session', batchPath]);

  await check.press('Enter');
  const quantities = panel.locator('dd');
  await expect(panel.getByRole('status')).toContainText(
    'received and open quantities as unknown. Unknown does not mean zero.',
  );
  await expect(quantities).toHaveCount(0);
  await expect(panel.locator('time')).toHaveCount(0);

  api.state.receipt = (route) => route.fulfill({ json: partial });
  await check.press('Enter');
  await expect(quantities).toHaveText(['4 EA', '1 EA', '3 EA']);
  await expect(
    panel.getByText(/Ordered quantity comes from the issued line/),
  ).toBeVisible();
  await expect(
    panel.getByText(
      /Received quantity counts posted receipts that Procurement has processed/,
    ),
  ).toBeVisible();
  await expect(
    panel.getByText(/Newer receipts may not be included/),
  ).toBeVisible();
  await expect(panel).toContainText('Through receipt sequence 1');
  await expect(panel.locator('time')).toHaveAttribute(
    'datetime',
    partial.projected_at,
  );

  api.state.receipt = (route) => route.fulfill({ json: complete });
  await check.press('Enter');
  await expect(quantities).toHaveText(['4 EA', '4 EA', '0 EA']);
  await expect(panel).toContainText('Through receipt sequence 2');
  await expect(check).toBeFocused();
  expect(api.calls).toEqual([
    '/v1/session',
    batchPath,
    receiptPath,
    receiptPath,
    receiptPath,
  ]);

  await setWorkspaceLanguage(page, 'de');
  await expect(
    panel.getByRole('button', {
      name: 'Wareneingangsstatus prüfen: NM2-AUT-00001',
    }),
  ).toBeVisible();
  await expect(panel.locator('dt')).toHaveText([
    'Bestellte Menge',
    'Erhaltene Menge',
    'Offene Menge',
  ]);
  await expect(
    panel.getByText(
      /Die offene Menge zeigt, was zu diesem Stand auf der Position noch ausstand/,
    ),
  ).toBeVisible();
  await expect(
    panel.getByText(
      /Neuere Wareneingänge sind darin möglicherweise noch nicht enthalten/,
    ),
  ).toBeVisible();

  api.state.receipt = (route) => route.fulfill({ json: unknown });
  await panel
    .getByRole('button', { name: /Wareneingangsstatus prüfen/ })
    .press('Enter');
  await expect(panel.getByRole('status')).toContainText(
    'Unbekannt bedeutet nicht null.',
  );
  await expect(quantities).toHaveCount(0);
  await expect(panel.locator('time')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test('fixture: receipt read failures clear quantities and a later read recovers', async ({
  page,
}) => {
  const api = await fixture(page, true);
  await openBookmark(page, 'reader');
  const panel = page.locator('erp-purchase-receipt-status');
  const check = panel.getByRole('button', { name: /Check receipt status/ });
  const status = panel.getByRole('status');
  api.state.receipt = (route) => route.fulfill({ json: partial });
  await check.click();
  await expect(panel.locator('dd')).toHaveText(['4 EA', '1 EA', '3 EA']);

  for (const [response, message] of [
    [{ json: unknown }, 'received and open quantities as unknown'],
    [{ status: 503 }, 'receipt status is unavailable'],
    [{ status: 403 }, 'Purchase order access was denied'],
    [{ status: 404 }, 'the read may be disabled at Procurement'],
    [
      { json: { ...complete, purchase_line_id: id(99) } },
      'receipt status is unavailable',
    ],
    [
      { json: { ...complete, open_pieces: '1' } },
      'receipt status is unavailable',
    ],
    [
      { json: { ...partial, projected_at: '2026-12-10T08:59:00Z' } },
      'predates issuance',
    ],
  ] as const) {
    api.state.receipt = (route) => route.fulfill(response);
    await check.click();
    await expect(status).toContainText(message);
    await expect(panel.locator('dd')).toHaveCount(0);
  }
  api.state.receipt = (route) => route.fulfill({ json: complete });
  await check.click();
  await expect(panel.locator('dd')).toHaveText(['4 EA', '4 EA', '0 EA']);
});

test('fixture: a scope change cancels a pending receipt read and ignores its late response', async ({
  page,
}) => {
  const api = await fixture(page, true);
  await openBookmark(page, 'reader');
  const panel = page.locator('erp-purchase-receipt-status');
  const check = panel.getByRole('button', { name: /Check receipt status/ });
  const scope = page.getByLabel('Company and organization');
  await expect(check).toBeVisible();
  expect(api.calls).toEqual(['/v1/session', batchPath]);

  const heldRead = await page.evaluateHandle(
    ({ path, observation }) => {
      const response = Response.json(observation);
      let release = () => {};
      const delayed = new Promise<Response>((resolve) => {
        release = () => resolve(response);
      });
      const read = { calls: 0, signal: undefined as AbortSignal | undefined };
      const timeout = AbortSignal.timeout;
      // Only the held read needs a deadline that cannot win the scope race.
      AbortSignal.timeout = (milliseconds) =>
        milliseconds === 6000
          ? new AbortController().signal
          : timeout(milliseconds);
      const fetch = window.fetch.bind(window);
      window.fetch = (input, init) => {
        if (input !== path) return fetch(input, init);
        read.calls += 1;
        if (read.calls === 1) {
          read.signal = init?.signal ?? undefined;
          AbortSignal.timeout = timeout;
        }
        // Model a response that has already escaped transport cancellation.
        return delayed;
      };
      return { read, response, release };
    },
    { path: receiptPath, observation: complete },
  );
  await check.click();
  await expect
    .poll(() => heldRead.evaluate(({ read }) => read.signal?.aborted), {
      message: 'the held receipt fetch must start with a pending signal',
    })
    .toBe(false);
  await expect(check).toHaveAttribute('aria-disabled', 'true');

  await scope.selectOption('1');
  await expect
    .poll(() =>
      heldRead.evaluate(({ read }) => {
        const reason: unknown = read.signal?.reason;
        return reason instanceof DOMException ? reason.name : null;
      }),
    )
    .toBe('AbortError');
  await expect(panel).toHaveCount(0);
  await scope.selectOption('0');
  await expect(check).toBeVisible();

  const consumed = await heldRead.evaluate(async ({ response, release }) => {
    release();
    // Let the in-memory response and its UI continuation run before sampling.
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => resolve()),
    );
    return response.bodyUsed;
  });
  expect(consumed).toBe(true);
  await expect(panel.locator('dd')).toHaveCount(0);
  expect(await heldRead.evaluate(({ read }) => read.calls)).toBe(1);
});

test('fixture: receipt status is disabled without the runtime opt-in', async ({
  page,
}) => {
  const api = await fixture(page, false);
  await openBookmark(page, 'reader');
  await expect(
    page.getByText('Receipt status is disabled in this workspace.'),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: /Check receipt status/ }),
  ).toHaveCount(0);
  expect(api.calls).toEqual(['/v1/session', batchPath]);
});

test('fixture: an actor without the existing scoped order-read grant cannot read receipt status', async ({
  page,
}) => {
  const api = await fixture(page, true);
  await openBookmark(page, 'no-purchase-read');
  await expect(page.getByRole('main')).toContainText(
    'where you have permission to open this record',
  );
  await expect(page.locator('erp-purchase-receipt-status')).toHaveCount(0);
  expect(api.calls).toEqual(['/v1/session']);
});
