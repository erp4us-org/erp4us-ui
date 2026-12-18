import { forgetWorkspaceSignIn } from './support/preview-browser';
import AxeBuilder from '@axe-core/playwright';
import {
  expect,
  test,
  type Locator,
  type Page,
  type Route,
} from '@playwright/test';
import { connectStockReader } from './support/stock-threshold-signin';
import {
  openWorkspaceAccess,
  setWorkspaceLanguage,
} from './support/workspace-preferences';

const id = (n: number) =>
  `b0000000-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;
const [
  tenant,
  org,
  otherOrg,
  order,
  line,
  plan,
  purchase,
  plate,
  motor,
  otherLine,
] = Array.from({ length: 10 }, (_, index) => id(index + 1));
const reservation = (salesLine: string) =>
  `/v1/inventory/reservations/${order}/${salesLine}`;
const path = `/sales/orders/${order}/reservations/${line}`;
const sourcePath = `/v1/procurement/proposals/by-plan/${plan}/purchase-orders/receipt-source`;
const receiptPath = `${reservation(line)}/material-plan/purchase-orders/${purchase}/lines/${plate}/receipts`;
const intentPath = `${receiptPath}/intent`;
const notFoundProblem = {
  status: 404,
  headers: {
    'Cache-Control': 'no-store',
    'Content-Type': 'application/problem+json',
  },
  body: JSON.stringify({
    type: 'about:blank',
    title: 'Not Found',
    status: 404,
  }),
};
const checkpointPath = `${receiptPath}/checkpoint`;
const timingPath = `${receiptPath}/timing`;
const checkpointRoute = `/receipt-checkpoints/${order}/${line}/${plan}/${purchase}/${plate}`;
const checkpointBookmark = `${checkpointRoute}?tenant=${tenant}&organization=${org}`;
const source = 'procurement.purchase-order.receipt-source.read';
const read = 'inventory.purchase-receipt.read';
const post = 'inventory.purchase-receipt.post';
const permissions = {
  buyer: ['procurement.purchase-order.read', read, post],
  discovery: [source],
  reader: [source, read],
  poster: [source, post],
  receiver: [source, read, post],
};
type Actor = keyof typeof permissions;
type Prepare = { pieces: string; acknowledged_receipt_id: string | null };
type Confirm = { receipt_id: string; pieces: string };
type Prepared = { state: 'prepared' } & Confirm;
type Confirmed = { state: 'confirmed'; receipt: ReturnType<typeof posted> };
type Slot = { request: Prepare; view: Prepared | Confirmed };
const issuedPlate = {
  purchase_order_id: purchase,
  purchase_line_id: plate,
  sku: 'NM-ENDPLATE',
  revision: null,
  unit: 'EA',
  ordered_pieces: '12',
};
const issuedMotor = {
  ...issuedPlate,
  purchase_line_id: motor,
  sku: 'NM-MOTOR',
  revision: 'A',
  ordered_pieces: '10',
};

function allocation(sequence: 1 | 2) {
  const { ordered_pieces: _, ...identity } = issuedPlate;
  return {
    ...identity,
    plan_id: plan,
    through_receipt_sequence: sequence,
    receipt_allocated_pieces: sequence === 1 ? '6' : '12',
    line_open_pieces: sequence === 1 ? '6' : '0',
    plan_held_pieces: sequence === 1 ? '14' : '20',
    plan_remaining_shortage_pieces: sequence === 1 ? '6' : '0',
  };
}

function checkpoint(accepted: string, sequence: number) {
  const { ordered_pieces: _, ...identity } = issuedPlate;
  return {
    ...identity,
    tenant_id: tenant,
    organization_id: org,
    order_id: order,
    line_id: line,
    plan_id: plan,
    accepted_pieces: accepted,
    through_receipt_sequence: sequence,
    observed_at: '2026-11-20T12:05:00Z',
    completeness: 'complete',
  };
}

// Inventory's booked receipts behind a checkpoint: the receiver attested
// the first one, the later ones carry only their booking time.
function timing(accepted: string, sequence: number) {
  const receipts = Array.from({ length: sequence }, (_, index) => ({
    receipt_id: id(80 + index),
    sequence: index + 1,
    pieces: index + 1 < sequence ? '1' : String(Math.max(1, +accepted - index)),
    posted_at: `2026-11-2${index}T12:00:00Z`,
    effective_accepted_at: index === 0 ? '2026-11-20T09:30:00Z' : null,
    effective_time_source: index === 0 ? 'receiver_attested' : 'unknown',
  }));
  return {
    checkpoint: checkpoint(accepted, sequence),
    source: 'inventory_confirmed_purchase_receipts',
    corrections: 'unsupported',
    record_completeness: 'complete',
    effective_time_completeness: !sequence
      ? 'no_receipts'
      : sequence > 1
        ? 'incomplete'
        : 'complete',
    receipts,
  };
}

const noStore = { 'Cache-Control': 'no-store' };
const posted = (intent: Confirm, sequence: 1 | 2) => ({
  ...intent,
  posted_at: '2026-11-20T12:00:00Z',
  allocation_after: allocation(sequence),
});

async function fixture(page: Page) {
  const calls: { method: string; endpoint: string; scope: string }[] = [];
  const prepares: Prepare[] = [];
  const confirms: Confirm[] = [];
  const slots = new Map<Actor, Slot>();
  let nextReceipt = 80;
  const conflict = (route: Route, code: string) =>
    route.fulfill({ status: 409, headers: noStore, json: { code } });
  const state = {
    current: null as ReturnType<typeof allocation> | null,
    getCheckpoint: (route: Route) =>
      route.fulfill({
        headers: noStore,
        json: checkpoint(
          state.current?.receipt_allocated_pieces ?? '0',
          state.current?.through_receipt_sequence ?? 0,
        ),
      }),
    getTiming: (route: Route) =>
      route.fulfill({
        headers: noStore,
        json: timing(
          state.current?.receipt_allocated_pieces ?? '0',
          state.current?.through_receipt_sequence ?? 0,
        ),
      }),
    getSource: (route: Route) =>
      route.fulfill({
        headers: noStore,
        json: { plan_id: plan, lines: [issuedPlate, issuedMotor] },
      }),
    getCurrent: (route: Route): Promise<void> =>
      state.current
        ? route.fulfill({ headers: noStore, json: state.current })
        : route.fulfill({ status: 404, headers: noStore }),
    getIntent: (route: Route, actor: Actor): Promise<void> => {
      const slot = slots.get(actor);
      // Owners since erp4us#646 answer every error with a problem body.
      return slot
        ? route.fulfill({ headers: noStore, json: slot.view })
        : route.fulfill(notFoundProblem);
    },
    prepareReply: (
      route: Route,
      view: Prepared | Confirmed,
      status: 200 | 201,
    ): Promise<void> => route.fulfill({ status, headers: noStore, json: view }),
    confirmReply: (
      route: Route,
      receipt: ReturnType<typeof posted>,
      status: 200 | 201,
    ): Promise<void> =>
      route.fulfill({ status, headers: noStore, json: receipt }),
    prepare: (route: Route, command: Prepare, actor: Actor): Promise<void> => {
      const slot = slots.get(actor);
      if (
        slot &&
        slot.request.acknowledged_receipt_id === command.acknowledged_receipt_id
      ) {
        return slot.request.pieces === command.pieces
          ? state.prepareReply(route, slot.view, 200)
          : conflict(route, 'receipt_intent_changed');
      }
      if (
        (slot?.view.state === 'confirmed'
          ? slot.view.receipt.receipt_id
          : null) !== command.acknowledged_receipt_id ||
        slot?.view.state === 'prepared'
      )
        return conflict(route, 'receipt_intent_not_current');
      if (
        Number(command.pieces) >
        Number(state.current?.line_open_pieces ?? issuedPlate.ordered_pieces)
      ) {
        return conflict(route, 'over_receipt');
      }
      const view: Prepared = {
        state: 'prepared',
        receipt_id: id(nextReceipt++),
        pieces: command.pieces,
      };
      slots.set(actor, { request: command, view });
      return state.prepareReply(route, view, 201);
    },
    confirm: (route: Route, command: Confirm, actor: Actor): Promise<void> => {
      const slot = slots.get(actor);
      if (!slot) return route.fulfill({ status: 404, headers: noStore });
      const lot =
        slot.view.state === 'prepared' ? slot.view : slot.view.receipt;
      if (lot.receipt_id !== command.receipt_id)
        return conflict(route, 'receipt_intent_not_current');
      if (lot.pieces !== command.pieces)
        return conflict(route, 'receipt_intent_changed');
      if (slot.view.state === 'confirmed')
        return state.confirmReply(route, slot.view.receipt, 200);
      expect(command.pieces).toBe('6');
      const sequence = state.current ? 2 : 1;
      state.current = allocation(sequence);
      const receipt = posted(command, sequence);
      slot.view = { state: 'confirmed', receipt };
      return state.confirmReply(route, receipt, 201);
    },
  };
  await page.route('**/demo-oidc.json', (route) =>
    route.fulfill({ status: 404 }),
  );
  await page.route('**/v1/**', async (route) => {
    const request = route.request();
    const endpoint = new URL(request.url()).pathname;
    const headers = request.headers();
    const credential = headers['authorization']?.slice(7) ?? '';
    const actor = (
      credential.includes('.') || credential === 'receiver-renewed'
        ? 'receiver'
        : credential
    ) as Actor;
    const base = [
      'inventory.reservation.read',
      'inventory.material-plan.read',
      'sales.order.read',
    ];
    if (endpoint === '/v1/session')
      return route.fulfill({
        json: {
          actor_id: id(50 + Object.keys(permissions).indexOf(actor)),
          grants: [
            {
              tenant_id: tenant,
              organization_id: org,
              permissions: [...base, ...permissions[actor]],
            },
            {
              tenant_id: tenant,
              organization_id: otherOrg,
              permissions: [...base, read, post],
            },
          ],
        },
      });
    const method = request.method(),
      scope = headers['x-erp4us-organization'];
    calls.push({ method, endpoint, scope });
    if (
      endpoint === sourcePath ||
      endpoint === receiptPath ||
      endpoint === intentPath ||
      endpoint === checkpointPath ||
      endpoint === timingPath
    ) {
      expect(headers['x-erp4us-tenant']).toBe(tenant);
      expect(scope).toBe(org);
      expect(actor).not.toBe('buyer');
      if (endpoint === checkpointPath || endpoint === timingPath) {
        expect(permissions[actor]).toEqual(
          expect.arrayContaining([source, read]),
        );
        expect(method).toBe('GET');
        expect(request.postData()).toBeNull();
        expect(new URL(request.url()).search).toBe('');
        return endpoint === timingPath
          ? state.getTiming(route)
          : state.getCheckpoint(route);
      }
      if (endpoint === sourcePath) {
        expect(permissions[actor]).toContain(source);
        expect(method).toBe('GET');
        return state.getSource(route);
      }
      if (endpoint === intentPath) {
        expect(permissions[actor]).toContain(post);
        if (method === 'GET') {
          expect(request.postData()).toBeNull();
          expect(new URL(request.url()).search).toBe('');
          return state.getIntent(route, actor);
        }
        expect(method).toBe('POST');
        expect(permissions[actor]).toContain(source);
        const command = request.postDataJSON() as Prepare;
        expect(command).toEqual({
          pieces: expect.any(String),
          acknowledged_receipt_id: command.acknowledged_receipt_id,
        });
        if (command.acknowledged_receipt_id !== null)
          expect(command.acknowledged_receipt_id).toMatch(/^[0-9a-f-]{36}$/);
        prepares.push(command);
        return state.prepare(route, command, actor);
      }
      if (method === 'GET') {
        expect(permissions[actor]).toContain(read);
        return state.getCurrent(route);
      }
      expect(method).toBe('POST');
      expect(permissions[actor]).toContain(post);
      const command = request.postDataJSON() as Confirm;
      expect(command).toEqual({
        receipt_id: expect.stringMatching(/^[0-9a-f-]{36}$/),
        pieces: expect.any(String),
      });
      confirms.push(command);
      return state.confirm(route, command, actor);
    }
    for (const salesLine of [line, otherLine]) {
      if (endpoint === reservation(salesLine))
        return route.fulfill({
          json: {
            order_id: order,
            line_id: salesLine,
            sku: 'NM-1000',
            product_revision: 'A',
            unit: 'EA',
            requested: '10',
            reserved: '0',
            outstanding: '10',
            warehouse_id: id(31),
            source_event_id: id(32),
          },
        });
      if (endpoint === `${reservation(salesLine)}/material-plan`)
        return route.fulfill({
          json: {
            id: salesLine === line ? plan : id(11),
            order_id: order,
            line_id: salesLine,
            production: [],
            materials: [
              {
                sku: 'NM-ENDPLATE',
                revision: null,
                requested: '20',
                reserved: '8',
                uncovered: '12',
              },
            ],
          },
        });
    }
    return route.fulfill({ status: 404 });
  });
  return { state, calls, prepares, confirms };
}

async function signIn(page: Page, token: string) {
  await page.goto(path);
  await openWorkspaceAccess(page);
  await page.getByLabel('Demo token').fill(token);
  const verified = page.waitForResponse((response) =>
    response.url().endsWith('/v1/session'),
  );
  await page.getByRole('button', { name: 'Use for this session' }).click();
  expect((await verified).ok()).toBe(true);
  await page.goBack();
  await expect(original(page)).toBeVisible();
}

const original = (page: Page) => page.getByRole('row', { name: /NM-ENDPLATE/ });
const panel = (page: Page) =>
  page.getByRole('region', { name: 'Local purchase receiving', exact: true });
const action = (page: Page, name: string) =>
  panel(page).getByRole('button', { name, exact: true });
const historical = (page: Page) =>
  panel(page).getByRole('region', { name: 'Original receipt snapshot' });
const current = (page: Page) =>
  panel(page).getByRole('region', { name: 'Current Inventory allocation' });
const refresh = (page: Page) => action(page, 'Refresh current allocation');
const quantity = (page: Page) =>
  panel(page).getByLabel('Physical pieces received (EA)');
const measure = (region: Locator, label: string) =>
  region.getByText(`${label}:`, { exact: true }).locator('+ dd');
const discover = (page: Page) => action(page, 'Find issued purchase lines');
const first = (page: Page) => action(page, 'Prepare first lot');
const next = (page: Page) => action(page, 'Prepare a distinct next lot');
const confirm = (page: Page) => action(page, 'Confirm and post receipt');
const prepared = (page: Page) =>
  panel(page).getByRole('region', { name: 'Prepared physical lot' });
const reopen = (page: Page) => action(page, 'Check current receipt intent');
const retryPrepare = (page: Page) => action(page, 'Retry the same preparation');
const retryConfirm = (page: Page) => action(page, 'Retry the same receipt');

async function choosePlate(page: Page) {
  await discover(page).click();
  await panel(page)
    .getByLabel('Issued purchase line')
    .selectOption({ label: '1. NM-ENDPLATE — 12 EA' });
}

async function prepareFirstSix(page: Page) {
  await quantity(page).fill('6');
  await first(page).click();
  await expect(prepared(page)).toContainText('6 EA');
}

test('fixture: a committed receipt opens a scoped read-only checkpoint through history and sign-in', async ({
  page,
}) => {
  const api = await fixture(page);
  await connectStockReader(page, 'receiver');
  await page.evaluate((target) => {
    history.pushState(null, '', target);
    dispatchEvent(new PopStateEvent('popstate'));
  }, path);
  await choosePlate(page);
  const link = panel(page).getByRole('link', {
    name: 'Open receipt checkpoint',
  });
  await expect(link).toHaveCount(0);
  await prepareFirstSix(page);
  await expect(link).toHaveCount(0);
  await confirm(page).click();
  await expect(link).toHaveAttribute('href', checkpointBookmark);
  const started = api.calls.length;
  await link.press('Enter');
  const main = page.getByRole('main');
  const accepted = main
    .getByText('Received so far', { exact: true })
    .locator('+ dd');
  await expect(page).toHaveURL(checkpointBookmark);
  await expect(accepted).toHaveText('6 EA');
  // The purchase bar marks the goods receipt without claiming other states
  // and leads back to the exact sales order.
  const flow = page.getByRole('navigation', { name: 'Purchase order steps' });
  await expect(flow.locator('[aria-current="step"]')).toHaveText(
    /Goods receipt/,
  );
  await expect(
    page
      .getByRole('navigation', { name: 'Breadcrumbs' })
      .getByRole('link', { name: 'Sales order', exact: true }),
  ).toHaveAttribute('href', new RegExp(`^/sales/orders/${order}\\?tenant=`));
  // The receiver's attested time, not the time Inventory was read.
  await expect(main.locator('time')).toHaveAttribute(
    'datetime',
    '2026-11-20T09:30:00Z',
  );
  await expect(main).not.toContainText('Open on purchase line:');
  await expect(main).not.toContainText(id(80));
  await page.goBack();
  await expect(panel(page)).toBeVisible();
  await page.goForward();
  await expect(accepted).toHaveText('6 EA');
  // A reload in a signed-in tab would first try a silent provider sign-in.
  await forgetWorkspaceSignIn(page);
  await page.reload();
  await expect(main).toContainText('Sign in to open this receipt checkpoint.');
  await expect(accepted).toHaveCount(0);
  await openWorkspaceAccess(page, { keyboard: true });
  await page
    .getByRole('button', { name: 'Sign in with Keycloak' })
    .press('Enter');
  await expect(page).toHaveURL(checkpointBookmark);
  await expect(accepted).toHaveText('6 EA');
  const restored = api.calls.slice(started);
  expect(restored.every(({ method }) => method === 'GET')).toBe(true);
  expect(
    restored.filter(({ endpoint }) => endpoint.includes('/receipts')),
  ).toEqual(
    Array.from({ length: 3 }, () => ({
      method: 'GET',
      endpoint: timingPath,
      scope: org,
    })),
  );
  expect(api.prepares).toHaveLength(1);
  expect(api.confirms).toHaveLength(1);

  await page.setViewportSize({ width: 360, height: 800 });
  await setWorkspaceLanguage(page, 'de');
  const help = page.getByRole('button', { name: 'Hilfe zum Bereich' });
  await help.press('Enter');
  const guide = page.getByRole('complementary', {
    name: 'Wareneingang',
  });
  await expect(guide).toContainText('sechs Stück');
  await expect(
    guide.getByRole('heading', { name: 'Wareneingang' }),
  ).toBeFocused();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(help).toBeFocused();
});

test('fixture: a direct receipt checkpoint distinguishes denial, absence, and incompatible evidence', async ({
  page,
}) => {
  const api = await fixture(page);
  const main = page.getByRole('main');
  await page.goto(checkpointBookmark);
  await expect(main).toContainText('Sign in to open this receipt checkpoint.');
  await connectStockReader(page, 'buyer');
  const navigate = (target: string) =>
    page.evaluate((url) => {
      history.pushState(null, '', url);
      dispatchEvent(new PopStateEvent('popstate'));
    }, target);
  await navigate(checkpointBookmark);
  await expect(main).toContainText(
    'where you have permission to open this record',
  );
  await connectStockReader(page, 'reader');
  for (const target of [
    checkpointBookmark.replace(tenant, id(999)),
    checkpointBookmark.replace(
      `organization=${org}`,
      `organization=${otherOrg}`,
    ),
    `${checkpointBookmark}&organization=${org}`,
  ]) {
    await navigate(target);
    await expect(main).toContainText(
      'where you have permission to open this record',
    );
  }
  const scope = page.getByLabel('Company and organization');
  await scope.selectOption('1');
  await navigate(checkpointBookmark);
  await expect(main).toContainText(
    'Select the company and organization from the link',
  );
  const reads = () =>
    api.calls.filter(({ endpoint }) => endpoint === timingPath);
  expect(reads()).toHaveLength(0);

  api.state.getTiming = (route) => route.fulfill({ status: 403 });
  await scope.selectOption('0');
  await expect(main).toContainText('Receiving access was denied');
  const retry = main.getByRole('button', { name: 'Check again' });
  const retryCheckpoint = async () => {
    const before = reads().length;
    await retry.click();
    // Consecutive replies can display the same message.
    await expect.poll(() => reads().length).toBe(before + 1);
  };
  for (const { reply, message } of [
    { reply: { status: 404 }, message: 'No checkpoint is available' },
    {
      reply: { status: 503 },
      message: 'could not provide a complete checkpoint',
    },
    {
      reply: { json: timing('0', 2) },
      message: 'could not provide a complete checkpoint',
    },
    {
      reply: {
        json: {
          ...timing('6', 1),
          checkpoint: { ...checkpoint('6', 1), plan_id: id(999) },
        },
      },
      message: 'returned evidence for a different scope, plan, or line',
    },
  ]) {
    api.state.getTiming = (route) => route.fulfill(reply);
    await retryCheckpoint();
    await expect(retry).toBeVisible();
    await expect(main).toContainText(message);
    await expect(
      main.getByRole('heading', { name: 'NM-ENDPLATE' }),
    ).toHaveCount(0);
    await expect(main.getByText('0 EA', { exact: true })).toHaveCount(0);
  }
  api.state.getTiming = (route) => route.fulfill({ json: timing('0', 0) });
  await retryCheckpoint();
  await expect(main.getByText('0 EA', { exact: true })).toBeVisible();
  let release = () => {};
  const delayed = new Promise<void>((resolve) => {
    release = resolve;
  });
  api.state.getTiming = async (route) => {
    await delayed;
    await route.fulfill({ json: timing('6', 1) }).catch(() => {});
  };
  try {
    await retryCheckpoint();
    await Promise.all([
      page.waitForEvent('requestfailed', {
        predicate: (request) => new URL(request.url()).pathname === timingPath,
      }),
      scope.selectOption('1'),
    ]);
    await expect(main).toContainText(
      'Select the company and organization from the link',
    );
    await expect(
      main.getByRole('heading', { name: 'NM-ENDPLATE' }),
    ).toHaveCount(0);
  } finally {
    release();
  }
  await expect(main.getByText('0 EA', { exact: true })).toHaveCount(0);
  expect(reads()).toEqual(
    Array.from({ length: 7 }, () => ({
      method: 'GET',
      endpoint: timingPath,
      scope: org,
    })),
  );
  expect(api.prepares).toEqual([]);
  expect(api.confirms).toEqual([]);
});

test('only the exact scoped source grant discovers lines; Inventory read and post are independent', async ({
  page,
}) => {
  const api = await fixture(page);
  await signIn(page, 'buyer');
  await expect(panel(page)).toHaveCount(0);
  expect(
    api.calls.filter((call) =>
      [sourcePath, receiptPath, intentPath].includes(call.endpoint),
    ),
  ).toEqual([]);

  await signIn(page, 'discovery');
  await choosePlate(page);
  await expect(panel(page)).toContainText('Ordered quantity: 12 EA');
  await expect(refresh(page)).toHaveCount(0);
  await expect(first(page)).toHaveCount(0);
  await expect(reopen(page)).toHaveCount(0);

  await signIn(page, 'reader');
  await choosePlate(page);
  await refresh(page).click();
  await expect(current(page)).toContainText(
    'No posted receipt allocation was observed for this line.',
  );
  await expect(first(page)).toHaveCount(0);
  await expect(reopen(page)).toHaveCount(0);

  await signIn(page, 'poster');
  await choosePlate(page);
  await expect(first(page)).toBeVisible();
  await expect(refresh(page)).toHaveCount(0);
  expect(api.calls.filter((call) => call.endpoint === intentPath)).toEqual([
    { method: 'GET', endpoint: intentPath, scope: org },
  ]);
  await page.getByLabel('Company and organization').selectOption({ index: 1 });
  await expect(panel(page)).toHaveCount(0);
  expect(api.calls.filter((call) => call.endpoint === receiptPath)).toEqual([
    { method: 'GET', endpoint: receiptPath, scope: org },
  ]);
});

test('redacted discovery and two explicit partial receipts leave the original plan unchanged', async ({
  page,
}) => {
  const api = await fixture(page);
  // Even if a response over-shares, only validated narrow receiving fields can reach the UI.
  api.state.getSource = (route) =>
    route.fulfill({
      headers: noStore,
      json: {
        plan_id: plan,
        lines: [
          {
            ...issuedPlate,
            supplier: { name: 'PRIVATE SUPPLIER' },
            unit_price: '843.26',
          },
          issuedMotor,
        ],
      },
    });
  await signIn(page, 'receiver');
  await choosePlate(page);
  await expect(
    panel(page).getByLabel('Issued purchase line'),
  ).toHaveAccessibleDescription(/original quantity/);
  await expect(quantity(page)).toHaveAccessibleDescription(
    /12 pieces were ordered and 6 arrived, enter 6/,
  );
  const help = page.getByRole('button', { name: 'View help' });
  await help.press('Enter');
  const guide = page.getByRole('complementary', {
    name: 'Planned purchasing and receiving guide',
  });
  await expect(guide).toContainText(/without moving stock/);
  await expect(guide).toContainText(/books that lot in Inventory/);
  await page.keyboard.press('Escape');
  await expect(help).toBeFocused();
  expect(api.prepares).toEqual([]);
  expect(api.confirms).toEqual([]);
  await expect(panel(page)).toContainText('Ordered quantity: 12 EA');
  await expect(panel(page)).not.toContainText(
    /EUR|unit price|PRIVATE SUPPLIER|843\.26/i,
  );
  expect(
    api.calls
      .filter((call) => call.endpoint.startsWith('/v1/procurement/'))
      .map((call) => call.endpoint),
  ).toEqual([sourcePath]);
  await refresh(page).click();
  await expect(current(page)).toContainText(
    'No posted receipt allocation was observed for this line.',
  );
  await expect(current(page)).not.toContainText(
    /Open on purchase line:|Held for plan row:/,
  );

  await quantity(page).fill('06');
  await expect(first(page)).toBeDisabled();
  await quantity(page).fill('6');
  await first(page).press('Enter');
  await expect(prepared(page)).toContainText('NM-ENDPLATE');
  await expect(prepared(page)).toContainText('6 EA');
  await expect(prepared(page)).toContainText(id(80));
  await expect(confirm(page)).toBeFocused();
  expect(api.prepares).toEqual([
    { pieces: '6', acknowledged_receipt_id: null },
  ]);
  expect(api.confirms).toEqual([]);
  expect(api.state.current).toBeNull();
  await confirm(page).press('Enter');
  await expect(measure(historical(page), 'Open on purchase line')).toHaveText(
    '6 EA',
  );
  await expect(measure(historical(page), 'Held for plan row')).toHaveText(
    '14 EA',
  );
  await refresh(page).click();
  await expect(measure(current(page), 'Open on purchase line')).toHaveText(
    '6 EA',
  );

  await quantity(page).fill('7');
  await next(page).click();
  await expect(panel(page)).toContainText(
    'That quantity exceeds what is still open on the purchase line.',
  );
  await expect(measure(historical(page), 'Held for plan row')).toHaveText(
    '14 EA',
  );
  await expect(confirm(page)).toHaveCount(0);

  await quantity(page).fill('6');
  await next(page).click();
  await expect(prepared(page)).toContainText(id(81));
  expect(api.confirms).toEqual([{ receipt_id: id(80), pieces: '6' }]);
  await confirm(page).click();
  await expect(measure(historical(page), 'Open on purchase line')).toHaveText(
    '0 EA',
  );
  await refresh(page).click();
  await expect(measure(current(page), 'Held for plan row')).toHaveText('20 EA');
  await expect(measure(current(page), 'Remaining plan shortage')).toHaveText(
    '0 EA',
  );
  await expect(original(page).getByRole('cell')).toHaveText([
    '20 EA',
    '8 EA',
    '12 EA',
  ]);
  expect(api.prepares).toEqual([
    { pieces: '6', acknowledged_receipt_id: null },
    { pieces: '7', acknowledged_receipt_id: id(80) },
    { pieces: '6', acknowledged_receipt_id: id(80) },
  ]);
  expect(api.confirms).toEqual([
    { receipt_id: id(80), pieces: '6' },
    { receipt_id: id(81), pieces: '6' },
  ]);
});

test('lost prepare and confirm replies recover by line after reload and a fresh sign-in', async ({
  page,
}) => {
  const api = await fixture(page);
  api.state.prepareReply = (route) => route.abort('connectionreset');
  api.state.confirmReply = (route) => route.abort('connectionreset');
  await signIn(page, 'receiver');
  await choosePlate(page);
  await quantity(page).fill('6');
  await first(page).click();
  await expect(retryPrepare(page)).toBeEnabled();
  expect(api.state.current).toBeNull();
  expect(api.confirms).toEqual([]);

  await page.reload();
  await expect(panel(page)).toHaveCount(0);
  await signIn(page, 'receiver-renewed');
  await choosePlate(page);
  await expect(prepared(page)).toContainText(id(80));
  expect(api.prepares).toHaveLength(1);
  expect(api.confirms).toEqual([]);

  await page
    .getByRole('navigation', { name: 'Breadcrumbs' })
    .getByRole('link', { name: 'Saved customer order', exact: true })
    .click();
  await page.goBack();
  await choosePlate(page);
  await expect(prepared(page)).toContainText('6 EA');
  await confirm(page).click();
  await expect(retryConfirm(page)).toBeEnabled();
  expect(api.state.current).toEqual(allocation(1));

  await page.reload();
  await expect(panel(page)).toHaveCount(0);
  await signIn(page, 'receiver');
  await choosePlate(page);
  await expect(historical(page)).toContainText(id(80));
  await expect(measure(historical(page), 'Held for plan row')).toHaveText(
    '14 EA',
  );
  await expect(confirm(page)).toHaveCount(0);
  await expect(retryConfirm(page)).toHaveCount(0);
  expect(
    api.calls.filter(
      (call) => call.method === 'GET' && call.endpoint === intentPath,
    ),
  ).toHaveLength(4);
  expect(api.prepares).toEqual([
    { pieces: '6', acknowledged_receipt_id: null },
  ]);
  expect(api.confirms).toEqual([{ pieces: '6', receipt_id: id(80) }]);
});

test('absence or a same-quantity predecessor does not unlock a pending prepare', async ({
  page,
}) => {
  const api = await fixture(page);
  const normal = api.state.prepare;
  const unknown = (route: Route) =>
    route.fulfill({ status: 503, body: 'PRIVATE-TIMEOUT' });
  await signIn(page, 'receiver');
  await choosePlate(page);
  api.state.prepare = unknown;
  await quantity(page).fill('6');
  await first(page).click();
  await expect(retryPrepare(page)).toBeEnabled();
  await reopen(page).click();
  await expect(panel(page)).toContainText('A write may still be in flight.');
  await expect(quantity(page)).toHaveCount(0);
  await expect(confirm(page)).toHaveCount(0);
  await expect(panel(page)).not.toContainText('PRIVATE-TIMEOUT');
  expect(api.prepares).toHaveLength(1);
  api.state.prepare = normal;
  await retryPrepare(page).click();
  await expect(prepared(page)).toContainText(id(80));
  await confirm(page).click();
  await expect(historical(page)).toContainText(id(80));

  api.state.prepare = unknown;
  await quantity(page).fill('6');
  await next(page).click();
  await expect(retryPrepare(page)).toBeEnabled();
  await reopen(page).click();
  await expect(retryPrepare(page)).toBeEnabled();
  await expect(historical(page)).toContainText(id(80));
  await expect(next(page)).toHaveCount(0);
  await expect(confirm(page)).toHaveCount(0);
  api.state.prepare = normal;
  await retryPrepare(page).click();
  await expect(prepared(page)).toContainText(id(81));
  expect(api.prepares).toEqual([
    { pieces: '6', acknowledged_receipt_id: null },
    { pieces: '6', acknowledged_receipt_id: null },
    { pieces: '6', acknowledged_receipt_id: id(80) },
    { pieces: '6', acknowledged_receipt_id: id(80) },
  ]);
  expect(api.confirms).toEqual([{ pieces: '6', receipt_id: id(80) }]);
});

test('a newer allocation is not a lot confirmation; replay must match the exact receipt', async ({
  page,
}) => {
  const api = await fixture(page);
  const confirmReply = api.state.confirmReply;
  api.state.confirmReply = (route) =>
    route.fulfill({ status: 503, body: 'PRIVATE-TIMEOUT' });
  await signIn(page, 'receiver');
  await choosePlate(page);
  await prepareFirstSix(page);
  await confirm(page).click();
  await expect(panel(page)).toContainText(
    'Inventory has not confirmed the outcome of this lot.',
  );
  await expect(panel(page)).not.toContainText('PRIVATE-TIMEOUT');
  await expect(quantity(page)).toHaveCount(0);
  await expect(historical(page)).toHaveCount(0);
  expect(api.confirms).toHaveLength(1);

  api.state.getIntent = (route) =>
    route.fulfill({
      headers: noStore,
      json: { state: 'prepared', ...api.confirms[0] },
    });
  await reopen(page).click();
  await expect(retryConfirm(page)).toBeEnabled();
  await expect(confirm(page)).toHaveCount(0);
  api.state.current = allocation(2);
  await refresh(page).click();
  await expect(measure(current(page), 'Open on purchase line')).toHaveText(
    '0 EA',
  );
  await expect(measure(current(page), 'Held for plan row')).toHaveText('20 EA');
  await expect(historical(page)).toHaveCount(0);
  expect(api.confirms).toHaveLength(1);

  // Replay needs Inventory authorization but does not consult Procurement; it can
  // return the original commit even though another receipt has since allocated.
  api.state.getSource = (route) => route.fulfill({ status: 503 });
  api.state.confirmReply = (route, receipt) =>
    route.fulfill({
      status: 200,
      headers: noStore,
      json: { ...receipt, receipt_id: id(98) },
    });
  await retryConfirm(page).press('Enter');
  await expect(panel(page)).toContainText(
    'The receipt outcome could not be verified.',
  );
  await expect(historical(page)).toHaveCount(0);
  await expect(quantity(page)).toHaveCount(0);

  api.state.confirmReply = confirmReply;
  await retryConfirm(page).press('Enter');
  await expect(measure(historical(page), 'Open on purchase line')).toHaveText(
    '6 EA',
  );
  await expect(measure(historical(page), 'Held for plan row')).toHaveText(
    '14 EA',
  );
  expect(api.confirms).toEqual([
    api.confirms[0],
    api.confirms[0],
    api.confirms[0],
  ]);
  expect(api.calls.filter((call) => call.endpoint === sourcePath)).toHaveLength(
    1,
  );
  await refresh(page).click();
  await expect(measure(current(page), 'Held for plan row')).toHaveText('20 EA');
  await expect(measure(historical(page), 'Held for plan row')).toHaveText(
    '14 EA',
  );
  await expect(original(page).getByRole('cell')).toHaveText([
    '20 EA',
    '8 EA',
    '12 EA',
  ]);
});

test('scope changes abort discovery; a denied response clears an already selected line', async ({
  page,
}) => {
  const api = await fixture(page);
  let release: (() => void) | undefined;
  const normal = api.state.getSource;
  api.state.getSource = async (route) => {
    await new Promise<void>((resolve) => {
      release = resolve;
    });
    await normal(route).catch(() => {}); // Context may already have aborted the request.
  };
  await signIn(page, 'receiver');
  await discover(page).click();
  await expect.poll(() => !!release).toBe(true);
  const aborted = page.waitForEvent('requestfailed', {
    predicate: (request) => request.url().endsWith(sourcePath),
  });
  await page.getByLabel('Company and organization').selectOption({ index: 1 });
  await expect(panel(page)).toHaveCount(0);
  await aborted;
  release?.();
  await page.getByLabel('Company and organization').selectOption({ index: 0 });
  api.state.getSource = normal;
  await choosePlate(page);
  await expect(first(page)).toBeVisible();
  api.state.getIntent = (route) =>
    route.fulfill({ status: 403, body: 'PRIVATE-DENIAL' });
  await reopen(page).click();
  await expect(panel(page)).toContainText(
    'Receiving access was denied or your session expired.',
  );
  await expect(panel(page)).not.toContainText(/NM-ENDPLATE|PRIVATE-DENIAL/);
  await expect(first(page)).toHaveCount(0);
  expect(api.prepares).toEqual([]);
  expect(api.confirms).toEqual([]);
});

test('source bounds and unavailable or malformed intent reads fail closed', async ({
  page,
}) => {
  const api = await fixture(page);
  await signIn(page, 'receiver');
  const normal = api.state.getSource;
  api.state.getSource = (route) =>
    route.fulfill({
      headers: noStore,
      json: {
        plan_id: plan,
        lines: Array.from({ length: 33 }, (_, i) => ({
          ...issuedPlate,
          purchase_line_id: id(100 + i),
        })),
      },
    });
  await discover(page).click();
  await expect(panel(page)).toContainText(
    'The issued receiving lines could not be verified.',
  );
  await expect(panel(page).getByLabel('Issued purchase line')).toHaveCount(0);

  api.state.getSource = (route) =>
    route.fulfill({
      headers: noStore,
      json: {
        plan_id: plan,
        lines: [issuedPlate],
        unexpected: 'X'.repeat(16 * 1024),
      },
    });
  const oversized = page.waitForResponse((response) =>
    response.url().endsWith('/receipt-source'),
  );
  await discover(page).click();
  await oversized;
  await expect(panel(page)).toContainText(
    'The issued receiving lines could not be verified.',
  );
  await expect(panel(page).getByLabel('Issued purchase line')).toHaveCount(0);

  api.state.getSource = normal;
  const normalIntent = api.state.getIntent;
  api.state.getIntent = (route) =>
    route.fulfill({ status: 404, body: 'PRIVATE-PROXY-FALLBACK' });
  await choosePlate(page);
  const unavailable = 'The current receipt intent could not be verified.';
  await expect(panel(page)).toContainText(unavailable);
  await expect(first(page)).toHaveCount(0);

  const lot = { receipt_id: id(80), pieces: '6' };
  const wrongLine = {
    ...posted(lot, 1),
    allocation_after: { ...allocation(1), purchase_line_id: motor },
  };
  for (const reply of [
    { status: 404, headers: noStore, body: 'PRIVATE-404-CONTENT' },
    {
      ...notFoundProblem,
      body: JSON.stringify({ type: 'about:blank', title: 'Gone', status: 410 }),
    },
    { ...notFoundProblem, headers: { 'Cache-Control': 'max-age=60' } },
    { status: 503, headers: noStore, body: 'PRIVATE-TIMEOUT' },
    { status: 200, headers: noStore, body: '{PRIVATE-INVALID-JSON' },
    {
      status: 200,
      headers: noStore,
      json: { state: 'prepared', receipt_id: id(0), pieces: '06' },
    },
    {
      status: 200,
      headers: noStore,
      json: { state: 'confirmed', receipt: wrongLine },
    },
    {
      status: 200,
      headers: noStore,
      json: {
        state: 'confirmed',
        receipt: {
          ...posted(lot, 1),
          private: 'PRIVATE-OVERSIZED'.repeat(16 * 1024),
        },
      },
    },
  ]) {
    api.state.getIntent = (route) => route.fulfill(reply);
    await reopen(page).click();
    await expect(panel(page)).toContainText(unavailable);
    await expect(panel(page)).not.toContainText(/PRIVATE-/);
    await expect(first(page)).toHaveCount(0);
    await expect(next(page)).toHaveCount(0);
    await expect(confirm(page)).toHaveCount(0);
    await expect(historical(page)).toHaveCount(0);
  }

  api.state.getIntent = normalIntent;
  await reopen(page).click();
  await expect(first(page)).toBeVisible();
  expect(api.prepares).toEqual([]);
  expect(api.confirms).toEqual([]);
});

test('invalid prepare replies and command conflicts cannot post or substitute another lot', async ({
  page,
}) => {
  const api = await fixture(page);
  const normalPrepare = api.state.prepare;
  const normalReply = api.state.prepareReply;
  await signIn(page, 'receiver');
  await choosePlate(page);
  await quantity(page).fill('6');
  api.state.prepare = (route) =>
    route.fulfill({
      status: 409,
      headers: noStore,
      json: { code: 'plan_ineligible' },
    });
  await first(page).click();
  await expect(panel(page)).toContainText(
    'The linked plan row cannot receive this lot in its current state.',
  );
  await expect(confirm(page)).toHaveCount(0);

  api.state.prepare = normalPrepare;
  api.state.prepareReply = (route, view, status) =>
    route.fulfill({
      status,
      headers: noStore,
      json: {
        ...view,
        private: 'PRIVATE-OVERSIZED'.repeat(16 * 1024),
      },
    });
  await first(page).click();
  await expect(retryPrepare(page)).toBeEnabled();
  await expect(confirm(page)).toHaveCount(0);
  await expect(panel(page)).not.toContainText('PRIVATE-OVERSIZED');

  api.state.prepareReply = (route, view, status) =>
    route.fulfill({ status, headers: noStore, json: { ...view, pieces: '5' } });
  await retryPrepare(page).click();
  await expect(panel(page)).toContainText(
    'The receipt outcome could not be verified.',
  );
  await expect(quantity(page)).toHaveCount(0);
  await expect(confirm(page)).toHaveCount(0);
  api.state.prepareReply = normalReply;
  await reopen(page).click();
  await expect(prepared(page)).toContainText(id(80));
  expect(api.confirms).toEqual([]);

  api.state.confirm = (route) =>
    route.fulfill({
      status: 409,
      headers: noStore,
      json: { code: 'receipt_intent_changed' },
    });
  await confirm(page).click();
  await expect(panel(page)).toContainText(
    'Inventory did not verify the same receipt intent.',
  );
  await expect(retryConfirm(page)).toHaveCount(0);
  await expect(quantity(page)).toHaveCount(0);
  await expect(confirm(page)).toHaveCount(0);
  expect(api.state.current).toBeNull();
  expect(api.prepares).toEqual(
    Array.from({ length: 3 }, () => ({
      pieces: '6',
      acknowledged_receipt_id: null,
    })),
  );
  expect(api.confirms).toEqual([{ pieces: '6', receipt_id: id(80) }]);
});

test('an expired credential removes a ready confirmation and cannot post', async ({
  page,
}) => {
  await page.clock.install();
  const api = await fixture(page);
  const exp = Math.floor((await page.evaluate(() => Date.now())) / 1000) + 120;
  await signIn(
    page,
    `fixture.${Buffer.from(JSON.stringify({ exp })).toString('base64url')}.placeholder`,
  );
  await choosePlate(page);
  await prepareFirstSix(page);
  await expect(confirm(page)).toBeVisible();
  await page.clock.fastForward(121_000);
  await expect(panel(page)).toHaveCount(0);
  expect(api.prepares).toHaveLength(1);
  expect(api.confirms).toEqual([]);
});

test('a route line change aborts the old intent request and clears its selection', async ({
  page,
}) => {
  const api = await fixture(page);
  let release: (() => void) | undefined;
  api.state.getIntent = async (route) => {
    await new Promise<void>((resolve) => {
      release = resolve;
    });
    await route
      .fulfill({
        headers: noStore,
        json: { state: 'prepared', receipt_id: id(98), pieces: '6' },
      })
      .catch(() => {});
  };
  await signIn(page, 'receiver');
  await choosePlate(page);
  await expect.poll(() => !!release).toBe(true);
  const aborted = page.waitForEvent('requestfailed', {
    predicate: (request) => request.url().endsWith(intentPath),
  });
  // Navigate via Angular Router so the reservation component can be reused.
  await page.evaluate(
    ({ order, otherLine }) => {
      history.pushState(
        null,
        '',
        `/sales/orders/${order}/reservations/${otherLine}`,
      );
      dispatchEvent(new PopStateEvent('popstate'));
    },
    { order, otherLine },
  );
  await aborted;
  release?.();
  await expect(discover(page)).toBeVisible();
  await expect(current(page)).toHaveCount(0);
  await expect(historical(page)).toHaveCount(0);
  await expect(prepared(page)).toHaveCount(0);
  expect(api.prepares).toEqual([]);
  expect(api.confirms).toEqual([]);
});
