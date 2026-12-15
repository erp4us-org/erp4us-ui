import { expect, type Browser, type Page } from '@playwright/test';
import { openWorkspaceAccess } from './support/workspace-preferences';
import { randomUUID } from 'node:crypto';
import { forgetWorkspaceSignIn } from './support/preview-browser';
import { openWorkspaceSearch } from './support/workspace-search';

type Actor =
  'manufacturing-releaser' | 'manufacturing-completer' | 'sales-dispatcher';
type Login = (page: Page, actor: Actor) => Promise<void>;
type Run = 'NM-1100' | 'NM-1200' | 'NM-1000';

const inputs: Record<Run, Record<string, string>> = {
  'NM-1100': { 'NM-ENDPLATE': '20', 'NM-PROFILE': '20', 'NM-SCREW': '120' },
  'NM-1200': { 'NM-COUPLING': '10', 'NM-MOTOR': '10', 'NM-SPINDLE': '10' },
  'NM-1000': {
    'NM-1100': '10',
    'NM-1200': '10',
    'NM-CABLE': '10',
    'NM-PACK': '10',
    'NM-RAIL': '20',
    'NM-SENSOR': '20',
  },
};

const runPanel = (page: Page, sku: Run) =>
  page.getByTestId(`execution-${sku}-A`);

function ownerResponse(page: Page, method: 'GET' | 'POST', path: string) {
  return page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === path &&
      response.request().method() === method,
  );
}

function ownerOrigin(service: 'INVENTORY' | 'MANUFACTURING' | 'SALES') {
  const port = process.env[`ERP4US_${service}_PORT`];
  if (!port || !/^[1-9]\d{3,4}$/.test(port) || Number(port) > 65535)
    throw new Error(`The isolated ${service} loopback port is required`);
  return `http://127.0.0.1:${port}`;
}

export function executionWalkthrough(
  browser: Browser,
  login: Login,
  origin: string,
  order: string,
  line: string,
) {
  const reservationPath = `/v1/inventory/reservations/${order}/${line}`;
  const runPath = (sku: Run) =>
    `/v1/manufacturing/orders/${order}/lines/${line}/production-runs/${sku}/A`;
  const dispatchPath = `/v1/sales/orders/${order}/lines/${line}/dispatch`;
  const inventoryReadiness = `${ownerOrigin('INVENTORY')}${reservationPath}/material-plan/execution-readiness/NM-1100/A`;
  const frameRelease = `${ownerOrigin('MANUFACTURING')}${runPath('NM-1100')}/release`;
  const frameCompletion = `${ownerOrigin('MANUFACTURING')}${runPath('NM-1100')}/completion`;
  const salesDispatch = `${ownerOrigin('SALES')}${dispatchPath}`;
  const foreignSelectors = [
    ['X-Erp4us-Tenant', 'a260610d-ebcf-4bb7-b871-9d221ace30a8'],
    ['X-Erp4us-Organization', '2886c61e-85d8-4688-813a-b59c6641f9f8'],
  ];
  const salesRow = (page: Page) =>
    page.getByRole('row').filter({ hasText: order });

  async function asActor<T>(
    actor: Actor,
    action: (page: Page, headers: Record<string, string>) => Promise<T>,
    openExecution = true,
  ) {
    const context = await browser.newContext({
      baseURL: origin,
      ignoreHTTPSErrors: true,
    });
    try {
      const page = await context.newPage();
      const session = page.waitForRequest((request) =>
        request.url().endsWith('/v1/session'),
      );
      await login(page, actor);
      const { authorization } = await (await session).allHeaders();
      if (!authorization?.startsWith('Bearer '))
        throw new Error('No verified execution session request');
      const headers = {
        Authorization: authorization,
        'X-Erp4us-Tenant': 'ddcae139-c1e8-47d2-8b48-349cb6f30ce5',
        'X-Erp4us-Organization': '3e793fb5-75a7-45f6-8f66-45a58fcec674',
      };
      await page.getByRole('link', { name: 'Sales', exact: true }).click();
      if (openExecution)
        await salesRow(page).getByTestId('execution-details-open').click();
      return await action(page, headers);
    } finally {
      await context.close();
    }
  }

  async function observeHeld(page: Page, input: string, held: number) {
    const evidence = runPanel(page, 'NM-1000');
    await expect(async () => {
      const response = ownerResponse(
        page,
        'GET',
        `${reservationPath}/material-plan/execution-readiness/NM-1000/A`,
      );
      await evidence.getByTestId('execution-refresh').click();
      expect((await response).status()).toBe(200);
      await expect(
        evidence
          .getByRole('row', { name: new RegExp(input) })
          .getByRole('cell')
          .nth(1),
      ).toHaveText(`${held} EA`, { timeout: 1500 });
    }).toPass({ timeout: 20000 });
  }

  async function release(page: Page, sku: Run) {
    const saved = ownerResponse(page, 'POST', `${runPath(sku)}/release`);
    const panel = runPanel(page, sku);
    await panel.getByTestId('execution-release').click();
    expect((await saved).status()).toBe(201);
    await expect(panel.getByText('Released instructions')).toBeVisible();
    await expect(panel.getByTestId('execution-complete')).toHaveCount(0);
  }

  async function complete(page: Page, sku: Run, checkVariance = false) {
    const panel = runPanel(page, sku);
    const good = panel.getByTestId('execution-actual-output');
    const submit = panel.getByTestId('execution-complete');
    await expect(panel.getByTestId('execution-release')).toHaveCount(0);
    await expect(good).toHaveValue('');
    for (const [part, measured] of Object.entries(inputs[sku])) {
      await panel.getByTestId(`execution-actual-input-${part}`).fill(measured);
    }
    if (checkVariance) {
      await good.fill('9');
      const denied = ownerResponse(page, 'POST', `${runPath(sku)}/completion`);
      await submit.click();
      const rejected = await denied;
      expect(rejected.status()).toBe(409);
      expect(await rejected.json()).toEqual({ code: 'quantity_variance' });
      await expect(
        panel.getByText(/Manufacturing rejected a difference/),
      ).toBeVisible();
    }
    await good.fill('10');
    const saved = ownerResponse(page, 'POST', `${runPath(sku)}/completion`);
    await submit.click();
    const completed = await saved;
    expect(completed.status()).toBe(202);
    const actuals = await completed.json();
    await expect(panel.getByText(/Completion recorded:/)).toBeVisible();
    await expect(
      panel.getByText(/does not confirm that Inventory posted/),
    ).toBeVisible();
    const reopened = ownerResponse(page, 'GET', `${runPath(sku)}/completion`);
    await panel.getByTestId('execution-refresh').click();
    const response = await reopened;
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual(actuals);
    return actuals;
  }

  async function reviewSavedDrive(
    page: Page,
    headers: Record<string, string>,
    actuals: unknown,
  ) {
    const sku = 'NM-1200';
    const releasePath = `${runPath(sku)}/release`;
    const completionPath = `${runPath(sku)}/completion`;
    const mutations: string[] = [];
    page.on('request', (request) => {
      const { pathname } = new URL(request.url());
      if (pathname.startsWith('/v1/') && request.method() !== 'GET')
        mutations.push(`${request.method()} ${pathname}`);
    });
    const link = runPanel(page, sku).getByRole('link', {
      name: `Open saved run review: ${sku}/A`,
    });
    const bookmark = await link.getAttribute('href');
    if (!bookmark) throw new Error('Saved run review is missing its bookmark');
    expect(bookmark).toMatch(/^\/production-runs\//);

    async function verifyReopen(navigate: () => Promise<unknown>) {
      const release = ownerResponse(page, 'GET', releasePath);
      const completion = ownerResponse(page, 'GET', completionPath);
      await navigate();
      await expect(page).toHaveURL(`${origin}${bookmark}`);
      expect((await release).status()).toBe(200);
      const response = await completion;
      expect(response.status()).toBe(200);
      expect(await response.json()).toEqual(actuals);
      await expect(
        page.getByRole('heading', { name: 'Accepted actuals' }),
      ).toBeVisible();
      await expect(page.getByTestId('execution-complete')).toHaveCount(0);
    }

    await verifyReopen(() => link.click());
    await page.goBack();
    await expect(page).toHaveURL(`${origin}/sales/orders`);
    await verifyReopen(() => page.goForward());
    await forgetWorkspaceSignIn(page);
    await page.reload();
    await expect(
      page.getByText(
        'Sign in through Workspace access to review this saved run.',
      ),
    ).toBeVisible();
    await openWorkspaceAccess(page);
    // Keycloak still has the same browser session; use the normal callback.
    await verifyReopen(() =>
      page.getByRole('button', { name: 'Sign in with Keycloak' }).click(),
    );
    const goal = await openWorkspaceSearch(page);
    await goal.fill(`Show saved production run ${order} ${line} ${sku}/A`);
    const release = ownerResponse(page, 'GET', releasePath);
    const completion = ownerResponse(page, 'GET', completionPath);
    await goal.press('Enter');
    expect((await release).status()).toBe(200);
    const completed = await completion;
    expect(completed.status()).toBe(200);
    expect(await completed.json()).toEqual(actuals);
    await expect(
      page.getByRole('heading', { name: 'Accepted actuals' }),
    ).toBeVisible();
    const lookupResult = page.getByRole('link', {
      name: 'Open saved run review',
    });
    await expect(lookupResult).toHaveAttribute('href', bookmark);
    await verifyReopen(() => lookupResult.press('Enter'));

    for (const [selector, foreign] of foreignSelectors) {
      const denied = await page.request.get(
        `${ownerOrigin('MANUFACTURING')}${releasePath}`,
        { headers: { ...headers, [selector]: foreign } },
      );
      expect(denied.status()).toBe(403);
    }
    expect(mutations).toEqual([]);
  }

  async function reviewSavedShipment(
    page: Page,
    headers: Record<string, string>,
    dispatchId: string,
  ) {
    const mutations: string[] = [];
    page.on('request', (request) => {
      const { pathname } = new URL(request.url());
      if (/^\/v\d+\//.test(pathname) && request.method() !== 'GET')
        mutations.push(`${request.method()} ${pathname}`);
    });
    const link = page.getByTestId('dispatch-panel').getByRole('link', {
      name: 'Open saved shipment review',
    });
    const bookmark =
      `/shipment-reviews/${order}/${line}/${dispatchId}` +
      `?tenant=${headers['X-Erp4us-Tenant']}&organization=${headers['X-Erp4us-Organization']}`;
    await expect(link).toHaveAttribute('href', bookmark);
    const before = await page.request.get(salesDispatch, { headers });
    expect(before.status()).toBe(200);
    const snapshot: unknown = await before.json();
    expect(snapshot).toMatchObject({
      dispatch_id: dispatchId,
      order_id: order,
      line_id: line,
      state: 'shipped',
      pieces: '10',
    });

    async function verifyReopen(navigate: () => Promise<unknown>) {
      const reading = ownerResponse(page, 'GET', dispatchPath);
      await navigate();
      await expect(page).toHaveURL(`${origin}${bookmark}`);
      const response = await reading;
      expect(response.status()).toBe(200);
      expect(await response.json()).toEqual(snapshot);
      await expect(
        page.getByRole('heading', {
          name: 'Dispatched — Inventory stock posted',
        }),
      ).toBeVisible();
      await expect(page.getByTestId('dispatch-submit')).toHaveCount(0);
    }

    await verifyReopen(() => link.click());
    await page.goBack();
    await expect(page).toHaveURL(`${origin}/sales/orders`);
    await verifyReopen(() => page.goForward());
    await forgetWorkspaceSignIn(page);
    await page.goto(`${origin}${bookmark}`);
    await expect(
      page.getByText(
        /Sign in through Workspace access to review this saved dispatch/,
      ),
    ).toBeVisible();
    await openWorkspaceAccess(page);
    await verifyReopen(() =>
      page.getByRole('button', { name: 'Sign in with Keycloak' }).click(),
    );
    const goal = await openWorkspaceSearch(page);
    await goal.fill(`Show saved shipment ${order} ${line}`);
    const reading = ownerResponse(page, 'GET', dispatchPath);
    await goal.press('Enter');
    const dispatched = await reading;
    expect(dispatched.status()).toBe(200);
    expect(await dispatched.json()).toEqual(snapshot);
    const lookupResult = page.getByRole('link', {
      name: 'Open saved shipment review',
    });
    await expect(lookupResult).toHaveAttribute('href', bookmark);
    await verifyReopen(() => lookupResult.press('Enter'));

    for (const [selector, foreign] of foreignSelectors) {
      const denied = await page.request.get(salesDispatch, {
        headers: { ...headers, [selector]: foreign },
      });
      expect(denied.status()).toBe(403);
    }
    const after = await page.request.get(salesDispatch, { headers });
    expect(after.status()).toBe(200);
    expect(await after.json()).toEqual(snapshot);
    expect(mutations).toEqual([]);
  }

  async function verifyReservation(held: number) {
    await asActor(
      'sales-dispatcher',
      async (page) => {
        let reading = ownerResponse(page, 'GET', reservationPath);
        await salesRow(page)
          .getByRole('link', { name: 'Check reservation' })
          .click();
        let response = await reading;
        await expect(async () => {
          expect(response.status()).toBe(200);
          const row = await response.json();
          if (row.reserved !== String(held) || row.outstanding !== '0') {
            reading = ownerResponse(page, 'GET', reservationPath);
            await page
              .getByRole('button', { name: 'Refresh reservation' })
              .click();
            response = await reading;
          }
          expect(row).toMatchObject({
            requested: '10',
            reserved: String(held),
            outstanding: '0',
          });
        }).toPass({ timeout: 25000 });
      },
      false,
    );
  }

  return {
    async afterPartialReceipt() {
      await asActor('manufacturing-releaser', async (page, headers) => {
        const frame = runPanel(page, 'NM-1100');
        await expect(
          frame.getByText('Production is blocked by missing held inputs.'),
        ).toBeVisible();
        const plates = frame.getByRole('row', { name: /NM-ENDPLATE/ });
        await expect(plates.getByRole('cell')).toHaveText([
          '20 EA',
          '14 EA',
          '6 EA',
        ]);
        await expect(frame.getByTestId('execution-release')).toHaveCount(0);
        const blocked = await page.request.get(inventoryReadiness, { headers });
        expect(blocked.status()).toBe(200);
        const readiness = await blocked.json();
        const rejected = await page.request.post(frameRelease, {
          headers,
          data: {
            command_id: randomUUID(),
            expected_plan_id: readiness.plan_id,
          },
        });
        expect(rejected.status()).toBe(409);
        expect(await rejected.json()).toEqual({ code: 'inputs_blocked' });
        expect(
          (
            await page.request.post(frameCompletion, { headers, data: {} })
          ).status(),
        ).toBe(403);
        for (const [selector, foreign] of foreignSelectors) {
          const deniedHeaders = { ...headers, [selector]: foreign };
          expect(
            (
              await page.request.get(inventoryReadiness, {
                headers: deniedHeaders,
              })
            ).status(),
          ).toBe(403);
          expect(
            (
              await page.request.post(frameRelease, {
                headers: deniedHeaders,
                data: {},
              })
            ).status(),
          ).toBe(403);
        }
        await observeHeld(page, 'NM-1100', 0);
        await observeHeld(page, 'NM-1200', 0);
        await release(page, 'NM-1200');
      });
      await asActor('manufacturing-completer', async (page, headers) => {
        const actuals = await complete(page, 'NM-1200');
        await reviewSavedDrive(page, headers, actuals);
      });
      await asActor('manufacturing-releaser', async (page) => {
        await observeHeld(page, 'NM-1100', 0);
        await observeHeld(page, 'NM-1200', 10);
        await expect(
          runPanel(page, 'NM-1000').getByTestId('execution-release'),
        ).toHaveCount(0);
      });
    },
    async manufacture() {
      await asActor('sales-dispatcher', async (page) => {
        const panel = page.getByTestId('dispatch-panel');
        await expect(
          panel.getByText(
            'Inventory has not confirmed the full hold for this line.',
          ),
        ).toBeVisible();
        await expect(panel.getByTestId('dispatch-submit')).toHaveCount(0);
      });
      await asActor('manufacturing-releaser', async (page) => {
        await observeHeld(page, 'NM-1100', 0);
        await observeHeld(page, 'NM-1200', 10);
        await expect(
          runPanel(page, 'NM-1000').getByTestId('execution-release'),
        ).toHaveCount(0);
        await release(page, 'NM-1100');
      });
      await asActor('manufacturing-completer', (page) =>
        complete(page, 'NM-1100', true),
      );
      await asActor('manufacturing-releaser', async (page) => {
        await observeHeld(page, 'NM-1100', 10);
        await observeHeld(page, 'NM-1200', 10);
        await release(page, 'NM-1000');
      });
      await asActor('manufacturing-completer', (page) =>
        complete(page, 'NM-1000'),
      );
      await verifyReservation(10);
    },
    async dispatch() {
      const pending = await asActor(
        'sales-dispatcher',
        async (page, headers) => {
          expect(
            (await page.request.get(inventoryReadiness, { headers })).status(),
          ).toBe(403);
          expect(
            (
              await page.request.post(frameRelease, { headers, data: {} })
            ).status(),
          ).toBe(403);
          for (const [selector, foreign] of foreignSelectors) {
            expect(
              (
                await page.request.post(salesDispatch, {
                  headers: { ...headers, [selector]: foreign },
                  data: {},
                })
              ).status(),
            ).toBe(403);
          }
          const panel = page.getByTestId('dispatch-panel');
          const quantity = panel.getByTestId('dispatch-pieces');
          const request = panel.getByTestId('dispatch-submit');
          await quantity.fill('6');
          const denied = ownerResponse(page, 'POST', dispatchPath);
          await request.click();
          const rejected = await denied;
          expect(rejected.status()).toBe(409);
          expect(await rejected.json()).toEqual({
            code: 'ship_complete_required',
          });
          await expect(
            panel.getByText(/Ship-complete terms require all remaining pieces/),
          ).toBeVisible();
          await quantity.fill('10');
          const saved = ownerResponse(page, 'POST', dispatchPath);
          await request.click();
          const response = await saved;
          expect(response.status()).toBe(202);
          const intent = await response.json();
          expect(intent).toMatchObject({
            state: 'pending',
            pieces: '10',
            terms: 'ship-complete',
          });
          return intent.dispatch_id as string;
        },
      );
      await asActor('sales-dispatcher', async (page, headers) => {
        const panel = page.getByTestId('dispatch-panel');
        await expect(async () => {
          const reopened = ownerResponse(page, 'GET', dispatchPath);
          await panel.getByTestId('dispatch-refresh').click();
          const response = await reopened;
          expect(response.status()).toBe(200);
          expect(await response.json()).toMatchObject({
            dispatch_id: pending,
            state: 'shipped',
            pieces: '10',
            posting_id: expect.stringMatching(/^[0-9a-f-]{36}$/),
          });
        }).toPass({ timeout: 25000 });
        await expect(
          panel.getByText('Dispatched — Inventory stock posted'),
        ).toBeVisible();
        await expect(panel.getByTestId('dispatch-submit')).toHaveCount(0);
        await reviewSavedShipment(page, headers, pending);
      });
      await verifyReservation(0);
    },
  };
}
